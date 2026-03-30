import { useState, useEffect } from 'react'
import { HardDrive, Download, Trash2, RefreshCw, Plus, AlertCircle } from 'lucide-react'
import api from '../utils/api'

function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`
}

const BACKUP_TYPE_BADGE = {
  full: 'badge-blue',
  account: 'badge-green',
  database: 'badge-yellow',
}

export default function Backup() {
  const [backups, setBackups] = useState([])
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)
  const [selectedAccount, setSelectedAccount] = useState('')

  const load = async () => {
    const [bRes, aRes] = await Promise.all([
      api.get('/backup/list'),
      api.get('/accounts?limit=100'),
    ])
    setBackups(bRes.data)
    setAccounts(aRes.data.accounts || [])
  }
  useEffect(() => { load() }, [])

  const runFullBackup = async () => {
    if (!confirm('Run a full server backup? This may take a while.')) return
    setLoading(true)
    try {
      const { data } = await api.post('/backup/full')
      setMessage({ type: 'success', text: data.message })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Backup failed' })
    } finally { setLoading(false) }
  }

  const runAccountBackup = async () => {
    if (!selectedAccount) return
    setLoading(true)
    try {
      const { data } = await api.post('/backup/account', { username: selectedAccount })
      setMessage({ type: 'success', text: data.message })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Backup failed' })
    } finally { setLoading(false) }
  }

  const deleteBackup = async (filename) => {
    if (!confirm(`Delete backup ${filename}?`)) return
    await api.delete(`/backup/${encodeURIComponent(filename)}`)
    await load()
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Backup Manager</h1>
          <p className="text-sm text-gray-500">{backups.length} backups stored</p>
        </div>
        <div className="flex gap-2">
          <button onClick={runFullBackup} disabled={loading} className="btn-primary">
            <HardDrive size={14} /> {loading ? 'Running...' : 'Full Backup'}
          </button>
        </div>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {message.text}<button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {/* Account backup */}
      <div className="card p-4">
        <h3 className="text-sm font-semibold mb-3">Backup Account</h3>
        <div className="flex gap-3">
          <select className="form-select flex-1" value={selectedAccount} onChange={e => setSelectedAccount(e.target.value)}>
            <option value="">Select an account...</option>
            {accounts.map(a => <option key={a.id} value={a.username}>{a.username} ({a.domain})</option>)}
          </select>
          <button onClick={runAccountBackup} disabled={!selectedAccount || loading} className="btn-primary">
            <Plus size={14} /> Backup Account
          </button>
        </div>
      </div>

      <div className="card p-4 border-l-4 border-amber-400 bg-amber-50">
        <div className="flex items-start gap-2">
          <AlertCircle size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-semibold">Backup Storage</p>
            <p>Backups are stored in <code className="text-xs bg-amber-100 px-1 rounded">/backup/nixpanel</code> by default. Configure <code className="text-xs bg-amber-100 px-1 rounded">BACKUP_DIR</code> in .env to change this.</p>
          </div>
        </div>
      </div>

      {/* Backup list */}
      <div className="card overflow-hidden">
        <div className="card-header">
          <h2 className="text-sm font-semibold">Stored Backups</h2>
          <button onClick={load} className="btn-ghost p-1"><RefreshCw size={13} /></button>
        </div>
        <table className="table-auto w-full">
          <thead><tr><th>Filename</th><th>Type</th><th>Size</th><th>Created</th><th>Actions</th></tr></thead>
          <tbody>
            {backups.length === 0 ? (
              <tr><td colSpan={5} className="text-center py-8 text-gray-400"><HardDrive size={32} className="mx-auto mb-2 opacity-30" />No backups found</td></tr>
            ) : backups.map(b => (
              <tr key={b.filename}>
                <td className="font-mono text-xs">{b.filename}</td>
                <td><span className={BACKUP_TYPE_BADGE[b.type] || 'badge-gray'}>{b.type}</span></td>
                <td className="text-gray-600">{formatBytes(b.size)}</td>
                <td className="text-gray-400 text-xs">{new Date(b.created).toLocaleString()}</td>
                <td>
                  <button onClick={() => deleteBackup(b.filename)} className="btn-ghost text-red-400 py-1 text-xs">
                    <Trash2 size={12} /> Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
