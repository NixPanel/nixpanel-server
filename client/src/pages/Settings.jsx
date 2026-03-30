import { useState, useEffect } from 'react'
import { Settings as SettingsIcon, Server, Shield, Key, RefreshCw, CheckCircle, AlertCircle, Info } from 'lucide-react'
import api from '../utils/api'
import { useAuth } from '../context/AuthContext'

export default function Settings() {
  const { user } = useAuth()
  const [sysInfo, setSysInfo] = useState(null)
  const [tab, setTab] = useState('system')
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [message, setMessage] = useState(null)
  const [loading, setLoading] = useState(false)
  const [auditLog, setAuditLog] = useState([])

  useEffect(() => {
    api.get('/system/info').then(({ data }) => setSysInfo(data)).catch(() => {})
    api.get('/system/audit?limit=50').then(({ data }) => setAuditLog(data.logs || [])).catch(() => {})
  }, [])

  const changePassword = async (e) => {
    e.preventDefault()
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match' })
      return
    }
    setLoading(true)
    try {
      await api.put('/auth/password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      })
      setMessage({ type: 'success', text: 'Password changed successfully' })
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to change password' })
    } finally { setLoading(false) }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Server Settings</h1>
        <p className="text-sm text-gray-500">System information and account settings</p>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          {message.type === 'success' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
          {message.text}
          <button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {['system', 'account', 'audit'].map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${tab === t ? 'border-brand text-brand' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {/* System Info */}
      {tab === 'system' && (
        <div className="space-y-4">
          {sysInfo && (
            <div className="card">
              <div className="card-header"><h2 className="text-sm font-semibold">System Information</h2></div>
              <div className="p-4 grid grid-cols-2 gap-4 text-sm">
                <div className="space-y-3">
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">Hostname</span>
                    <span className="font-medium font-mono">{sysInfo.hostname}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">Operating System</span>
                    <span className="font-medium">{sysInfo.platform || sysInfo.os}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">OS Version</span>
                    <span className="font-medium">{sysInfo.osVersion}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">Kernel</span>
                    <span className="font-medium font-mono text-xs">{sysInfo.kernel}</span>
                  </div>
                  <div className="flex justify-between pb-2">
                    <span className="text-gray-500">Architecture</span>
                    <span className="font-medium">{sysInfo.arch}</span>
                  </div>
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">CPU</span>
                    <span className="font-medium text-right">{sysInfo.cpu?.brand}</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">CPU Cores</span>
                    <span className="font-medium">{sysInfo.cpu?.physicalCores} physical / {sysInfo.cpu?.cores} logical</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">CPU Speed</span>
                    <span className="font-medium">{sysInfo.cpu?.speed} GHz</span>
                  </div>
                  <div className="flex justify-between border-b border-gray-50 pb-2">
                    <span className="text-gray-500">System Model</span>
                    <span className="font-medium">{sysInfo.system?.manufacturer} {sysInfo.system?.model}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="card p-4">
            <h3 className="text-sm font-semibold mb-3 flex items-center gap-2"><Info size={14} /> NixPanel Server</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Version</span><span className="font-medium">1.0.0</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Node.js</span><span className="font-medium font-mono">v18+</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Panel Port</span><span className="font-medium font-mono">2087</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Database</span><span className="font-medium">SQLite (better-sqlite3)</span></div>
            </div>
          </div>
        </div>
      )}

      {/* Account Settings */}
      {tab === 'account' && (
        <div className="max-w-md space-y-4">
          <div className="card p-4">
            <h3 className="text-sm font-semibold mb-1">Current Admin</h3>
            <p className="text-gray-600 text-sm">Logged in as <strong>{user?.username}</strong></p>
            {user?.email && <p className="text-gray-500 text-xs">{user.email}</p>}
          </div>

          <div className="card">
            <div className="card-header"><h3 className="text-sm font-semibold flex items-center gap-2"><Key size={14} /> Change Password</h3></div>
            <form onSubmit={changePassword} className="p-4 space-y-3">
              <div>
                <label className="form-label">Current Password</label>
                <input type="password" className="form-input" value={passwordForm.currentPassword}
                  onChange={e => setPasswordForm(p => ({ ...p, currentPassword: e.target.value }))} required />
              </div>
              <div>
                <label className="form-label">New Password</label>
                <input type="password" className="form-input" value={passwordForm.newPassword}
                  onChange={e => setPasswordForm(p => ({ ...p, newPassword: e.target.value }))} required minLength={8} />
              </div>
              <div>
                <label className="form-label">Confirm New Password</label>
                <input type="password" className="form-input" value={passwordForm.confirmPassword}
                  onChange={e => setPasswordForm(p => ({ ...p, confirmPassword: e.target.value }))} required />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center">
                {loading ? 'Changing...' : 'Change Password'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Audit Log */}
      {tab === 'audit' && (
        <div className="card overflow-hidden">
          <div className="card-header">
            <h2 className="text-sm font-semibold">Audit Log</h2>
            <span className="text-xs text-gray-400">{auditLog.length} recent entries</span>
          </div>
          <div className="overflow-auto max-h-screen">
            <table className="table-auto w-full">
              <thead><tr><th>Time</th><th>Admin</th><th>Action</th><th>Target</th><th>IP</th><th>Details</th></tr></thead>
              <tbody>
                {auditLog.length === 0 ? (
                  <tr><td colSpan={6} className="text-center py-8 text-gray-400">No audit log entries</td></tr>
                ) : auditLog.map(log => (
                  <tr key={log.id}>
                    <td className="text-xs text-gray-400 whitespace-nowrap">{new Date(log.created_at).toLocaleString()}</td>
                    <td className="font-medium">{log.admin_user}</td>
                    <td><span className="badge-blue font-mono text-xs">{log.action}</span></td>
                    <td className="text-xs text-gray-600">{log.target_type} {log.target_id}</td>
                    <td className="font-mono text-xs text-gray-400">{log.ip_address}</td>
                    <td className="text-xs text-gray-500 max-w-32 truncate" title={log.details}>{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
