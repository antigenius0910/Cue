// @vitest-environment node
// Keys live only in gitignored *.local files. These checks fail the suite (and
// CI) if one reaches a tracked file, where it would be pushed to a public repo.
// The build-time half of the gate is in vite.config.ts.

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(f => f && existsSync(f))
const read = (f: string) => readFileSync(f, 'utf8')

const SECRET_NAME = /KEY|TOKEN|SECRET|PASSWORD/i
const SECRET_SHAPES = [/sk-ant-[A-Za-z0-9_-]{20,}/, /sk-(proj-)?[A-Za-z0-9]{32,}/]

describe('secrets stay out of tracked files', () => {
  it('tracked .env files declare no key, token or secret', () => {
    const envFiles = tracked.filter(f => /(^|\/)\.env(\.|$)/.test(f))
    const offenders = envFiles.flatMap(f =>
      read(f).split('\n')
        .map(l => l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/))
        .filter((m): m is RegExpMatchArray => !!m && SECRET_NAME.test(m[1]!) && m[2]!.trim() !== '')
        .map(m => `${f}: ${m[1]}`))
    expect(offenders).toEqual([])
  })

  it('no tracked file contains an API-key-shaped string', () => {
    const offenders = tracked.filter(f => SECRET_SHAPES.some(re => re.test(read(f))))
    expect(offenders).toEqual([])
  })

  it('no tracked file contains a value from .env.development.local', () => {
    // Only where the seed file exists (a dev machine); CI has none.
    if (!existsSync('.env.development.local')) return
    const values = read('.env.development.local').split('\n')
      .map(l => l.match(/^\s*[A-Za-z_][A-Za-z0-9_]*\s*=\s*(.*)$/)?.[1]?.trim() ?? '')
      .filter(v => v.length >= 20)
    const offenders = tracked.filter(f => {
      const text = read(f)
      return values.some(v => text.includes(v))
    })
    expect(offenders).toEqual([])
  })
})
