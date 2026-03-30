const express = require('express')
const router = express.Router()
const bcrypt = require('bcryptjs')
const { body, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { runWithStdin } = require('../../utils/linux')

router.use(authMiddleware)

function checkPasswordStrength(password) {
  const checks = {
    length: password.length >= 12,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }
  const score = Object.values(checks).filter(Boolean).length
  return { checks, score, strong: score >= 5 }
}

// POST /api/serverconfig/password/check-strength
router.post('/check-strength', body('password').notEmpty(), (req, res) => {
  const { password } = req.body
  res.json(checkPasswordStrength(password))
})

// POST /api/serverconfig/password/change
router.post('/change',
  body('currentPassword').notEmpty(),
  body('newPassword').isLength({ min: 12, max: 128 }),
  body('confirmPassword').notEmpty(),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const { currentPassword, newPassword, confirmPassword } = req.body

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match' })
    }

    // Validate password contains no newlines (stdin safety)
    if (/[\n\r]/.test(newPassword)) {
      return res.status(400).json({ error: 'Password cannot contain newline characters' })
    }

    const strength = checkPasswordStrength(newPassword)
    if (!strength.strong) {
      return res.status(400).json({
        error: 'Password does not meet requirements',
        checks: strength.checks,
      })
    }

    // Verify current panel password
    const db = getDb()
    const user = db.prepare('SELECT password_hash FROM admin_users WHERE username = ?').get(req.user.username)
    const valid = await bcrypt.compare(currentPassword, user.password_hash)
    if (!valid) return res.status(401).json({ error: 'Current password is incorrect' })

    // Change Linux root password via chpasswd
    let linuxChanged = false
    try {
      const result = await runWithStdin('chpasswd', [], `root:${newPassword}\n`)
      linuxChanged = result.code === 0
    } catch (err) {
      console.warn('[password] chpasswd failed:', err.message)
    }

    // Update panel password hash
    const newHash = await bcrypt.hash(newPassword, 12)
    db.prepare('UPDATE admin_users SET password_hash = ? WHERE username = ?')
      .run(newHash, req.user.username)

    // Invalidate all refresh tokens (force re-login)
    db.prepare('DELETE FROM refresh_tokens WHERE admin_user = ?').run(req.user.username)

    auditLog(req.user.username, 'change_root_password', 'system', null, {
      linux_changed: linuxChanged,
      panel_changed: true,
    }, req.ip)

    res.json({
      success: true,
      linux_changed: linuxChanged,
      message: linuxChanged
        ? 'Panel and Linux root password changed. Please log in again.'
        : 'Panel password changed. Linux password change may require manual update.',
    })
  }
)

module.exports = router
