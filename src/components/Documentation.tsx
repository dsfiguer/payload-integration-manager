'use client'
import { Button } from '@payloadcms/ui'
import type { ReactElement } from 'react'
import { useId, useRef } from 'react'

import styles from './Documentation.module.css'

type DocumentationProps = {
  /** Rendered on the server from the Markdown in the config. */
  html: string
  label: string
  variable?: string
}

export const Documentation = ({ html, label, variable }: DocumentationProps): ReactElement => {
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
        aria-label={`How to get this: ${label}`}
        className={styles.open}
        onClick={open}
        ref={openButtonRef}
        type="button"
      >
        How to get this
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
          <div className={styles.content} dangerouslySetInnerHTML={{ __html: html }} />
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
