const express = require('express')
const router = express.Router()
const fs = require('fs')
const { body, validationResult } = require('express-validator')
const { auditLog, getSetting, setSetting } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { run } = require('../../utils/linux')

router.use(authMiddleware)

async function getFstabEntries() {
  try {
    const content = await fs.promises.readFile('/etc/fstab', 'utf8')
    return content.split('\n')
      .filter(l => l && !l.startsWith('#'))
      .map(l => {
        const [device, mount, fstype, options] = l.split(/\s+/)
        if (!device || !mount) return null
        const opts = (options || '').split(',')
        return {
          device, mount, fstype,
          options: options || '',
          has_usrquota: opts.includes('usrquota'),
          has_grpquota: opts.includes('grpquota'),
        }
      })
      .filter(Boolean)
  } catch { return [] }
}

// GET /api/serverconfig/quota
router.get('/', async (req, res) => {
  const fstab = await getFstabEntries()

  // Check quotaon status
  const quotaOnResult = await run('quotaon', ['-p', '-a']).catch(() => ({ stdout: '', code: 1 }))
  const repquotaResult = await run('repquota', ['-a']).catch(() => ({ stdout: '', code: 1 }))

  res.json({
    quota_enabled: getSetting('quota_enabled') === 'true',
    filesystems: fstab.map(f => ({
      ...f,
      quota_active: quotaOnResult.stdout.includes(f.mount),
    })),
    repquota: repquotaResult.stdout || null,
    grace_period_days: parseInt(getSetting('quota_grace_period_days') || '7'),
    warning_threshold_pct: parseInt(getSetting('quota_warning_threshold_pct') || '90'),
  })
})

// POST /api/serverconfig/quota/enable
router.post('/enable',
  body('filesystem').trim().notEmpty().matches(/^\/[\/a-zA-Z0-9_.-]*$/),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const { filesystem } = req.body

    // Run quotacheck and quotaon
    const check = await run('quotacheck', ['-cug', filesystem])
    const on = await run('quotaon', [filesystem])

    if (on.code !== 0) {
      return res.status(500).json({ error: on.stderr || 'Failed to enable quota', output: check.stdout })
    }

    setSetting('quota_enabled', 'true')
    auditLog(req.user.username, 'enable_quota', 'system', filesystem, {}, req.ip)
    res.json({ success: true, output: check.stdout + '\n' + on.stdout })
  }
)

// POST /api/serverconfig/quota/disable
router.post('/disable',
  body('filesystem').trim().notEmpty().matches(/^\/[\/a-zA-Z0-9_.-]*$/),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const result = await run('quotaoff', [req.body.filesystem])
    setSetting('quota_enabled', 'false')
    auditLog(req.user.username, 'disable_quota', 'system', req.body.filesystem, {}, req.ip)
    res.json({ success: result.code === 0, output: result.stdout })
  }
)

// POST /api/serverconfig/quota/settings
router.post('/settings', (req, res) => {
  const { grace_period_days, warning_threshold_pct } = req.body
  if (grace_period_days) setSetting('quota_grace_period_days', Math.max(1, parseInt(grace_period_days) || 7))
  if (warning_threshold_pct) setSetting('quota_warning_threshold_pct', Math.min(100, parseInt(warning_threshold_pct) || 90))
  res.json({ success: true })
})

// GET /api/serverconfig/quota/report
router.get('/report', async (req, res) => {
  const result = await run('repquota', ['-a'])
  res.json({ output: result.stdout || result.stderr, code: result.code })
})

module.exports = router
