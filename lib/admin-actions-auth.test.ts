import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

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
const SIDE_EFFECT = /supabase|resend|fetch\(|revalidatePath|redirect\(|storage|headers\(\)/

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

for (const file of ADMIN_ACTION_FILES) {
  test(`${file}: every exported action calls requireSession() before side effects`, () => {
    const src = readFileSync(file, 'utf8')
    assert.match(src, /from '@\/lib\/auth'/, 'imports requireSession from @/lib/auth')
    const fns = exportedFunctions(src)
    assert.ok(fns.length > 0, 'has exported actions')
    for (const { name, body } of fns) {
      const sigEnd = body.search(/\{\n/) // body brace is the first `{` that ends a line
      const afterSig = body.slice(sigEnd)
      const guard = afterSig.indexOf('await requireSession()')
      assert.ok(guard >= 0, `${name} calls await requireSession()`)
      const effect = afterSig.search(SIDE_EFFECT)
      assert.ok(effect === -1 || guard < effect, `${name} checks the session before any side effect`)
    }
  })
}

for (const file of PUBLIC_TOKEN_ACTION_FILES) {
  test(`${file}: public token actions do not require a session`, () => {
    assert.doesNotMatch(readFileSync(file, 'utf8'), /requireSession/)
  })
}

test('copyTenantLink no-op action is removed', () => {
  assert.doesNotMatch(readFileSync('app/tenants/actions.ts', 'utf8'), /copyTenantLink/)
})
