# Security: Twilio Webhook Verification + Next.js Upgrade — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop forged requests to the Twilio webhooks (which today can leak the Twilio account credentials and create fake calls/tickets), and upgrade Next.js past known critical vulnerabilities.

**Architecture:** A small pure module `lib/twilio-webhook.ts` computes and checks Twilio's `X-Twilio-Signature` (HMAC-SHA1, base64, keyed with `TWILIO_AUTH_TOKEN`) and validates that a recording URL is a Twilio API URL. Each of the three route handlers under `app/api/twilio/` checks the signature before doing anything else; the recording route also refuses non-Twilio recording URLs before downloading. Then Next.js and `eslint-config-next` move from 16.2.1 to 16.5.0 and non-breaking audit fixes are applied.

**Tech Stack:** Next.js App Router (this repo's Next has breaking changes vs. training data — read `node_modules/next/dist/docs/` before changing Next-specific code), TypeScript, `node:crypto`, Node 26 built-in test runner with native TypeScript type-stripping (`node --test lib/twilio-webhook.test.ts`).

## Global Constraints

- The vulnerability: `/api/*` is public (`proxy.ts:9`), none of `app/api/twilio/{voice,gather,recording}/route.ts` verifies the caller, and `lib/audio-processing.ts:15-23` downloads `RecordingUrl` (attacker-controlled form field) with `Authorization: Basic base64(TWILIO_ACCOUNT_SID:TWILIO_AUTH_TOKEN)`. A forged POST can therefore exfiltrate the Twilio credentials, spend OpenAI credits, and insert fake `calls`/`tickets` rows.
- Twilio signature algorithm (official): take the full URL Twilio requested (scheme, host, path, query exactly as requested), append each POST parameter as `name + value` with parameters sorted by name, HMAC-SHA1 with the auth token as key, base64-encode. Compare to header `X-Twilio-Signature` with a constant-time comparison.
- The URL Twilio used may be either the `NEXT_PUBLIC_APP_URL`-based URL (the app builds callback URLs from it, `gather/route.ts:42`, `voice/route.ts:71`) or the host the request arrived on (the voice webhook is configured in the Twilio console, possibly with a different domain). Accept the signature if it matches for either candidate URL; never accept without a match.
- Fail closed: if `TWILIO_AUTH_TOKEN` is not set, the routes must reject (HTTP 403), never skip verification.
- Rejections return HTTP 403 with no TwiML and no database or network side effects.
- Recording URLs must be `https:` with hostname exactly `api.twilio.com`; anything else is rejected before any fetch.
- Do not change call-flow behavior for genuine Twilio requests (same TwiML, same DB writes).
- No new npm dependencies for the signature check (do not add the `twilio` package). Use `node:crypto`.
- Never print, log or commit secret values. Tests use the fake token `12345`.
- `lib/twilio-webhook.ts` must use only relative/`node:` imports so `node --test` can load it without the Next/TS path-alias setup.

---

### Task 1: `lib/twilio-webhook.ts` signature + URL helpers (TDD)

**Files:**
- Create: `lib/twilio-webhook.ts`
- Test: `lib/twilio-webhook.test.ts`

**Interfaces:**
- Produces:
  - `computeTwilioSignature(url: string, params: Record<string, string>, authToken: string): string`
  - `isValidTwilioSignature(opts: { signature: string | null; urls: string[]; params: Record<string, string>; authToken: string | undefined }): boolean` — false if signature or authToken is missing/empty or no URL matches; constant-time compare (`crypto.timingSafeEqual` on equal-length buffers, false on length mismatch).
  - `isTwilioRecordingUrl(url: string): boolean` — true only for parseable `https:` URLs whose hostname is exactly `api.twilio.com`.

- [ ] **Step 1: Write the failing tests** — `lib/twilio-webhook.test.ts`:

```ts
import test from 'node:test'
import assert from 'node:assert/strict'
import { computeTwilioSignature, isValidTwilioSignature, isTwilioRecordingUrl } from './twilio-webhook.ts'

// Reference vector from Twilio's own SDK tests (twilio-node webhooks spec).
const token = '12345'
const url = 'https://mycompany.com/myapp.php?foo=1&bar=2'
const params = {
  CallSid: 'CA1234567890ABCDE',
  Caller: '+14158675309',
  Digits: '1234',
  From: '+14158675309',
  To: '+18005551212',
}
const expected = 'RSOYDt4T1cUTdK1PDd93/VVr8B8='

test('computes the Twilio reference signature', () => {
  assert.equal(computeTwilioSignature(url, params, token), expected)
})

test('param order does not matter', () => {
  const reversed = Object.fromEntries(Object.entries(params).reverse())
  assert.equal(computeTwilioSignature(url, reversed, token), expected)
})

test('accepts a valid signature for any candidate url', () => {
  assert.equal(isValidTwilioSignature({ signature: expected, urls: ['https://other.example/x', url], params, authToken: token }), true)
})

test('rejects a tampered param', () => {
  assert.equal(isValidTwilioSignature({ signature: expected, urls: [url], params: { ...params, Digits: '9999' }, authToken: token }), false)
})

test('rejects a wrong url', () => {
  assert.equal(isValidTwilioSignature({ signature: expected, urls: ['https://mycompany.com/myapp.php?foo=1&bar=3'], params, authToken: token }), false)
})

test('rejects missing signature or token', () => {
  assert.equal(isValidTwilioSignature({ signature: null, urls: [url], params, authToken: token }), false)
  assert.equal(isValidTwilioSignature({ signature: '', urls: [url], params, authToken: token }), false)
  assert.equal(isValidTwilioSignature({ signature: expected, urls: [url], params, authToken: undefined }), false)
  assert.equal(isValidTwilioSignature({ signature: expected, urls: [url], params, authToken: '' }), false)
})

test('rejects a signature of different length without throwing', () => {
  assert.equal(isValidTwilioSignature({ signature: 'short', urls: [url], params, authToken: token }), false)
})

test('recording url must be https api.twilio.com', () => {
  assert.equal(isTwilioRecordingUrl('https://api.twilio.com/2010-04-01/Accounts/AC1/Recordings/RE1'), true)
  assert.equal(isTwilioRecordingUrl('http://api.twilio.com/2010-04-01/Accounts/AC1/Recordings/RE1'), false)
  assert.equal(isTwilioRecordingUrl('https://attacker.example/x'), false)
  assert.equal(isTwilioRecordingUrl('https://api.twilio.com.attacker.example/x'), false)
  assert.equal(isTwilioRecordingUrl('https://evil@api.twilio.com.attacker.example/x'), false)
  assert.equal(isTwilioRecordingUrl('not a url'), false)
  assert.equal(isTwilioRecordingUrl(''), false)
})
```

- [ ] **Step 2: Run to verify failure**

Run: `node --test lib/twilio-webhook.test.ts`
Expected: FAIL — cannot find module `./twilio-webhook.ts`

- [ ] **Step 3: Implement** — `lib/twilio-webhook.ts`:

```ts
import { createHmac, timingSafeEqual } from 'node:crypto'

export function computeTwilioSignature(url: string, params: Record<string, string>, authToken: string): string {
  const data = Object.keys(params)
    .sort()
    .reduce((acc, key) => acc + key + params[key], url)
  return createHmac('sha1', authToken).update(data, 'utf8').digest('base64')
}

export function isValidTwilioSignature(opts: {
  signature: string | null
  urls: string[]
  params: Record<string, string>
  authToken: string | undefined
}): boolean {
  const { signature, urls, params, authToken } = opts
  if (!signature || !authToken) return false
  const given = Buffer.from(signature)
  return urls.some(url => {
    const expected = Buffer.from(computeTwilioSignature(url, params, authToken))
    return expected.length === given.length && timingSafeEqual(expected, given)
  })
}

export function isTwilioRecordingUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname === 'api.twilio.com'
  } catch {
    return false
  }
}
```

If the reference-vector test fails, do NOT change the expected value: report it as BLOCKED with the computed value.

- [ ] **Step 4: Run to verify pass**

Run: `node --test lib/twilio-webhook.test.ts`
Expected: 8 tests PASS

- [ ] **Step 5: Commit**

```bash
git add lib/twilio-webhook.ts lib/twilio-webhook.test.ts
git commit -m "feat: add Twilio webhook signature and recording URL validation helpers"
```

---

### Task 2: Enforce verification in the three Twilio routes

**Files:**
- Create: `lib/twilio-request.ts`
- Modify: `app/api/twilio/voice/route.ts` (POST, ~line 70), `app/api/twilio/gather/route.ts` (POST, ~line 34), `app/api/twilio/recording/route.ts` (POST, ~line 17), `lib/audio-processing.ts` (`transcribeAudioFromUrl`, ~line 14)

**Interfaces:**
- Consumes (Task 1): `isValidTwilioSignature`, `isTwilioRecordingUrl` from `lib/twilio-webhook.ts`.
- Produces: `verifyTwilioRequest(req: NextRequest): Promise<{ ok: true; form: FormData } | { ok: false; response: NextResponse }>` in `lib/twilio-request.ts`.

- [ ] **Step 1: Create `lib/twilio-request.ts`:**

```ts
import { NextRequest, NextResponse } from 'next/server'
import { isValidTwilioSignature } from './twilio-webhook'

export async function verifyTwilioRequest(
  req: NextRequest
): Promise<{ ok: true; form: FormData } | { ok: false; response: NextResponse }> {
  const form = await req.formData()
  const params: Record<string, string> = {}
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') params[key] = value
  }

  const reqUrl = new URL(req.url)
  const pathAndQuery = reqUrl.pathname + reqUrl.search
  const urls: string[] = []
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '')
  if (appUrl) urls.push(appUrl + pathAndQuery)
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host')
  if (host) urls.push(`https://${host}${pathAndQuery}`)

  const valid = isValidTwilioSignature({
    signature: req.headers.get('x-twilio-signature'),
    urls,
    params,
    authToken: process.env.TWILIO_AUTH_TOKEN,
  })
  if (!valid) {
    console.warn('Rejected Twilio webhook with invalid or missing signature', { path: reqUrl.pathname })
    return { ok: false, response: new NextResponse('Forbidden', { status: 403 }) }
  }
  return { ok: true, form }
}
```

Read `node_modules/next/dist/docs/` for route handlers / `NextRequest` before relying on `req.formData()`, `req.url` and `req.headers` behavior in this Next version; adjust if the docs say otherwise and report it.

- [ ] **Step 2: Wire each route.** In each POST handler, as the FIRST statements (before any Supabase client creation, DB call, or fetch), call:

```ts
  const verified = await verifyTwilioRequest(req)
  if (!verified.ok) return verified.response
  const formData = verified.form
