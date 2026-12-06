# Admin Role Check Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Only accounts whose email is listed in the `ADMIN_EMAILS` env var can use the management panel (pages and Server Actions). Landlord/technician accounts (used by the mobile app) get bounced to `/login` with a clear message and are signed out.

**Architecture:** One pure helper `isAdminEmail(email, raw)` in `lib/admin-emails.ts` (no `server-only`, so `proxy.ts` can import it). `proxy.ts` redirects signed-in non-admins on non-public paths to `/login?error=not_admin`. `requireSession()` in `lib/auth.ts` (already the first statement of every admin Server Action) applies the same check. The login page shows a message for `error=not_admin` and signs the session out.

**Tech Stack:** Next.js 16.5 App Router (`proxy.ts` = middleware), `@supabase/ssr`, `node --test` with native TS stripping.

## Global Constraints

- Fail closed: if `ADMIN_EMAILS` is unset or empty, NOBODY is an admin.
- `ADMIN_EMAILS` format: comma-separated emails; compare trimmed + lowercased; ignore empty entries.
- Redirect target for non-admins: exactly `/login?error=not_admin`.
- Public paths in `proxy.ts` (`/login`, `/landlord`, `/tenant`, `/api`, `/privacy`) stay untouched and reachable by anyone.
- Keep the guard function name `requireSession` (the `lib/admin-actions-auth.test.ts` contract test depends on it).
- Login page copy is English (matches the rest of the page). Message text exactly: `This account doesn't have access to the management panel.`
- Do not log emails.

---

### Task 1: ADMIN_EMAILS check in proxy, requireSession and login page

**Files:**
- Create: `lib/admin-emails.ts`
- Create: `lib/admin-emails.test.ts`
- Modify: `lib/auth.ts`
- Modify: `proxy.ts`
- Modify: `app/login/page.tsx`

**Interfaces:**
- Produces: `isAdminEmail(email: string | null | undefined, raw?: string | undefined): boolean` — `raw` defaults to `process.env.ADMIN_EMAILS`.

- [ ] **Step 1: Write the failing test** — `lib/admin-emails.test.ts`

```ts
import test from 'node:test'
import assert from 'node:assert/strict'
import { isAdminEmail } from './admin-emails.ts'

test('listed email is admin, case- and whitespace-insensitive', () => {
  assert.equal(isAdminEmail('Boss@Example.com', ' boss@example.com , other@x.com'), true)
  assert.equal(isAdminEmail('other@x.com', 'boss@example.com,other@x.com'), true)
})
test('unlisted email is not admin', () => {
  assert.equal(isAdminEmail('landlord@x.com', 'boss@example.com'), false)
})
test('fails closed when the list is unset or empty', () => {
  assert.equal(isAdminEmail('boss@example.com', undefined), false)
  assert.equal(isAdminEmail('boss@example.com', ''), false)
  assert.equal(isAdminEmail('boss@example.com', ' , ,'), false)
})
test('missing email is never admin', () => {
  assert.equal(isAdminEmail(undefined, 'boss@example.com'), false)
  assert.equal(isAdminEmail(null, 'boss@example.com'), false)
  assert.equal(isAdminEmail('', 'boss@example.com,'), false)
})
```

- [ ] **Step 2: Run it, expect FAIL** (module not found)

Run: `node --test lib/admin-emails.test.ts`

- [ ] **Step 3: Implement** — `lib/admin-emails.ts`

```ts
// Who may use the management panel. Kept free of `server-only` so proxy.ts
// can import it. Fails closed: an unset/empty ADMIN_EMAILS means no admins.
export function isAdminEmail(
  email: string | null | undefined,
  raw: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  const normalized = email?.trim().toLowerCase()
  if (!normalized || !raw) return false
  return raw
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .some((entry) => entry !== '' && entry === normalized)
}
```

- [ ] **Step 4: Run it, expect PASS**

Run: `node --test lib/admin-emails.test.ts`

- [ ] **Step 5: Guard Server Actions** — `lib/auth.ts` becomes:

```ts
import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import type { User } from '@supabase/supabase-js'
import { createServerSupabase } from '@/lib/supabase/server'
import { isAdminEmail } from '@/lib/admin-emails'

// Call first in every admin Server Action. Server Actions are reachable by
// direct POST, so page-level guards in proxy.ts are not enough.
// Requires a signed-in user whose email is listed in ADMIN_EMAILS.
// Wrapped in React's request-scoped cache so pages that call several guarded
// actions per render (e.g. one per tenant) do a single getUser() round trip.
export const requireSession = cache(async (): Promise<User> => {
  const supabase = await createServerSupabase()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!isAdminEmail(user.email)) redirect('/login?error=not_admin')
  return user
})
```

- [ ] **Step 6: Guard pages** — in `proxy.ts`, add `import { isAdminEmail } from '@/lib/admin-emails'` and replace the redirect block after `const { pathname } = request.nextUrl` with:

```ts
  if (!isPublicPath(pathname)) {
    if (!user) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('next', pathname)
      return NextResponse.redirect(loginUrl)
    }
    // Landlord / technician accounts exist for the mobile app; the web panel
    // is admin-only.
    if (!isAdminEmail(user.email)) {
      const loginUrl = new URL('/login', request.url)
      loginUrl.searchParams.set('error', 'not_admin')
      return NextResponse.redirect(loginUrl)
    }
  }
```

Also update the header comment line `// Paths that must stay reachable WITHOUT an admin login:` — leave as is (still accurate).

- [ ] **Step 7: Login page** — `app/login/page.tsx`:
  1. Change the React import to `import { Suspense, useEffect, useState } from 'react'`.
  2. Replace `const nextPath = searchParams.get('next') || '/'` with:

```ts
  const rawNext = searchParams.get('next')
  // Only same-site paths: block `//evil.com` and `/\evil.com` open redirects.
  const nextPath =
    rawNext && rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/\\')
      ? rawNext
      : '/'
  const notAdmin = searchParams.get('error') === 'not_admin'
```

  3. After the `useState` lines, add:

```ts
  // A signed-in account without panel access was bounced here: end its session
  // so the next sign-in starts clean.
  useEffect(() => {
    if (notAdmin) void createBrowserSupabase().auth.signOut()
  }, [notAdmin])
```

  4. Replace the error paragraph block with:

```tsx
        {(error || notAdmin) && (
          <p style={{ color: '#c0392b', fontSize: '13px', margin: 0 }}>
            {error || "This account doesn't have access to the management panel."}
          </p>
        )}
```

- [ ] **Step 8: Verify everything**

Run: `node --test 'lib/**/*.test.ts'` → all pass (25 existing + 4 new = 29)
Run: `npx tsc --noEmit` → clean
Run: `npm run build` → succeeds

- [ ] **Step 9: Commit**

```bash
git add lib/admin-emails.ts lib/admin-emails.test.ts lib/auth.ts proxy.ts app/login/page.tsx docs/superpowers/plans/2026-12-05-admin-role-check.md
git commit -m "feat: restrict management panel to ADMIN_EMAILS"
```
