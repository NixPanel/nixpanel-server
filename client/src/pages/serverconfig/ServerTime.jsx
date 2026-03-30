import { useState, useEffect } from 'react'
import { Clock, RefreshCw, CheckCircle, XCircle, Globe, Wifi } from 'lucide-react'
import api from '../../utils/api'

export default function ServerTime() {
  const [info, setInfo] = useState(null)
  const [timezones, setTimezones] = useState([])
  const [selectedTz, setSelectedTz] = useState('')
  const [tzSearch, setTzSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    fetchInfo()
    api.get('/serverconfig/time/timezones').then(({ data }) => setTimezones(data.timezones || []))
    const tick = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(tick)
  }, [])

  const fetchInfo = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/serverconfig/time')
      setInfo(data)
      setSelectedTz(data.timezone || 'UTC')
    } catch (err) {
      setMessage({ type: 'error', text: 'Failed to load time info' })
    } finally { setLoading(false) }
  }

  const setTimezone = async () => {
    setSaving(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/time/timezone', { timezone: selectedTz })
      setMessage({ type: 'success', text: `Timezone set to ${selectedTz}` })
      fetchInfo()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to set timezone' })
    } finally { setSaving(false) }
  }

  const toggleNtp = async (enable) => {
    setSaving(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/time/ntp', { enable })
      setMessage({ type: 'success', text: `NTP ${enable ? 'enabled' : 'disabled'}` })
      fetchInfo()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to toggle NTP' })
    } finally { setSaving(false) }
  }

  const syncNow = async () => {
    setSyncing(true)
    setMessage(null)
    try {
      const { data } = await api.post('/serverconfig/time/sync')
      setMessage({ type: 'success', text: data.message || 'Time synchronized successfully' })
      fetchInfo()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Sync failed' })
    } finally { setSyncing(false) }
  }

  const filteredTz = timezones.filter(tz => tz.toLowerCase().includes(tzSearch.toLowerCase()))

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Server Time</h1>
        <p className="text-sm text-gray-500">Configure timezone and NTP synchronization</p>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {/* Current Time */}
      <div className="card p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
              <Clock size={20} className="text-brand" />
            </div>
            <div>
              <p className="text-xs text-gray-500">Current Server Time</p>
              <p className="text-2xl font-mono font-bold text-gray-900">{now.toLocaleTimeString()}</p>
              <p className="text-xs text-gray-500">{now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500">Timezone</p>
            <p className="font-semibold text-gray-900">{info?.timezone || '—'}</p>
            <div className="flex items-center gap-1 justify-end mt-1">
              <div className={`w-2 h-2 rounded-full ${info?.ntp_enabled ? 'bg-green-500' : 'bg-gray-300'}`} />
              <p className="text-xs text-gray-500">{info?.ntp_enabled ? 'NTP Active' : 'NTP Off'}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Timezone */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold flex items-center gap-2"><Globe size={14} /> Timezone</h2></div>
        <div className="p-4 space-y-3">
          <input
            type="text"
            className="form-input"
            placeholder="Search timezones..."
            value={tzSearch}
            onChange={e => setTzSearch(e.target.value)}
          />
          <select
            className="form-select"
            value={selectedTz}
            onChange={e => setSelectedTz(e.target.value)}
            size={6}
          >
            {filteredTz.length > 0 ? filteredTz.map(tz => (
              <option key={tz} value={tz}>{tz}</option>
            )) : (
              <option disabled>No timezones found</option>
            )}
          </select>
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Selected: <strong>{selectedTz}</strong></p>
            <button onClick={setTimezone} disabled={saving || selectedTz === info?.timezone} className="btn-primary">
              {saving ? 'Saving...' : 'Set Timezone'}
            </button>
          </div>
        </div>
      </div>

      {/* NTP */}
      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold flex items-center gap-2"><Wifi size={14} /> NTP Synchronization</h2></div>
        <div className="p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Network Time Protocol</p>
              <p className="text-xs text-gray-400">Automatically sync time with internet servers</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => toggleNtp(false)}
                disabled={saving || !info?.ntp_enabled}
                className={`px-3 py-1.5 text-xs rounded-lg font-medium transition-colors ${!info?.ntp_enabled ? 'bg-gray-200 text-gray-700' : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'}`}
              >
                Disabled
              </button>
              <button
                onClick={() => toggleNtp(true)}
                disabled={saving || info?.ntp_enabled}
                className={`px-3 py-1.5 text-xs rounded-lg font-medium transition-colors ${info?.ntp_enabled ? 'bg-green-500 text-white' : 'bg-white border border-gray-200 text-gray-500 hover:bg-gray-50'}`}
              >
                Enabled
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-100">
            <div>
              <p className="text-sm font-medium">Force Sync Now</p>
              <p className="text-xs text-gray-400">Immediately synchronize with NTP servers</p>
            </div>
            <button onClick={syncNow} disabled={syncing} className="btn-secondary flex items-center gap-1.5">
              <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>

          {info?.tracking && (
            <div className="bg-gray-50 rounded-lg p-3">
              <p className="text-xs font-medium text-gray-600 mb-2">Chrony Tracking</p>
              <pre className="text-xs text-gray-500 whitespace-pre-wrap font-mono">{info.tracking}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
