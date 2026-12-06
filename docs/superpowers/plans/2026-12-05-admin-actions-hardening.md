# Admin Actions Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the parts of the 2026-12-03/04/05 daily-review findings that need no product decision: (1) admin server actions run without any session check, (2) tenant/manager-controlled text is injected unescaped into email HTML, (3) Twilio routes log personal data, (4) minor Supabase SDK updates.

**Architecture:** A new `lib/auth.ts` exports `requireSession()`, which reads the Supabase session from cookies (via the existing `createServerSupabase()` in `lib/supabase/server.ts`) and `redirect('/login')`s when there is none. Every exported server action in the admin action files calls it as its first statement. A static node test enforces that. A pure `escapeHtml()` in `lib/html.ts` is applied to every interpolated tenant/manager/property value in email HTML. Twilio route logs keep only non-personal identifiers.

**Tech Stack:** Next.js 16.5 App Router (breaking changes vs. training data — read `node_modules/next/dist/docs/` before relying on server-action, `redirect`, or `cookies` behavior), TypeScript, `@supabase/ssr`, Node 26 `node --test` with native type stripping (test files are excluded from `tsc` via `tsconfig.json`).

## Global Constraints

- Background (verified 2026-12-05): `proxy.ts` only checks that *a* session exists, and Next docs (`node_modules/next/dist/docs/app/guides/data-security.md:281-291`) state server actions are reachable via direct POST and must verify auth inside each one. Action IDs for some admin actions ship in public pages' bundles (e.g. `deleteTicketPhoto` via `PhotoGallery` on the landlord portal).
- Admin action files (ALL exported functions in these must call `await requireSession()` first, before any DB, storage, email, network, `revalidatePath` or `redirect` call):
  - `app/users/actions.ts`
  - `app/tenants/actions.ts`
  - `app/properties/new/actions.ts`
  - `app/properties/[id]/edit/actions.ts`
  - `app/tickets/[id]/actions.ts`
  - `app/tickets/[id]/edit/actions.ts`
  - `app/components/photo-actions.ts`
  - `app/access/[id]/new-ticket/actions.ts`
- Token-based public action files are OUT of scope and must NOT get `requireSession()` (tenants/landlords have no session): `app/tenant/[token]/actions.ts`, `app/landlord/[token]/actions.ts`, `app/landlord/[token]/payment-actions.ts`.
- This task does NOT add a role/admin check (pending owner decision). `requireSession()` must be the single place where that check will later be added — no session logic duplicated in action files.
- Behavior for signed-in users must not change (same return values, same redirects, same emails).
- The unused exported no-op `copyTenantLink` in `app/tenants/actions.ts` is deleted (an exported server action is a public endpoint).
- `escapeHtml` escapes `& < > " '` and returns '' for null/undefined. Apply to values that come from tenants, the manager, or DB text fields (names, units, message bodies, addresses, emails) inside `html:` templates. Do not escape whole templates, URLs built from env + hex tokens, or numbers formatted by code. `subject:` lines are plain text — leave them.
- Message bodies must keep their line breaks as before (check how the template displays them, e.g. `white-space:pre-wrap`; escaping must not change that).
- Never print, log or commit secret values. No new npm dependencies.

---

### Task 1: `requireSession()` in every admin server action + guard test

**Files:**
- Create: `lib/auth.ts`
- Create: `lib/admin-actions-auth.test.ts`
- Modify: the 8 admin action files listed in Global Constraints

**Interfaces:**
- Produces: `requireSession(): Promise<User>` (Supabase `User` type from `@supabase/supabase-js`), in `lib/auth.ts`, marked `import 'server-only'` (the package is already a dependency).

- [ ] **Step 1: Write the failing guard test** — `lib/admin-actions-auth.test.ts`:

```ts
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
      const sigEnd = body.indexOf('{', body.indexOf(')'))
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
```

Note on the signature parse: some actions have multi-line signatures with a return type containing `{` (e.g. `Promise<{ ok: true } | ...> {`). If the simple `sigEnd` heuristic misfires for such a function, make the parser robust (e.g. find the `{` that ends the line containing the closing `)` of the parameter list and the return type) — do not weaken the assertions.

- [ ] **Step 2: Run to verify failure:** `node --test lib/admin-actions-auth.test.ts` → admin-file tests FAIL (no import / no guard), public-file tests PASS, copyTenantLink test FAILS.

- [ ] **Step 3: Implement `lib/auth.ts`:**

```ts
import 'server-only'
import { redirect } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { createServerSupabase } from '@/lib/supabase/server'

export async function requireSession(): Promise<User> {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  return user
}
```

Read the Next docs for `redirect` in Server Actions and `cookies()` before finalizing; adjust if this Next version requires something different, and say so in the report.

- [ ] **Step 4: Add the guard** to every exported function in the 8 admin files: `import { requireSession } from '@/lib/auth'` and make `await requireSession()` the first statement of each exported function body. Delete `copyTenantLink` (and its comment). Do not change anything else in the functions.

