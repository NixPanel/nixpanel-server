import { useState, useEffect } from 'react'
import { Package, Plus, Trash2, Edit2, RefreshCw, CheckCircle, XCircle } from 'lucide-react'
import api from '../utils/api'

const EMPTY_PKG = {
  name: '', description: '',
  disk_limit_mb: 10240, bandwidth_limit_mb: 102400,
  max_databases: 10, max_email_accounts: 20,
  max_subdomains: 25, max_ftp_accounts: 10,
  php_version: '8.2',
}

function formatMB(mb) {
  if (!mb || mb === 0) return 'Unlimited'
  if (mb >= 1024) return `${(mb / 1024).toFixed(0)} GB`
  return `${mb} MB`
}

export default function Packages() {
  const [packages, setPackages] = useState([])
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_PKG)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState(null)

  const load = async () => {
    const { data } = await api.get('/packages')
    setPackages(data)
  }
  useEffect(() => { load() }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      if (editing) {
        await api.put(`/packages/${editing}`, form)
        setMessage({ type: 'success', text: 'Package updated' })
      } else {
        await api.post('/packages', form)
        setMessage({ type: 'success', text: `Package "${form.name}" created` })
      }
      setEditing(null)
      setForm(EMPTY_PKG)
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Operation failed' })
    } finally { setLoading(false) }
  }

  const handleEdit = (pkg) => {
    setEditing(pkg.id)
    setForm({ ...pkg })
  }

  const handleDelete = async (id, name) => {
    if (!confirm(`Delete package "${name}"?`)) return
    try {
      await api.delete(`/packages/${id}`)
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Cannot delete package' })
    }
  }

  const f = (key) => ({ value: form[key], onChange: e => setForm(p => ({ ...p, [key]: e.target.value })) })

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Packages / Plans</h1>
          <p className="text-sm text-gray-500">Manage hosting packages and resource limits</p>
        </div>
        {!editing && (
          <button onClick={() => { setEditing('new'); setForm(EMPTY_PKG) }} className="btn-primary">
            <Plus size={14} /> Create Package
          </button>
        )}
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${
          message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {message.type === 'success' ? <CheckCircle size={14} /> : <XCircle size={14} />}
          {message.text}
          <button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {/* Edit/Create Form */}
      {editing && (
        <div className="card">
          <div className="card-header">
            <h2 className="text-sm font-semibold">{editing === 'new' ? 'Create Package' : 'Edit Package'}</h2>
          </div>
          <form onSubmit={handleSubmit} className="p-4">
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label className="form-label">Package Name <span className="text-red-500">*</span></label>
                <input type="text" className="form-input" placeholder="e.g. starter, business, pro" {...f('name')} required />
              </div>
              <div>
                <label className="form-label">PHP Version</label>
                <select className="form-select" {...f('php_version')}>
                  {['7.4', '8.0', '8.1', '8.2', '8.3'].map(v => <option key={v} value={v}>PHP {v}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="form-label">Description</label>
                <input type="text" className="form-input" placeholder="Package description" {...f('description')} />
              </div>
            </div>
            <div className="grid grid-cols-4 gap-3 mb-4">
              {[
                { label: 'Disk (MB)', key: 'disk_limit_mb', hint: '0 = unlimited' },
                { label: 'Bandwidth (MB)', key: 'bandwidth_limit_mb', hint: '0 = unlimited' },
                { label: 'Databases', key: 'max_databases', hint: '0 = unlimited' },
                { label: 'Email Accounts', key: 'max_email_accounts', hint: '0 = unlimited' },
                { label: 'Subdomains', key: 'max_subdomains', hint: '0 = unlimited' },
                { label: 'FTP Accounts', key: 'max_ftp_accounts', hint: '0 = unlimited' },
              ].map(field => (
                <div key={field.key}>
                  <label className="form-label">{field.label}</label>
                  <input type="number" className="form-input" min="0" {...f(field.key)} />
                  <p className="text-xs text-gray-400 mt-0.5">{field.hint}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => { setEditing(null); setForm(EMPTY_PKG) }} className="btn-secondary">Cancel</button>
              <button type="submit" disabled={loading} className="btn-primary">
                {loading ? 'Saving...' : editing === 'new' ? 'Create Package' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Package list */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        {packages.map(pkg => (
          <div key={pkg.id} className="card">
            <div className="p-4">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-semibold text-gray-900 capitalize">{pkg.name}</h3>
                  {pkg.description && <p className="text-xs text-gray-500 mt-0.5">{pkg.description}</p>}
                </div>
                <div className="flex gap-1">
                  <button onClick={() => handleEdit(pkg)} className="btn-ghost p-1"><Edit2 size={13} /></button>
                  <button onClick={() => handleDelete(pkg.id, pkg.name)} className="btn-ghost p-1 text-red-400"><Trash2 size={13} /></button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-gray-50 rounded p-2">
                  <p className="text-gray-400">Disk</p>
                  <p className="font-medium">{formatMB(pkg.disk_limit_mb)}</p>
                </div>
                <div className="bg-gray-50 rounded p-2">
                  <p className="text-gray-400">Bandwidth</p>
                  <p className="font-medium">{formatMB(pkg.bandwidth_limit_mb)}</p>
                </div>
                <div className="bg-gray-50 rounded p-2">
                  <p className="text-gray-400">Databases</p>
                  <p className="font-medium">{pkg.max_databases === 0 ? '∞' : pkg.max_databases}</p>
                </div>
                <div className="bg-gray-50 rounded p-2">
                  <p className="text-gray-400">Email Accounts</p>
                  <p className="font-medium">{pkg.max_email_accounts === 0 ? '∞' : pkg.max_email_accounts}</p>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                <span className="text-gray-500">PHP {pkg.php_version}</span>
                <span className="badge-blue">{pkg.accounts_count || 0} accounts</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {packages.length === 0 && !editing && (
        <div className="text-center py-12 text-gray-400">
          <Package size={40} className="mx-auto mb-3 opacity-20" />
          <p>No packages configured. Create your first package.</p>
        </div>
      )}
    </div>
  )
}
