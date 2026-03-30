import { useState, useEffect } from 'react'
import { Clock, Plus, Trash2, Edit2, CheckCircle, XCircle, ChevronDown } from 'lucide-react'
import api from '../../utils/api'

const PRESETS = [
  { label: 'Every minute', value: '* * * * *' },
  { label: 'Every 5 minutes', value: '*/5 * * * *' },
  { label: 'Every 15 minutes', value: '*/15 * * * *' },
  { label: 'Every 30 minutes', value: '*/30 * * * *' },
  { label: 'Every hour', value: '0 * * * *' },
  { label: 'Every 6 hours', value: '0 */6 * * *' },
  { label: 'Daily at midnight', value: '0 0 * * *' },
  { label: 'Daily at noon', value: '0 12 * * *' },
  { label: 'Weekly (Sunday midnight)', value: '0 0 * * 0' },
  { label: 'Monthly (1st at midnight)', value: '0 0 1 * *' },
  { label: 'Reboot', value: '@reboot' },
]

function CronForm({ initial, onSave, onCancel }) {
  const [schedule, setSchedule] = useState(initial?.schedule || '0 * * * *')
  const [command, setCommand] = useState(initial?.command || '')
  const [comment, setComment] = useState(initial?.comment || '')
  const [showPresets, setShowPresets] = useState(false)

  const handleSubmit = (e) => {
    e.preventDefault()
    onSave({ schedule, command, comment })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 p-4 bg-gray-50 rounded-lg">
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="form-label">Schedule</label>
          <button type="button" onClick={() => setShowPresets(s => !s)} className="text-xs text-brand hover:underline flex items-center gap-0.5">
            Presets <ChevronDown size={11} className={showPresets ? 'rotate-180' : ''} />
          </button>
        </div>
        {showPresets && (
          <div className="grid grid-cols-2 gap-1 mb-2">
            {PRESETS.map(p => (
              <button
                key={p.value}
                type="button"
                onClick={() => { setSchedule(p.value); setShowPresets(false) }}
                className="text-xs text-left px-2 py-1.5 rounded hover:bg-gray-200 transition-colors"
              >
                <span className="font-mono text-gray-600">{p.value}</span>
                <span className="text-gray-400 ml-1">— {p.label}</span>
              </button>
            ))}
          </div>
        )}
        <input
          type="text"
          className="form-input font-mono"
          value={schedule}
          onChange={e => setSchedule(e.target.value)}
          placeholder="* * * * * or @reboot"
          required
        />
        <p className="text-xs text-gray-400 mt-0.5">minute hour day month weekday</p>
      </div>
      <div>
        <label className="form-label">Command</label>
        <input
          type="text"
          className="form-input font-mono"
          value={command}
          onChange={e => setCommand(e.target.value)}
          placeholder="/path/to/script.sh"
          required
        />
      </div>
      <div>
        <label className="form-label">Comment <span className="text-gray-400 font-normal">(optional)</span></label>
        <input
          type="text"
          className="form-input"
          value={comment}
          onChange={e => setComment(e.target.value)}
          placeholder="Description of this job"
        />
      </div>
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
        <button type="submit" className="btn-primary">{initial ? 'Update Job' : 'Add Job'}</button>
      </div>
    </form>
  )
}

export default function ServerCron() {
  const [jobs, setJobs] = useState([])
  const [raw, setRaw] = useState('')
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [editIndex, setEditIndex] = useState(null)
  const [message, setMessage] = useState(null)
  const [showRaw, setShowRaw] = useState(false)

  const fetchJobs = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/serverconfig/cron')
      setJobs(data.jobs || [])
      setRaw(data.raw || '')
    } finally { setLoading(false) }
  }

  useEffect(() => { fetchJobs() }, [])

  const addJob = async (jobData) => {
    try {
      await api.post('/serverconfig/cron', jobData)
      setMessage({ type: 'success', text: 'Cron job added' })
      setShowAdd(false)
      fetchJobs()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to add job' })
    }
  }

  const updateJob = async (index, jobData) => {
    try {
      await api.put(`/serverconfig/cron/${index}`, jobData)
      setMessage({ type: 'success', text: 'Cron job updated' })
      setEditIndex(null)
      fetchJobs()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to update job' })
    }
  }

  const deleteJob = async (index) => {
    if (!confirm('Delete this cron job?')) return
    try {
      await api.delete(`/serverconfig/cron/${index}`)
      setMessage({ type: 'success', text: 'Cron job deleted' })
      fetchJobs()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to delete job' })
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Server Cron Jobs</h1>
          <p className="text-sm text-gray-500">Manage the root user's crontab</p>
        </div>
        <button onClick={() => { setShowAdd(true); setMessage(null) }} className="btn-primary flex items-center gap-1.5">
          <Plus size={14} /> Add Job
        </button>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {showAdd && (
        <div className="card">
          <div className="card-header"><h2 className="text-sm font-semibold flex items-center gap-2"><Plus size={13} /> New Cron Job</h2></div>
          <CronForm onSave={addJob} onCancel={() => setShowAdd(false)} />
        </div>
      )}

      <div className="card">
        <div className="card-header flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-2"><Clock size={14} /> Cron Jobs ({jobs.length})</h2>
          <button onClick={() => setShowRaw(s => !s)} className="text-xs text-gray-400 hover:text-gray-600">
            {showRaw ? 'Hide raw' : 'View raw'}
          </button>
        </div>

        {showRaw && raw && (
          <div className="px-4 pb-3">
            <pre className="text-xs font-mono text-gray-600 bg-gray-50 rounded-lg p-3 whitespace-pre-wrap">{raw}</pre>
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-gray-400 text-sm">Loading cron jobs...</div>
        ) : jobs.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <Clock size={32} className="mx-auto mb-2 opacity-30" />
            <p className="text-sm">No cron jobs configured</p>
            <p className="text-xs mt-1">Click "Add Job" to create your first scheduled task</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-50">
            {jobs.map((job, i) => (
              <div key={i}>
                {editIndex === i ? (
                  <CronForm
                    initial={job}
                    onSave={(data) => updateJob(i, data)}
                    onCancel={() => setEditIndex(null)}
                  />
                ) : (
                  <div className="px-4 py-3 flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      {job.comment && <p className="text-xs text-gray-400 mb-1">#{job.comment}</p>}
                      <div className="flex items-center gap-2 flex-wrap">
                        <code className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded font-mono">{job.schedule}</code>
                        <code className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-mono truncate max-w-xs">{job.command}</code>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => setEditIndex(i)} className="p-1.5 text-gray-400 hover:text-brand hover:bg-blue-50 rounded transition-colors">
                        <Edit2 size={13} />
                      </button>
                      <button onClick={() => deleteJob(i)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
