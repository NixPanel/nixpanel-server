import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw, Eye, EyeOff, CheckCircle, AlertCircle, User, Globe, Mail, Lock, Package, Cpu, Network } from 'lucide-react'
import api from '../utils/api'

function generatePassword(len = 16) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%'
  return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

function usernameFromDomain(domain) {
  return domain.replace(/\..+$/, '').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 16)
}

export default function CreateAccount() {
  const navigate = useNavigate()
  const [form, setForm] = useState({
    username: '', domain: '', email: '', password: '',
    package_id: '', ip_address: '', php_version: '8.2',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [packages, setPackages] = useState([])
  const [ips, setIps] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(null)
  const [autoUsername, setAutoUsername] = useState(true)

  useEffect(() => {
    Promise.all([api.get('/packages'), api.get('/ip/available')])
      .then(([pkgRes, ipRes]) => {
        setPackages(pkgRes.data)
        setIps(ipRes.data)
        if (pkgRes.data.length > 0) {
          setForm(f => ({ ...f, package_id: pkgRes.data[0].id }))
        }
      })
  }, [])

  const handleDomainChange = (domain) => {
    const update = { domain }
    if (autoUsername) update.username = usernameFromDomain(domain)
    setForm(f => ({ ...f, ...update }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const { data } = await api.post('/accounts', {
        ...form,
        package_id: form.package_id || undefined,
        ip_address: form.ip_address || undefined,
      })
      setSuccess(data)
    } catch (err) {
      const errs = err.response?.data?.errors
      setError(errs ? errs.map(e => e.msg).join('; ') : (err.response?.data?.error || 'Failed to create account'))
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="max-w-lg mx-auto">
        <div className="card p-6 text-center">
          <CheckCircle size={48} className="text-green-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-900 mb-2">Account Created!</h2>
          <p className="text-gray-600 mb-4">
            The hosting account <strong>{success.username}</strong> for <strong>{success.domain}</strong> has been created.
          </p>
          <div className="bg-gray-50 rounded-lg p-4 text-left text-sm space-y-1 mb-4">
            <div><span className="text-gray-500">Username:</span> <strong>{success.username}</strong></div>
            <div><span className="text-gray-500">Domain:</span> <strong>{success.domain}</strong></div>
            <div><span className="text-gray-500">Home Dir:</span> <code className="text-xs">{success.home_dir}</code></div>
            <div><span className="text-gray-500">Doc Root:</span> <code className="text-xs">{success.document_root}</code></div>
            <div><span className="text-gray-500">IP:</span> <strong>{success.ip_address}</strong></div>
            <div><span className="text-gray-500">PHP:</span> <strong>{success.php_version}</strong></div>
          </div>
          <div className="flex gap-2 justify-center">
            <button onClick={() => navigate('/accounts')} className="btn-primary">View Accounts</button>
            <button onClick={() => { setSuccess(null); setForm({ username:'',domain:'',email:'',password:'',package_id:'',ip_address:'',php_version:'8.2' }) }} className="btn-secondary">
              Create Another
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-4">
        <h1 className="text-xl font-bold text-gray-900">Create Hosting Account</h1>
        <p className="text-sm text-gray-500">Set up a new hosting account with DNS, email, and web server configuration</p>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3 mb-4 text-sm text-red-700">
          <AlertCircle size={15} className="flex-shrink-0" />
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Account Info */}
        <div className="card">
          <div className="card-header">
            <h2 className="text-sm font-semibold">Account Information</h2>
          </div>
          <div className="p-4 space-y-4">
            <div>
              <label className="form-label">Domain Name <span className="text-red-500">*</span></label>
              <div className="relative">
                <Globe size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  className="form-input pl-8"
                  placeholder="example.com"
                  value={form.domain}
                  onChange={e => handleDomainChange(e.target.value.toLowerCase())}
                  required
                />
              </div>
            </div>

            <div>
              <label className="form-label">
                Username <span className="text-red-500">*</span>
                <span className="text-xs text-gray-400 ml-2 font-normal">system user account</span>
              </label>
              <div className="relative">
                <User size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  className="form-input pl-8"
                  placeholder="username"
                  value={form.username}
                  onChange={e => { setAutoUsername(false); setForm(f => ({ ...f, username: e.target.value.toLowerCase() })) }}
                  pattern="[a-z][a-z0-9_-]{0,31}"
                  required
                />
              </div>
              <p className="text-xs text-gray-400 mt-1">Lowercase letters, numbers, dash, underscore. Max 32 chars.</p>
            </div>

            <div>
              <label className="form-label">Contact Email <span className="text-red-500">*</span></label>
              <div className="relative">
                <Mail size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="email"
                  className="form-input pl-8"
                  placeholder="user@example.com"
                  value={form.email}
                  onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div>
              <label className="form-label">Password <span className="text-red-500">*</span></label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Lock size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-input pl-8 pr-10"
                    value={form.password}
                    onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    minLength={8}
                    required
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setForm(f => ({ ...f, password: generatePassword() }))}
                  className="btn-secondary text-xs px-3"
                >
                  <RefreshCw size={12} /> Generate
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Package & Resources */}
        <div className="card">
          <div className="card-header">
            <h2 className="text-sm font-semibold">Package & Resources</h2>
          </div>
          <div className="p-4 grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Package / Plan</label>
              <div className="relative">
                <Package size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <select
                  className="form-select pl-8"
                  value={form.package_id}
                  onChange={e => setForm(f => ({ ...f, package_id: e.target.value }))}
                >
                  <option value="">Custom / No Package</option>
                  {packages.map(p => (
                    <option key={p.id} value={p.id}>{p.name} — {p.disk_limit_mb > 0 ? `${p.disk_limit_mb / 1024}GB disk` : 'unlimited'}</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="form-label">PHP Version</label>
              <div className="relative">
                <Cpu size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <select
                  className="form-select pl-8"
                  value={form.php_version}
                  onChange={e => setForm(f => ({ ...f, php_version: e.target.value }))}
                >
                  {['7.4', '8.0', '8.1', '8.2', '8.3'].map(v => (
                    <option key={v} value={v}>PHP {v}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="col-span-2">
              <label className="form-label">IP Address</label>
              <div className="relative">
                <Network size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <select
                  className="form-select pl-8"
                  value={form.ip_address}
                  onChange={e => setForm(f => ({ ...f, ip_address: e.target.value }))}
                >
                  <option value="">Shared IP (auto-select)</option>
                  {ips.map(ip => (
                    <option key={ip.id} value={ip.ip_address}>{ip.ip_address} (dedicated)</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <button type="button" onClick={() => navigate('/accounts')} className="btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn-primary px-6">
            {loading ? (
              <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Creating...</>
            ) : 'Create Account'}
          </button>
        </div>
      </form>
    </div>
  )
}
