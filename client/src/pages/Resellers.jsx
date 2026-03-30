import { useState, useEffect } from 'react'
import { UserCheck, Plus, Edit2, Trash2, RefreshCw, Ban, CheckCircle } from 'lucide-react'
import api from '../utils/api'

const EMPTY = { username: '', email: '', password: '', max_accounts: 50, disk_limit_mb: 102400, bandwidth_limit_mb: 1048576, can_oversell: false, white_label_name: '' }

function formatGB(mb) { return mb >= 1024 ? `${(mb/1024).toFixed(0)} GB` : `${mb} MB` }

export default function Resellers() {
  const [resellers, setResellers] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)

  const load = async () => {
    const { data } = await api.get('/resellers')
    setResellers(data)
  }
  useEffect(() => { load() }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await api.post('/resellers', form)
      setMessage({ type: 'success', text: `Reseller ${form.username} created` })
      setShowForm(false)
      setForm(EMPTY)
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to create reseller' })
    } finally { setLoading(false) }
  }

  const handleAction = async (id, action) => {
    try {
      await api.post(`/resellers/${id}/${action}`)
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || `Failed to ${action}` })
    }
  }

  const handleDelete = async (id, username) => {
    if (!confirm(`Delete reseller ${username}? Their accounts will become unassigned.`)) return
    await api.delete(`/resellers/${id}`)
    await load()
  }

  const f = (k) => ({ value: form[k], onChange: e => setForm(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })) })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Reseller Center</h1>
          <p className="text-sm text-gray-500">{resellers.length} resellers</p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn-primary"><Plus size={14} /> Create Reseller</button>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {message.text}<button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {showForm && (
        <div className="card">
          <div className="card-header"><h2 className="text-sm font-semibold">Create Reseller</h2></div>
          <form onSubmit={handleSubmit} className="p-4">
            <div className="grid grid-cols-3 gap-4">
              <div><label className="form-label">Username *</label><input type="text" className="form-input" {...f('username')} required pattern="[a-z][a-z0-9_-]{0,31}" /></div>
              <div><label className="form-label">Email *</label><input type="email" className="form-input" {...f('email')} required /></div>
              <div><label className="form-label">Password *</label><input type="password" className="form-input" {...f('password')} required minLength={8} /></div>
              <div><label className="form-label">Max Accounts</label><input type="number" className="form-input" {...f('max_accounts')} min={1} /></div>
              <div><label className="form-label">Disk Limit (MB)</label><input type="number" className="form-input" {...f('disk_limit_mb')} min={0} /></div>
              <div><label className="form-label">Bandwidth Limit (MB)</label><input type="number" className="form-input" {...f('bandwidth_limit_mb')} min={0} /></div>
              <div><label className="form-label">White Label Name</label><input type="text" className="form-input" {...f('white_label_name')} /></div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.can_oversell} onChange={e => setForm(p => ({ ...p, can_oversell: e.target.checked }))} className="rounded" />
                  <span className="text-sm text-gray-700">Allow overselling</span>
                </label>
              </div>
            </div>
            <div className="flex gap-2 justify-end mt-4">
              <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={loading} className="btn-primary">{loading ? 'Creating...' : 'Create Reseller'}</button>
            </div>
          </form>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="table-auto w-full">
          <thead><tr><th>Username</th><th>Email</th><th>Accounts</th><th>Disk</th><th>Bandwidth</th><th>Status</th><th>White Label</th><th>Actions</th></tr></thead>
          <tbody>
            {resellers.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-8 text-gray-400"><UserCheck size={32} className="mx-auto mb-2 opacity-30" />No resellers</td></tr>
            ) : resellers.map(r => (
              <tr key={r.id}>
                <td className="font-medium">{r.username}</td>
                <td className="text-gray-500">{r.email}</td>
                <td>{r.accounts_count || 0} / {r.max_accounts}</td>
                <td className="text-xs">{formatGB(r.disk_used_mb || 0)} / {formatGB(r.disk_limit_mb)}</td>
                <td className="text-xs">{formatGB(r.bandwidth_limit_mb)}</td>
                <td><span className={r.status === 'active' ? 'badge-green' : r.status === 'suspended' ? 'badge-yellow' : 'badge-red'}>{r.status}</span></td>
                <td className="text-sm text-gray-500">{r.white_label_name || '—'}</td>
                <td>
                  <div className="flex gap-1">
                    {r.status === 'active' ? (
                      <button onClick={() => handleAction(r.id, 'suspend')} className="btn-warning text-xs py-1"><Ban size={11} /> Suspend</button>
                    ) : r.status === 'suspended' ? (
                      <button onClick={() => handleAction(r.id, 'unsuspend')} className="btn-success text-xs py-1"><CheckCircle size={11} /> Unsuspend</button>
                    ) : null}
                    <button onClick={() => handleDelete(r.id, r.username)} className="btn-ghost text-red-500 py-1 text-xs"><Trash2 size={11} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
