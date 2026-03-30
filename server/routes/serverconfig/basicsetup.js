const express = require('express')
const router = express.Router()
const os = require('os')
const fs = require('fs')
const dns = require('dns')
const { query, validationResult } = require('express-validator')
const { getSetting, setSetting, getAllSettings, auditLog } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')

router.use(authMiddleware)

// ─── Helpers ────────────────────────────────────────────────────────────────

function getNetworkInterfaces() {
  const ifaces = os.networkInterfaces()
  const result = []
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue
    const ipv4 = addrs.find(a => a.family === 'IPv4' && !a.internal)
    const ipv6 = addrs.find(a => a.family === 'IPv6' && !a.internal)
    result.push({
      name,
      ipv4: ipv4?.address || null,
      ipv6: ipv6?.address || null,
      internal: addrs.every(a => a.internal),
    })
  }
  return result.filter(i => !i.internal)
}

function detectPrimaryIPv4(interfaces) {
  // Prefer eth0/ens*/enp* over others
  const preferred = interfaces.find(i =>
    /^(eth0|ens|enp|em|bond)/.test(i.name) && i.ipv4
  )
  if (preferred) return preferred.ipv4
  return interfaces.find(i => i.ipv4)?.ipv4 || ''
}

async function readNamedConfNS() {
  try {
    const content = await fs.promises.readFile('/etc/named.conf', 'utf8')
    // Extract forwarders block IPs
    const match = content.match(/forwarders\s*\{([^}]+)\}/)
    if (match) {
      return match[1].trim().split(';')
        .map(s => s.trim())
        .filter(s => /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s))
    }
  } catch { /* named.conf not present */ }
  return []
}

// Settings keys managed by this endpoint
const BASIC_KEYS = [
  // Notifications
  'contact_email', 'email_from_name', 'email_reply_to',
  'contact_pager', 'slack_webhook_url', 'post_notification_url',
  // Server
  'primary_ipv4', 'ipv6_address', 'ethernet_device',
  'home_directory', 'home_dir_prefix', 'cgi_bin_alias', 'apache_log_style',
  // DNS
  'dns_ttl', 'ns_ttl',
  // Nameservers
  'primary_ns', 'secondary_ns', 'nameserver3', 'nameserver4',
]

const DEFAULTS = {
  home_directory: '/home',
  home_dir_prefix: 'home',
  cgi_bin_alias: 'true',
  apache_log_style: 'combined',
  dns_ttl: '14400',
  ns_ttl: '86400',
}

// ─── GET /api/serverconfig/basic ────────────────────────────────────────────

router.get('/', async (req, res) => {
  try {
    const stored = getAllSettings()
    const interfaces = getNetworkInterfaces()
    const namedNS = await readNamedConfNS()

    const settings = {}
    for (const key of BASIC_KEYS) {
      settings[key] = stored[key] ?? DEFAULTS[key] ?? ''
    }

    // Auto-fill primary IP if not set
    if (!settings.primary_ipv4) {
      settings.primary_ipv4 = detectPrimaryIPv4(interfaces)
    }

    // Auto-fill ethernet device if not set
    if (!settings.ethernet_device) {
      const dev = interfaces.find(i => /^(eth0|ens|enp|em|bond)/.test(i.name)) || interfaces[0]
      settings.ethernet_device = dev?.name || ''
    }

    res.json({
      settings,
      interfaces,
      named_ns: namedNS,
      detected_ipv4: detectPrimaryIPv4(interfaces),
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ─── POST /api/serverconfig/basic ───────────────────────────────────────────

router.post('/', async (req, res) => {
  const body = req.body
  const changed = []

  for (const key of BASIC_KEYS) {
    if (body[key] !== undefined) {
      const val = String(body[key]).trim()
      const old = getSetting(key)
      if (old !== val) changed.push(key)
      setSetting(key, val)
    }
  }

  auditLog(req.user.username, 'update_basic_setup', 'settings', null, {
    changed,
  }, req.ip)

  res.json({ success: true, changed })
})

// ─── GET /api/serverconfig/basic/verify-ns ──────────────────────────────────

router.get('/verify-ns',
  query('ns').trim().notEmpty().matches(/^[a-zA-Z0-9.\-]+$/).withMessage('Invalid hostname'),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg })

    const { ns } = req.query
    const start = Date.now()

    try {
      const addresses = await new Promise((resolve, reject) => {
        dns.lookup(ns, { family: 4, all: true }, (err, addrs) => {
          if (err) reject(err)
          else resolve(addrs.map(a => a.address))
        })
      })
      res.json({ ok: true, ns, addresses, ms: Date.now() - start })
    } catch (err) {
      res.json({ ok: false, ns, addresses: [], error: err.message, ms: Date.now() - start })
    }
  }
)

module.exports = router
