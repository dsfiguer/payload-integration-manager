import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

const FORMAT_VERSION = 'v1'
const KEY_CONTEXT = `payload-integration-manager:${FORMAT_VERSION}:`
const INITIALIZATION_VECTOR_BYTES = 12

type DerivedKey = { id: string; key: Buffer }

const derivedKeys = new Map<string, DerivedKey>()

const deriveKey = (payloadSecret: string): DerivedKey => {
  const cached = derivedKeys.get(payloadSecret)
  if (cached) {
    return cached
  }
  const key = createHash('sha256').update(`${KEY_CONTEXT}${payloadSecret}`).digest()
  const id = createHash('sha256').update(key).digest('hex').slice(0, 8)
  const derived = { id, key }
  derivedKeys.set(payloadSecret, derived)
  return derived
}

export const encryptSecret = (plaintext: string, payloadSecret: string): string => {
  const { id, key } = deriveKey(payloadSecret)
  const initializationVector = randomBytes(INITIALIZATION_VECTOR_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, initializationVector)
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return [
    FORMAT_VERSION,
    id,
    initializationVector.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    data.toString('base64url'),
  ].join(':')
}

/** Returns `null` when the value is not in the v1 format, was made with another key, or was altered. */
export const decryptSecret = (stored: string, payloadSecret: string): string | null => {
  const parts = stored.split(':')
  const [version, keyId, initializationVector, tag, data] = parts
  const { id, key } = deriveKey(payloadSecret)
  if (
    parts.length !== 5 ||
    version !== FORMAT_VERSION ||
    keyId !== id ||
    initializationVector === undefined ||
    tag === undefined ||
    data === undefined
  ) {
    return null
  }
  try {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(initializationVector, 'base64url'),
    )
    decipher.setAuthTag(Buffer.from(tag, 'base64url'))
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    return null
  }
}
