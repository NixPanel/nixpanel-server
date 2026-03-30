const express = require('express')
const router = express.Router()
const bcrypt = require('bcryptjs')
const { body, param, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')

router.use(authMiddleware)

// GET /api/resellers
router.get('/', (req, res) => {
  const db = getDb()
  const resellers = db.prepare(`
    SELECT r.*, COUNT(a.id) as accounts_count
    FROM resellers r
    LEFT JOIN accounts a ON a.reseller_id = r.id AND a.status != 'terminated'
    GROUP BY r.id
    ORDER BY r.created_at DESC
  `).all()
  res.json(resellers.map(r => ({ ...r, password_hash: undefined })))
})

// GET /api/resellers/:id
router.get('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const reseller = db.prepare('SELECT * FROM resellers WHERE id = ?').get(req.params.id)
  if (!reseller) return res.status(404).json({ error: 'Reseller not found' })
  delete reseller.password_hash
  res.json(reseller)
})

// GET /api/resellers/:id/accounts
router.get('/:id/accounts', param('id').isInt(), (req, res) => {
  const db = getDb()
  const accounts = db.prepare(`
    SELECT a.*, p.name as package_name FROM accounts a
    LEFT JOIN packages p ON a.package_id = p.id
    WHERE a.reseller_id = ? AND a.status != 'terminated'
    ORDER BY a.created_at DESC
  `).all(req.params.id)
  res.json(accounts.map(a => ({ ...a, password_hash: undefined })))
})

// POST /api/resellers
router.post('/',
  body('username').trim().matches(/^[a-z][a-z0-9_-]{0,31}$/),
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('max_accounts').optional().isInt({ min: 1 }),
  body('disk_limit_mb').optional().isInt({ min: 0 }),
  body('bandwidth_limit_mb').optional().isInt({ min: 0 }),
  body('can_oversell').optional().isBoolean(),
  body('white_label_name').optional().trim().isLength({ max: 64 }),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    if (db.prepare('SELECT id FROM resellers WHERE username = ?').get(req.body.username)) {
      return res.status(409).json({ error: 'Username already exists' })
    }

    const hash = await bcrypt.hash(req.body.password, 12)
    const result = db.prepare(`
      INSERT INTO resellers (username, email, password_hash, max_accounts,
        disk_limit_mb, bandwidth_limit_mb, can_oversell, white_label_name)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.body.username, req.body.email, hash,
      req.body.max_accounts || 50,
      req.body.disk_limit_mb || 102400,
      req.body.bandwidth_limit_mb || 1048576,
      req.body.can_oversell ? 1 : 0,
      req.body.white_label_name || null
    )

    auditLog(req.user.username, 'create_reseller', 'reseller', result.lastInsertRowid, {
      username: req.body.username,
    }, req.ip)

    const reseller = db.prepare('SELECT * FROM resellers WHERE id = ?').get(result.lastInsertRowid)
    delete reseller.password_hash
    res.status(201).json(reseller)
  }
)

// PUT /api/resellers/:id
router.put('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const reseller = db.prepare('SELECT * FROM resellers WHERE id = ?').get(req.params.id)
  if (!reseller) return res.status(404).json({ error: 'Reseller not found' })

  const allowed = ['email', 'max_accounts', 'disk_limit_mb', 'bandwidth_limit_mb',
                   'can_oversell', 'white_label_name', 'white_label_logo']
  const updates = {}
  for (const f of allowed) {
    if (req.body[f] !== undefined) updates[f] = req.body[f]
  }

  if (Object.keys(updates).length === 0) return res.status(400).json({ error: 'Nothing to update' })
  const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ')
  db.prepare(`UPDATE resellers SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.id)

  auditLog(req.user.username, 'update_reseller', 'reseller', req.params.id, updates, req.ip)
  const updated = db.prepare('SELECT * FROM resellers WHERE id = ?').get(req.params.id)
  delete updated.password_hash
  res.json(updated)
})

// POST /api/resellers/:id/suspend
router.post('/:id/suspend', param('id').isInt(), (req, res) => {
  const db = getDb()
  const reseller = db.prepare('SELECT * FROM resellers WHERE id = ?').get(req.params.id)
  if (!reseller) return res.status(404).json({ error: 'Reseller not found' })

  db.prepare(`UPDATE resellers SET status = 'suspended' WHERE id = ?`).run(req.params.id)
  db.prepare(`UPDATE accounts SET status = 'suspended', suspended_at = datetime('now') WHERE reseller_id = ? AND status = 'active'`).run(req.params.id)

  auditLog(req.user.username, 'suspend_reseller', 'reseller', req.params.id, { username: reseller.username }, req.ip)
  res.json({ message: 'Reseller and all accounts suspended' })
})

// POST /api/resellers/:id/unsuspend
router.post('/:id/unsuspend', param('id').isInt(), (req, res) => {
  const db = getDb()
  db.prepare(`UPDATE resellers SET status = 'active' WHERE id = ?`).run(req.params.id)
  db.prepare(`UPDATE accounts SET status = 'active', suspended_at = NULL WHERE reseller_id = ? AND status = 'suspended'`).run(req.params.id)

  auditLog(req.user.username, 'unsuspend_reseller', 'reseller', req.params.id, {}, req.ip)
  res.json({ message: 'Reseller and accounts unsuspended' })
})

// DELETE /api/resellers/:id
router.delete('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const reseller = db.prepare('SELECT * FROM resellers WHERE id = ?').get(req.params.id)
  if (!reseller) return res.status(404).json({ error: 'Reseller not found' })

  db.prepare('UPDATE accounts SET reseller_id = NULL WHERE reseller_id = ?').run(req.params.id)
  db.prepare('DELETE FROM resellers WHERE id = ?').run(req.params.id)

  auditLog(req.user.username, 'delete_reseller', 'reseller', req.params.id, { username: reseller.username }, req.ip)
  res.json({ message: 'Reseller deleted' })
})

module.exports = router