```

and delete the handler's own `await req.formData()` so the body is read only once (`formData` keeps the same name so the rest of the handler is unchanged). In `voice/route.ts` the existing `formData` read sits inside a `try`; move verification above the `try` and keep the rest of the try body as-is. Import with `import { verifyTwilioRequest } from '@/lib/twilio-request'`.

- [ ] **Step 3: Guard the recording URL.** In `recording/route.ts`, right after `recordingUrl` is read from `formData`, and before any DB write or fetch, add:

```ts
    if (recordingUrl && !isTwilioRecordingUrl(recordingUrl)) {
      console.warn('Rejected non-Twilio RecordingUrl')
      return NextResponse.json({ error: 'Invalid recording URL' }, { status: 400 })
    }
```

Also add the same check at the top of `transcribeAudioFromUrl` in `lib/audio-processing.ts` (throw `new Error('Refusing to download non-Twilio recording URL')`), so the credentialed fetch can never target another host even if a future caller forgets. Note the route appends `.mp3` (`recording/route.ts:74`) — the check must pass for `https://api.twilio.com/...RE123.mp3` too (it does: hostname unchanged).

- [ ] **Step 4: Verify**
  - `node --test lib/twilio-webhook.test.ts` → 8 PASS
  - `npx tsc --noEmit` → no errors
  - `npm run lint` → no new errors in touched files
  - Simulated request check (no secrets): with a dev server started via `TWILIO_AUTH_TOKEN=12345 NEXT_PUBLIC_APP_URL=http://localhost:3000 npm run dev` in the background, run:
    - `curl -s -o /dev/null -w "%{http_code}" -X POST -d "From=%2B15551234567" http://localhost:3000/api/twilio/voice` → `403`
    - same for `/api/twilio/gather` and `/api/twilio/recording?propertyId=x` → `403`
    - A correctly signed request: compute the signature with a one-off `node -e` script that imports `computeTwilioSignature` for URL `http://localhost:3000/api/twilio/gather` and params `{Digits:'0000', From:'+15551234567', CallSid:'CAtest'}` with token `12345`, send it with header `X-Twilio-Signature` → NOT 403 (expect 200 TwiML; with a non-existent code it returns the "invalid" TwiML). If Supabase env vars are missing locally the route may 500 after passing verification — that still proves verification passed; report the code.
  - Stop the dev server.

