'use client'
import { Button } from '@payloadcms/ui'
import type { KeyboardEvent, ReactElement } from 'react'
import { useEffect, useId, useRef, useState } from 'react'

import type { DocumentationState } from '../documentationEdits.js'

import styles from './Documentation.module.css'

type DocumentationEditorProps = {
  /** Resolves to what went wrong, or to `undefined` when the text was saved. */
  onSave: (text: { notes: string; url: string; version: string }) => Promise<string | undefined>
  onCancel: () => void
  state: DocumentationState
}

export const DocumentationEditor = ({
  onCancel,
  onSave,
  state,
}: DocumentationEditorProps): ReactElement => {
  // The text the edit started from, so that saving over someone else's newer text is refused.
  const [{ source, version }] = useState(state)
  const [notes, setNotes] = useState(source.notes)
  const [url, setUrl] = useState(source.url)
  const [isSaving, setIsSaving] = useState(false)
  const [problem, setProblem] = useState<string>()
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const isUnchanged = notes.trim() === source.notes && url.trim() === source.url

  useEffect(() => {
    notesRef.current?.focus()
  }, [])

  const save = async (): Promise<void> => {
    if (isUnchanged || isSaving) {
      return
    }
    setIsSaving(true)
    setProblem(undefined)
    const nextProblem = await onSave({ notes, url, version })
    setIsSaving(false)
    setProblem(nextProblem)
  }

  const saveOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      // Otherwise Enter saves the settings page, whose form is around this pop-up.
      event.preventDefault()
      void save()
    }
  }

  return (
    <div className={styles.editor}>
      <label htmlFor={`${id}-notes`}>Steps</label>
      <textarea
        aria-describedby={`${id}-hint`}
        className={styles.input}
        id={`${id}-notes`}
        onChange={(event) => setNotes(event.target.value)}
        ref={notesRef}
        rows={9}
        value={notes}
      />
      <p className={styles.hint} id={`${id}-hint`}>
        Start each step on its own line with a number, such as <code>1. Open the dashboard.</code>{' '}
        Everyone who can open this page can read this, so do not paste a key here.
      </p>
      <label htmlFor={`${id}-url`}>Link to the official instructions</label>
      <input
        className={styles.input}
        id={`${id}-url`}
        onChange={(event) => setUrl(event.target.value)}
        onKeyDown={saveOnEnter}
        placeholder="https://"
        type="url"
        value={url}
      />
      {problem === undefined ? null : (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.actions}>
        <Button
          buttonStyle="primary"
          disabled={isUnchanged || isSaving}
          margin={false}
          onClick={() => void save()}
          size="medium"
          type="button"
        >
          Save instructions
        </Button>
        <Button
          buttonStyle="secondary"
          disabled={isSaving}
          margin={false}
          onClick={onCancel}
          size="medium"
          type="button"
        >
          Cancel
        </Button>
      </div>
    </div>
  )
}
