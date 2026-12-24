'use client'
import { Button } from '@payloadcms/ui'
import type { ReactElement } from 'react'
import { useId, useRef } from 'react'

import type { RenderedDocumentation } from '../documentation.js'

import styles from './Documentation.module.css'

type DocumentationProps = {
  documentation: RenderedDocumentation
  label: string
  variable?: string
}

/** In English, like the rest of the pop-up. UTC, so that no time zone moves it to another day. */
const formatDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })

export const Documentation = ({
  documentation,
  label,
  variable,
}: DocumentationProps): ReactElement => {
  const { notes, url } = documentation
  const dialogRef = useRef<HTMLDialogElement>(null)
  const openButtonRef = useRef<HTMLButtonElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()

  const open = (): void => {
    dialogRef.current?.showModal()
    // Otherwise the browser focuses the first link or Close, and scrolls long notes down to it.
    titleRef.current?.focus()
  }

  const close = (): void => dialogRef.current?.close()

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
      <dialog
        aria-labelledby={titleId}
        className={styles.dialog}
        closedby="any"
        // Safari does not focus a clicked button, so the browser has nothing to return focus to.
        onClose={() => openButtonRef.current?.focus()}
        ref={dialogRef}
      >
        <div className={styles.panel}>
          <h2 className={styles.title} id={titleId} ref={titleRef} tabIndex={-1}>
            {label}
            {variable === undefined ? null : <code className={styles.variable}>{variable}</code>}
          </h2>
          {url === undefined ? null : (
            <p className={styles.official}>
              <a href={url} rel="noopener noreferrer" target="_blank">
                Official instructions
              </a>{' '}
              ({new URL(url).hostname})
            </p>
          )}
          {notes === undefined ? null : (
            <>
              <div className={styles.content} dangerouslySetInnerHTML={{ __html: notes.html }} />
              <p className={styles.writtenOn}>
                Written on <time dateTime={notes.writtenOn}>{formatDate(notes.writtenOn)}</time>.{' '}
                {url === undefined
                  ? 'These steps may have changed since. If they don\u2019t match, ask the people who run this site.'
                  : 'The company may have changed these steps since. If they don\u2019t match, follow the official instructions.'}
              </p>
            </>
          )}
          <Button
            buttonStyle="secondary"
            margin={false}
            onClick={close}
            size="medium"
            type="button"
          >
            Close
          </Button>
        </div>
      </dialog>
    </>
  )
}
