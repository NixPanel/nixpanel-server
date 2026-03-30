const express = require('express')
const router = express.Router()
const fs = require('fs')
const { body, validationResult } = require('express-validator')
const { authMiddleware } = require('../../middleware/auth')
const { auditLog } = require('../../db/database')
const { run } = require('../../utils/linux')

router.use(authMiddleware)

// RFC 1123 hostname label: alphanumeric + hyphens, not starting/ending with hyphen
// FQDN: one or more labels separated by dots
const HOSTNAME_RE = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/

function parseHosts(content) {
  const entries = []
  for (const line of content.split('\n')) {
    const stripped = line.replace(/#.*$/, '').trim()
    if (!stripped) continue
    const parts = stripped.split(/\s+/)
    if (parts.length >= 2) {
      entries.push({ ip: parts[0], hosts: parts.slice(1) })
    }
  }
  return entries
}

// GET /api/networking/hostname
router.get('/', async (req, res) => {
  try {
    const [fqdn, short, hostsContent] = await Promise.all([
      run('hostname', ['-f']),
      run('hostname', ['-s']),
      fs.promises.readFile('/etc/hosts', 'utf8').catch(() => ''),
    ])

    // Also get hostnamectl info
    const hctl = await run('hostnamectl', ['status'])
    const staticLine = hctl.stdout.split('\n').find(l => l.includes('Static hostname'))
    const staticHostname = staticLine ? staticLine.split(':')[1]?.trim() : null

    res.json({
      fqdn: fqdn.stdout || '',
      short: short.stdout || '',
      static_hostname: staticHostname || short.stdout || '',
      hostnamectl: hctl.stdout,
      hosts_entries: parseHosts(hostsContent),
      hosts_raw: hostsContent,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/networking/hostname
router.post('/',
  body('hostname')
    .trim()
    .notEmpty().withMessage('Hostname is required')
    .matches(HOSTNAME_RE).withMessage('Invalid hostname format (RFC 1123 FQDN required)')
    .isLength({ max: 253 }).withMessage('Hostname too long'),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.status(400).json({ error: errors.array()[0].msg })
    }

    const { hostname } = req.body
    const shortName = hostname.split('.')[0]

    try {
      // Set hostname via hostnamectl
      const setResult = await run('hostnamectl', ['set-hostname', hostname])
      if (setResult.code !== 0) {
        return res.status(500).json({ error: `hostnamectl failed: ${setResult.stderr}` })
      }

      // Update /etc/hostname
      const hostnameWriteErr = await fs.promises.writeFile('/etc/hostname', hostname + '\n', 'utf8').catch(e => e)
      if (hostnameWriteErr instanceof Error) {
        console.warn('[hostname] Could not write /etc/hostname:', hostnameWriteErr.message)
      }

      // Update /etc/hosts — backup first, then update
      let hostsContent = ''
      try {
        hostsContent = await fs.promises.readFile('/etc/hosts', 'utf8')
      } catch { hostsContent = '' }

      const backup = `/etc/hosts.bak.${Date.now()}`
      await fs.promises.writeFile(backup, hostsContent, 'utf8').catch(() => {})

      // Replace or add 127.0.1.1 entry with new hostname
      let lines = hostsContent.split('\n')
      const loopback1Idx = lines.findIndex(l => /^127\.0\.1\.1\s/.test(l.trim()))

      if (loopback1Idx >= 0) {
        lines[loopback1Idx] = `127.0.1.1\t${hostname}\t${shortName}`
      } else {
        // Insert after the 127.0.0.1 line
        const loopbackIdx = lines.findIndex(l => /^127\.0\.0\.1\s/.test(l.trim()))
        const insertAt = loopbackIdx >= 0 ? loopbackIdx + 1 : 0
        lines.splice(insertAt, 0, `127.0.1.1\t${hostname}\t${shortName}`)
      }

      const newHosts = lines.join('\n')
      await fs.promises.writeFile('/etc/hosts', newHosts, 'utf8').catch(e => {
        console.warn('[hostname] Could not write /etc/hosts:', e.message)
      })

      auditLog(req.user.username, 'change_hostname', 'system', null, { hostname }, req.ip)

      // Read back final state
      const [newFqdn, newShort] = await Promise.all([
        run('hostname', ['-f']),
        run('hostname', ['-s']),
      ])

      res.json({
        success: true,
        hostname,
        fqdn: newFqdn.stdout,
        short: newShort.stdout,
        hosts_updated: true,
        backup_path: backup,
      })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  }
)

module.exports = router
