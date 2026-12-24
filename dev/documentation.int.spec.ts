import { describe, expect, it } from 'vitest'

import { renderDocumentation } from '../src/documentation.js'

describe('documentation', () => {
  it('renders notes from an indented template literal as steps and nested lists', () => {
    const html = renderDocumentation(`
        ## Live key

        1. Open the dashboard.
           - Choose **API keys**.
        2. Copy the key.
      `)

    expect(html).toBe(
      '<h4>Live key</h4>\n' +
        '<ol>\n<li>Open the dashboard.<ul>\n<li>Choose <strong>API keys</strong>.</li>\n</ul>\n</li>\n' +
        '<li>Copy the key.</li>\n</ol>\n',
    )
    expect(renderDocumentation('- Dashboard\n  - API keys')).toBe(
      '<ul>\n<li>Dashboard<ul>\n<li>API keys</li>\n</ul>\n</li>\n</ul>\n',
    )
  })

  it('shows raw HTML as text, turns unsafe links into text and opens web links in a new tab', () => {
    expect(renderDocumentation('Use <img src=x onerror=alert(1)> here')).toBe(
      '<p>Use &lt;img src=x onerror=alert(1)&gt; here</p>\n',
    )
    expect(renderDocumentation('[one](javascript:alert(1)) [two](data:text/html,x)')).toBe(
      '<p>one two</p>\n',
    )
    expect(renderDocumentation('[Keys](https://example.test/keys?a=1&amp;b=2)')).toBe(
      '<p><a href="https://example.test/keys?a=1&amp;b=2" rel="noopener noreferrer" target="_blank">Keys</a></p>\n',
    )
  })
})
