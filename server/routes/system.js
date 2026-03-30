const express = require('express')
const router = express.Router()
const si = require('systeminformation')
const { getDb } = require('../db/database')
const { authMiddleware } = require('../middleware/auth')
const { getOsInfo, run } = require('../utils/linux')

router.use(authMiddleware)

// GET /api/system/stats - comprehensive system stats
router.get('/stats', async (req, res) => {
  try {
    const [cpu, mem, disk, load, time, network] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.fsSize(),
      si.currentLoad(),
      si.time(),
      si.networkStats(),
    ])

    const db = getDb()
    const accountStats = db.prepare(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status='active' THEN 1 ELSE 0 END) as active,
        SUM(CASE WHEN status='suspended' THEN 1 ELSE 0 END) as suspended
      FROM accounts
    `).get()

    const domainCount = db.prepare('SELECT COUNT(*) as count FROM dns_zones').get()

    res.json({
      cpu: {
        usage: Math.round(cpu.currentLoad),
        cores: cpu.cpus?.length || 0,
      },
      memory: {
        total: mem.total,
        used: mem.used,
        free: mem.free,
        usedPercent: Math.round((mem.used / mem.total) * 100),
      },
      disk: disk.map(d => ({
        fs: d.fs,
        size: d.size,
        used: d.used,
        available: d.available,
        usePercent: d.use,
        mount: d.mount,
      })),
      uptime: time.uptime,
      accounts: accountStats,
      domains: domainCount.count,
      network: network.map(n => ({
        iface: n.iface,
        rxSec: n.rx_sec,
        txSec: n.tx_sec,
        rxTotal: n.rx_bytes,
        txTotal: n.tx_bytes,
      })),
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/system/info - static system information
router.get('/info', async (req, res) => {
  try {
    const [cpu, osInfo, system] = await Promise.all([
      si.cpu(),
      si.osInfo(),
      si.system(),
    ])
    const nixOsInfo = await getOsInfo()

    res.json({
      hostname: osInfo.hostname,
      os: osInfo.distro,
      osVersion: osInfo.release,
      kernel: osInfo.kernel,
      arch: osInfo.arch,
      platform: nixOsInfo.PRETTY_NAME || osInfo.distro,
      cpu: {
        manufacturer: cpu.manufacturer,
        brand: cpu.brand,
        cores: cpu.cores,
        physicalCores: cpu.physicalCores,
        speed: cpu.speed,
      },
      system: {
        manufacturer: system.manufacturer,
        model: system.model,
        serial: system.serial,
      },
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/system/processes - top processes
router.get('/processes', async (req, res) => {
  try {
    const procs = await si.processes()
    const top = procs.list
      .sort((a, b) => b.cpu - a.cpu)
      .slice(0, 20)
      .map(p => ({
        pid: p.pid,
        name: p.name,
        cpu: Math.round(p.cpu * 10) / 10,
        mem: Math.round(p.mem * 10) / 10,
        user: p.user,
        command: p.command?.slice(0, 80),
      }))
    res.json({ total: procs.all, running: procs.running, processes: top })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/system/audit - audit log
router.get('/audit', (req, res) => {
  const db = getDb()
  const limit = Math.min(parseInt(req.query.limit) || 50, 200)
  const offset = parseInt(req.query.offset) || 0
  const logs = db.prepare(`
    SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ? OFFSET ?
  `).all(limit, offset)
  const total = db.prepare('SELECT COUNT(*) as count FROM audit_log').get()
  res.json({ logs, total: total.count })
})

// GET /api/system/network
router.get('/network', async (req, res) => {
  try {
    const [interfaces, stats, connections] = await Promise.all([
      si.networkInterfaces(),
      si.networkStats(),
      si.networkConnections(),
    ])
    res.json({ interfaces, stats, activeConnections: connections.length })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/system/logs/:service - read recent service logs
router.get('/logs/:service', async (req, res) => {
  const allowed = ['apache', 'nginx', 'mysql', 'postfix', 'dovecot', 'sshd', 'fail2ban']
  const service = req.params.service
  if (!allowed.includes(service)) {
    return res.status(400).json({ error: 'Log source not allowed' })
  }

  try {
    const result = await run('systemctl', ['status', service, '--no-pager', '-n', '50'])
    res.json({ output: result.stdout + result.stderr })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
