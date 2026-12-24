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
import type { TextFieldClientProps } from 'payload'
import type { ComponentType, KeyboardEvent, ReactElement } from 'react'
import { useEffect, useRef, useState } from 'react'

import { SECRET_MASK } from '../constants.js'
import type { RenderedDocumentation } from '../documentation.js'
import { Documentation } from './Documentation.js'

import styles from './SecretField.module.css'

export type SecretFieldProps = TextFieldClientProps & {
  documentation?: RenderedDocumentation
  variable?: string
}

export const SecretField: ComponentType<SecretFieldProps> = ({
  documentation,
  field,
  path,
  readOnly,
  variable,
}): ReactElement => {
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
  const variableId = variable === undefined ? undefined : `${inputId}-variable`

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

  const statusText = isRemovalPending ? 'Will be removed on save' : wasSet ? 'Saved' : 'Not set'

  return (
    <div className={`field-type ${styles.wrapper}`}>
      <div className={styles.heading}>
        <FieldLabel htmlFor={inputId} label={field.label} path={path} required={field.required} />
        {variable === undefined ? null : (
          <code className={styles.variable} id={variableId}>
            {variable}
          </code>
        )}
      </div>
      <div className={styles.row}>
        {isEditing ? (
          <input
            aria-describedby={variableId}
            autoComplete="new-password"
            className={styles.box}
            id={inputId}
            onChange={(event) => changeDraft(event.target.value)}
            onKeyDown={saveOnEnter}
            placeholder={wasSet ? 'Enter a new value to replace the saved one' : 'Enter a value'}
            ref={inputRef}
            type="password"
            value={draft}
          />
        ) : (
          <output
            aria-describedby={variableId}
            aria-live="polite"
            className={`${styles.box} ${styles.display} ${isRemovalPending ? styles.pending : ''}`}
            id={inputId}
          >
            {wasSet && !isRemovalPending ? (
              <span aria-hidden="true" className={styles.dots}>
                ••••••••••••
              </span>
            ) : null}
            <span className={styles.status}>{statusText}</span>
          </output>
        )}
        {readOnly ? null : isEditing ? (
          <>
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
          </>
        ) : isRemovalPending ? (
          <Button buttonStyle="secondary" onClick={restoreInitial} size="medium" type="button">
            Undo
          </Button>
        ) : (
          <Button buttonStyle="secondary" onClick={startEditing} size="medium" type="button">
            Edit
          </Button>
        )}
      </div>
      <div className={styles.links}>
        {documentation === undefined ? null : (
          <Documentation
            documentation={documentation}
            label={typeof field.label === 'string' ? field.label : field.name}
            path={path}
            variable={variable}
          />
        )}
        {isEditing && wasSet ? (
          <button className={styles.remove} onClick={removeValue} type="button">
            Remove saved value
          </button>
        ) : null}
      </div>
      <FieldDescription description={field.admin?.description} path={path} />
    </div>
  )
}
