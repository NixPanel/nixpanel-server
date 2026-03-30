import { useState, useEffect } from 'react'
import { Network, Plus, Trash2, Link, Unlink, RefreshCw, Star } from 'lucide-react'
import api from '../utils/api'

export default function IP() {
  const [ips, setIps] = useState([])
  const [accounts, setAccounts] = useState([])
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ ip_address: '', netmask: '255.255.255.0', gateway: '', is_primary: false })
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)

  const load = async () => {
    const [ipRes, accRes] = await Promise.all([api.get('/ip'), api.get('/accounts?limit=100')])
    setIps(ipRes.data)
    setAccounts(accRes.data.accounts || [])
  }
  useEffect(() => { load() }, [])

  const handleAdd = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await api.post('/ip', { ...form, is_primary: form.is_primary ? true : undefined })
      setMessage({ type: 'success', text: `IP ${form.ip_address} added` })
      setShowAdd(false)
      setForm({ ip_address: '', netmask: '255.255.255.0', gateway: '', is_primary: false })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to add IP' })
    } finally { setLoading(false) }
  }

  const handleAssign = async (ipId, accountId) => {
    if (!accountId) return
    try {
      await api.post(`/ip/${ipId}/assign`, { account_id: parseInt(accountId) })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to assign IP' })
    }
  }

  const handleUnassign = async (ipId) => {
    await api.post(`/ip/${ipId}/unassign`)
    await load()
  }

  const handleDelete = async (id, ip) => {
    if (!confirm(`Delete IP ${ip}?`)) return
    try {
      await api.delete(`/ip/${id}`)
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Cannot delete IP' })
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">IP Address Manager</h1>
          <p className="text-sm text-gray-500">{ips.length} IPs configured · {ips.filter(i => !i.account_id).length} available</p>
        </div>
        <button onClick={() => setShowAdd(true)} className="btn-primary"><Plus size={14} /> Add IP Address</button>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {message.text}<button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {showAdd && (
        <div className="card p-4">
          <h3 className="text-sm font-semibold mb-3">Add IP Address</h3>
          <form onSubmit={handleAdd} className="grid grid-cols-4 gap-3">
            <div>
              <label className="form-label">IP Address *</label>
              <input type="text" className="form-input" placeholder="192.168.1.100" value={form.ip_address}
                onChange={e => setForm(f => ({ ...f, ip_address: e.target.value }))} required />
            </div>
            <div>
              <label className="form-label">Netmask</label>
              <input type="text" className="form-input" value={form.netmask}
                onChange={e => setForm(f => ({ ...f, netmask: e.target.value }))} />
            </div>
            <div>
              <label className="form-label">Gateway</label>
              <input type="text" className="form-input" placeholder="192.168.1.1" value={form.gateway}
                onChange={e => setForm(f => ({ ...f, gateway: e.target.value }))} />
            </div>
            <div className="flex items-end gap-2">
              <label className="flex items-center gap-2 pb-0.5 cursor-pointer">
                <input type="checkbox" checked={form.is_primary} onChange={e => setForm(f => ({ ...f, is_primary: e.target.checked }))} className="rounded" />
                <span className="text-sm">Primary IP</span>
              </label>
            </div>
            <div className="col-span-4 flex gap-2 justify-end">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={loading} className="btn-primary">Add IP</button>
            </div>
          </form>
        </div>
      )}

      <div className="card overflow-hidden">
        <table className="table-auto w-full">
          <thead><tr><th>IP Address</th><th>Netmask</th><th>Gateway</th><th>Assignment</th><th>Type</th><th>Actions</th></tr></thead>
          <tbody>
            {ips.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-8 text-gray-400"><Network size={32} className="mx-auto mb-2 opacity-30" />No IPs configured</td></tr>
            ) : ips.map(ip => (
              <tr key={ip.id}>
                <td>
                  <div className="flex items-center gap-1.5">
                    {ip.is_primary && <Star size={13} className="text-amber-500" fill="currentColor" />}
                    <span className="font-mono font-medium">{ip.ip_address}</span>
                  </div>
                </td>
                <td className="font-mono text-xs text-gray-500">{ip.netmask}</td>
                <td className="font-mono text-xs text-gray-500">{ip.gateway || '—'}</td>
                <td>
                  {ip.account_id ? (
                    <div>
                      <span className="badge-blue">{ip.account_username || `Account #${ip.account_id}`}</span>
                      {ip.account_domain && <span className="text-xs text-gray-400 ml-1">{ip.account_domain}</span>}
                    </div>
                  ) : (
                    <select className="form-select text-xs py-1 w-40"
                      onChange={e => handleAssign(ip.id, e.target.value)}
                      defaultValue="">
                      <option value="">Assign to account...</option>
                      {accounts.filter(a => a.status === 'active').map(a => (
                        <option key={a.id} value={a.id}>{a.username} ({a.domain})</option>
                      ))}
                    </select>
                  )}
                </td>
                <td>
                  {ip.is_primary && <span className="badge-yellow">Primary</span>}
                  {ip.is_dedicated && !ip.is_primary && <span className="badge-blue">Dedicated</span>}
                  {!ip.is_primary && !ip.is_dedicated && <span className="badge-gray">Shared</span>}
                </td>
                <td>
                  <div className="flex gap-1">
                    {ip.account_id && (
                      <button onClick={() => handleUnassign(ip.id)} className="btn-ghost text-xs py-1">
                        <Unlink size={11} /> Unassign
                      </button>
                    )}
                    {!ip.is_primary && (
                      <button onClick={() => handleDelete(ip.id, ip.ip_address)} className="btn-ghost text-red-400 py-1">
                        <Trash2 size={13} />
                      </button>
                    )}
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
