const { test } = require('node:test')
const assert = require('node:assert/strict')
const { hashPassword, verifyPassword } = require('../src/utils/password')

test('password hash verifies and rejects wrong password', async () => {
  const hash = await hashPassword('correct horse battery staple')
  assert.match(hash, /^scrypt:/)
  assert.equal(await verifyPassword('correct horse battery staple', hash), true)
  assert.equal(await verifyPassword('wrong password', hash), false)
  assert.equal(await verifyPassword('anything', 'not-a-hash'), false)
})
