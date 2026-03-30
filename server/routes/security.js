const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')
const { run, getOpenPorts } = require('../utils/linux')

router.use(authMiddleware)

// GET /api/security/overview - security summary
router.get('/overview', async (req, res) => {
  const db = getDb()
  const recentEvents = db.prepare(`
    SELECT * FROM security_events ORDER BY created_at DESC LIMIT 20
  `).all()
  const blockedIPs = db.prepare(`SELECT COUNT(*) as count FROM blocked_ips`).get()
  const whitelistedIPs = db.prepare(`SELECT COUNT(*) as count FROM whitelisted_ips`).get()
  const criticalEvents = db.prepare(`
    SELECT COUNT(*) as count FROM security_events WHERE severity = 'critical' AND resolved = 0
  `).get()
  const failedLogins = db.prepare(`
    SELECT COUNT(*) as count FROM security_events
    WHERE event_type = 'failed_login' AND created_at > datetime('now', '-24 hours')
  `).get()

  // Security score calculation
  let score = 100
  if (criticalEvents.count > 0) score -= 30
  if (failedLogins.count > 10) score -= 20
  if (failedLogins.count > 50) score -= 20

  const [fail2banStatus, sshStatus, firewallStatus] = await Promise.all([
    run('systemctl', ['is-active', 'fail2ban']).catch(() => ({ stdout: 'unknown' })),
    run('systemctl', ['is-active', 'sshd']).catch(() => ({ stdout: 'unknown' })),
    run('systemctl', ['is-active', 'firewalld']).catch(() => ({ stdout: 'unknown' })),
  ])

  res.json({
    score: Math.max(score, 0),
    recentEvents,
    blockedIPs: blockedIPs.count,
    whitelistedIPs: whitelistedIPs.count,
    criticalEvents: criticalEvents.count,
    failedLoginsLast24h: failedLogins.count,
    services: {
      fail2ban: fail2banStatus.stdout === 'active',
      sshd: sshStatus.stdout === 'active',
      firewall: firewallStatus.stdout === 'active',
    },
  })
})

// GET /api/security/events
router.get('/events', (req, res) => {
  const db = getDb()
  const limit = Math.min(parseInt(req.query.limit) || 50, 200)
  const severity = req.query.severity
  let query = 'SELECT * FROM security_events'
  const params = []
  if (severity) { query += ' WHERE severity = ?'; params.push(severity) }
  query += ' ORDER BY created_at DESC LIMIT ?'
  params.push(limit)
  res.json(db.prepare(query).all(...params))
})

// GET /api/security/blocked-ips
router.get('/blocked-ips', (req, res) => {
  const db = getDb()
  res.json(db.prepare('SELECT * FROM blocked_ips ORDER BY created_at DESC').all())
})

// POST /api/security/blocked-ips - block an IP
router.post('/blocked-ips',
  body('ip_address').isIP(),
  body('reason').optional().trim().isLength({ max: 255 }),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const { ip_address, reason } = req.body

    const existing = db.prepare('SELECT id FROM blocked_ips WHERE ip_address = ?').get(ip_address)
    if (existing) return res.status(409).json({ error: 'IP already blocked' })

    db.prepare(`
      INSERT INTO blocked_ips (ip_address, reason, blocked_by) VALUES (?, ?, ?)
    `).run(ip_address, reason || 'Manual block', req.user.username)

    // Try to block with firewalld
    try {
      await run('firewall-cmd', ['--add-rich-rule', `rule family=ipv4 source address=${ip_address} reject`])
    } catch {}

    db.prepare(`
      INSERT INTO security_events (event_type, severity, source_ip, description)
      VALUES ('ip_blocked', 'info', ?, ?)
    `).run(ip_address, `IP blocked by ${req.user.username}: ${reason || 'Manual block'}`)

    auditLog(req.user.username, 'block_ip', 'ip', ip_address, { reason }, req.ip)
    res.status(201).json({ message: 'IP blocked', ip_address })
  }
)

// DELETE /api/security/blocked-ips/:id - unblock IP
router.delete('/blocked-ips/:id', param('id').isInt(), async (req, res) => {
  const db = getDb()
  const entry = db.prepare('SELECT * FROM blocked_ips WHERE id = ?').get(req.params.id)
  if (!entry) return res.status(404).json({ error: 'Entry not found' })

  try {
    await run('firewall-cmd', ['--remove-rich-rule', `rule family=ipv4 source address=${entry.ip_address} reject`])
  } catch {}

  db.prepare('DELETE FROM blocked_ips WHERE id = ?').run(req.params.id)
  auditLog(req.user.username, 'unblock_ip', 'ip', entry.ip_address, {}, req.ip)
  res.json({ message: 'IP unblocked' })
})

// GET /api/security/whitelisted-ips
router.get('/whitelisted-ips', (req, res) => {
  const db = getDb()
  res.json(db.prepare('SELECT * FROM whitelisted_ips ORDER BY created_at DESC').all())
})

// POST /api/security/whitelisted-ips
router.post('/whitelisted-ips',
  body('ip_address').isIP(),
  body('description').optional().trim().isLength({ max: 255 }),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const { ip_address, description } = req.body
    const existing = db.prepare('SELECT id FROM whitelisted_ips WHERE ip_address = ?').get(ip_address)
    if (existing) return res.status(409).json({ error: 'IP already whitelisted' })

    db.prepare('INSERT INTO whitelisted_ips (ip_address, description) VALUES (?, ?)').run(ip_address, description || null)
    auditLog(req.user.username, 'whitelist_ip', 'ip', ip_address, { description }, req.ip)
    res.status(201).json({ message: 'IP whitelisted' })
  }
)

// DELETE /api/security/whitelisted-ips/:id
router.delete('/whitelisted-ips/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  db.prepare('DELETE FROM whitelisted_ips WHERE id = ?').run(req.params.id)
  res.json({ message: 'IP removed from whitelist' })
})

// GET /api/security/ports - open ports
router.get('/ports', async (req, res) => {
  try {
    const output = await getOpenPorts()
    res.json({ output })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/security/fail2ban - Fail2Ban status
router.get('/fail2ban', async (req, res) => {
  try {
    const [status, jails] = await Promise.all([
      run('fail2ban-client', ['status']),
      run('fail2ban-client', ['status']),
    ])
    res.json({ status: status.stdout, jails: jails.stdout })
  } catch (err) {
    res.json({ status: 'unavailable', error: err.message })
  }
})

// POST /api/security/events/:id/resolve
router.post('/events/:id/resolve', param('id').isInt(), (req, res) => {
  const db = getDb()
  db.prepare('UPDATE security_events SET resolved = 1 WHERE id = ?').run(req.params.id)
  res.json({ message: 'Event resolved' })
})

module.exports = router
