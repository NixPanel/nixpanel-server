const express = require('express')
const router = express.Router()
const { body, validationResult } = require('express-validator')
const { auditLog, getSetting, setSetting, getAllSettings } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { run, detectPackageManager } = require('../../utils/linux')

router.use(authMiddleware)

const NIXPANEL_CURRENT_VERSION = '1.0.0'

// GET /api/serverconfig/updates/status
router.get('/status', async (req, res) => {
  const pm = await detectPackageManager()
  const s = getAllSettings()

  let lastCheck = null
  let availableCount = 0

  if (pm === 'dnf') {
    const r = await run('dnf', ['check-update', '-q', '--refresh']).catch(() => ({ stdout: '' }))
    const lines = r.stdout.split('\n').filter(l => l && !l.startsWith(' ') && !l.startsWith('Last'))
    availableCount = lines.length
  } else if (pm === 'apt') {
    await run('apt-get', ['update', '-qq']).catch(() => {})
    const r = await run('apt', ['list', '--upgradable', '-qq']).catch(() => ({ stdout: '' }))
    availableCount = r.stdout.split('\n').filter(l => l && l.includes('/')).length
  }

  res.json({
    package_manager: pm,
    available_updates: availableCount,
    auto_security: s.updates_auto_security === 'true',
    auto_all: s.updates_auto_all === 'true',
    notify_email: s.updates_notify_email || '',
    nixpanel_check: s.updates_nixpanel_check === 'true',
    nixpanel_auto_minor: s.updates_nixpanel_auto_minor === 'true',
    nixpanel_current: NIXPANEL_CURRENT_VERSION,
  })
})

// GET /api/serverconfig/updates/check - get list of available updates
router.get('/check', async (req, res) => {
  const pm = await detectPackageManager()
  if (!pm) return res.json({ packages: [], error: 'No package manager detected' })

  let packages = []
  if (pm === 'dnf') {
    const r = await run('dnf', ['check-update', '--refresh']).catch(() => ({ stdout: '' }))
    packages = r.stdout.split('\n')
      .filter(l => l && !l.startsWith(' ') && !l.startsWith('Last') && !l.startsWith('Obsoleting'))
      .map(l => {
        const parts = l.split(/\s+/)
        return parts.length >= 2 ? { name: parts[0], version: parts[1], repo: parts[2] || '' } : null
      })
      .filter(Boolean)
  } else if (pm === 'apt') {
    await run('apt-get', ['update', '-qq']).catch(() => {})
    const r = await run('apt', ['list', '--upgradable']).catch(() => ({ stdout: '' }))
    packages = r.stdout.split('\n')
      .filter(l => l && l.includes('[') && l.includes(']'))
      .map(l => {
        const m = l.match(/^(.+?)\/\S+\s+(\S+)\s+/)
        return m ? { name: m[1], version: m[2], repo: '' } : null
      })
      .filter(Boolean)
  }

  res.json({ packages, package_manager: pm })
})

// POST /api/serverconfig/updates/settings
router.post('/settings',
  body('auto_security').optional().isBoolean(),
  body('auto_all').optional().isBoolean(),
  body('notify_email').optional().isEmail().optional({ nullable: true }),
  body('nixpanel_check').optional().isBoolean(),
  body('nixpanel_auto_minor').optional().isBoolean(),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const map = {
      auto_security: 'updates_auto_security',
      auto_all: 'updates_auto_all',
      notify_email: 'updates_notify_email',
      nixpanel_check: 'updates_nixpanel_check',
      nixpanel_auto_minor: 'updates_nixpanel_auto_minor',
    }
    const updated = {}
    for (const [bodyKey, settingKey] of Object.entries(map)) {
      if (req.body[bodyKey] !== undefined) {
        setSetting(settingKey, req.body[bodyKey])
        updated[settingKey] = req.body[bodyKey]
      }
    }
    auditLog(req.user.username, 'update_update_settings', 'settings', null, updated, req.ip)
    res.json({ success: true })
  }
)

// GET /api/serverconfig/updates/nixpanel - check for NixPanel updates
router.get('/nixpanel', (req, res) => {
  // Placeholder - in production this would check a version endpoint
  res.json({
    current_version: NIXPANEL_CURRENT_VERSION,
    latest_version: NIXPANEL_CURRENT_VERSION,
    up_to_date: true,
    changelog: [],
  })
})

module.exports = router