- [ ] **Step 5: Verify**
  - `node --test lib/admin-actions-auth.test.ts lib/twilio-webhook.test.ts` → all pass
  - `npx tsc --noEmit` → clean
  - `npm run build` → succeeds
  - `npm run lint` → no new errors vs. baseline (compare counts before/after)
- [ ] **Step 6: Commit** `feat: require a signed-in session in every admin server action`

---

### Task 2: Escape tenant/manager text in email HTML

**Files:**
- Create: `lib/html.ts`, `lib/html.test.ts`
- Modify: `app/tenant/[token]/actions.ts` (manager notification email ~lines 168-195), `app/tenants/actions.ts` (`replyToTenant` emails ~lines 95-145, `sendWelcomeEmail` ~lines 280-310), `lib/resend.ts` (rent reminder ~line 28+)

**Interfaces:**
- Produces: `escapeHtml(value: unknown): string` in `lib/html.ts` (pure, relative imports only so `node --test` can load it).

- [ ] **Step 1: Failing tests** — `lib/html.test.ts`:

```ts
import test from 'node:test'
import assert from 'node:assert/strict'
import { escapeHtml } from './html.ts'

test('escapes the five HTML-significant characters', () => {
  assert.equal(escapeHtml(`<a href="x" onclick='y'>&</a>`), '&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;')
})
test('null and undefined become empty string', () => {
  assert.equal(escapeHtml(null), '')
  assert.equal(escapeHtml(undefined), '')
})
test('numbers are stringified', () => {
  assert.equal(escapeHtml(42), '42')
})
test('newlines are preserved', () => {
  assert.equal(escapeHtml('a\nb'), 'a\nb')
})
```

- [ ] **Step 2:** `node --test lib/html.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `lib/html.ts`:

```ts
const MAP: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/[&<>"']/g, (c) => MAP[c])
}
```

- [ ] **Step 4:** `node --test lib/html.test.ts` → PASS.
- [ ] **Step 5: Apply** `escapeHtml(...)` inside every `html:` template in the files above to: tenant name (including `.split(' ')[0]` results), unit, message `body`, property address/city/state, tenant email, and any other DB/user text. Import with `import { escapeHtml } from '@/lib/html'`. Leave `subject:` lines, env-built URLs, and code-formatted numbers/dates alone. Confirm message bodies still keep line breaks the same way as before.
- [ ] **Step 6: Verify:** both node test files pass; `npx tsc --noEmit` clean; `npm run build` succeeds; grep each modified `html:` template and list every remaining `${...}` with a one-line justification in the report.
- [ ] **Step 7: Commit** `fix: escape tenant and manager text in email HTML`

---

### Task 3: Stop logging personal data in Twilio routes

**Files:**
- Modify: `app/api/twilio/gather/route.ts` (~line 47 log), `app/api/twilio/recording/route.ts` (~line 45 log object, ~line 100 transcript log)

- [ ] **Step 1:** In gather's `console.log('Gather received', …)` remove `digits` and `from`; keep `callSid`, `propertyId`. In recording's `console.log('Recording endpoint hit', …)` remove `from`, `called`, `recordingUrl`, `referenceCode`; keep `propertyId`, `recordingSid`, `callSid`, `recordingStatus`, `recordingDuration`. Replace `console.log('Transcript:', transcript)` with `console.log('Transcript received', { length: transcript.length })` (adapt to the variable's real type).
- [ ] **Step 2: Verify:** `npx tsc --noEmit` clean; `node --test lib/twilio-webhook.test.ts` passes; `grep -n "console\." app/api/twilio/*/route.ts` and confirm no phone numbers, recording URLs, digits, or transcript text are logged.
- [ ] **Step 3: Commit** `fix: remove personal data from Twilio webhook logs`

---

### Task 4: Minor Supabase SDK updates

**Files:** `package-lock.json` (and `package.json` only if npm rewrites the ranges)

- [ ] **Step 1:** `npm update @supabase/supabase-js @supabase/ssr` (stays within the existing `^` ranges: supabase-js 2.x, ssr 0.12.x). Record before/after versions with `npm ls @supabase/supabase-js @supabase/ssr`.
- [ ] **Step 2: Verify:** `npm audit --omit=dev` → 0; `npx tsc --noEmit` clean; `npm run build` succeeds; all `node --test lib/*.test.ts` pass. Check every changed `resolved` URL in the lockfile is on `https://registry.npmjs.org/`.
- [ ] **Step 3: Commit** `chore: update Supabase SDKs (minor)`

## Not in this plan (need the owner)

- Role/admin check inside `requireSession()` (owner to choose: `ADMIN_EMAILS` env var vs. `admin` role in `app_users`).
- Disabling open sign-up in Supabase Auth settings.
- Closing/rebasing stale PR #3 (`claude-ai-intake`), which predates the Twilio fix.
- Lint refactors of `OpeningScreen.tsx` (just stabilized; risk not worth a lint rule).
