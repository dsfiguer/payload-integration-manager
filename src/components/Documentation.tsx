'use client'
import { Button, useAuth, useConfig, useDocumentInfo } from '@payloadcms/ui'
import type { ReactElement, ReactNode } from 'react'
import { useEffect, useId, useRef, useState } from 'react'

import type { RenderedDocumentation } from '../documentation.js'
import type { Attribution, DocumentationAction } from '../documentationEdits.js'
import { DocumentationEditor } from './DocumentationEditor.js'
import {
  changeDocumentation,
  loadDocumentation,
  useDocumentationStates,
} from './documentationStore.js'

import styles from './Documentation.module.css'

type DocumentationProps = {
  documentation: RenderedDocumentation
  label: string
  path: string
  variable?: string
}

type View = 'confirmRestore' | 'current' | 'edit' | 'original'

/** In English, like the rest of the pop-up. UTC, so that no time zone moves it to another day. */
const formatDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })

const WhoAndWhen = ({ at, by }: Attribution): ReactElement => (
  <>
    {by === undefined ? '' : ` by ${by}`} on{' '}
    <time dateTime={at}>{new Date(at).toLocaleDateString('en-US', { dateStyle: 'long' })}</time>.
  </>
)

const Instructions = ({
  children,
  html,
  url,
}: {
  children: ReactNode
  html?: string
  url?: string
}): ReactElement => (
  <>
    {url === undefined ? null : (
      <p className={styles.official}>
        <a href={url} rel="noopener noreferrer" target="_blank">
          Official instructions
        </a>{' '}
        ({new URL(url).hostname})
      </p>
    )}
    {html === undefined ? null : (
      <div className={styles.content} dangerouslySetInnerHTML={{ __html: html }} />
    )}
    {children}
  </>
)

const Original = ({ notes, url }: RenderedDocumentation): ReactElement => (
  <Instructions html={notes?.html} url={url}>
    {notes === undefined ? null : (
      <p className={styles.writtenOn}>
        Written on <time dateTime={notes.writtenOn}>{formatDate(notes.writtenOn)}</time>.{' '}
        {url === undefined
          ? 'These steps may have changed since. If they don\u2019t match, ask the people who run this site.'
          : 'The company may have changed these steps since. If they don\u2019t match, follow the official instructions.'}
      </p>
    )}
  </Instructions>
)

