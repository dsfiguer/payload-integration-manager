import { createHash } from 'node:crypto'

import type {
  Access,
  CollectionConfig,
  CollectionSlug,
  Endpoint,
  GlobalSlug,
  PayloadRequest,
  Where,
} from 'payload'

import { documentationSource, escapeHtml, renderSiteNotes } from './documentation.js'
import type { FieldDocumentation, IntegrationsDeclaration } from './types.js'
import { isPlainObject, isWebAddress } from './validation.js'

export const DOCUMENTATION_PATH = '/documentation'

const MAX_NOTES_LENGTH = 5000
const CONFLICT_CHECKS = 5
const CONFLICT_CHECK_WAIT_MS = 100

const actions = ['edit', 'report', 'restore', 'withdraw'] as const

export type DocumentationAction = (typeof actions)[number]

/**
 * Who did something, and when. `by` is missing when the user had no name, and for people who can
 * only read: they may not be allowed to see the users.
 */
export type Attribution = { at: string; by?: string }

/** What people on the site did to the instructions of one field. */
export type DocumentationState = {
  /** The version written on the site, which is shown instead of the developer's. */
  edit?: Attribution & { html?: string; url?: string }
  /** Set while the instructions now shown are marked as out of date. */
  report?: Attribution
  /** The text now shown, for the editor. */
  source: { notes: string; url: string }
  /** Identifies the text now shown. */
  version: string
}

export type DocumentationResponse = {
  canEdit: boolean
  fields: Record<string, DocumentationState>
}

type StoredEdit = {
  editedAt?: null | string
  editedBy?: null | string
  field: string
  id: number | string
  notes?: null | string
  reportedAt?: null | string
  reportedBy?: null | string
  reportedVersion?: null | string
  url?: null | string
}

export const documentationCollectionSlug = (globalSlug: string): string =>
  `${globalSlug}-documentation`

const closed: Access = () => false

/**
 * One row per field whose instructions someone marked or edited. Closed to every API, because the
 * endpoints check the access of the settings page instead.
 */
export const buildDocumentationCollection = (globalSlug: string): CollectionConfig => {
  return {
    slug: documentationCollectionSlug(globalSlug),
    access: { create: closed, delete: closed, read: closed, update: closed },
    admin: { hidden: true },
    fields: [
      { name: 'field', type: 'text', index: true, required: true, unique: true },
      { name: 'notes', type: 'textarea' },
      { name: 'url', type: 'text' },
      { name: 'editedBy', type: 'text' },
      { name: 'editedAt', type: 'date' },
      { name: 'reportedBy', type: 'text' },
      { name: 'reportedAt', type: 'date' },
      { name: 'reportedVersion', type: 'text' },
    ],
    graphQL: false,
  }
}

const versionOf = (...parts: string[]): string =>
  createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 16)

const renderStoredNotes = (notes: string): string => {
  try {
    return renderSiteNotes(notes)
  } catch {
    return `<p>${escapeHtml(notes)}</p>`
  }
}

const currentText = (
  documentation: FieldDocumentation,
  stored: StoredEdit | undefined,
): Pick<DocumentationState, 'source' | 'version'> => {
  if (stored?.editedAt) {
    const source = { notes: stored.notes ?? '', url: stored.url ?? '' }
    return { source, version: versionOf(source.notes, source.url) }
  }
  const source = documentationSource(documentation)
  // A new date from the developer means the notes were checked again, which answers a report.
  return {
    source,
    version: versionOf(source.notes, source.url, documentation.writtenOn ?? ''),
  }
}

const describeState = (
  documentation: FieldDocumentation,
  stored: StoredEdit | undefined,
  { showNames }: { showNames: boolean },
): DocumentationState => {
  const { source, version } = currentText(documentation, stored)
  const attribution = (at: string, by: null | string | undefined): Attribution => ({
    at,
    ...(by && showNames ? { by } : {}),
  })
  return {
    ...(stored?.editedAt
      ? {
          edit: {
            ...attribution(stored.editedAt, stored.editedBy),
            ...(source.notes === '' ? {} : { html: renderStoredNotes(source.notes) }),
            ...(source.url === '' ? {} : { url: source.url }),
          },
        }
      : {}),
    // A report is about one text, so it ends when an edit or the developer replaces that text.
    ...(stored?.reportedAt && stored.reportedVersion === version
      ? { report: attribution(stored.reportedAt, stored.reportedBy) }
      : {}),
    source,
    version,
  }
}

const documentedFields = (definitions: IntegrationsDeclaration): Map<string, FieldDocumentation> =>
  new Map(
    Object.entries(definitions).flatMap(([slug, integration]) =>
      Object.entries(integration.fields).flatMap(([name, { documentation }]) =>
        documentation === undefined ? [] : [[`${slug}.${name}`, documentation] as const],
      ),
    ),
  )

const refuse = (status: number, message: string): Response =>
  Response.json({ errors: [{ message }] }, { status })

const conflict = (): Response =>
  refuse(409, 'Someone else changed these instructions in the meantime.')

const isAction = (value: unknown): value is DocumentationAction =>
  actions.some((action) => action === value)

const userName = ({ payload, user }: PayloadRequest): string | undefined => {
  if (!user) {
    return undefined
  }
  const titleField = payload.config.collections.find(({ slug }) => slug === user.collection)?.admin
    .useAsTitle
  const values = new Map<string, unknown>(Object.entries(user))
  return [titleField === 'id' ? undefined : titleField, 'email', 'username']
    .map((name) => (name === undefined ? undefined : values.get(name)))
    .find((value): value is string => typeof value === 'string' && value !== '')
}

