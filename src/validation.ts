import type { Access } from 'payload'

import { PACKAGE_NAME } from './constants.js'

export const slugPattern: RegExp = /^[a-z][a-z0-9-]*$/

export const optionError = (option: string, problem: string, fix: string): Error =>
  new Error(`[${PACKAGE_NAME}] ${option}: ${problem}.${fix === '' ? '' : ` ${fix}`}`)

const editDistance = (from: string, to: string): number => {
  let previous = Array.from({ length: to.length + 1 }, (_, index) => index)
  for (let row = 1; row <= from.length; row++) {
    const current = [row]
    for (let column = 1; column <= to.length; column++) {
      const substitution = (previous[column - 1] ?? 0) + (from[row - 1] === to[column - 1] ? 0 : 1)
      current.push(
        Math.min((previous[column] ?? 0) + 1, (current[column - 1] ?? 0) + 1, substitution),
      )
    }
    previous = current
  }
  return previous[to.length] ?? 0
}

export const rejectUnknownKeys = (
  path: string,
  input: object,
  validNames: readonly string[],
): void => {
  for (const name of Object.keys(input)) {
    if (!validNames.includes(name)) {
      const closest = validNames.find((validName) => editDistance(name, validName) <= 2)
      const valid = `Valid ${path === '' ? 'options' : 'keys'}: ${validNames.join(', ')}.`
      throw optionError(
        path === '' ? name : `${path}.${name}`,
        path === '' ? 'unknown option' : 'unknown key',
        closest ? `Did you mean "${closest}"? ${valid}` : valid,
      )
    }
  }
}

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const isWebAddress = (value: unknown): value is string =>
  // `URL` accepts `https:docs.stripe.com`, which a browser reads as a page of the site itself.
  typeof value === 'string' && /^https?:\/\//i.test(value) && URL.canParse(value)

export const kindOf = (value: unknown): string => {
  if (value === null) {
    return 'null'
  }
  if (Array.isArray(value)) {
    return 'array'
  }
  return typeof value
}

const requireAdminUser: Access = ({ req }) =>
  req.user !== null &&
  req.user !== undefined &&
  req.user.collection === req.payload.config.admin.user

/** Every name left out is open to a logged-in user from the admin user collection. */
export const resolveAccess = <Name extends string>(
  path: string,
  access: unknown,
  names: readonly Name[],
  shapeFix: string,
): Record<Name, Access> => {
  if (access !== undefined && !isPlainObject(access)) {
    throw optionError(path, `expected an object, received ${kindOf(access)}`, shapeFix)
  }
  if (access !== undefined) {
    rejectUnknownKeys(path, access, names)
  }
  // The loop fills every name, which the type of `Object.fromEntries` cannot say.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return Object.fromEntries(
    names.map((name): [Name, Access] => {
      const candidate = access?.[name]
      if (candidate === undefined) {
        return [name, requireAdminUser]
      }
      if (typeof candidate !== 'function') {
        throw optionError(
          `${path}.${name}`,
          `expected a function, received ${kindOf(candidate)}`,
          'Pass a Payload access function.',
        )
      }
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion
      return [name, candidate as Access]
    }),
  ) as Record<Name, Access>
}