export const Documentation = ({
  documentation,
  label,
  path,
  variable,
}: DocumentationProps): ReactElement => {
  const { config } = useConfig()
  const { globalSlug } = useDocumentInfo()
  const { user } = useAuth()
  // The browser does not send the part after `#`. It keeps what one user may see from the next one.
  const endpoint = `${config.serverURL}${config.routes.api}/globals/${globalSlug}/documentation#${user?.collection}-${user?.id}`
  const { hasFailed, response } = useDocumentationStates(endpoint)
  const state = response?.fields[path]
  const canEdit = response?.canEdit === true && state !== undefined
  const [view, setView] = useState<View>('current')
  // The edited text the person agreed to delete, which may be replaced while the question is open.
  const [versionToDelete, setVersionToDelete] = useState<string>()
  const [isBusy, setIsBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const openButtonRef = useRef<HTMLButtonElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()

  // The button that changed the view is gone. The editor takes the focus itself.
  useEffect(() => {
    if (dialogRef.current?.open && view !== 'edit') {
      titleRef.current?.focus()
    }
  }, [view])

  const show = (nextView: View): void => {
    setProblem(undefined)
    setView(nextView)
  }

  const open = (): void => {
    void loadDocumentation(endpoint)
    // Text that was being edited when the pop-up closed is still there.
    if (view !== 'edit') {
      show('current')
    }
    dialogRef.current?.showModal()
    // Otherwise the browser focuses the first link or Close, and scrolls long notes down to it.
    titleRef.current?.focus()
  }

  const close = (): void => dialogRef.current?.close()

  const change = async (action: Exclude<DocumentationAction, 'edit'>): Promise<void> => {
    if (isBusy || state === undefined) {
      return
    }
    setIsBusy(true)
    setProblem(undefined)
    const failure = await changeDocumentation(endpoint, {
      action,
      field: path,
      version: action === 'restore' ? (versionToDelete ?? state.version) : state.version,
    })
    setIsBusy(false)
    if (failure) {
      setView('current')
      setProblem(
        failure.isConflict
          ? `${failure.message} ${failure.isReloaded ? 'This is the new version.' : 'Reload the page to see the new version.'}`
          : failure.message,
      )
    } else {
      show('current')
    }
  }

  const saveEdit = async (text: {
    notes: string
    url: string
    version: string
  }): Promise<string | undefined> => {
    const failure = await changeDocumentation(endpoint, { ...text, action: 'edit', field: path })
    if (failure) {
      return failure.isConflict
        ? `${failure.message} Copy your text, choose Cancel, and edit the new version.`
        : failure.message
    }
    show('current')
    return undefined
  }

  const edit = state?.edit
  const report = state?.report

  const closeButton = (
    <Button buttonStyle="secondary" margin={false} onClick={close} size="medium" type="button">
      Close
    </Button>
  )

  const renderCurrent = (): ReactElement => (
    <>
      {report === undefined ? null : (
        <p className={styles.report}>
          <strong>Marked as out of date</strong>
          <WhoAndWhen {...report} />
          {canEdit ? ' If you know the right steps, edit the instructions.' : null}
        </p>
      )}
      {edit === undefined ? (
        <Original {...documentation} />
      ) : (
        <Instructions html={edit.html} url={edit.url}>
          <p className={styles.writtenOn}>
            Edited on this site
            <WhoAndWhen {...edit} /> The developer of the site wrote only the original.{' '}
            <button className={styles.open} onClick={() => show('original')} type="button">
              Show the original
            </button>
          </p>
        </Instructions>
      )}
      {hasFailed ? (
        <p className={styles.problem} role="alert">
          Could not check whether someone on this site changed these instructions.
        </p>
      ) : null}
      <div className={styles.actions}>
        {closeButton}
        {canEdit ? (
          <>
            <Button
              buttonStyle="secondary"
              margin={false}
              onClick={() => show('edit')}
              size="medium"
              type="button"
            >
              Edit instructions
            </Button>
            <Button
              buttonStyle="secondary"
              margin={false}
              onClick={() => void change(report === undefined ? 'report' : 'withdraw')}
              size="medium"
              type="button"
            >
              {report === undefined ? 'Mark as out of date' : 'Remove the mark'}
            </Button>
          </>
        ) : null}
      </div>
    </>
  )

  const renderOriginal = (): ReactElement => (
    <>
      <p className={view === 'confirmRestore' ? styles.report : styles.about}>
        {view === 'confirmRestore'
          ? 'This deletes the instructions edited on this site and shows the ones below again.'
          : 'These are the original instructions from the developer of the site.'}
      </p>
      <Original {...documentation} />
      <div className={styles.actions}>
        <Button
          buttonStyle="secondary"
          margin={false}
          onClick={() => show('current')}
          size="medium"
          type="button"
        >
          {view === 'confirmRestore' ? 'Keep the edited ones' : 'Back'}
        </Button>
        {canEdit ? (
          <Button
            buttonStyle={view === 'confirmRestore' ? 'primary' : 'secondary'}
            margin={false}
            onClick={() => {
              if (view === 'confirmRestore') {
                void change('restore')
              } else {
                setVersionToDelete(state.version)
                show('confirmRestore')
              }
            }}
            size="medium"
            type="button"
          >
            {view === 'confirmRestore' ? 'Delete the edited ones' : 'Restore the original'}
          </Button>
        ) : null}
      </div>
    </>
  )

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={`How to acquire: ${label}`}
        className={styles.open}
        onClick={open}
        ref={openButtonRef}
        type="button"
      >
        How to acquire
      </button>
      {report === undefined ? null : <span className={styles.mark}>Marked as out of date</span>}
      <dialog
        aria-labelledby={titleId}
        className={styles.dialog}
        closedby={view === 'edit' ? 'closerequest' : 'any'}
        // Safari does not focus a clicked button, so the browser has nothing to return focus to.
        onClose={() => openButtonRef.current?.focus()}
        ref={dialogRef}
      >
        <div className={styles.panel}>
          <h2 className={styles.title} id={titleId} ref={titleRef} tabIndex={-1}>
            {label}
            {variable === undefined ? null : <code className={styles.variable}>{variable}</code>}
          </h2>
          {problem === undefined ? null : (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          {response === undefined && !hasFailed ? (
            <>
              <output className={styles.loading}>Loading</output>
              <div className={styles.actions}>{closeButton}</div>
            </>
          ) : view === 'edit' && state !== undefined ? (
            <DocumentationEditor onCancel={() => show('current')} onSave={saveEdit} state={state} />
          ) : view === 'current' || edit === undefined ? (
            renderCurrent()
          ) : (
            renderOriginal()
          )}
        </div>
      </dialog>
    </>
  )
}
