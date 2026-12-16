import { describe, expect, it } from 'vitest'

import { decryptSecret, encryptSecret } from '../src/crypto.js'

const payloadSecret = 'unit-test-secret'
const location = 'integrations.stripe.secretKey'

describe('crypto', () => {
  it('a ciphertext copied to another key fails with the "stored value was changed or moved" error', () => {
    const stored = encryptSecret('sk_value', payloadSecret, location)
    expect(decryptSecret(stored, payloadSecret, location)).toEqual({
      ok: true,
      plaintext: 'sk_value',
    })
    expect(decryptSecret(stored, payloadSecret, 'integrations.stripe.webhookSecret')).toEqual({
      ok: false,
      reason: 'integrity',
    })
  })

  it('a tampered or shortened auth tag fails to decrypt', () => {
    const stored = encryptSecret('sk_value', payloadSecret, location)
    const [version = '', keyId = '', iv = '', tag = '', data = ''] = stored.split(':')
    const tagBytes = Buffer.from(tag, 'base64url')

    const flipped = Buffer.from(tagBytes)
    flipped[0] = (flipped[0] ?? 0) ^ 0xff
    const tampered = [version, keyId, iv, flipped.toString('base64url'), data].join(':')
    const shortened = [version, keyId, iv, tagBytes.subarray(0, 8).toString('base64url'), data].join(':')

    expect(decryptSecret(tampered, payloadSecret, location)).toEqual({ ok: false, reason: 'integrity' })
    expect(decryptSecret(shortened, payloadSecret, location)).toEqual({ ok: false, reason: 'integrity' })
  })
})
