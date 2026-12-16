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

  const setInitialValueIfChanged = (): void => {
    const initial = wasSet ? SECRET_MASK : null
    if ((value ?? null) !== initial) {
      setValue(initial)
    }
  }

  const restoreInitial = (): void => {
    setIsReplacing(false)
    setDraft('')
    setInitialValueIfChanged()
  }

  const startReplacing = (): void => {
    setDraft('')
    setIsReplacing(true)
  }

  const changeDraft = (nextDraft: string): void => {
    setDraft(nextDraft)
    if (nextDraft === '') {
      setInitialValueIfChanged()
    } else {
      setValue(nextDraft)
    }
  }

  const statusText = isClearPending ? 'Will be cleared on save' : wasSet ? 'Set' : 'Not set'

  return (
    <div className={styles.wrapper}>
      <FieldLabel htmlFor={inputId} label={field.label} path={path} required={field.required} />
      {isReplacing ? (
        <div className={styles.row}>
          <input
            autoComplete="new-password"
            className={styles.input}
            id={inputId}
            onChange={(event) => changeDraft(event.target.value)}
            placeholder="Paste the new value"
            ref={inputRef}
            type="password"
            value={draft}
          />
          <Button buttonStyle="secondary" onClick={restoreInitial} size="medium" type="button">
            Cancel
          </Button>
        </div>
      ) : (
        <div className={styles.row}>
          <output
            aria-live="polite"
            className={`${styles.status} ${isClearPending ? styles.statusPending : wasSet ? styles.statusSet : ''}`}
            id={inputId}
          >
            {wasSet && !isClearPending ? <span aria-hidden="true">✓</span> : null}
            {statusText}
          </output>
          {readOnly ? null : (
            <span className={styles.actions}>
              {isClearPending ? (
                <Button
                  buttonStyle="secondary"
                  onClick={restoreInitial}
                  size="medium"
                  type="button"
                >
                  Undo
                </Button>
              ) : wasSet ? (
                <>
                  <Button
                    buttonStyle="secondary"
                    onClick={startReplacing}
                    size="medium"
                    type="button"
                  >
                    Replace
                  </Button>
                  <Button
                    buttonStyle="secondary"
                    onClick={() => setValue(null)}
                    size="medium"
                    type="button"
                  >
                    Clear
                  </Button>
                </>
              ) : (
                <Button
                  buttonStyle="secondary"
                  onClick={startReplacing}
                  size="medium"
                  type="button"
                >
                  Set value
                </Button>
              )}
            </span>
          )}
        </div>
      )}
      <FieldDescription description={field.admin?.description} path={path} />
    </div>
  )
}
