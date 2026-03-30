const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { authMiddleware } = require('../middleware/auth')
const { auditLog, getDb } = require('../db/database')
const { run } = require('../utils/linux')

router.use(authMiddleware)

const PHP_VERSIONS = ['7.4', '8.0', '8.1', '8.2', '8.3']

// GET /api/php/versions - list installed PHP versions
router.get('/versions', async (req, res) => {
  const versions = await Promise.all(
    PHP_VERSIONS.map(async (v) => {
      const result = await run('php' + v, ['--version'])
      const installed = result.code === 0
      return {
        version: v,
        installed,
        output: installed ? result.stdout.split('\n')[0] : null,
      }
    })
  )
  // Also check default php
  const defaultResult = await run('php', ['--version'])
  const defaultVersion = defaultResult.stdout.match(/PHP (\d+\.\d+)/)?.[1] || 'unknown'

  res.json({ versions, defaultVersion })
})

// GET /api/php/config/:version - get php.ini settings
router.get('/config/:version',
  param('version').isIn(PHP_VERSIONS),
  async (req, res) => {
    const v = req.params.version
    const result = await run(`php${v}`, ['--ini'])
    if (result.code !== 0) {
      return res.status(404).json({ error: `PHP ${v} not found` })
    }
    res.json({ version: v, iniInfo: result.stdout })
  }
)

// GET /api/php/accounts - accounts grouped by PHP version
router.get('/accounts', (req, res) => {
  const db = getDb()
  const grouped = {}
  for (const v of PHP_VERSIONS) {
    const accounts = db.prepare(`
      SELECT id, username, domain, status FROM accounts
      WHERE php_version = ? AND status != 'terminated'
      ORDER BY domain
    `).all(v)
    grouped[v] = accounts
  }
  res.json(grouped)
})

// PUT /api/php/accounts/:accountId - change PHP version for account
router.put('/accounts/:accountId',
  param('accountId').isInt(),
  body('php_version').isIn(PHP_VERSIONS),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.accountId)
    if (!account) return res.status(404).json({ error: 'Account not found' })

    const oldVersion = account.php_version
    db.prepare('UPDATE accounts SET php_version = ? WHERE id = ?').run(req.body.php_version, req.params.accountId)

    auditLog(req.user.username, 'change_php_version', 'account', req.params.accountId, {
      username: account.username,
      domain: account.domain,
      from: oldVersion,
      to: req.body.php_version,
    }, req.ip)

    res.json({ message: `PHP version changed to ${req.body.php_version}`, domain: account.domain })
  }
)

// GET /api/php/extensions/:version - list PHP extensions
router.get('/extensions/:version', param('version').isIn(PHP_VERSIONS), async (req, res) => {
  const result = await run(`php${req.params.version}`, ['-m'])
  if (result.code !== 0) {
    return res.status(404).json({ error: `PHP ${req.params.version} not found` })
  }
  const extensions = result.stdout.split('\n').filter(l => l && !l.startsWith('['))
  res.json({ version: req.params.version, extensions })
})

module.exports = router
