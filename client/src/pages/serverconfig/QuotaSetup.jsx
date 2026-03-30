import { useState, useEffect } from 'react'
import { HardDrive, CheckCircle, XCircle, AlertTriangle, RefreshCw } from 'lucide-react'
import api from '../../utils/api'

export default function QuotaSetup() {
  const [status, setStatus] = useState(null)
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [message, setMessage] = useState(null)
  const [settings, setSettings] = useState({ grace_period: 7, warn_threshold: 90 })

  const fetchStatus = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/serverconfig/quota')
      setStatus(data)
      if (data.grace_period) setSettings(s => ({ ...s, grace_period: data.grace_period }))
      if (data.warn_threshold) setSettings(s => ({ ...s, warn_threshold: data.warn_threshold }))
    } finally { setLoading(false) }
  }

  const fetchReport = async () => {
    try {
      const { data } = await api.get('/serverconfig/quota/report')
      setReport(data.report)
    } catch {}
  }

  useEffect(() => {
    fetchStatus()
    fetchReport()
  }, [])

  const enableQuota = async () => {
    setActionLoading(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/quota/enable')
      setMessage({ type: 'success', text: 'Disk quota enabled and initialized successfully' })
      fetchStatus()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to enable quota' })
    } finally { setActionLoading(false) }
  }

  const disableQuota = async () => {
    setActionLoading(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/quota/disable')
      setMessage({ type: 'success', text: 'Disk quota disabled' })
      fetchStatus()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to disable quota' })
    } finally { setActionLoading(false) }
  }

  const saveSettings = async () => {
    setActionLoading(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/quota/settings', settings)
      setMessage({ type: 'success', text: 'Quota settings saved' })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to save settings' })
    } finally { setActionLoading(false) }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Initial Quota Setup</h1>
        <p className="text-sm text-gray-500">Enable and configure disk quota enforcement on the server</p>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {/* Status Card */}
      <div className="card p-4">
        {loading ? (
          <div className="flex items-center gap-2 text-gray-400"><RefreshCw size={14} className="animate-spin" /><span className="text-sm">Loading quota status...</span></div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${status?.quota_enabled ? 'bg-green-100' : 'bg-gray-100'}`}>
                <HardDrive size={20} className={status?.quota_enabled ? 'text-green-600' : 'text-gray-400'} />
              </div>
              <div>
                <p className="font-medium text-gray-900">Disk Quota</p>
                <p className={`text-sm ${status?.quota_enabled ? 'text-green-600' : 'text-gray-400'}`}>
                  {status?.quota_enabled ? 'Active — quotas are being enforced' : 'Inactive — quotas are not enforced'}
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {status?.quota_enabled ? (
                <button onClick={disableQuota} disabled={actionLoading} className="btn-danger">
                  {actionLoading ? 'Working...' : 'Disable Quota'}
                </button>
              ) : (
                <button onClick={enableQuota} disabled={actionLoading} className="btn-success">
                  {actionLoading ? 'Initializing...' : 'Enable Quota'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Filesystem Info */}
      {status?.filesystems?.length > 0 && (
        <div className="card">
          <div className="card-header"><h2 className="text-sm font-semibold">Filesystem Quota Support</h2></div>
          <div className="divide-y divide-gray-50">
            {status.filesystems.map((fs, i) => (
              <div key={i} className="px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">{fs.mount}</p>
                  <p className="text-xs text-gray-400">{fs.device} — {fs.type}</p>
                </div>
                <div className="flex gap-1.5">
                  {fs.usrquota && <span className="badge-green text-xs">usrquota</span>}
                  {fs.grpquota && <span className="badge-blue text-xs">grpquota</span>}
                  {!fs.usrquota && !fs.grpquota && <span className="badge text-xs">no quota</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!status?.quota_enabled && (
        <div className="card border-l-4 border-amber-400 bg-amber-50">
          <div className="p-4 flex gap-3">
            <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800">
              <p className="font-semibold">Quota requires filesystem mount options</p>
              <p className="mt-1 text-xs">Add <code className="bg-amber-100 px-1 rounded">usrquota,grpquota</code> to your filesystem's mount options in <code className="bg-amber-100 px-1 rounded">/etc/fstab</code> and remount before enabling quota.</p>
            </div>
          </div>
        </div>
      )}

      {/* Settings */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold">Quota Settings</h2></div>
        <div className="p-4 space-y-4">
          <div>
            <label className="form-label">Grace Period (days)</label>
            <input
              type="number"
              className="form-input"
              value={settings.grace_period}
              onChange={e => setSettings(s => ({ ...s, grace_period: Number(e.target.value) }))}
              min={1} max={30}
            />
            <p className="text-xs text-gray-400 mt-1">Days users can exceed soft quota before enforcement</p>
          </div>
          <div>
            <label className="form-label">Warning Threshold (%)</label>
            <input
              type="number"
              className="form-input"
              value={settings.warn_threshold}
              onChange={e => setSettings(s => ({ ...s, warn_threshold: Number(e.target.value) }))}
              min={50} max={99}
            />
            <p className="text-xs text-gray-400 mt-1">Send warning email when usage reaches this percentage</p>
          </div>
          <div className="flex justify-end">
            <button onClick={saveSettings} disabled={actionLoading} className="btn-primary">
              Save Settings
            </button>
          </div>
        </div>
      </div>

      {/* Report */}
      {report && (
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="text-sm font-semibold">Quota Report</h2>
            <button onClick={fetchReport} className="text-xs text-brand hover:underline">Refresh</button>
          </div>
          <div className="p-4">
            <pre className="text-xs font-mono text-gray-600 whitespace-pre-wrap bg-gray-50 rounded-lg p-3 overflow-x-auto">{report}</pre>
          </div>
        </div>
      )}
    </div>
  )
}
