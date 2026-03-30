const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { getDb, auditLog } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')
const {
  generateZoneFile, parseZoneFile, writeZoneFile,
  readZoneFile, isValidDomain, isValidIP, generateSerial,
} = require('../utils/dns')
const { run } = require('../utils/linux')

router.use(authMiddleware)

// GET /api/dns - list all zones
router.get('/', (req, res) => {
  const db = getDb()
  const zones = db.prepare(`
    SELECT dz.*, a.username as account_username, COUNT(dr.id) as record_count
    FROM dns_zones dz
    LEFT JOIN accounts a ON dz.account_id = a.id
    LEFT JOIN dns_records dr ON dz.id = dr.zone_id
    GROUP BY dz.id
    ORDER BY dz.domain
  `).all()
  res.json(zones)
})

// GET /api/dns/:id
router.get('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const zone = db.prepare(`
    SELECT dz.*, a.username as account_username
    FROM dns_zones dz
    LEFT JOIN accounts a ON dz.account_id = a.id
    WHERE dz.id = ?
  `).get(req.params.id)
  if (!zone) return res.status(404).json({ error: 'Zone not found' })

  const records = db.prepare('SELECT * FROM dns_records WHERE zone_id = ? ORDER BY type, name').all(req.params.id)
  res.json({ ...zone, records })
})

// POST /api/dns - create new zone
router.post('/',
  body('domain').trim().custom(d => isValidDomain(d)).withMessage('Invalid domain'),
  body('ip_address').optional().custom(ip => isValidIP(ip)).withMessage('Invalid IP'),
  body('account_id').optional().isInt(),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const { domain, ip_address, account_id } = req.body

    if (db.prepare('SELECT id FROM dns_zones WHERE domain = ?').get(domain)) {
      return res.status(409).json({ error: 'Zone already exists' })
    }

    const ip = ip_address || '127.0.0.1'
    const zoneContent = generateZoneFile(domain, ip)

    const result = db.prepare(`
      INSERT INTO dns_zones (domain, account_id, status) VALUES (?, ?, 'active')
    `).run(domain, account_id || null)

    const zoneId = result.lastInsertRowid

    // Parse and save DNS records
    const records = parseZoneFile(zoneContent)
    const insertRecord = db.prepare(`
      INSERT INTO dns_records (zone_id, type, name, value, ttl, priority) VALUES (?, ?, ?, ?, ?, ?)
    `)
    for (const r of records) {
      insertRecord.run(zoneId, r.type, r.name, r.value, r.ttl, r.priority || null)
    }

    auditLog(req.user.username, 'create_dns_zone', 'dns_zone', zoneId, { domain }, req.ip)
    res.status(201).json(db.prepare('SELECT * FROM dns_zones WHERE id = ?').get(zoneId))
  }
)

// POST /api/dns/:id/records - add record
router.post('/:id/records',
  param('id').isInt(),
  body('type').isIn(['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'PTR', 'CAA']),
  body('name').trim().notEmpty().isLength({ max: 255 }),
  body('value').trim().notEmpty().isLength({ max: 512 }),
  body('ttl').optional().isInt({ min: 60 }),
  body('priority').optional().isInt({ min: 0 }),
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const zone = db.prepare('SELECT * FROM dns_zones WHERE id = ?').get(req.params.id)
    if (!zone) return res.status(404).json({ error: 'Zone not found' })

    const result = db.prepare(`
      INSERT INTO dns_records (zone_id, type, name, value, ttl, priority)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      req.params.id,
      req.body.type,
      req.body.name,
      req.body.value,
      req.body.ttl || 3600,
      req.body.priority || null
    )

    db.prepare(`UPDATE dns_zones SET updated_at = datetime('now') WHERE id = ?`).run(req.params.id)
    auditLog(req.user.username, 'add_dns_record', 'dns_record', result.lastInsertRowid, {
      zone: zone.domain, type: req.body.type, name: req.body.name,
    }, req.ip)

    res.status(201).json(db.prepare('SELECT * FROM dns_records WHERE id = ?').get(result.lastInsertRowid))
  }
)

// PUT /api/dns/records/:recordId - update record
router.put('/records/:recordId', param('recordId').isInt(), (req, res) => {
  const db = getDb()
  const record = db.prepare('SELECT * FROM dns_records WHERE id = ?').get(req.params.recordId)
  if (!record) return res.status(404).json({ error: 'Record not found' })

  const allowed = ['name', 'value', 'ttl', 'priority']
  const updates = {}
  for (const f of allowed) {
    if (req.body[f] !== undefined) updates[f] = req.body[f]
  }

  const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ')
  db.prepare(`UPDATE dns_records SET ${setClauses} WHERE id = ?`).run(...Object.values(updates), req.params.recordId)
  db.prepare(`UPDATE dns_zones SET updated_at = datetime('now') WHERE id = ?`).run(record.zone_id)

  res.json(db.prepare('SELECT * FROM dns_records WHERE id = ?').get(req.params.recordId))
})

// DELETE /api/dns/records/:recordId
router.delete('/records/:recordId', param('recordId').isInt(), (req, res) => {
  const db = getDb()
  const record = db.prepare('SELECT * FROM dns_records WHERE id = ?').get(req.params.recordId)
  if (!record) return res.status(404).json({ error: 'Record not found' })

  db.prepare('DELETE FROM dns_records WHERE id = ?').run(req.params.recordId)
  db.prepare(`UPDATE dns_zones SET updated_at = datetime('now') WHERE id = ?`).run(record.zone_id)

  auditLog(req.user.username, 'delete_dns_record', 'dns_record', req.params.recordId, record, req.ip)
  res.json({ message: 'Record deleted' })
})

// DELETE /api/dns/:id
router.delete('/:id', param('id').isInt(), (req, res) => {
  const db = getDb()
  const zone = db.prepare('SELECT * FROM dns_zones WHERE id = ?').get(req.params.id)
  if (!zone) return res.status(404).json({ error: 'Zone not found' })

  db.prepare('DELETE FROM dns_zones WHERE id = ?').run(req.params.id)
  auditLog(req.user.username, 'delete_dns_zone', 'dns_zone', req.params.id, { domain: zone.domain }, req.ip)
  res.json({ message: 'Zone deleted' })
})

module.exports = router
