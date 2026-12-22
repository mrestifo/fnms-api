// Auth: short-lived access JWT (role in claims) + rotating refresh token.
// Refresh tokens are opaque, hashed at rest, single-use: every refresh
// revokes the presented token and issues a new one in the same family.
// Replaying a revoked token revokes the whole family (theft signal).
const { createHash, randomBytes, randomUUID } = require('node:crypto')
const boom = require('@hapi/boom')
const User = require('../models/user')
const RefreshToken = require('../models/refreshtoken')
const { config } = require('../config/env')
const { hashPassword, verifyPassword } = require('../utils/password')

const hashToken = (token) => createHash('sha256').update(token).digest('hex')

const publicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role
})

async function issueTokens(reply, user, familyId = randomUUID()) {
  const token = await reply.jwtSign(
    { sub: String(user._id), email: user.email, role: user.role },
    { expiresIn: config.accessTokenTtl }
  )
  const refreshToken = randomBytes(48).toString('base64url')
  await RefreshToken.create({
    user: user._id,
    tokenHash: hashToken(refreshToken),
    familyId,
    expiresAt: new Date(
      Date.now() + config.refreshTokenTtlDays * 24 * 60 * 60 * 1000
    )
  })
  return { token, refreshToken, user: publicUser(user) }
}

exports.register = async function register(req, reply) {
  const { name, email, password } = req.body
  const existing = await User.findOne({ email })
  if (existing) throw boom.conflict('Email already registered')

  const user = await User.create({
    name,
    email,
    passwordHash: await hashPassword(password)
  })
  return reply.code(201).send(await issueTokens(reply, user))
}

exports.login = async function login(req, reply) {
  const { email, password } = req.body
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw boom.unauthorized('Invalid email or password')
  }
  return issueTokens(reply, user)
}

exports.refresh = async function refresh(req, reply) {
  const record = await RefreshToken.findOne({
    tokenHash: hashToken(req.body.refreshToken)
  })
  if (!record || record.expiresAt < new Date()) {
    throw boom.unauthorized('Invalid or expired refresh token')
  }
  if (record.revokedAt) {
    // A rotated/logged-out token was replayed: assume theft, kill family.
    await RefreshToken.updateMany(
      { familyId: record.familyId, revokedAt: null },
      { revokedAt: new Date() }
    )
    throw boom.unauthorized('Refresh token reuse detected; session revoked')
  }
  const user = await User.findById(record.user)
  if (!user) throw boom.unauthorized('Invalid or expired refresh token')
  record.revokedAt = new Date()
  await record.save()
  return issueTokens(reply, user, record.familyId)
}

exports.logout = async function logout(req, reply) {
  // Idempotent: revoking an unknown token is still a successful logout.
  await RefreshToken.updateOne(
    { tokenHash: hashToken(req.body.refreshToken), revokedAt: null },
    { revokedAt: new Date() }
  )
  return reply.code(204).send()
}

exports.me = async function me(req) {
  return {
    user: { id: req.user.sub, email: req.user.email, role: req.user.role }
  }
}
