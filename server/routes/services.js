const express = require('express')
const router = express.Router()
const { body, param, validationResult } = require('express-validator')
const { authMiddleware } = require('../middleware/auth')
const { getServiceStatus, controlService } = require('../utils/linux')
const { auditLog } = require('../db/database')

router.use(authMiddleware)

const MANAGED_SERVICES = {
  apache: { name: 'Apache HTTP Server', unit: 'httpd', altUnit: 'apache2' },
  nginx: { name: 'Nginx HTTP Server', unit: 'nginx' },
  mysql: { name: 'MySQL/MariaDB', unit: 'mysql', altUnit: 'mariadb' },
  postfix: { name: 'Postfix Mail Transfer Agent', unit: 'postfix' },
  dovecot: { name: 'Dovecot IMAP/POP3', unit: 'dovecot' },
  named: { name: 'BIND DNS Server', unit: 'named' },
  sshd: { name: 'OpenSSH Server', unit: 'sshd', altUnit: 'ssh' },
  fail2ban: { name: 'Fail2Ban', unit: 'fail2ban' },
  firewalld: { name: 'Firewalld', unit: 'firewalld' },
  cron: { name: 'Cron Daemon', unit: 'crond', altUnit: 'cron' },
  php_fpm: { name: 'PHP-FPM', unit: 'php-fpm' },
  memcached: { name: 'Memcached', unit: 'memcached' },
  redis: { name: 'Redis', unit: 'redis', altUnit: 'redis-server' },
}

async function resolveUnit(service) {
  const svc = MANAGED_SERVICES[service]
  if (!svc) return null
  const status = await getServiceStatus(svc.unit)
  if (status.status !== 'not-found') return svc.unit
  if (svc.altUnit) return svc.altUnit
  return svc.unit
}

// GET /api/services - all service statuses
router.get('/', async (req, res) => {
  const statuses = {}
  await Promise.all(
    Object.entries(MANAGED_SERVICES).map(async ([key, svc]) => {
      try {
        const status = await getServiceStatus(svc.unit)
        statuses[key] = {
          ...svc,
          ...status,
        }
      } catch {
        statuses[key] = { ...svc, active: false, enabled: false, status: 'unknown' }
      }
    })
  )
  res.json(statuses)
})

// GET /api/services/:service
router.get('/:service', async (req, res) => {
  const { service } = req.params
  if (!MANAGED_SERVICES[service]) {
    return res.status(404).json({ error: 'Unknown service' })
  }
  try {
    const unit = await resolveUnit(service)
    const status = await getServiceStatus(unit)
    res.json({ service, unit, ...MANAGED_SERVICES[service], ...status })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/services/:service/:action
router.post('/:service/:action',
  param('service').isIn(Object.keys(MANAGED_SERVICES)),
  param('action').isIn(['start', 'stop', 'restart', 'reload', 'enable', 'disable']),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    const { service, action } = req.params

    // Safety check: don't allow stopping sshd without confirmation
    if (service === 'sshd' && action === 'stop') {
      return res.status(400).json({
        error: 'Stopping SSH is not allowed as it will disconnect your session.',
      })
    }

    try {
      const unit = await resolveUnit(service)
      const result = await controlService(action, unit)

      auditLog(req.user.username, `service_${action}`, 'service', service, {
        unit, result: result.code === 0 ? 'success' : 'failed',
      }, req.ip)

      if (result.code !== 0) {
        return res.status(500).json({
          error: `Failed to ${action} ${service}`,
          output: result.stderr,
        })
      }

      const newStatus = await getServiceStatus(unit)
      res.json({
        message: `Service ${service} ${action}ed successfully`,
        ...newStatus,
      })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  }
)

module.exports = router
