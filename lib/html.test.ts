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