- [ ] **Step 5: Commit**

```bash
git add lib/twilio-request.ts lib/audio-processing.ts app/api/twilio/voice/route.ts app/api/twilio/gather/route.ts app/api/twilio/recording/route.ts
git commit -m "fix: verify Twilio signatures on webhooks and only download Twilio recording URLs"
```

---

### Task 3: Upgrade Next.js to 16.5.0 and apply safe audit fixes

**Files:**
- Modify: `package.json`, `package-lock.json`

- [ ] **Step 1:** Read the 16.3 → 16.5 upgrade notes / breaking changes available in `node_modules/next/dist/docs/` after install (and the package's CHANGELOG if present). Note anything that affects this app.
- [ ] **Step 2:** `npm install next@16.5.0 eslint-config-next@16.5.0`
- [ ] **Step 3:** `npm audit fix` (NO `--force`). Record `npm audit --omit=dev` before and after.
- [ ] **Step 4: Verify**
  - `npx tsc --noEmit` → no errors
  - `npm run lint` → no new errors vs. before the upgrade
  - `npm run build` → succeeds. If it fails only because env vars are missing at build time, report which, and confirm that `git stash`-ing the upgrade reproduces the same failure (i.e. not caused by the upgrade).
  - `node --test lib/twilio-webhook.test.ts` → 8 PASS
- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: upgrade Next.js to 16.5.0 and apply npm audit fixes"
```

## Post-implementation (user / controller, not a subagent)

- `TWILIO_AUTH_TOKEN` and `NEXT_PUBLIC_APP_URL` must be set in Vercel Production (they already exist: `lib/audio-processing.ts` uses the token; routes use the app URL). Nothing new to configure.
- After deploy, place one real test call to the Twilio number and confirm a ticket is created. If calls start failing with 403, the Twilio console webhook URL doesn't match either candidate URL — check Vercel logs for "Rejected Twilio webhook".
