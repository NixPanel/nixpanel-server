import { useState, useEffect } from 'react'
import { BarChart2, CheckCircle, XCircle, Play, RefreshCw } from 'lucide-react'
import api from '../../utils/api'

const TOOLS = [
  {
    id: 'awstats',
    name: 'AWStats',
    desc: 'Advanced Web Statistics — generates detailed web server log reports',
    schedules: ['daily', 'hourly', 'weekly'],
  },
  {
    id: 'webalizer',
    name: 'Webalizer',
    desc: 'Fast web server log analysis program that generates detailed usage statistics',
    schedules: ['daily', 'weekly', 'monthly'],
  },
  {
    id: 'goaccess',
    name: 'GoAccess',
    desc: 'Real-time web log analyzer with terminal and HTML report output',
    schedules: ['realtime', 'daily', 'weekly'],
  },
]

export default function Statistics() {
  const [toolStatus, setToolStatus] = useState({})
  const [settings, setSettings] = useState({})
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState({})
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)

  const fetchStatus = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/serverconfig/stats')
      setToolStatus(data.tools || {})
      setSettings(data.settings || {})
    } finally { setLoading(false) }
  }

  useEffect(() => { fetchStatus() }, [])

  const toggleTool = (toolId, enabled) => {
    setSettings(s => ({ ...s, [`${toolId}_enabled`]: enabled }))
  }

  const setSchedule = (toolId, schedule) => {
    setSettings(s => ({ ...s, [`${toolId}_schedule`]: schedule }))
  }

  const saveSettings = async () => {
    setSaving(true)
    setMessage(null)
    try {
      await api.post('/serverconfig/stats/settings', settings)
      setMessage({ type: 'success', text: 'Statistics settings saved' })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to save settings' })
    } finally { setSaving(false) }
  }

  const generateNow = async (toolId) => {
    setGenerating(g => ({ ...g, [toolId]: true }))
    setMessage(null)
    try {
      const { data } = await api.post(`/serverconfig/stats/generate/${toolId}`)
      setMessage({ type: 'success', text: data.message || `${toolId} statistics generated` })
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || `Failed to generate ${toolId} stats` })
    } finally { setGenerating(g => ({ ...g, [toolId]: false })) }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Statistics Software</h1>
          <p className="text-sm text-gray-500">Enable and configure web analytics tools</p>
        </div>
        <button onClick={saveSettings} disabled={saving || loading} className="btn-primary flex items-center gap-1.5">
          <CheckCircle size={13} />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </div>

      {message && (
        <div className={`card p-3 border-l-4 flex items-center gap-2 ${message.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          {message.type === 'success' ? <CheckCircle size={14} className="text-green-500" /> : <XCircle size={14} className="text-red-500" />}
          <p className={`text-sm ${message.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{message.text}</p>
        </div>
      )}

      {loading ? (
        <div className="card p-8 text-center text-gray-400">
          <RefreshCw size={24} className="mx-auto mb-2 animate-spin" />
          <p className="text-sm">Checking installed software...</p>
        </div>
      ) : (
        <div className="space-y-3">
          {TOOLS.map(tool => {
            const installed = toolStatus[tool.id]?.installed
            const enabled = settings[`${tool.id}_enabled`]
            const schedule = settings[`${tool.id}_schedule`] || tool.schedules[0]
            const isGenerating = generating[tool.id]

            return (
              <div key={tool.id} className="card">
                <div className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${installed ? (enabled ? 'bg-green-100' : 'bg-gray-100') : 'bg-gray-50'}`}>
                        <BarChart2 size={18} className={installed ? (enabled ? 'text-green-600' : 'text-gray-500') : 'text-gray-300'} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium text-gray-900">{tool.name}</h3>
                          {installed ? (
                            <span className="badge-green text-xs">Installed</span>
                          ) : (
                            <span className="badge text-xs bg-gray-100 text-gray-500">Not installed</span>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">{tool.desc}</p>
                        {!installed && (
                          <p className="text-xs text-amber-600 mt-1">
                            Install with: <code className="bg-amber-50 px-1 rounded">dnf install {tool.id}</code> or <code className="bg-amber-50 px-1 rounded">apt install {tool.id}</code>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {installed && enabled && (
                        <button
                          onClick={() => generateNow(tool.id)}
                          disabled={isGenerating}
                          className="btn-secondary flex items-center gap-1 text-xs py-1"
                          title="Generate stats now"
                        >
                          {isGenerating ? <RefreshCw size={11} className="animate-spin" /> : <Play size={11} />}
                          {isGenerating ? 'Running...' : 'Run Now'}
                        </button>
                      )}
                      <button
                        onClick={() => toggleTool(tool.id, !enabled)}
                        disabled={!installed}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                          enabled && installed ? 'bg-green-500' : 'bg-gray-200'
                        } disabled:opacity-40 disabled:cursor-not-allowed`}
                      >
                        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${enabled && installed ? 'translate-x-6' : 'translate-x-1'}`} />
                      </button>
                    </div>
                  </div>

                  {installed && enabled && (
                    <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-3">
                      <label className="text-xs text-gray-500 whitespace-nowrap">Generate schedule:</label>
                      <div className="flex gap-1.5">
                        {tool.schedules.map(s => (
                          <button
                            key={s}
                            onClick={() => setSchedule(tool.id, s)}
                            className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors capitalize ${
                              schedule === s ? 'bg-brand text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                            }`}
                          >
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
