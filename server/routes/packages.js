const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')

router.use(authMiddleware)

// GET /api/packages
router.get('/', (req, res) => {
  const db = getDb()
  const packages = db.prepare(`
    SELECT p.*, COUNT(a.id) as accounts_count
    FROM packages p
    LEFT JOIN accounts a ON a.package_id = p.id AND a.status != 'terminated'
    GROUP BY p.id
    ORDER BY p.name
  `).all()
  res.json(packages)
})

// GET /api/packages/:id
router.get('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(req.params.id)
  if (!pkg) return res.status(404).json({ error: 'Package not found' })
  res.json(pkg)
})

// POST /api/packages
router.post('/',
  body('name').trim().notEmpty().isLength({ max: 64 }),
  body('description').optional().trim().isLength({ max: 255 }),
  body('disk_limit_mb').isInt({ min: 0 }),
  body('bandwidth_limit_mb').isInt({ min: 0 }),
  body('max_databases').isInt({ min: 0 }),
  body('max_email_accounts').isInt({ min: 0 }),
  body('max_subdomains').isInt({ min: 0 }),
  body('max_ftp_accounts').isInt({ min: 0 }),
  body('php_version').optional().isIn(['7.4', '8.0', '8.1', '8.2', '8.3']),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const existing = db.prepare('SELECT id FROM packages WHERE name = ?').get(req.body.name)
    if (existing) return res.status(409).json({ error: 'Package name already exists' })

    const result = db.prepare(`
      INSERT INTO packages (name, description, disk_limit_mb, bandwidth_limit_mb,
        max_databases, max_email_accounts, max_subdomains, max_ftp_accounts, php_version)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.body.name, req.body.description || null,
      req.body.disk_limit_mb, req.body.bandwidth_limit_mb,
      req.body.max_databases, req.body.max_email_accounts,
      req.body.max_subdomains, req.body.max_ftp_accounts,
      req.body.php_version || '8.2'
    )

    auditLog(req.user.username, 'create_package', 'package', result.lastInsertRowid, req.body, req.ip)
    res.status(201).json(db.prepare('SELECT * FROM packages WHERE id = ?').get(result.lastInsertRowid))
  }
)

// PUT /api/packages/:id
router.put('/:id',
  param('id').isInt(),
  body('name').optional().trim().notEmpty().isLength({ max: 64 }),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(req.params.id)
    if (!pkg) return res.status(404).json({ error: 'Package not found' })

    const allowed = ['name', 'description', 'disk_limit_mb', 'bandwidth_limit_mb',
                     'max_databases', 'max_email_accounts', 'max_subdomains',
                     'max_ftp_accounts', 'php_version']
    const updates = {}
    for (const field of allowed) {
      if (req.body[field] !== undefined) updates[field] = req.body[field]
    }

    if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Nothing to update' })

    const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ')
    db.prepare(`UPDATE packages SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.id)

    auditLog(req.user.username, 'update_package', 'package', req.params.id, updates, req.ip)
    res.json(db.prepare('SELECT * FROM packages WHERE id = ?').get(req.params.id))
  }
)

// DELETE /api/packages/:id
router.delete('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const pkg = db.prepare('SELECT * FROM packages WHERE id = ?').get(req.params.id)
  if (!pkg) return res.status(404).json({ error: 'Package not found' })

  const inUse = db.prepare(`SELECT COUNT(*) as count FROM accounts WHERE package_id = ? AND status != 'terminated'`).get(req.params.id)
  if (inUse.count > 0) {
    return res.status(400).json({ error: `Package is in use by ${inUse.count} active accounts` })
  }

  db.prepare('DELETE FROM packages WHERE id = ?').run(req.params.id)
  auditLog(req.user.username, 'delete_package', 'package', req.params.id, { name: pkg.name }, req.ip)
  res.json({ message: 'Package deleted' })
})

module.exports = router
