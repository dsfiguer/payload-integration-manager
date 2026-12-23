import { defaultTreeAdapter, parseFragment, serialize, type DefaultTreeAdapterTypes } from 'parse5'

export type HeadElement = {
  props: Record<string, unknown>
  tag: string
}

const HEAD_TAGS = ['script', 'style', 'link', 'meta', 'noscript']

const reactAttributeNames = new Map(
  Object.entries({
    accesskey: 'accessKey',
    autocapitalize: 'autoCapitalize',
    autocomplete: 'autoComplete',
    autofocus: 'autoFocus',
    charset: 'charSet',
    class: 'className',
    contenteditable: 'contentEditable',
    crossorigin: 'crossOrigin',
    enterkeyhint: 'enterKeyHint',
    fetchpriority: 'fetchPriority',
    for: 'htmlFor',
    hreflang: 'hrefLang',
    'http-equiv': 'httpEquiv',
    imagesizes: 'imageSizes',
    imagesrcset: 'imageSrcSet',
    inputmode: 'inputMode',
    itemid: 'itemID',
    itemprop: 'itemProp',
    itemref: 'itemRef',
    itemscope: 'itemScope',
    itemtype: 'itemType',
    nomodule: 'noModule',
    referrerpolicy: 'referrerPolicy',
    spellcheck: 'spellCheck',
    tabindex: 'tabIndex',
  }),
)

const booleanAttributes = new Set([
  'async',
  'autofocus',
  'defer',
  'disabled',
  'hidden',
  'inert',
  'itemscope',
  'nomodule',
])

// React throws on a `style` string, on `children` of a void element and on `ref` in a server
// component, which would take down every page of the site.
const unusableAttributes = new Set(['children', 'key', 'precedence', 'ref', 'style'])

const isEventHandler = (attributeName: string): boolean => attributeName.startsWith('on')

const hasVisibleText = (value: string): boolean => /[^\t\n\f\r ]/.test(value)

/** Why this code cannot go in `<head>`, or `undefined` when it can. */
export const findHeadProblem = (code: string): string | undefined => {
  const useInstead = 'Use only script, style, link, meta and noscript, or choose a body placement.'
  for (const node of parseFragment(code).childNodes) {
    if (defaultTreeAdapter.isTextNode(node) && hasVisibleText(node.value)) {
      return `Head code cannot contain text outside a tag. ${useInstead}`
    }
    if (!defaultTreeAdapter.isElementNode(node)) {
      continue
    }
    if (!HEAD_TAGS.includes(node.tagName)) {
      return `Head code cannot contain <${node.tagName}>. ${useInstead}`
    }
    const handler = node.attrs.find(({ name }) => isEventHandler(name))
    if (handler) {
      return `Head code cannot use the ${handler.name} attribute. Choose a body placement.`
    }
  }
  return undefined
}

const toHeadElement = (node: DefaultTreeAdapterTypes.Element): HeadElement => {
  const props: Record<string, unknown> = Object.fromEntries(
    node.attrs
      .filter(({ name }) => !isEventHandler(name) && !unusableAttributes.has(name))
      .map(({ name, value }) => [
        reactAttributeNames.get(name) ?? name,
        booleanAttributes.has(name) ? true : value,
      ]),
  )
  const text = node.childNodes
    .filter((child) => defaultTreeAdapter.isTextNode(child))
    .map((child) => child.value)
    .join('')
  if (text !== '') {
    props.dangerouslySetInnerHTML = { __html: text }
  }
  // React moves `async` scripts and every `meta` to the front unless they carry `itemprop`. Order
  // matters for scripts, and for `http-equiv`, whose security policy applies to what follows it.
  if (node.tagName === 'script' || 'httpEquiv' in props) {
    props.itemProp ??= ''
  }
  props.suppressHydrationWarning = true
  return { props, tag: node.tagName }
}

export const headElements = (code: string): HeadElement[] =>
  parseFragment(code)
    .childNodes.filter((node) => defaultTreeAdapter.isElementNode(node))
    .filter((node) => HEAD_TAGS.includes(node.tagName))
    .map(toHeadElement)

/** The code written back with its open tags and comments closed. */
export const balanceHtml = (code: string): string => serialize(parseFragment(code))

/**
 * Whether the page after the code is safe. A few inputs stay open even when written back, such as
 * `<plaintext>` or a script that holds `<!--<script>`, and would swallow the rest of the page.
 */
export const canBeClosed = (code: string): boolean => {
  const marker = 'custom-code-end'
  const last = parseFragment(`${balanceHtml(code)}<${marker}></${marker}>`).childNodes.at(-1)
  return last !== undefined && defaultTreeAdapter.isElementNode(last) && last.tagName === marker
}
