const express = require('express')
const router = express.Router()
const { body, validationResult } = require('express-validator')
const { auditLog, getSetting, setSetting, getAllSettings } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')

router.use(authMiddleware)

const TWEAK_KEYS = {
  mail: ['mail_max_accounts_per_domain', 'mail_server', 'mail_greylisting',
         'mail_max_message_size_mb', 'mail_spf_include'],
  php:  ['php_default_version', 'php_error_reporting', 'php_memory_limit_mb',
         'php_upload_max_mb', 'php_max_execution_time'],
  security: ['security_min_password_length', 'security_session_timeout_min',
             'security_max_login_attempts', 'security_lockout_duration_min',
             'security_ssh_password_auth', 'security_ssh_root_login'],
  quota: ['quota_enabled', 'quota_grace_period_days', 'quota_warning_threshold_pct'],
  bandwidth: ['bandwidth_overage_action', 'bandwidth_period'],
}

const ALL_TWEAK_KEYS = Object.values(TWEAK_KEYS).flat()

// GET /api/serverconfig/tweak — all settings
router.get('/', (req, res) => {
  const all = getAllSettings()
  const tweaks = {}
  for (const k of ALL_TWEAK_KEYS) tweaks[k] = all[k]
  res.json(tweaks)
})

// GET /api/serverconfig/tweak/:section
router.get('/:section', (req, res) => {
  const keys = TWEAK_KEYS[req.params.section]
  if (!keys) return res.status(404).json({ error: 'Unknown section' })
  const all = getAllSettings()
  const out = {}
  for (const k of keys) out[k] = all[k]
  res.json(out)
})

// POST /api/serverconfig/tweak/:section
router.post('/:section', (req, res) => {
  const section = req.params.section
  const keys = TWEAK_KEYS[section]
  if (!keys) return res.status(404).json({ error: 'Unknown section' })

  const updated = {}
  for (const key of keys) {
    if (req.body[key] !== undefined) {
      // Basic validation — no injection in values
      const val = String(req.body[key]).slice(0, 512)
      if (/[<>"'`;]/.test(val) && !['mail_spf_include', 'updates_notify_email'].includes(key)) {
        return res.status(400).json({ error: `Invalid characters in setting: ${key}` })
      }
      setSetting(key, val)
      updated[key] = val
    }
  }

  auditLog(req.user.username, `tweak_${section}`, 'settings', null, updated, req.ip)
  res.json({ success: true, updated })
})

module.exports = router