/** The new text, or the reason to refuse it. */
const readEdit = (
  body: Record<string, unknown>,
): { notes: null | string; url: null | string } | { problem: string } => {
  const { notes = '', url = '' } = body
  if (typeof notes !== 'string' || typeof url !== 'string') {
    return { problem: 'The steps and the link must be text.' }
  }
  const trimmedNotes = notes.trim()
  const trimmedUrl = url.trim()
  if (trimmedNotes === '' && trimmedUrl === '') {
    return { problem: 'Write the steps or add a link.' }
  }
  if (trimmedNotes.length > MAX_NOTES_LENGTH) {
    return { problem: `The steps are longer than ${MAX_NOTES_LENGTH} characters. Shorten them.` }
  }
  try {
    renderSiteNotes(trimmedNotes)
  } catch {
    return { problem: 'The steps cannot be shown. Remove the repeated symbols.' }
  }
  if (trimmedUrl !== '' && !isWebAddress(trimmedUrl)) {
    return {
      problem:
        'The link must be a full web address, such as https://docs.stripe.com/keys. Copy it from the address bar.',
    }
  }
  return { notes: trimmedNotes || null, url: trimmedUrl || null }
}

export const documentationEndpoints = (
  globalSlug: string,
  definitions: IntegrationsDeclaration,
): Endpoint[] => {
  const documented = documentedFields(definitions)
  // The generated slugs of an app do not include slugs chosen through the options.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-assertion
  const collection = documentationCollectionSlug(globalSlug) as CollectionSlug

  const isAllowed = async (operation: 'read' | 'update', req: PayloadRequest): Promise<boolean> => {
    const access = req.payload.config.globals.find(({ slug }) => slug === globalSlug)?.access[
      operation
    ]
    const result = access ? await access({ req }) : false
    if (typeof result === 'boolean') {
      return result
    }
    const exists = async (where?: Where): Promise<boolean> => {
      const stored: unknown = await req.payload.db.findGlobal({
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion, typescript/no-unnecessary-type-assertion
        slug: globalSlug as GlobalSlug,
        req,
        where,
      })
      return isPlainObject(stored) && Object.keys(stored).length > 0
    }
    // Like Payload, which has nothing to check the query against before the first save.
    return (await exists(result)) || !(await exists())
  }

  const findStored = async (req: PayloadRequest, field?: string): Promise<StoredEdit[]> => {
    const { docs } = await req.payload.find({
      collection,
      depth: 0,
      overrideAccess: true,
      pagination: false,
      where: field === undefined ? {} : { field: { equals: field } },
    })
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    return docs as unknown as StoredEdit[]
  }

  /** After a failed write. MongoDB can refuse the second of two changes before the first is saved. */
  const hasChanged = async (
    req: PayloadRequest,
    field: string,
    documentation: FieldDocumentation,
    before: StoredEdit | undefined,
  ): Promise<boolean> => {
    for (let check = 0; check < CONFLICT_CHECKS; check++) {
      // oxlint-disable-next-line no-await-in-loop
      const [now] = await findStored(req, field)
      if (
        before
          ? currentText(documentation, now).version !== currentText(documentation, before).version
          : now
      ) {
        return true
      }
      // oxlint-disable-next-line no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, CONFLICT_CHECK_WAIT_MS))
    }
    return false
  }

  const list: Endpoint = {
    handler: async (req) => {
      if (!(await isAllowed('read', req))) {
        return refuse(403, 'You are not allowed to see these instructions.')
      }
      const stored = new Map((await findStored(req)).map((row) => [row.field, row]))
      const canEdit = await isAllowed('update', req)
      const response: DocumentationResponse = {
        canEdit,
        fields: Object.fromEntries(
          [...documented].map(([field, documentation]) => [
            field,
            describeState(documentation, stored.get(field), { showNames: canEdit }),
          ]),
        ),
      }
      return Response.json(response)
    },
    method: 'get',
    path: DOCUMENTATION_PATH,
  }

  const change: Endpoint = {
    handler: async (req) => {
      if (!(await isAllowed('read', req)) || !(await isAllowed('update', req))) {
        return refuse(
          403,
          'You are not allowed to change these instructions. If you were logged out, log in again.',
        )
      }
      const body: unknown = await req.json?.().catch(() => undefined)
      if (!isPlainObject(body) || !isAction(body.action) || typeof body.field !== 'string') {
        return refuse(400, `Send { action, field, version }. Actions: ${actions.join(', ')}.`)
      }
      const { action, field } = body
      const documentation = documented.get(field)
      if (!documentation) {
        return refuse(404, `"${field}" has no instructions.`)
      }
      const [stored] = await findStored(req, field)
      if (body.version !== currentText(documentation, stored).version) {
        return conflict()
      }

      const by = userName(req) ?? null
      const at = new Date().toISOString()
      let data: Record<string, null | string>
      if (action === 'edit') {
        const edit = readEdit(body)
        if ('problem' in edit) {
          return refuse(400, edit.problem)
        }
        data = { ...edit, editedAt: at, editedBy: by }
      } else if (action === 'restore') {
        data = { editedAt: null, editedBy: null, notes: null, url: null }
      } else if (action === 'report') {
        data = { reportedAt: at, reportedBy: by, reportedVersion: body.version }
      } else {
        data = { reportedAt: null, reportedBy: null, reportedVersion: null }
      }

      try {
        await (stored
          ? req.payload.update({ id: stored.id, collection, data, overrideAccess: true, req })
          : req.payload.create({
              collection,
              data: { ...data, field },
              overrideAccess: true,
              req,
            }))
      } catch (error) {
        if (await hasChanged(req, field, documentation, stored)) {
          return conflict()
        }
        throw error
      }
      const [saved] = await findStored(req, field)
      return Response.json(describeState(documentation, saved, { showNames: true }))
    },
    method: 'post',
    path: DOCUMENTATION_PATH,
  }

  return [list, change]
}
