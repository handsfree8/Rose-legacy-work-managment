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
