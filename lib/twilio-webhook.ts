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
    return u.protocol === 'https:' && u.hostname === 'api.twilio.com' && !u.username && !u.password && !u.port
  } catch {
    return false
  }
}
