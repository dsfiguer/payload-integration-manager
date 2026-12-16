'use client'
import {
  Button,
  FieldDescription,
  FieldLabel,
  useDocumentInfo,
  useField,
  useForm,
  useFormProcessing,
} from '@payloadcms/ui'
import type { TextFieldClientComponent } from 'payload'
import type { KeyboardEvent, ReactElement } from 'react'
import { useEffect, useRef, useState } from 'react'

import { SECRET_MASK } from '../constants.js'

import styles from './SecretField.module.css'

export const SecretField: TextFieldClientComponent = ({ field, path, readOnly }): ReactElement => {
  const { initialValue, setValue, value } = useField<null | string>({ path })
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const { savedDocumentData } = useDocumentInfo()
  const { submit } = useForm()
  const isSaving = useFormProcessing()
  const [lastInitialValue, setLastInitialValue] = useState(initialValue)
  const [lastSavedDocumentData, setLastSavedDocumentData] = useState(savedDocumentData)
  const inputRef = useRef<HTMLInputElement>(null)

  const wasSet = initialValue === SECRET_MASK
  const isRemovalPending = !isEditing && wasSet && value === null
  const inputId = `field-${path.replace(/\./g, '__')}`

  // Payload replaces savedDocumentData with the saved document after every save, even when this
  // field's value did not change.
  if (initialValue !== lastInitialValue || savedDocumentData !== lastSavedDocumentData) {
    setLastInitialValue(initialValue)
    setLastSavedDocumentData(savedDocumentData)
    setIsEditing(false)
    setDraft('')
  }

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus()
    }
  }, [isEditing])

  const resetValueToInitial = (): void => {
    const initial = wasSet ? SECRET_MASK : null
    if ((value ?? null) !== initial) {
      setValue(initial)
    }
  }

  const restoreInitial = (): void => {
    setIsEditing(false)
    setDraft('')
    resetValueToInitial()
  }

  const startEditing = (): void => {
    setDraft('')
    setIsEditing(true)
  }

  const changeDraft = (nextDraft: string): void => {
    setDraft(nextDraft)
    if (nextDraft === '') {
      resetValueToInitial()
    } else {
      setValue(nextDraft)
    }
  }

  const saveDraft = (): void => {
    if (draft !== '' && !isSaving) {
      void submit()
    }
  }

  const saveOnEnter = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      event.preventDefault()
      saveDraft()
    }
  }

  const removeValue = (): void => {
    setIsEditing(false)
    setDraft('')
    setValue(null)
  }

  const statusText = isRemovalPending ? 'Will be removed on save' : wasSet ? 'Set' : 'Not set'

  return (
    <div className={styles.wrapper}>
      <FieldLabel htmlFor={inputId} label={field.label} path={path} required={field.required} />
      <div className={styles.row}>
        <output
          aria-live="polite"
          className={`${styles.status} ${isRemovalPending ? styles.statusPending : wasSet ? styles.statusSet : ''}`}
          id={isEditing ? undefined : inputId}
        >
          {wasSet && !isRemovalPending ? <span aria-hidden="true">✓</span> : null}
          {statusText}
        </output>
        {readOnly || isEditing ? null : isRemovalPending ? (
          <Button buttonStyle="secondary" onClick={restoreInitial} size="medium" type="button">
            Undo
          </Button>
        ) : (
          <Button buttonStyle="secondary" onClick={startEditing} size="medium" type="button">
            Edit
          </Button>
        )}
      </div>
      {isEditing ? (
        <div className={`${styles.row} ${styles.editor}`}>
          <input
            autoComplete="new-password"
            className={styles.input}
            id={inputId}
            onChange={(event) => changeDraft(event.target.value)}
            onKeyDown={saveOnEnter}
            placeholder="Enter a new value"
            ref={inputRef}
            type="password"
            value={draft}
          />
          <Button
            buttonStyle="primary"
            disabled={draft === '' || isSaving}
            onClick={saveDraft}
            size="medium"
            type="button"
          >
            Save
          </Button>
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
