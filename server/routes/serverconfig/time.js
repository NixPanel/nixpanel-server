const express = require('express')
const router = express.Router()
const fs = require('fs')
const { body, validationResult } = require('express-validator')
const { auditLog } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { run } = require('../../utils/linux')

router.use(authMiddleware)

async function getTimedatectlStatus() {
  const result = await run('timedatectl', ['show', '--no-pager'])
  const info = {}
  for (const line of result.stdout.split('\n')) {
    const [k, ...v] = line.split('=')
    if (k && v.length) info[k.trim()] = v.join('=').trim()
  }
  return info
}

async function getNTPServers() {
  const paths = ['/etc/chrony.conf', '/etc/chrony/chrony.conf', '/etc/ntp.conf']
  for (const p of paths) {
    try {
      const content = await fs.promises.readFile(p, 'utf8')
      const servers = []
      for (const line of content.split('\n')) {
        const m = line.match(/^(server|pool)\s+(\S+)/)
        if (m) servers.push({ type: m[1], address: m[2] })
      }
      return { servers, configFile: p }
    } catch {}
  }
  return { servers: [], configFile: null }
}

// GET /api/serverconfig/time
router.get('/', async (req, res) => {
  try {
    const [tdStatus, ntpInfo] = await Promise.all([
      getTimedatectlStatus(),
      getNTPServers(),
    ])

    // Get chrony tracking
    let syncStatus = null
    const chronyResult = await run('chronyc', ['tracking'])
    if (chronyResult.code === 0) {
      syncStatus = chronyResult.stdout
    }

    res.json({
      datetime: tdStatus.TimeUSec
        ? new Date(parseInt(tdStatus.TimeUSec) / 1000).toISOString()
        : new Date().toISOString(),
      timezone: tdStatus.Timezone || 'UTC',
      ntp_enabled: tdStatus.NTP === 'yes',
      ntp_synchronized: tdStatus.NTPSynchronized === 'yes',
      rtc_time: tdStatus.RTCTimeUSec,
      ntp_servers: ntpInfo.servers,
      ntp_config_file: ntpInfo.configFile,
      chrony_tracking: syncStatus,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/serverconfig/time/timezone
router.post('/timezone',
  body('timezone').trim().notEmpty().isLength({ max: 64 }).matches(/^[A-Za-z/_+-]+$/),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const result = await run('timedatectl', ['set-timezone', req.body.timezone])
    if (result.code !== 0) {
      return res.status(400).json({ error: result.stderr || 'Invalid timezone' })
    }

    auditLog(req.user.username, 'set_timezone', 'system', null, { timezone: req.body.timezone }, req.ip)
    res.json({ success: true, timezone: req.body.timezone })
  }
)

// POST /api/serverconfig/time/ntp
router.post('/ntp',
  body('enabled').isBoolean(),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const flag = req.body.enabled ? 'true' : 'false'
    const result = await run('timedatectl', ['set-ntp', flag])

    auditLog(req.user.username, 'set_ntp', 'system', null, { enabled: req.body.enabled }, req.ip)
    res.json({ success: result.code === 0, output: result.stdout })
  }
)

// POST /api/serverconfig/time/sync
router.post('/sync', async (req, res) => {
  // Try chronyc makestep first, fall back to ntpdate
  let result = await run('chronyc', ['makestep'])
  if (result.code !== 0) {
    result = await run('ntpdate', ['-u', 'pool.ntp.org'])
  }

  auditLog(req.user.username, 'sync_ntp', 'system', null, { output: result.stdout }, req.ip)
  res.json({ success: result.code === 0, output: result.stdout + result.stderr })
})

// GET /api/serverconfig/time/timezones - list all timezones
router.get('/timezones', async (req, res) => {
  const result = await run('timedatectl', ['list-timezones'])
  const zones = result.stdout.split('\n').filter(Boolean)
  res.json(zones)
})

module.exports = router
