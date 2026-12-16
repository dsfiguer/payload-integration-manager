'use client'
import { Button, FieldDescription, FieldLabel, useField } from '@payloadcms/ui'
import type { TextFieldClientComponent } from 'payload'
import type { ReactElement } from 'react'
import { useEffect, useRef, useState } from 'react'

import { SECRET_MASK } from '../constants.js'

import styles from './SecretField.module.css'

export const SecretField: TextFieldClientComponent = ({ field, path, readOnly }): ReactElement => {
  const { initialValue, setValue, value } = useField<null | string>({ path })
  const [isReplacing, setIsReplacing] = useState(false)
  const [draft, setDraft] = useState('')
  const [lastInitialValue, setLastInitialValue] = useState(initialValue)
  const inputRef = useRef<HTMLInputElement>(null)

  const wasSet = initialValue === SECRET_MASK
  const isClearPending = !isReplacing && wasSet && value === null
  const inputId = `field-${path.replace(/\./g, '__')}`

  if (initialValue !== lastInitialValue) {
    setLastInitialValue(initialValue)
    setIsReplacing(false)
    setDraft('')
  } else if (isReplacing && draft !== '' && value === SECRET_MASK) {
    // A save resets the form value to the mask while the typed draft is still open.
    setIsReplacing(false)
    setDraft('')
  }

  useEffect(() => {
    if (isReplacing) {
      inputRef.current?.focus()
    }
  }, [isReplacing])

  const resetValueToInitial = (): void => {
    const initial = wasSet ? SECRET_MASK : null
    if ((value ?? null) !== initial) {
      setValue(initial)
    }
  }

  const restoreInitial = (): void => {
    setIsReplacing(false)
    setDraft('')
    resetValueToInitial()
  }

  const startReplacing = (): void => {
    setDraft('')
    setIsReplacing(true)
  }

  const changeDraft = (nextDraft: string): void => {
    setDraft(nextDraft)
    if (nextDraft === '') {
      resetValueToInitial()
    } else {
      setValue(nextDraft)
    }
  }

  const removeValue = (): void => {
    setIsReplacing(false)
    setDraft('')
    setValue(null)
  }

  const statusText = isClearPending ? 'Will be removed on save' : wasSet ? 'Set' : 'Not set'

  return (
    <div className={styles.wrapper}>
      <FieldLabel htmlFor={inputId} label={field.label} path={path} required={field.required} />
      <div className={styles.row}>
        <output
          aria-live="polite"
          className={`${styles.status} ${isClearPending ? styles.statusPending : wasSet ? styles.statusSet : ''}`}
          id={isReplacing ? undefined : inputId}
        >
          {wasSet && !isClearPending ? <span aria-hidden="true">✓</span> : null}
          {statusText}
        </output>
        {readOnly || isReplacing ? null : isClearPending ? (
          <Button buttonStyle="secondary" onClick={restoreInitial} size="medium" type="button">
            Undo
          </Button>
        ) : (
          <Button buttonStyle="secondary" onClick={startReplacing} size="medium" type="button">
            Edit
          </Button>
        )}
      </div>
      {isReplacing ? (
        <div className={`${styles.row} ${styles.editor}`}>
          <input
            autoComplete="new-password"
            className={styles.input}
            id={inputId}
            onChange={(event) => changeDraft(event.target.value)}
            placeholder="Enter a new value"
            ref={inputRef}
            type="password"
            value={draft}
          />
          <Button buttonStyle="secondary" onClick={restoreInitial} size="medium" type="button">
            Cancel
          </Button>
          {wasSet ? (
            <Button buttonStyle="secondary" onClick={removeValue} size="medium" type="button">
              Remove value
            </Button>
          ) : null}
        </div>
      ) : null}
      <FieldDescription description={field.admin?.description} path={path} />
    </div>
  )
}
