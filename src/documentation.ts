import { Marked, type RendererObject } from 'marked'

import type { FieldDocumentation } from './types.js'

const linkProtocols = ['http:', 'https:', 'mailto:']

export const escapeHtml = (text: string): string =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')

/** `marked` hands over addresses and titles as written, with `&amp;` not decoded. */
const escapeAttribute = (text: string): string => escapeHtml(text.replaceAll('&amp;', '&'))

const isWebLink = (href: string): boolean =>
  URL.canParse(href, 'https://site.invalid') &&
  linkProtocols.includes(new URL(href, 'https://site.invalid').protocol)

const webLink = (href: string, title: null | string | undefined, html: string): string => {
  const titleAttribute = title ? ` title="${escapeAttribute(title)}"` : ''
  return `<a href="${escapeAttribute(href)}"${titleAttribute} rel="noopener noreferrer" target="_blank">${html}</a>`
}

const renderer: RendererObject = {
  // The pop-up's title is an h2.
  heading({ depth, tokens }) {
    const level = Math.min(depth + 2, 6)
    return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`
  },
  html: ({ text }) => escapeHtml(text),
  link({ href, title, tokens }) {
    const text = this.parser.parseInline(tokens)
    return isWebLink(href) ? webLink(href, title, text) : text
  },
  // After an inline <kbd>, <pre> or <code>, `marked` takes the rest of the text for finished HTML.
  text: (token) => ('escaped' in token && token.escaped ? escapeHtml(token.text) : false),
}

const developerMarkdown = new Marked({ renderer })

const siteMarkdown = new Marked({
  // People who do not know Markdown expect to keep every line break.
  breaks: true,
  renderer: {
    ...renderer,
    // An image would tell its host who opens the pop-up, and when.
    image: ({ href, text, title }) => {
      const label = escapeHtml(text === '' ? href : text)
      return isWebLink(href) ? webLink(href, title, label) : label
    },
  },
})

/**
 * Removes the indentation a template literal has from the code around it, because Markdown reads
 * four spaces as a code block. Text that starts right after the backtick is left alone: its other
 * lines may be indented on purpose, as in a nested list.
 */
const removeIndentation = (text: string): string => {
  const lines = text.split('\n')
  if (lines[0]?.trim() !== '') {
    return text
  }
  const indentations = lines
    .filter((line) => line.trim() !== '')
    .map((line) => line.length - line.trimStart().length)
  const shared = Math.min(...indentations)
  return lines.map((line) => line.slice(shared)).join('\n')
}

export const renderNotes = (notes: string): string =>
  developerMarkdown.parse(removeIndentation(notes), { async: false })

/** Renders text written on the site. Throws when the Markdown is nested too deeply. */
export const renderSiteNotes = (notes: string): string =>
  siteMarkdown.parse(notes, { async: false })

/** The developer's text as the editor in the pop-up shows it. */
export const documentationSource = ({
  notes = '',
  url = '',
}: FieldDocumentation): { notes: string; url: string } => ({
  notes: removeIndentation(notes).trim(),
  url,
})

/** What the pop-up needs. The Markdown is rendered here, so that `marked` stays on the server. */
export type RenderedDocumentation = {
  notes?: { html: string; writtenOn: string }
  url?: string
}

export const renderDocumentation = ({
  notes,
  url,
  writtenOn,
}: FieldDocumentation): RenderedDocumentation => ({
  ...(notes === undefined ? {} : { notes: { html: renderNotes(notes), writtenOn } }),
  ...(url === undefined ? {} : { url }),
})
