const express = require('express')
const router = express.Router()
const os = require('os')
const si = require('systeminformation')
const { authMiddleware } = require('../../middleware/auth')
const { run, getOsInfo } = require('../../utils/linux')

router.use(authMiddleware)

// GET /api/serverconfig/profile
router.get('/', async (req, res) => {
  try {
    const [cpu, mem, disk, osInfo, time, network, battery] = await Promise.all([
      si.cpu(),
      si.mem(),
      si.fsSize(),
      si.osInfo(),
      si.time(),
      si.networkInterfaces(),
      si.currentLoad(),
    ])

    const nixOsInfo = await getOsInfo()

    // Get software versions
    const [nodeVer, apacheVer, nginxVer, mysqlVer] = await Promise.all([
      Promise.resolve({ stdout: process.version, code: 0 }),
      run('apachectl', ['-v']).catch(() => ({ stdout: '', code: 1 })),
      run('nginx', ['-v']).catch(() => ({ stdout: '', stderr: '', code: 1 })),
      run('mysql', ['--version']).catch(() => ({ stdout: '', code: 1 })),
    ])

    // PHP versions
    const phpVersions = {}
    for (const v of ['7.4', '8.0', '8.1', '8.2', '8.3']) {
      const r = await run(`php${v}`, ['--version']).catch(() => ({ code: 1, stdout: '' }))
      if (r.code === 0) {
        phpVersions[v] = r.stdout.split('\n')[0]
      }
    }

    res.json({
      hostname: osInfo.hostname,
      os: nixOsInfo.PRETTY_NAME || osInfo.distro,
      os_version: osInfo.release,
      kernel: osInfo.kernel,
      arch: osInfo.arch,
      cpu: {
        manufacturer: cpu.manufacturer,
        brand: cpu.brand,
        cores: cpu.cores,
        physical_cores: cpu.physicalCores,
        speed_ghz: cpu.speed,
        socket: cpu.socket,
      },
      memory: {
        total: mem.total,
        free: mem.free,
        used: mem.used,
      },
      disk: disk.map(d => ({
        fs: d.fs,
        type: d.type,
        size: d.size,
        used: d.used,
        available: d.available,
        use_percent: d.use,
        mount: d.mount,
      })),
      network: network.filter(n => !n.internal).map(n => ({
        iface: n.iface,
        ip4: n.ip4,
        ip6: n.ip6,
        mac: n.mac,
        speed: n.speed,
      })),
      uptime_seconds: time.uptime,
      boot_time: new Date(Date.now() - time.uptime * 1000).toISOString(),
      software: {
        nixpanel: '1.0.0',
        nodejs: process.version,
        apache: apacheVer.stdout.match(/Apache\/([0-9.]+)/)?.[1] || null,
        nginx: (nginxVer.stdout + nginxVer.stderr).match(/nginx\/([0-9.]+)/)?.[1] || null,
        mysql: mysqlVer.stdout.match(/([0-9]+\.[0-9]+\.[0-9]+)/)?.[1] || null,
        php: phpVersions,
      },
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

module.exports = router
