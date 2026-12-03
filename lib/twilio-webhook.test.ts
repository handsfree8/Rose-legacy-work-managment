import test from 'node:test'
import assert from 'node:assert/strict'
import { computeTwilioSignature, isValidTwilioSignature, isTwilioRecordingUrl } from './twilio-webhook.ts'

// Reference vector. Expected value verified against the official `twilio` npm package
// (getExpectedTwilioSignature / validateRequest) for these exact inputs.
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
  assert.equal(isTwilioRecordingUrl('https://x@api.twilio.com/a'), false)
  assert.equal(isTwilioRecordingUrl('https://api.twilio.com:8443/a'), false)
  assert.equal(isTwilioRecordingUrl('https://API.TWILIO.COM/a'), true)
  assert.equal(isTwilioRecordingUrl('https://api.twilio.com./a'), false)
})
