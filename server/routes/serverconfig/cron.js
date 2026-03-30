const express = require('express')
const router = express.Router()
const fs = require('fs')
const os = require('os')
const path = require('path')
const { body, param, validationResult } = require('express-validator')
const { auditLog } = require('../../db/database')
const { authMiddleware } = require('../../middleware/auth')
const { run } = require('../../utils/linux')

router.use(authMiddleware)

function parseCrontab(raw) {
  const jobs = []
  let id = 0
  for (const line of raw.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    // Special @reboot, @daily, etc.
    const specialMatch = trimmed.match(/^(@\w+)\s+(.+)$/)
    if (specialMatch) {
      jobs.push({ id: id++, schedule: specialMatch[1], command: specialMatch[2], type: 'special' })
      continue
    }

    // Standard cron: m h dom mon dow command
    const parts = trimmed.split(/\s+/)
    if (parts.length >= 6) {
      jobs.push({
        id: id++,
        minute: parts[0],
        hour: parts[1],
        dom: parts[2],
        month: parts[3],
        dow: parts[4],
        command: parts.slice(5).join(' '),
        schedule: parts.slice(0, 5).join(' '),
        type: 'standard',
      })
    }
  }
  return jobs
}

function serializeCrontab(jobs) {
  const lines = ['# Root crontab managed by NixPanel Server', '']
  for (const job of jobs) {
    if (job.description) lines.push(`# ${job.description}`)
    if (job.type === 'special') {
      lines.push(`${job.schedule} ${job.command}`)
    } else {
      lines.push(`${job.minute} ${job.hour} ${job.dom} ${job.month} ${job.dow} ${job.command}`)
    }
  }
  return lines.join('\n') + '\n'
}

async function readRootCrontab() {
  const result = await run('crontab', ['-l', '-u', 'root'])
  if (result.code !== 0 && result.stderr.includes('no crontab')) return ''
  return result.stdout
}

async function writeRootCrontab(content) {
  const tmpFile = path.join(os.tmpdir(), `nixpanel-cron-${Date.now()}`)
  await fs.promises.writeFile(tmpFile, content, 'utf8')
  const result = await run('crontab', [tmpFile, '-u', 'root'])
  await fs.promises.unlink(tmpFile).catch(() => {})
  return result
}

// GET /api/serverconfig/cron
router.get('/', async (req, res) => {
  try {
    const raw = await readRootCrontab()
    res.json({ jobs: parseCrontab(raw), raw })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/serverconfig/cron - add job
router.post('/',
  body('schedule').trim().notEmpty(),
  body('command').trim().notEmpty().isLength({ max: 512 }),
  body('description').optional().trim().isLength({ max: 255 }),
  async (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() })

    // Validate schedule
    const { schedule, command, description } = req.body
    const schedParts = schedule.trim().split(/\s+/)
    const isSpecial = schedule.startsWith('@')
    if (!isSpecial && schedParts.length !== 5) {
      return res.status(400).json({ error: 'Schedule must be 5 fields (min hour dom month dow) or @special' })
    }

    // Prevent dangerous command patterns
    if (/[;&|`]/.test(command) && process.env.CRON_STRICT !== 'false') {
      return res.status(400).json({ error: 'Command contains shell operators. Use absolute paths instead.' })
    }

    const raw = await readRootCrontab()
    const jobs = parseCrontab(raw)
    const newId = jobs.length
    const newJob = isSpecial
      ? { id: newId, schedule, command, type: 'special', description }
      : (() => {
          const [minute, hour, dom, month, dow] = schedParts
          return { id: newId, minute, hour, dom, month, dow, command, type: 'standard', description }
        })()

    jobs.push(newJob)
    await writeRootCrontab(serializeCrontab(jobs))
    auditLog(req.user.username, 'add_cron_job', 'cron', null, { schedule, command: command.slice(0, 50) }, req.ip)
    res.status(201).json(newJob)
  }
)

// DELETE /api/serverconfig/cron/:index
router.delete('/:index', param('index').isInt({ min: 0 }), async (req, res) => {
  const raw = await readRootCrontab()
  const jobs = parseCrontab(raw)
  const idx = parseInt(req.params.index)
  if (idx >= jobs.length) return res.status(404).json({ error: 'Job not found' })

  const removed = jobs.splice(idx, 1)[0]
  await writeRootCrontab(serializeCrontab(jobs))
  auditLog(req.user.username, 'delete_cron_job', 'cron', null, { command: removed.command?.slice(0, 50) }, req.ip)
  res.json({ success: true })
})

// PUT /api/serverconfig/cron/:index - update job
router.put('/:index', param('index').isInt({ min: 0 }), async (req, res) => {
  const raw = await readRootCrontab()
  const jobs = parseCrontab(raw)
  const idx = parseInt(req.params.index)
  if (idx >= jobs.length) return res.status(404).json({ error: 'Job not found' })

  const { schedule, command, description } = req.body
  if (schedule) {
    const parts = schedule.trim().split(/\s+/)
    if (!schedule.startsWith('@') && parts.length !== 5) {
      return res.status(400).json({ error: 'Invalid schedule' })
    }
    jobs[idx].schedule = schedule
    if (!schedule.startsWith('@')) {
      const [minute, hour, dom, month, dow] = parts
      Object.assign(jobs[idx], { minute, hour, dom, month, dow })
    }
  }
  if (command) jobs[idx].command = command
  if (description !== undefined) jobs[idx].description = description

  await writeRootCrontab(serializeCrontab(jobs))
  auditLog(req.user.username, 'update_cron_job', 'cron', idx, {}, req.ip)
  res.json(jobs[idx])
})

// GET /api/serverconfig/cron/log - view cron log
router.get('/log', async (req, res) => {
  const result = await run('systemctl', ['status', 'crond', '--no-pager', '-n', '50'])
    .catch(() => run('systemctl', ['status', 'cron', '--no-pager', '-n', '50']))
  res.json({ output: result.stdout + result.stderr })
})

module.exports = router
