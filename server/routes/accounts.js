const express = require('express')
const router = express.Router()
const bcrypt = require('bcryptjs')
const { body, param, query, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')
const {
  createSystemUser,
  deleteSystemUser,
  createHomeStructure,
  lockUser,
  unlockUser,
} = require('../utils/linux')
const { generateZoneFile, writeZoneFile, isValidDomain } = require('../utils/dns')

router.use(authMiddleware)

// GET /api/accounts - list all accounts
router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().trim().isLength({ max: 100 }),
  query('status').optional().isIn(['active', 'suspended', 'terminated']),
  (req, res) => {
    const db = getDb()
    const page = parseInt(req.query.page) || 1
    const limit = parseInt(req.query.limit) || 25
    const offset = (page - 1) * limit
    const search = req.query.search || ''
    const status = req.query.status || ''

    let where = 'WHERE 1=1'
    const params = []

    if (search) {
      where += ' AND (a.username LIKE ? OR a.domain LIKE ? OR a.email LIKE ?)'
      params.push(`%${search}%`, `%${search}%`, `%${search}%`)
    }
    if (status) {
      where += ' AND a.status = ?'
      params.push(status)
    }

    const total = db.prepare(`
      SELECT COUNT(*) as count FROM accounts a ${where}
    `).get(...params)

    const accounts = db.prepare(`
      SELECT a.*, p.name as package_name, r.username as reseller_name
      FROM accounts a
      LEFT JOIN packages p ON a.package_id = p.id
      LEFT JOIN resellers r ON a.reseller_id = r.id
      ${where}
      ORDER BY a.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset)

    res.json({
      accounts: accounts.map(a => ({
        ...a,
        password_hash: undefined,
        diskPercent: a.disk_limit_mb > 0 ? Math.round((a.disk_used_mb / a.disk_limit_mb) * 100) : 0,
        bandwidthPercent: a.bandwidth_limit_mb > 0
          ? Math.round((a.bandwidth_used_mb / a.bandwidth_limit_mb) * 100) : 0,
      })),
      pagination: {
        page,
        limit,
        total: total.count,
        pages: Math.ceil(total.count / limit),
      },
    })
  }
)

// GET /api/accounts/stats
router.get('/stats', (req, res) => {
  const db = getDb()
  const stats = db.prepare(`
    SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active,
      SUM(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END) as suspended,
      SUM(CASE WHEN status = 'terminated' THEN 1 ELSE 0 END) as terminated,
      SUM(disk_used_mb) as total_disk_used,
      SUM(bandwidth_used_mb) as total_bandwidth_used
    FROM accounts
  `).get()
  res.json(stats)
})

// GET /api/accounts/:id
router.get('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const account = db.prepare(`
    SELECT a.*, p.name as package_name, p.disk_limit_mb as pkg_disk,
           p.bandwidth_limit_mb as pkg_bw, r.username as reseller_name
    FROM accounts a
    LEFT JOIN packages p ON a.package_id = p.id
    LEFT JOIN resellers r ON a.reseller_id = r.id
    WHERE a.id = ?
  `).get(req.params.id)

  if (!account) return res.status(404).json({ error: 'Account not found' })
  delete account.password_hash
  res.json(account)
})

// POST /api/accounts - create new account
router.post('/',
  body('username').trim().matches(/^[a-z][a-z0-9_-]{0,31}$/).withMessage('Invalid username format'),
  body('domain').trim().custom(d => isValidDomain(d)).withMessage('Invalid domain name'),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8, max: 128 }),
  body('package_id').optional().isInt(),
  body('ip_address').optional().isIP(),
  body('php_version').optional().isIn(['7.4', '8.0', '8.1', '8.2', '8.3']),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const {
      username, domain, email, password,
      package_id, ip_address, php_version = '8.2',
      disk_limit_mb, bandwidth_limit_mb,
    } = req.body

    const db = getDb()

    // Check uniqueness
    if (db.prepare('SELECT id FROM accounts WHERE username = ?').get(username)) {
      return res.status(409).json({ error: 'Username already exists' })
    }
    if (db.prepare('SELECT id FROM accounts WHERE domain = ?').get(domain)) {
      return res.status(409).json({ error: 'Domain already exists' })
    }

    // Get package details
    let pkg = null
    if (package_id) {
      pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(package_id)
    }

    const homeDir = `${process.env.HOME_BASE || '/home'}/${username}`
    const docRoot = `${homeDir}/public_html`
    const passwordHash = await bcrypt.hash(password, 12)

    // Create system user
    try {
      await createSystemUser(username, homeDir)
    } catch (err) {
      console.warn('[accounts] System user creation failed (non-fatal in dev):', err.message)
    }

    // Create home structure
    try {
      await createHomeStructure(username, homeDir, domain)
    } catch (err) {
      console.warn('[accounts] Home structure creation failed (non-fatal in dev):', err.message)
    }

    // Create DNS zone
    const primaryIp = ip_address || db.prepare('SELECT ip_address FROM ip_addresses WHERE is_primary = 1').get()?.ip_address || '127.0.0.1'
    const zoneContent = generateZoneFile(domain, primaryIp)
    let zoneFilePath = null
    try {
      zoneFilePath = await writeZoneFile(domain, zoneContent)
    } catch (err) {
      console.warn('[accounts] DNS zone creation failed (non-fatal):', err.message)
    }

    const stmt = db.prepare(`
      INSERT INTO accounts (
        username, domain, email, password_hash, package_id,
        status, disk_limit_mb, disk_used_mb,
        bandwidth_limit_mb, bandwidth_used_mb,
        max_databases, max_email_accounts, max_subdomains,
        ip_address, document_root, home_dir, php_version
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, 0, ?, 0, ?, ?, ?, ?, ?, ?, ?)
    `)

    const result = stmt.run(
      username, domain, email, passwordHash, package_id || null,
      disk_limit_mb || pkg?.disk_limit_mb || 10240,
      bandwidth_limit_mb || pkg?.bandwidth_limit_mb || 102400,
      pkg?.max_databases || 10,
      pkg?.max_email_accounts || 20,
      pkg?.max_subdomains || 25,
      primaryIp,
      docRoot,
      homeDir,
      php_version
    )

    // Create DNS zone record
    if (result.lastInsertRowid) {
      db.prepare(`
        INSERT INTO dns_zones (domain, account_id, zone_file_path, status)
        VALUES (?, ?, ?, 'active')
      `).run(domain, result.lastInsertRowid, zoneFilePath)
    }

    auditLog(req.user.username, 'create_account', 'account', result.lastInsertRowid, {
      username, domain, email,
    }, req.ip)

    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(result.lastInsertRowid)
    delete account.password_hash
    res.status(201).json(account)
  }
)

// PUT /api/accounts/:id - update account
router.put('/:id',
  param('id').isInt(),
  body('email').optional().isEmail(),
  body('package_id').optional().isInt(),
  body('disk_limit_mb').optional().isInt({ min: 0 }),
  body('bandwidth_limit_mb').optional().isInt({ min: 0 }),
  body('php_version').optional().isIn(['7.4', '8.0', '8.1', '8.2', '8.3']),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id)
    if (!account) return res.status(404).json({ error: 'Account not found' })

    const allowed = ['email', 'package_id', 'disk_limit_mb', 'bandwidth_limit_mb',
                     'max_databases', 'max_email_accounts', 'max_subdomains', 'php_version']
    const updates = {}
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field]
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' })
    }

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ')
    db.prepare(`UPDATE accounts SET ${setClauses} WHERE id = ?`)
      .run(...Object.values(updates), req.params.id)

    auditLog(req.user.username, 'update_account', 'account', req.params.id, updates, req.ip)

    const updated = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id)
    delete updated.password_hash
    res.json(updated)
  }
)

// POST /api/accounts/:id/suspend
router.post('/:id/suspend', param('id').isInt(), async (req, res) => {
  const db = getDb()
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id)
  if (!account) return res.status(404).json({ error: 'Account not found' })
  if (account.status === 'suspended') return res.status(400).json({ error: 'Already suspended' })

  try { await lockUser(account.username) } catch {}

  db.prepare(`
    UPDATE accounts SET status = 'suspended', suspended_at = datetime('now') WHERE id = ?
  `).run(req.params.id)

  auditLog(req.user.username, 'suspend_account', 'account', req.params.id, {
    username: account.username, reason: req.body.reason,
  }, req.ip)

  res.json({ message: 'Account suspended' })
})

// POST /api/accounts/:id/unsuspend
router.post('/:id/unsuspend', param('id').isInt(), async (req, res) => {
  const db = getDb()
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id)
  if (!account) return res.status(404).json({ error: 'Account not found' })

  try { await unlockUser(account.username) } catch {}

  db.prepare(`
    UPDATE accounts SET status = 'active', suspended_at = NULL WHERE id = ?
  `).run(req.params.id)

  auditLog(req.user.username, 'unsuspend_account', 'account', req.params.id, {
    username: account.username,
  }, req.ip)

  res.json({ message: 'Account unsuspended' })
})

// DELETE /api/accounts/:id - terminate account
router.delete('/:id', param('id').isInt(), async (req, res) => {
  const db = getDb()
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id)
  if (!account) return res.status(404).json({ error: 'Account not found' })

  const removeFiles = req.query.removeFiles === 'true'

  try { await deleteSystemUser(account.username, removeFiles) } catch {}

  db.prepare(`
    UPDATE accounts SET status = 'terminated', terminated_at = datetime('now') WHERE id = ?
  `).run(req.params.id)

  auditLog(req.user.username, 'terminate_account', 'account', req.params.id, {
    username: account.username, domain: account.domain, removeFiles,
  }, req.ip)

  res.json({ message: 'Account terminated' })
})

// POST /api/accounts/bulk - bulk actions
router.post('/bulk',
  body('ids').isArray().notEmpty(),
  body('action').isIn(['suspend', 'unsuspend', 'terminate']),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const { ids, action } = req.body
    const db = getDb()
    const results = { success: [], failed: [] }

    for (const id of ids) {
      const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(id)
      if (!account) { results.failed.push({ id, reason: 'Not found' }); continue }

      try {
        if (action === 'suspend') {
          await lockUser(account.username).catch(() => {})
          db.prepare(`UPDATE accounts SET status='suspended', suspended_at=datetime('now') WHERE id=?`).run(id)
        } else if (action === 'unsuspend') {
          await unlockUser(account.username).catch(() => {})
          db.prepare(`UPDATE accounts SET status='active', suspended_at=NULL WHERE id=?`).run(id)
        } else if (action === 'terminate') {
          await deleteSystemUser(account.username).catch(() => {})
          db.prepare(`UPDATE accounts SET status='terminated', terminated_at=datetime('now') WHERE id=?`).run(id)
        }
        results.success.push(id)
      } catch (err) {
        results.failed.push({ id, reason: err.message })
      }
    }

    auditLog(req.user.username, `bulk_${action}`, 'accounts', null, { ids, results }, req.ip)
    res.json(results)
  }
)

module.exports = router
