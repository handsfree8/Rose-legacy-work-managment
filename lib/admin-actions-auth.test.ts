import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const ADMIN_ACTION_FILES = [
  'app/users/actions.ts',
  'app/tenants/actions.ts',
  'app/properties/new/actions.ts',
  'app/properties/[id]/edit/actions.ts',
  'app/tickets/[id]/actions.ts',
  'app/tickets/[id]/edit/actions.ts',
  'app/components/photo-actions.ts',
  'app/access/[id]/new-ticket/actions.ts',
]
const PUBLIC_TOKEN_ACTION_FILES = [
  'app/tenant/[token]/actions.ts',
  'app/landlord/[token]/actions.ts',
  'app/landlord/[token]/payment-actions.ts',
]
const read = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n')

function exportedFunctions(src: string) {
  const re = /export async function (\w+)/g
  const starts: { name: string; index: number }[] = []
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) starts.push({ name: m[1], index: m.index })
  return starts.map((s, i) => ({
    name: s.name,
    body: src.slice(s.index, i + 1 < starts.length ? starts[i + 1].index : src.length),
  }))
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === '.next' ? [] : walk(p)
    return /\.tsx?$/.test(e.name) ? [p] : []
  })
}

test('every file with a "use server" directive is classified as admin or public-token', () => {
  const known = new Set([...ADMIN_ACTION_FILES, ...PUBLIC_TOKEN_ACTION_FILES])
  const found = [...walk('app'), ...walk('lib')].filter((f) =>
    /^\s*(['"])use server\1/m.test(read(f))
  )
  assert.ok(found.length > 0, 'found use-server files')
  for (const f of found) assert.ok(known.has(f), `${f} has 'use server' but is not listed in the test`)
})

for (const file of ADMIN_ACTION_FILES) {
  test(`${file}: every exported action starts with await requireSession()`, () => {
    const src = read(file)
    assert.match(src, /from '@\/lib\/auth'/, 'imports requireSession from @/lib/auth')
    assert.doesNotMatch(
      src,
      /^export\s+(const|let|var|class|default|function|\{|\*)/m,
      'only `export async function` and type exports are allowed'
    )
    const fns = exportedFunctions(src)
    assert.ok(fns.length > 0, 'has exported actions')
    for (const { name, body } of fns) {
      const sigEnd = body.search(/\{\n/) // body brace is the first `{` that ends a line
      assert.ok(sigEnd >= 0, `${name} has a body`)
      const first = body.slice(sigEnd + 2).split('\n').find((l) => l.trim() !== '') ?? ''
      assert.match(
        first.trim(),
        /^(const \w+ = )?await requireSession\(\)$/,
        `${name}: first statement must be await requireSession()`
      )
    }
  })
}

for (const file of PUBLIC_TOKEN_ACTION_FILES) {
  test(`${file}: public token actions do not require a session`, () => {
    assert.doesNotMatch(read(file), /requireSession/)
  })
}

test('copyTenantLink no-op action is removed', () => {
  assert.doesNotMatch(read('app/tenants/actions.ts'), /copyTenantLink/)
})
