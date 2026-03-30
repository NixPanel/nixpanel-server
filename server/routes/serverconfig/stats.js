const express = require('express')
const router = express.Router()
const { body, validationResult } = require('express-validator')
const { getDb, auditLog, getSetting, setSetting, getAllSettings } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { run } = require('../../utils/linux')

router.use(authMiddleware)

async function checkTool(binary) {
  const r = await run('which', [binary]).catch(() => ({ code: 1 }))
  return r.code === 0
}

// GET /api/serverconfig/stats
router.get('/', async (req, res) => {
  const [awstatsInstalled, webalizerInstalled, goaccessInstalled] = await Promise.all([
    checkTool('awstats'),
    checkTool('webalizer'),
    checkTool('goaccess'),
  ])

  const s = getAllSettings()
  res.json({
    awstats: {
      installed: awstatsInstalled,
      enabled: s.awstats_enabled === 'true',
    },
    webalizer: {
      installed: webalizerInstalled,
      enabled: s.webalizer_enabled === 'true',
    },
    goaccess: {
      installed: goaccessInstalled,
      enabled: s.goaccess_enabled === 'true',
    },
    generation_schedule: s.stats_generation_schedule || 'daily',
  })
})

// POST /api/serverconfig/stats/settings
router.post('/settings',
  body('awstats_enabled').optional().isBoolean(),
  body('webalizer_enabled').optional().isBoolean(),
  body('goaccess_enabled').optional().isBoolean(),
  body('generation_schedule').optional().isIn(['hourly', 'daily', 'weekly', 'monthly']),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const allowed = ['awstats_enabled', 'webalizer_enabled', 'goaccess_enabled', 'stats_generation_schedule']
    const bodyMap = { generation_schedule: 'stats_generation_schedule' }
    const updated = {}

    for (const k of allowed) {
      const bodyKey = Object.entries(bodyMap).find(([bk, sk]) => sk === k)?.[0] || k
      if (req.body[bodyKey] !== undefined) {
        setSetting(k, req.body[bodyKey])
        updated[k] = req.body[bodyKey]
      }
    }

    auditLog(req.user.username, 'update_stats_settings', 'settings', null, updated, req.ip)
    res.json({ success: true, updated })
  }
)

// POST /api/serverconfig/stats/generate/:tool - manually trigger stats generation
router.post('/generate/:tool', async (req, res) => {
  const { tool } = req.params
  if (!['awstats', 'webalizer', 'goaccess'].includes(tool)) {
    return res.status(400).json({ error: 'Unknown stats tool' })
  }

  const installed = await checkTool(tool)
  if (!installed) return res.status(400).json({ error: `${tool} is not installed` })

  let result
  if (tool === 'goaccess') {
    result = await run('goaccess', ['--version'])
  } else if (tool === 'awstats') {
    result = await run('awstats', ['-version'])
  } else {
    result = await run('webalizer', ['-v'])
  }

  auditLog(req.user.username, `generate_stats_${tool}`, 'system', null, {}, req.ip)
  res.json({ success: true, output: result.stdout || result.stderr })
})

// GET /api/serverconfig/stats/domains - stats config per domain
router.get('/domains', (req, res) => {
  const db = getDb()
  const domains = db.prepare(`
    SELECT id, username, domain FROM accounts
    WHERE status = 'active' ORDER BY domain
  `).all()
  res.json(domains)
})

module.exports = router
