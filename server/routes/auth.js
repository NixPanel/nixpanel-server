const express = require('express')
const router = express.Router()
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const { body, validationResult } = require('express-validator')
const { getDb } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')

const loginLimiter = require('express-rate-limit')({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Too many login attempts, please try again later.' },
  standardHeaders: true,
  legacyHeaders: false,
})

function generateTokens(username) {
  const accessToken = jwt.sign(
    { username, type: 'access' },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRY || '8h' }
  )
  const refreshToken = jwt.sign(
    { username, type: 'refresh' },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRY || '30d' }
  )
  return { accessToken, refreshToken }
}

// POST /api/auth/login
router.post('/login',
  loginLimiter,
  body('username').trim().notEmpty().isLength({ max: 64 }),
  body('password').notEmpty().isLength({ max: 256 }),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: 'Invalid input' })
    }

    const { username, password } = req.body
    const db = getDb()

    const user = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username)
    if (!user) {
      // Timing-safe comparison even for unknown users
      await bcrypt.compare(password, '$2a$12$invalidhashfortimingatttack00000000000000000000000')
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    const valid = await bcrypt.compare(password, user.password_hash)
    if (!valid) {
      db.prepare(`
        INSERT INTO security_events (event_type, severity, source_ip, description)
        VALUES ('failed_login', 'warning', ?, ?)
      `).run(req.ip, `Failed login attempt for user: ${username}`)
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    const { accessToken, refreshToken } = generateTokens(username)

    // Store refresh token hash
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex')
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
    db.prepare(`
      INSERT INTO refresh_tokens (token_hash, admin_user, expires_at) VALUES (?, ?, ?)
    `).run(tokenHash, username, expiresAt)

    // Update last login
    db.prepare("UPDATE admin_users SET last_login = datetime('now') WHERE username = ?").run(username)

    db.prepare(`
      INSERT INTO audit_log (admin_user, action, details, ip_address)
      VALUES (?, 'login', '{"success": true}', ?)
    `).run(username, req.ip)

    res.json({
      accessToken,
      refreshToken,
      user: {
        username: user.username,
        email: user.email,
        twoFaEnabled: !!user.two_fa_enabled,
      },
    })
  }
)

// POST /api/auth/refresh
router.post('/refresh',
  body('refreshToken').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ error: 'Invalid input' })

    const { refreshToken } = req.body
    try {
      const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET)
      if (decoded.type !== 'refresh') return res.status(401).json({ error: 'Invalid token type' })

      const db = getDb()
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex')
      const stored = db.prepare(`
        SELECT * FROM refresh_tokens WHERE token_hash = ? AND expires_at > datetime('now')
      `).get(tokenHash)

      if (!stored) return res.status(401).json({ error: 'Refresh token not found or expired' })

      const { accessToken, refreshToken: newRefreshToken } = generateTokens(decoded.username)

      // Rotate refresh token
      const newHash = crypto.createHash('sha256').update(newRefreshToken).digest('hex')
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString()
      db.prepare('DELETE FROM refresh_tokens WHERE token_hash = ?').run(tokenHash)
      db.prepare(`
        INSERT INTO refresh_tokens (token_hash, admin_user, expires_at) VALUES (?, ?, ?)
      `).run(newHash, decoded.username, expiresAt)

      res.json({ accessToken, refreshToken: newRefreshToken })
    } catch {
      res.status(401).json({ error: 'Invalid refresh token' })
    }
  }
)

// POST /api/auth/logout
router.post('/logout', authMiddleware, (req, res) => {
  const { refreshToken } = req.body
  if (refreshToken) {
    const db = getDb()
    const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex')
    db.prepare('DELETE FROM refresh_tokens WHERE token_hash = ?').run(tokenHash)
  }
  res.json({ message: 'Logged out successfully' })
})

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  res.json({
    username: req.user.username,
    email: req.user.email,
  })
})

// PUT /api/auth/password
router.put('/password',
  authMiddleware,
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 8, max: 128 }),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const { currentPassword, newPassword } = req.body
    const db = getDb()
    const user = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(req.user.username)

    const valid = await bcrypt.compare(currentPassword, user.password_hash)
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' })

    const newHash = await bcrypt.hash(newPassword, 12)
    db.prepare('UPDATE admin_users SET password_hash = ? WHERE username = ?')
      .run(newHash, req.user.username)

    db.prepare(`
      INSERT INTO audit_log (admin_user, action, details, ip_address)
      VALUES (?, 'password_change', '{}', ?)
    `).run(req.user.username, req.ip)

    res.json({ message: 'Password updated successfully' })
  }
)

module.exports = router
