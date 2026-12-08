// Failure visibility: a session that has stopped working must LOOK stopped.
//
// Per-chunk transport errors previously went only to console.warn, and the
// glasses `err:` line is gated behind the diagnostic overlay, which is off by
// default. So the likeliest real failure — a Deepgram quota running out mid
// conversation — was indistinguishable from nobody talking: every chunk 429s,
// the last suggestion stays on screen, and the wearer assumes it is quiet.
//
// These cover alertLabel, which turns a failure into a glasses-sized label.
// The banner's render path is exercised in the JSDOM bridge tests.

import { describe, expect, it } from 'vitest'
import { getTextWidth } from '@evenrealities/pretext'
import { alertLabel, explainProviderHttp } from '../src/providers'

describe('alertLabel', () => {
  const cases: Array<[number | null, string, string]> = [
    [401, explainProviderHttp('deepgram', 401, ''), 'key rejected'],
    [403, 'forbidden', 'key rejected'],
    [402, explainProviderHttp('openai', 402, ''), 'no credit'],
    [400, 'Your credit balance is too low to access the Anthropic API.', 'no credit'],
    [400, explainProviderHttp('anthropic', 400, 'Your credit balance is too low'), 'no credit'],
    [429, 'too many requests', 'rate limited'],
    [404, 'no route', 'bad URL'],
    [405, 'method not allowed', 'bad URL'],
    [500, 'upstream boom', 'server error'],
    [503, 'unavailable', 'server error'],
    [null, 'Network failure: Load failed', 'no connection'],
    [400, 'Anthropic HTTP 400: bad request', 'HTTP 400'],
  ]

  for (const [status, error, expected] of cases) {
    it(`${status} "${error.slice(0, 30)}…" → ${expected}`, () => {
      expect(alertLabel(status, error)).toBe(expected)
    })
  }

  it('every banner line fits a glasses line and is plain ASCII', () => {
    // ASCII on purpose: '⚠' (U+26A0) measures 4px — missing from the firmware
    // font — and would draw as a box, which is exactly the failure this banner
    // exists to surface.
    for (const [status, error] of cases) {
      for (const source of ['STT', 'LLM']) {
        const line = `ERR ${source} ${alertLabel(status, error)}`
        expect(line).toMatch(/^[\x20-\x7E]+$/)
        expect(getTextWidth(line)).toBeLessThan(576)
      }
    }
  })

  it('a rate-limit label is distinguishable from an auth failure', () => {
    // The whole point: "quiet" and "broken" must not look the same, and the two
    // most common breakages need different remedies (wait vs fix your key).
    expect(alertLabel(429, 'x')).not.toBe(alertLabel(401, 'x'))
  })
})
