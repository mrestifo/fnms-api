const boom = require('@hapi/boom')
const User = require('../models/user')
const { hashPassword, verifyPassword } = require('../utils/password')

exports.register = async function register(req, reply) {
  const { name, email, password } = req.body
  const existing = await User.findOne({ email })
  if (existing) throw boom.conflict('Email already registered')

  const user = await User.create({
    name,
    email,
    passwordHash: await hashPassword(password)
  })

  const token = await reply.jwtSign({
    sub: String(user._id),
    email: user.email
  })
  return reply.code(201).send({
    token,
    user: { id: String(user._id), name: user.name, email: user.email }
  })
}

exports.login = async function login(req, reply) {
  const { email, password } = req.body
  const user = await User.findOne({ email }).select('+passwordHash')
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw boom.unauthorized('Invalid email or password')
  }

  const token = await reply.jwtSign({
    sub: String(user._id),
    email: user.email
  })
  return {
    token,
    user: { id: String(user._id), name: user.name, email: user.email }
  }
}

exports.me = async function me(req) {
  return { user: { id: req.user.sub, email: req.user.email } }
}
