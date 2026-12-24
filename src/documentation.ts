import { Marked } from 'marked'

import type { FieldDocumentation } from './types.js'

const linkProtocols = ['http:', 'https:', 'mailto:']

const escapeHtml = (text: string): string =>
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

const markdown = new Marked({
  renderer: {
    // The pop-up's title is an h2.
    heading({ depth, tokens }) {
      const level = Math.min(depth + 2, 6)
      return `<h${level}>${this.parser.parseInline(tokens)}</h${level}>\n`
    },
    html: ({ text }) => escapeHtml(text),
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens)
      if (!isWebLink(href)) {
        return text
      }
      const titleAttribute = title ? ` title="${escapeAttribute(title)}"` : ''
      return `<a href="${escapeAttribute(href)}"${titleAttribute} rel="noopener noreferrer" target="_blank">${text}</a>`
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
  markdown.parse(removeIndentation(notes), { async: false })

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
