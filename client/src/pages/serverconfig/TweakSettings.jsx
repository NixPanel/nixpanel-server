import { useState, useEffect } from 'react'
import { Settings, Mail, Code2, Shield, HardDrive, Wifi, CheckCircle, XCircle, Save } from 'lucide-react'
import api from '../../utils/api'

const SECTIONS = [
  { id: 'mail', label: 'Mail', icon: Mail },
  { id: 'php', label: 'PHP', icon: Code2 },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'quota', label: 'Quota', icon: HardDrive },
  { id: 'bandwidth', label: 'Bandwidth', icon: Wifi },
]

const FIELD_META = {
  // Mail
  max_email_per_hour: { label: 'Max Emails Per Hour', type: 'number', desc: 'Per domain hourly email limit (0 = unlimited)' },
  mail_queue_max: { label: 'Mail Queue Max', type: 'number', desc: 'Maximum messages allowed in the mail queue' },
  spam_score_threshold: { label: 'Spam Score Threshold', type: 'number', desc: 'SpamAssassin score to mark as spam' },
  enable_spamassassin: { label: 'Enable SpamAssassin', type: 'boolean', desc: 'Enable spam filtering' },
  enable_clamav: { label: 'Enable ClamAV', type: 'boolean', desc: 'Enable email virus scanning' },
  // PHP
  php_upload_max_filesize: { label: 'Upload Max File Size', type: 'text', desc: 'Max PHP upload size (e.g. 64M)' },
  php_post_max_size: { label: 'Post Max Size', type: 'text', desc: 'Max POST data size (e.g. 64M)' },
  php_max_execution_time: { label: 'Max Execution Time', type: 'number', desc: 'PHP script timeout in seconds' },
  php_memory_limit: { label: 'Memory Limit', type: 'text', desc: 'Per-script memory limit (e.g. 256M)' },
  php_display_errors: { label: 'Display Errors', type: 'boolean', desc: 'Show PHP errors in browser (disable in production)' },
  // Security
  max_login_attempts: { label: 'Max Login Attempts', type: 'number', desc: 'Lockout after N failed login attempts' },
  login_lockout_duration: { label: 'Lockout Duration (min)', type: 'number', desc: 'Minutes to lock account after failed attempts' },
  session_timeout: { label: 'Session Timeout (min)', type: 'number', desc: 'Admin session inactivity timeout' },
  enable_two_factor: { label: 'Enable 2FA', type: 'boolean', desc: 'Require two-factor authentication for admin' },
  // Quota
  default_disk_quota: { label: 'Default Disk Quota (MB)', type: 'number', desc: 'Default disk quota for new accounts (0 = unlimited)' },
  default_bandwidth: { label: 'Default Bandwidth (MB)', type: 'number', desc: 'Default monthly bandwidth for new accounts (0 = unlimited)' },
  quota_warn_percent: { label: 'Quota Warning (%)', type: 'number', desc: 'Warn user when disk usage reaches this percentage' },
  // Bandwidth
  bandwidth_overage_suspend: { label: 'Suspend on Overage', type: 'boolean', desc: 'Suspend accounts that exceed their bandwidth limit' },
  bandwidth_check_interval: { label: 'Check Interval (hours)', type: 'number', desc: 'How often to check bandwidth usage' },
}

const SECTION_KEYS = {
  mail: ['max_email_per_hour', 'mail_queue_max', 'spam_score_threshold', 'enable_spamassassin', 'enable_clamav'],
  php: ['php_upload_max_filesize', 'php_post_max_size', 'php_max_execution_time', 'php_memory_limit', 'php_display_errors'],
  security: ['max_login_attempts', 'login_lockout_duration', 'session_timeout', 'enable_two_factor'],
  quota: ['default_disk_quota', 'default_bandwidth', 'quota_warn_percent'],
  bandwidth: ['bandwidth_overage_suspend', 'bandwidth_check_interval'],
}

export default function TweakSettings() {
  const [activeSection, setActiveSection] = useState('mail')
  const [settings, setSettings] = useState({})
  const [form, setForm] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    api.get('/serverconfig/tweak').then(({ data }) => {
      setSettings(data)
      setForm(data)
      setLoading(false)
    })
  }, [])

  const handleChange = (key, value) => {
    setForm(p => ({ ...p, [key]: value }))
  }

  const saveSection = async () => {
    setSaving(true)
    setMessage(null)
    const keys = SECTION_KEYS[activeSection]
    const payload = {}
    keys.forEach(k => { payload[k] = form[k] })
    try {
      await api.post(`/serverconfig/tweak/${activeSection}`, payload)
      setSettings(p => ({ ...p, ...payload }))
      setMessage({ type: 'success', text: 'Settings saved successfully' })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to save settings' })
    } finally { setSaving(false) }
  }

  const keys = SECTION_KEYS[activeSection] || []

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Tweak Settings</h1>
        <p className="text-sm text-gray-500">Fine-tune server behavior across different categories</p>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      <div className="card">
        {/* Tabs */}
        <div className="flex border-b border-gray-100 overflow-x-auto">
          {SECTIONS.map(s => (
            <button
              key={s.id}
              onClick={() => { setActiveSection(s.id); setMessage(null) }}
              className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                activeSection === s.id
                  ? 'border-brand text-brand'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              <s.icon size={14} />
              {s.label}
            </button>
          ))}
        </div>

        {/* Fields */}
        <div className="p-4 space-y-4">
          {loading ? (
            <div className="py-8 text-center text-gray-400 text-sm">Loading settings...</div>
          ) : (
            keys.map(key => {
              const meta = FIELD_META[key]
              if (!meta) return null
              const value = form[key] ?? ''

              return (
                <div key={key} className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <label className="form-label">{meta.label}</label>
                    <p className="text-xs text-gray-400">{meta.desc}</p>
                  </div>
                  <div className="flex-shrink-0 w-48">
                    {meta.type === 'boolean' ? (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          onClick={() => handleChange(key, false)}
                          className={`px-3 py-1.5 text-xs rounded-l-lg border font-medium transition-colors ${
                            !value || value === 'false' || value === false
                              ? 'bg-gray-200 text-gray-800 border-gray-300'
                              : 'bg-white text-gray-400 border-gray-200'
                          }`}
                        >Off</button>
                        <button
                          onClick={() => handleChange(key, true)}
                          className={`px-3 py-1.5 text-xs rounded-r-lg border font-medium transition-colors ${
                            value === true || value === 'true'
                              ? 'bg-green-500 text-white border-green-500'
                              : 'bg-white text-gray-400 border-gray-200'
                          }`}
                        >On</button>
                      </div>
                    ) : (
                      <input
                        type={meta.type === 'number' ? 'number' : 'text'}
                        className="form-input"
                        value={value}
                        onChange={e => handleChange(key, meta.type === 'number' ? Number(e.target.value) : e.target.value)}
                        min={meta.type === 'number' ? 0 : undefined}
                      />
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>

        <div className="px-4 py-3 border-t border-gray-100 flex justify-end">
          <button onClick={saveSection} disabled={saving || loading} className="btn-primary flex items-center gap-1.5">
            <Save size={13} />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>
  )
}
