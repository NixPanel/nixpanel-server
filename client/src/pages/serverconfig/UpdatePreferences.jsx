import { useState, useEffect } from 'react'
import { RefreshCw, Package, CheckCircle, XCircle, AlertTriangle, Download } from 'lucide-react'
import api from '../../utils/api'

export default function UpdatePreferences() {
  const [status, setStatus] = useState(null)
  const [updates, setUpdates] = useState(null)
  const [preferences, setPreferences] = useState({
    auto_update_security: false,
    auto_update_all: false,
    check_interval: 'daily',
    notify_on_updates: true,
  })
  const [loading, setLoading] = useState(true)
  const [checking, setChecking] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    fetchStatus()
  }, [])

  const fetchStatus = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/serverconfig/updates/status')
      setStatus(data)
      if (data.preferences) {
        setPreferences(p => ({ ...p, ...data.preferences }))
      }
    } finally { setLoading(false) }
  }

  const checkNow = async () => {
    setChecking(true)
    setMessage(null)
    setUpdates(null)
    try {
      const { data } = await api.get('/serverconfig/updates/check')
      setUpdates(data)
      setMessage({ type: 'success', text: `Found ${data.count || 0} available update(s)` })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to check for updates' })
    } finally { setChecking(false) }
  }

  const savePreferences = async () => {
    setSaving(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/updates/settings', preferences)
      setMessage({ type: 'success', text: 'Update preferences saved' })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to save preferences' })
    } finally { setSaving(false) }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Update Preferences</h1>
        <p className="text-sm text-gray-500">Configure automatic updates and check for available packages</p>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {/* Status */}
      <div className="card p-4">
        {loading ? (
          <div className="flex items-center gap-2 text-gray-400"><RefreshCw size={14} className="animate-spin" /><span className="text-sm">Checking status...</span></div>
        ) : (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                <Package size={20} className="text-brand" />
              </div>
              <div>
                <p className="font-medium text-gray-900">
                  {status?.available_updates > 0 ? (
                    <span className="text-amber-600">{status.available_updates} update{status.available_updates !== 1 ? 's' : ''} available</span>
                  ) : (
                    <span className="text-green-600">System is up to date</span>
                  )}
                </p>
                <p className="text-xs text-gray-500">
                  Package manager: <strong>{status?.package_manager || 'unknown'}</strong>
                  {status?.last_check && <span className="ml-2">• Last checked: {new Date(status.last_check).toLocaleString()}</span>}
                </p>
              </div>
            </div>
            <button onClick={checkNow} disabled={checking} className="btn-secondary flex items-center gap-1.5">
              <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
              {checking ? 'Checking...' : 'Check Now'}
            </button>
          </div>
        )}
      </div>

      {/* Available Updates List */}
      {updates?.packages?.length > 0 && (
        <div className="card">
          <div className="card-header flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-2"><Download size={14} /> Available Updates ({updates.count})</h2>
          </div>
          <div className="max-h-64 overflow-y-auto divide-y divide-gray-50">
            {updates.packages.slice(0, 100).map((pkg, i) => (
              <div key={i} className="px-4 py-2 flex items-center justify-between">
                <span className="text-sm font-mono text-gray-700">{pkg.name || pkg}</span>
                {pkg.version && <span className="text-xs text-gray-400">{pkg.version}</span>}
              </div>
            ))}
            {updates.packages.length > 100 && (
              <div className="px-4 py-2 text-xs text-gray-400">... and {updates.packages.length - 100} more</div>
            )}
          </div>
        </div>
      )}

      {/* Auto-update Warning */}
      {(preferences.auto_update_all) && (
        <div className="card border-l-4 border-amber-400 bg-amber-50">
          <div className="p-4 flex gap-3">
            <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-800">
              <p className="font-semibold">Automatic updates enabled</p>
              <p className="mt-1 text-xs">Full automatic updates can update packages that may change system behavior. Consider using security-only updates for production servers.</p>
            </div>
          </div>
        </div>
      )}

      {/* Preferences */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold">Update Preferences</h2></div>
        <div className="p-4 space-y-4">
          <div>
            <label className="form-label">Check Frequency</label>
            <select
              className="form-select"
              value={preferences.check_interval}
              onChange={e => setPreferences(p => ({ ...p, check_interval: e.target.value }))}
            >
              <option value="hourly">Hourly</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="never">Never (manual only)</option>
            </select>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="rounded mt-0.5"
                checked={preferences.notify_on_updates}
                onChange={e => setPreferences(p => ({ ...p, notify_on_updates: e.target.checked }))}
              />
              <div>
                <p className="text-sm font-medium">Email notification on available updates</p>
                <p className="text-xs text-gray-400">Send email to admin contact when updates are found</p>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="rounded mt-0.5"
                checked={preferences.auto_update_security}
                onChange={e => setPreferences(p => ({ ...p, auto_update_security: e.target.checked }))}
              />
              <div>
                <p className="text-sm font-medium">Auto-install security updates</p>
                <p className="text-xs text-gray-400">Automatically apply security patches without manual intervention</p>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="rounded mt-0.5"
                checked={preferences.auto_update_all}
                onChange={e => setPreferences(p => ({ ...p, auto_update_all: e.target.checked }))}
              />
              <div>
                <p className="text-sm font-medium">Auto-install all updates</p>
                <p className="text-xs text-gray-400 flex items-center gap-1">
                  <AlertTriangle size={10} className="text-amber-500" />
                  Includes non-security updates — use with caution on production servers
                </p>
              </div>
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button onClick={savePreferences} disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Preferences'}
            </button>
          </div>
        </div>
      </div>

      {/* NixPanel Updates */}
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-900">NixPanel Server</p>
            <p className="text-xs text-gray-400">Current version: v1.0.0</p>
          </div>
          <span className="badge-green">Up to date</span>
        </div>
      </div>
    </div>
  )
}
