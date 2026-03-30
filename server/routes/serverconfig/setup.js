const express = require('express')
const router = express.Router()
const os = require('os')
const { body, validationResult } = require('express-validator')
const { getDb, auditLog, getSetting, setSetting, getAllSettings } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { run } = require('../../utils/linux')

router.use(authMiddleware)

// GET /api/serverconfig/setup
router.get('/', (req, res) => {
  const s = getAllSettings()
  res.json({
    setup_complete: s.setup_complete === 'true',
    hostname: s.hostname || os.hostname(),
    primary_ns: s.primary_ns || '',
    secondary_ns: s.secondary_ns || '',
    contact_email: s.contact_email || '',
    default_php: s.default_php || '8.2',
    default_webserver: s.default_webserver || 'apache',
    notify_on_login: s.notify_on_login === 'true',
    notify_on_account_create: s.notify_on_account_create === 'true',
  })
})

// POST /api/serverconfig/setup
router.post('/',
  body('hostname').optional().trim().isLength({ min: 1, max: 253 }).matches(/^[a-zA-Z0-9.\-]+$/),
  body('primary_ns').optional().trim().isLength({ max: 253 }),
  body('secondary_ns').optional().trim().isLength({ max: 253 }),
  body('contact_email').optional().isEmail().normalizeEmail(),
  body('default_php').optional().isIn(['7.4', '8.0', '8.1', '8.2', '8.3']),
  body('default_webserver').optional().isIn(['apache', 'nginx']),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const fields = ['hostname', 'primary_ns', 'secondary_ns', 'contact_email',
                    'default_php', 'default_webserver', 'notify_on_login', 'notify_on_account_create']
    for (const field of fields) {
      if (req.body[field] !== undefined) setSetting(field, req.body[field])
    }

    if (req.body.hostname) {
      try { await run('hostnamectl', ['set-hostname', req.body.hostname]) } catch {}
    }

    if (req.body.complete === true) {
      setSetting('setup_complete', 'true')
    }

    auditLog(req.user.username, 'update_setup', 'settings', null, {
      fields: Object.keys(req.body),
    }, req.ip)

    res.json({ success: true, setup_complete: getSetting('setup_complete') === 'true' })
  }
)

// POST /api/serverconfig/setup/complete
router.post('/complete', (req, res) => {
  setSetting('setup_complete', 'true')
  auditLog(req.user.username, 'complete_setup', 'settings', null, {}, req.ip)
  res.json({ success: true })
})

// POST /api/serverconfig/setup/reset
router.post('/reset', (req, res) => {
  setSetting('setup_complete', 'false')
  res.json({ success: true })
})

module.exports = router
