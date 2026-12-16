import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'

const FORMAT_VERSION = 'v1'
const KEY_INFO = `payload-integration-manager:${FORMAT_VERSION}`
const INITIALIZATION_VECTOR_BYTES = 12
const AUTH_TAG_BYTES = 16

type DerivedKey = { id: string; key: Buffer }

const derivedKeys = new Map<string, DerivedKey>()

const deriveKey = (payloadSecret: string): DerivedKey => {
  const cached = derivedKeys.get(payloadSecret)
  if (cached) {
    return cached
  }
  const key = Buffer.from(hkdfSync('sha256', payloadSecret, '', KEY_INFO, 32))
  const id = createHash('sha256').update(key).digest('hex').slice(0, 8)
  const derived = { id, key }
  derivedKeys.set(payloadSecret, derived)
  return derived
}

export const secretLocation = (globalSlug: string, integration: string, field: string): string =>
  `${globalSlug}.${integration}.${field}`

export type DecryptResult =
  | { ok: false; reason: 'integrity' | 'key' }
  | { ok: true; plaintext: string }

/** `location` is `<globalSlug>.<integration>.<field>`; it is authenticated, so a value cannot be moved to another field. */
export const encryptSecret = (
  plaintext: string,
  payloadSecret: string,
  location: string,
): string => {
  const { id, key } = deriveKey(payloadSecret)
  const initializationVector = randomBytes(INITIALIZATION_VECTOR_BYTES)
  const cipher = createCipheriv('aes-256-gcm', key, initializationVector, {
    authTagLength: AUTH_TAG_BYTES,
  })
  cipher.setAAD(Buffer.from(location))
  const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  return [
    FORMAT_VERSION,
    id,
    initializationVector.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    data.toString('base64url'),
  ].join(':')
}

/** `reason` is `key` when the value was made with another `PAYLOAD_SECRET` or is not in the v1 format, and `integrity` when the key matches but the value or its location was changed. */
export const decryptSecret = (
  stored: string,
  payloadSecret: string,
  location: string,
): DecryptResult => {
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
    return { ok: false, reason: 'key' }
  }
  try {
    const ivBytes = Buffer.from(initializationVector, 'base64url')
    const tagBytes = Buffer.from(tag, 'base64url')
    if (ivBytes.length !== INITIALIZATION_VECTOR_BYTES || tagBytes.length !== AUTH_TAG_BYTES) {
      return { ok: false, reason: 'integrity' }
    }
    const decipher = createDecipheriv('aes-256-gcm', key, ivBytes, {
      authTagLength: AUTH_TAG_BYTES,
    })
    decipher.setAAD(Buffer.from(location))
    decipher.setAuthTag(tagBytes)
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8')
    return { ok: true, plaintext }
  } catch {
    return { ok: false, reason: 'integrity' }
  }
}
