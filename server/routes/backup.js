const express = require('express')
const router = express.Router()
const fs = require('fs')
const path = require('path')
const { body, validationResult } = require('express-validator')
const { authMiddleware } = require('../middleware/auth')
const { auditLog, getDb } = require('../db/database')
const { run } = require('../utils/linux')

router.use(authMiddleware)

const BACKUP_DIR = process.env.BACKUP_DIR || '/backup/nixpanel'

// GET /api/backup/list - list backups
router.get('/list', async (req, res) => {
  try {
    await fs.promises.mkdir(BACKUP_DIR, { recursive: true })
    const files = await fs.promises.readdir(BACKUP_DIR)
    const backups = await Promise.all(
      files
        .filter(f => f.endsWith('.tar.gz') || f.endsWith('.sql.gz'))
        .map(async f => {
          const stat = await fs.promises.stat(path.join(BACKUP_DIR, f))
          return {
            filename: f,
            size: stat.size,
            created: stat.mtime.toISOString(),
            type: f.includes('full') ? 'full' : f.includes('account') ? 'account' : 'database',
          }
        })
    )
    res.json(backups.sort((a, b) => new Date(b.created) - new Date(a.created)))
  } catch (err) {
    res.json([])
  }
})

// POST /api/backup/account - backup a hosting account
router.post('/account',
  body('username').trim().matches(/^[a-z][a-z0-9_-]{0,31}$/),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const db = getDb()
    const account = db.prepare('SELECT * FROM accounts WHERE username = ?').get(req.body.username)
    if (!account) return res.status(404).json({ error: 'Account not found' })

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `account-${req.body.username}-${timestamp}.tar.gz`
    const backupPath = path.join(BACKUP_DIR, filename)

    try {
      await fs.promises.mkdir(BACKUP_DIR, { recursive: true })
      const result = await run('tar', ['-czf', backupPath, '-C', path.dirname(account.home_dir), path.basename(account.home_dir)])

      auditLog(req.user.username, 'backup_account', 'account', account.id, {
        username: account.username, file: filename,
      }, req.ip)

      res.json({ message: 'Backup created', filename, path: backupPath, success: result.code === 0 })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  }
)

// POST /api/backup/full - full server backup
router.post('/full', async (req, res) => {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const filename = `full-backup-${timestamp}.tar.gz`
  const backupPath = path.join(BACKUP_DIR, filename)

  try {
    await fs.promises.mkdir(BACKUP_DIR, { recursive: true })

    // Backup key directories
    const result = await run('tar', [
      '-czf', backupPath,
      '--exclude', BACKUP_DIR,
      '/etc/httpd', '/etc/nginx', '/var/named', '/etc/postfix',
    ])

    auditLog(req.user.username, 'full_backup', 'system', null, { file: filename }, req.ip)
    res.json({ message: 'Full backup initiated', filename, success: result.code === 0 })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/backup/:filename - delete backup
router.delete('/:filename', async (req, res) => {
  const filename = req.params.filename
  // Prevent path traversal
  if (filename.includes('/') || filename.includes('..')) {
    return res.status(400).json({ error: 'Invalid filename' })
  }
  const filePath = path.join(BACKUP_DIR, filename)
  try {
    await fs.promises.unlink(filePath)
    auditLog(req.user.username, 'delete_backup', 'backup', filename, {}, req.ip)
    res.json({ message: 'Backup deleted' })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
