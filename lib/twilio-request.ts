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
