const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')
const { isValidIP } = require('../utils/dns')

router.use(authMiddleware)

// GET /api/ip - list all IPs
router.get('/', (req, res) => {
  const db = getDb()
  const ips = db.prepare(`
    SELECT i.*, a.username as account_username, a.domain as account_domain
    FROM ip_addresses i
    LEFT JOIN accounts a ON i.account_id = a.id
    ORDER BY i.ip_address
  `).all()
  res.json(ips)
})

// GET /api/ip/available - unassigned IPs
router.get('/available', (req, res) => {
  const db = getDb()
  const ips = db.prepare(`
    SELECT * FROM ip_addresses WHERE account_id IS NULL ORDER BY ip_address
  `).all()
  res.json(ips)
})

// POST /api/ip - add new IP
router.post('/',
  body('ip_address').custom(ip => isValidIP(ip)).withMessage('Invalid IP address'),
  body('netmask').optional().custom(ip => isValidIP(ip)),
  body('gateway').optional().custom(ip => isValidIP(ip)),
  body('is_primary').optional().isBoolean(),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const { ip_address, netmask, gateway, is_primary } = req.body

    if (db.prepare('SELECT id FROM ip_addresses WHERE ip_address = ?').get(ip_address)) {
      return res.status(409).json({ error: 'IP address already exists' })
    }

    // If setting as primary, unset others
    if (is_primary) {
      db.prepare('UPDATE ip_addresses SET is_primary = 0').run()
    }

    const result = db.prepare(`
      INSERT INTO ip_addresses (ip_address, netmask, gateway, is_primary)
      VALUES (?, ?, ?, ?)
    `).run(ip_address, netmask || '255.255.255.0', gateway || null, is_primary ? 1 : 0)

    auditLog(req.user.username, 'add_ip', 'ip_address', ip_address, { netmask, gateway }, req.ip)
    res.status(201).json(db.prepare('SELECT * FROM ip_addresses WHERE id = ?').get(result.lastInsertRowid))
  }
)

// PUT /api/ip/:id - update IP
router.put('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const ip = db.prepare('SELECT * FROM ip_addresses WHERE id = ?').get(req.params.id)
  if (!ip) return res.status(404).json({ error: 'IP not found' })

  const allowed = ['netmask', 'gateway', 'is_primary', 'account_id', 'is_dedicated']
  const updates = {}
  for (const f of allowed) {
    if (req.body[f] !== undefined) updates[f] = req.body[f]
  }

  if (updates.is_primary) {
    db.prepare('UPDATE ip_addresses SET is_primary = 0').run()
  }

  const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ')
  db.prepare(`UPDATE ip_addresses SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.id)

  auditLog(req.user.username, 'update_ip', 'ip_address', ip.ip_address, updates, req.ip)
  res.json(db.prepare('SELECT * FROM ip_addresses WHERE id = ?').get(req.params.id))
})

// POST /api/ip/:id/assign - assign IP to account
router.post('/:id/assign',
  param('id').isInt(),
  body('account_id').isInt(),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const ip = db.prepare('SELECT * FROM ip_addresses WHERE id = ?').get(req.params.id)
    if (!ip) return res.status(404).json({ error: 'IP not found' })
    if (ip.account_id) return res.status(400).json({ error: 'IP already assigned' })

    const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.body.account_id)
    if (!account) return res.status(404).json({ error: 'Account not found' })

    db.prepare(`UPDATE ip_addresses SET account_id = ?, is_dedicated = 1 WHERE id = ?`).run(req.body.account_id, req.params.id)
    db.prepare(`UPDATE accounts SET ip_address = ?, dedicated_ip = 1 WHERE id = ?`).run(ip.ip_address, req.body.account_id)

    auditLog(req.user.username, 'assign_ip', 'ip_address', ip.ip_address, {
      account_id: req.body.account_id, username: account.username,
    }, req.ip)

    res.json({ message: 'IP assigned successfully' })
  }
)

// POST /api/ip/:id/unassign
router.post('/:id/unassign', param('id').isInt(), (req, res) => {
  const db = getDb()
  const ip = db.prepare('SELECT * FROM ip_addresses WHERE id = ?').get(req.params.id)
  if (!ip) return res.status(404).json({ error: 'IP not found' })

  if (ip.account_id) {
    db.prepare(`UPDATE accounts SET dedicated_ip = 0 WHERE id = ? AND ip_address = ?`).run(ip.account_id, ip.ip_address)
  }

  db.prepare('UPDATE ip_addresses SET account_id = NULL, is_dedicated = 0 WHERE id = ?').run(req.params.id)
  auditLog(req.user.username, 'unassign_ip', 'ip_address', ip.ip_address, {}, req.ip)
  res.json({ message: 'IP unassigned' })
})

// DELETE /api/ip/:id
router.delete('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const ip = db.prepare('SELECT * FROM ip_addresses WHERE id = ?').get(req.params.id)
  if (!ip) return res.status(404).json({ error: 'IP not found' })
  if (ip.is_primary) return res.status(400).json({ error: 'Cannot delete primary IP' })

  db.prepare('DELETE FROM ip_addresses WHERE id = ?').run(req.params.id)
  auditLog(req.user.username, 'delete_ip', 'ip_address', ip.ip_address, {}, req.ip)
  res.json({ message: 'IP deleted' })
})

module.exports = router
