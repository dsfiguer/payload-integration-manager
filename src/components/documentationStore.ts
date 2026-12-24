'use client'
import { useEffect, useSyncExternalStore } from 'react'

import type {
  DocumentationAction,
  DocumentationResponse,
  DocumentationState,
} from '../documentationEdits.js'

/**
 * Kept outside React, because the admin unmounts the fields of a tab when another one opens, and
 * every field on the page shares one request.
 */
type Snapshot = { hasFailed: boolean; response?: DocumentationResponse }

const loading: Snapshot = { hasFailed: false }
const snapshots = new Map<string, Snapshot>()
const requests = new Map<string, Promise<void>>()
const changeCounts = new Map<string, number>()
const listeners = new Set<() => void>()

const setSnapshot = (endpoint: string, snapshot: Snapshot): void => {
  snapshots.set(endpoint, snapshot)
  for (const listener of listeners) {
    listener()
  }
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const requestStates = async (endpoint: string): Promise<void> => {
  const changeCount = changeCounts.get(endpoint)
  try {
    const response = await fetch(endpoint, { credentials: 'include' })
    if (!response.ok) {
      throw new Error(`Status ${response.status}`)
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const states = (await response.json()) as DocumentationResponse
    // A change made while this was loading is newer than what the server read.
    if (changeCounts.get(endpoint) === changeCount) {
      setSnapshot(endpoint, { hasFailed: false, response: states })
    }
  } catch {
    setSnapshot(endpoint, { ...snapshots.get(endpoint), hasFailed: true })
  }
}

export const loadDocumentation = (endpoint: string): Promise<void> => {
  const running = requests.get(endpoint)
  if (running) {
    return running
  }
  const request = requestStates(endpoint).finally(() => requests.delete(endpoint))
  requests.set(endpoint, request)
  return request
}

export const useDocumentationStates = (endpoint: string): Snapshot => {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => snapshots.get(endpoint) ?? loading,
    () => loading,
  )
  useEffect(() => {
    void loadDocumentation(endpoint)
  }, [endpoint])
  return snapshot
}

type Change = {
  action: DocumentationAction
  field: string
  notes?: string
  url?: string
  version: string
}

const readProblem = async (response: Response): Promise<string | undefined> => {
  try {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const body = (await response.json()) as { errors?: { message?: string }[] }
    return body.errors?.[0]?.message
  } catch {
    return undefined
  }
}

/** Resolves to what went wrong, or to `undefined` when the change was saved. */
export const changeDocumentation = async (
  endpoint: string,
  change: Change,
): Promise<{ isConflict: boolean; isReloaded: boolean; message: string } | undefined> => {
  const fallback = 'This was not saved. Check your connection and try again.'
  try {
    const response = await fetch(endpoint, {
      body: JSON.stringify(change),
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })
    if (!response.ok) {
      const isConflict = response.status === 409
      if (isConflict) {
        // A request that is already running may have read the text before it changed.
        await requests.get(endpoint)
        await loadDocumentation(endpoint)
      }
      return {
        isConflict,
        isReloaded: isConflict && snapshots.get(endpoint)?.hasFailed === false,
        message: (await readProblem(response)) ?? fallback,
      }
    }
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const state = (await response.json()) as DocumentationState
    changeCounts.set(endpoint, (changeCounts.get(endpoint) ?? 0) + 1)
    const current = snapshots.get(endpoint)?.response
    setSnapshot(endpoint, {
      hasFailed: false,
      response: {
        canEdit: current?.canEdit ?? true,
        fields: { ...current?.fields, [change.field]: state },
      },
    })
    return undefined
  } catch {
    return { isConflict: false, isReloaded: false, message: fallback }
  }
}
