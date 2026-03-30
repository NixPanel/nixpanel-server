const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { authMiddleware } = require('../middleware/auth')
const { getDb, auditLog } = require('../db/database')
const { run } = require('../utils/linux')
const { checkPostfixConfig, getQueueStats, getSPFRecord, getDMARCRecord } = require('../utils/email')

router.use(authMiddleware)

// GET /api/email/status - email server status
router.get('/status', async (req, res) => {
  const [postfix, dovecot] = await Promise.all([
    run('systemctl', ['is-active', 'postfix']),
    run('systemctl', ['is-active', 'dovecot']),
  ])

  let queueStats = { empty: true, queueSize: 0 }
  try { queueStats = await getQueueStats() } catch {}

  res.json({
    postfix: { active: postfix.stdout === 'active' },
    dovecot: { active: dovecot.stdout === 'active' },
    queue: queueStats,
  })
})

// GET /api/email/domains - email-enabled domains
router.get('/domains', (req, res) => {
  const db = getDb()
  const domains = db.prepare(`
    SELECT a.id, a.username, a.domain, a.email, a.status,
           a.max_email_accounts
    FROM accounts a
    WHERE a.status = 'active'
    ORDER BY a.domain
  `).all()
  res.json(domains)
})

// GET /api/email/queue - postfix mail queue
router.get('/queue', async (req, res) => {
  try {
    const stats = await getQueueStats()
    res.json(stats)
  } catch (err) {
    res.json({ error: err.message, empty: true, queueSize: 0 })
  }
})

// POST /api/email/queue/flush - flush mail queue
router.post('/queue/flush', async (req, res) => {
  const result = await run('postfix', ['flush'])
  auditLog(req.user.username, 'flush_mail_queue', 'email', null, {}, req.ip)
  res.json({ success: result.code === 0, output: result.stdout })
})

// GET /api/email/config/:domain - email config for domain
router.get('/config/:domain',
  param('domain').trim().notEmpty(),
  (req, res) => {
    const db = getDb()
    const account = db.prepare('SELECT * FROM accounts WHERE domain = ?').get(req.params.domain)
    if (!account) return res.status(404).json({ error: 'Domain not found' })

    const ip = account.ip_address || '127.0.0.1'
    res.json({
      domain: account.domain,
      mx_record: `mail.${account.domain}`,
      spf_record: getSPFRecord(account.domain, ip),
      dmarc_record: getDMARCRecord(account.domain, `postmaster@${account.domain}`),
      dkim_selector: 'default',
      config: {
        imap: { host: `mail.${account.domain}`, port: 993, ssl: true },
        smtp: { host: `mail.${account.domain}`, port: 587, starttls: true },
        pop3: { host: `mail.${account.domain}`, port: 995, ssl: true },
      },
    })
  }
)

// POST /api/email/test-config - test postfix config
router.post('/test-config', async (req, res) => {
  const valid = await checkPostfixConfig()
  res.json({ valid })
})

// GET /api/email/logs - recent mail logs
router.get('/logs', async (req, res) => {
  const result = await run('systemctl', ['status', 'postfix', '--no-pager', '-n', '30'])
  res.json({ logs: result.stdout + result.stderr })
})

module.exports = router
