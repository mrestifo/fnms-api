// Refresh tokens are opaque random strings; only their SHA-256 hash is
// stored, so a database leak does not leak usable tokens. Each login
// starts a "family"; rotation replaces the token within the family, and
// presenting an already-rotated token revokes the whole family (theft
// signal). MongoDB TTL index deletes expired rows automatically.
const mongoose = require('mongoose')

const refreshTokenSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    tokenHash: { type: String, required: true, unique: true },
    familyId: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    revokedAt: { type: Date, default: null }
  },
  { timestamps: true }
)

module.exports =
  mongoose.models.RefreshToken ||
  mongoose.model('RefreshToken', refreshTokenSchema)
