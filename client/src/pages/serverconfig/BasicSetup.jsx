import { useState, useEffect, useRef } from 'react'
import {
  Bell, Server, Globe, CheckCircle, XCircle, AlertTriangle,
  Search, Loader2, ChevronDown, Info,
} from 'lucide-react'
import api from '../../utils/api'

// ─── Sub-components ──────────────────────────────────────────────────────────

function Toast({ toast }) {
  if (!toast) return null
  return (
    <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl text-sm font-medium transition-all
      ${toast.type === 'success' ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
      {toast.type === 'success' ? <CheckCircle size={15} /> : <XCircle size={15} />}
      {toast.text}
    </div>
  )
}

function Toggle({ value, onChange }) {
  const on = value === true || value === 'true'
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none
        ${on ? 'bg-brand' : 'bg-gray-200'}`}
    >
      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform
        ${on ? 'translate-x-4.5' : 'translate-x-0.5'}`}
        style={{ transform: on ? 'translateX(18px)' : 'translateX(2px)' }}
      />
    </button>
  )
}

function Field({ label, help, required, children }) {
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-gray-700 flex items-center gap-1">
        {label}
        {required && <span className="text-red-400">*</span>}
      </label>
      {children}
      {help && <p className="text-xs text-gray-400 leading-snug">{help}</p>}
    </div>
  )
}

function Card({ title, icon: Icon, children, className = '' }) {
  return (
    <div className={`card flex flex-col ${className}`}>
      <div className="card-header flex items-center gap-2">
        <Icon size={14} className="text-brand" />
        <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
      </div>
      <div className="p-4 space-y-4 flex-1">{children}</div>
    </div>
  )
}

// Nameserver row with inline verify
function NSRow({ label, value, onChange, optional, allNS }) {
  const [state, setState] = useState(null) // null | 'loading' | {ok, addresses, ms, error}

  const verify = async () => {
    if (!value.trim()) return
    setState('loading')
    try {
      const { data } = await api.get(`/serverconfig/basic/verify-ns?ns=${encodeURIComponent(value.trim())}`)
      setState(data)
    } catch {
      setState({ ok: false, error: 'Request failed' })
    }
  }

  const isDupe = value.trim() && allNS.filter(v => v.trim() === value.trim()).length > 1

  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-gray-700">
        {label} {optional && <span className="text-gray-400 font-normal">(optional)</span>}
      </label>
      <div className="flex gap-2">
        <input
          type="text"
          className={`form-input flex-1 font-mono text-sm ${isDupe ? 'border-amber-300' : ''}`}
          placeholder={`ns${label.slice(-1)}.yourdomain.com`}
          value={value}
          onChange={e => { onChange(e.target.value); setState(null) }}
          spellCheck={false}
        />
        <button
          type="button"
          onClick={verify}
          disabled={!value.trim() || state === 'loading'}
          className="btn-secondary px-3 flex items-center gap-1.5 text-xs flex-shrink-0"
        >
          {state === 'loading'
            ? <Loader2 size={12} className="animate-spin" />
            : <Search size={12} />}
          Verify
        </button>
      </div>
      {isDupe && (
        <p className="text-xs text-amber-600 flex items-center gap-1">
          <AlertTriangle size={11} /> Duplicate nameserver
        </p>
      )}
      {state && state !== 'loading' && (
        <div className={`flex items-center gap-1.5 text-xs rounded px-2 py-1
          ${state.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'}`}>
          {state.ok
            ? <><CheckCircle size={11} /> Resolves to {state.addresses?.join(', ')} ({state.ms}ms)</>
            : <><XCircle size={11} /> {state.error || 'Does not resolve'}</>}
        </div>
      )}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

const EMPTY = {
  contact_email: '', email_from_name: '', email_reply_to: '',
  contact_pager: '', slack_webhook_url: '', post_notification_url: '',
  primary_ipv4: '', ipv6_address: '', ethernet_device: '',
  home_directory: '/home', home_dir_prefix: 'home',
  cgi_bin_alias: 'true', apache_log_style: 'combined',
  dns_ttl: '14400', ns_ttl: '86400',
  primary_ns: '', secondary_ns: '', nameserver3: '', nameserver4: '',
}

export default function BasicSetup() {
  const [form, setForm] = useState(EMPTY)
  const [interfaces, setInterfaces] = useState([])
  const [detectedIP, setDetectedIP] = useState('')
  const [namedNS, setNamedNS] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const toastTimer = useRef(null)

  useEffect(() => {
    api.get('/serverconfig/basic').then(({ data }) => {
      setForm({ ...EMPTY, ...data.settings })
      setInterfaces(data.interfaces || [])
      setDetectedIP(data.detected_ipv4 || '')
      setNamedNS(data.named_ns || [])
      setLoading(false)
    }).catch(() => {
      setLoading(false)
      showToast('error', 'Failed to load settings')
    })
  }, [])

  const f = (key) => ({ value: form[key] ?? '', onChange: e => set(key, e.target.value) })
  const set = (key, val) => setForm(p => ({ ...p, [key]: val }))

  const showToast = (type, text) => {
    clearTimeout(toastTimer.current)
    setToast({ type, text })
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }

  const handleSave = async () => {
    if (!form.primary_ipv4.trim()) {
      showToast('error', 'Primary IPv4 address is required')
      return
    }
    setSaving(true)
    try {
      await api.post('/serverconfig/basic', form)
      showToast('success', 'Basic setup saved successfully')
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to save settings')
    } finally { setSaving(false) }
  }

  const nsValues = [form.primary_ns, form.secondary_ns, form.nameserver3, form.nameserver4]
  const hasNSWarning = nsValues.filter(v => v.trim()).length === 0

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24 text-gray-400">
        <Loader2 size={20} className="animate-spin mr-2" />
        <span className="text-sm">Loading settings...</span>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold text-gray-900">Basic WebHost Manager Setup</h1>
        <p className="text-sm text-gray-500 mt-0.5">Configure core server settings, notifications, DNS, and nameservers</p>
      </div>

      {/* 2-column card grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* ── Card 1: Notifications ── */}
        <Card title="Notifications" icon={Bell}>
          <Field label="Contact Email(s)" help="Comma-separated. Receives security alerts and system notifications.">
            <input type="text" className="form-input" placeholder="admin@yourdomain.com, ops@yourdomain.com" {...f('contact_email')} />
          </Field>
          <Field label="Email From Name" help="Sender name used in outgoing notification emails.">
            <input type="text" className="form-input" placeholder="NixPanel Server" {...f('email_from_name')} />
          </Field>
          <Field label="Email Reply-To" help="Reply-to address for notification emails.">
            <input type="text" className="form-input" placeholder="noreply@yourdomain.com" {...f('email_reply_to')} />
          </Field>
          <Field label="Contact Pager" help="Phone number or pager address for critical alerts.">
            <input type="text" className="form-input" placeholder="+1-555-000-0000 or pager@provider.com" {...f('contact_pager')} />
          </Field>
          <Field label="Slack Webhook URL" help="Post critical alerts to a Slack channel.">
            <input type="url" className="form-input" placeholder="https://hooks.slack.com/services/..." {...f('slack_webhook_url')} />
          </Field>
          <Field label="POST Notification URL" help="HTTP endpoint to receive JSON alert payloads.">
            <input type="url" className="form-input" placeholder="https://yourdomain.com/webhook" {...f('post_notification_url')} />
          </Field>
        </Card>

        {/* ── Card 2: Server Configuration ── */}
        <Card title="Server Configuration" icon={Server}>
          <Field
            label="Primary IPv4 Address"
            required
            help={detectedIP ? `Auto-detected: ${detectedIP}` : 'The main IP address for this server.'}
          >
            <div className="relative">
              <input
                type="text"
                className="form-input font-mono pr-24"
                placeholder="192.168.1.1"
                {...f('primary_ipv4')}
              />
              {detectedIP && form.primary_ipv4 !== detectedIP && (
                <button
                  type="button"
                  onClick={() => set('primary_ipv4', detectedIP)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-brand hover:underline whitespace-nowrap"
                >
                  Use detected
                </button>
              )}
            </div>
          </Field>
          <Field label="IPv6 Address" help="Optional. Leave blank if IPv6 is not configured.">
            <input type="text" className="form-input font-mono" placeholder="2001:db8::1" {...f('ipv6_address')} />
          </Field>
          <Field label="Ethernet Device" help="Primary network interface bound to the server IP.">
            {interfaces.length > 0 ? (
              <div className="relative">
                <select
                  className="form-select pr-8 appearance-none"
                  value={form.ethernet_device}
                  onChange={e => set('ethernet_device', e.target.value)}
                >
                  <option value="">— Select interface —</option>
                  {interfaces.map(iface => (
                    <option key={iface.name} value={iface.name}>
                      {iface.name}{iface.ipv4 ? ` (${iface.ipv4})` : ''}
                    </option>
                  ))}
                  <option value="__manual__">Enter manually…</option>
                </select>
                <ChevronDown size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
              </div>
            ) : null}
            {(interfaces.length === 0 || form.ethernet_device === '__manual__') && (
              <input
                type="text"
                className="form-input font-mono mt-1"
                placeholder="eth0"
                value={form.ethernet_device === '__manual__' ? '' : form.ethernet_device}
                onChange={e => set('ethernet_device', e.target.value)}
              />
            )}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Home Directory" help="Base directory for user accounts.">
              <input type="text" className="form-input font-mono" placeholder="/home" {...f('home_directory')} />
            </Field>
            <Field label="Home Dir Prefix" help="Prefix for home directory paths.">
              <input type="text" className="form-input font-mono" placeholder="home" {...f('home_dir_prefix')} />
            </Field>
          </div>
          <Field label="CGI-bin Script Alias" help="Creates a cgi-bin ScriptAlias for each account.">
            <div className="flex items-center gap-3 pt-0.5">
              <Toggle value={form.cgi_bin_alias} onChange={val => set('cgi_bin_alias', String(val))} />
              <span className="text-sm text-gray-600">{form.cgi_bin_alias === 'true' || form.cgi_bin_alias === true ? 'Enabled' : 'Disabled'}</span>
            </div>
          </Field>
          <Field label="Apache Log Style" help="Format used for Apache access log entries.">
            <select className="form-select" value={form.apache_log_style} onChange={e => set('apache_log_style', e.target.value)}>
              <option value="combined">Combined — includes referer and user-agent</option>
              <option value="common">Common — basic IP, method, status, size</option>
            </select>
          </Field>
        </Card>

        {/* ── Card 3: DNS Settings ── */}
        <Card title="DNS Settings" icon={Globe}>
          <div className="p-3 bg-blue-50 border border-blue-100 rounded-lg flex gap-2.5">
            <Info size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-blue-700">
              These TTL values apply to DNS records served by this server. Lower values mean faster
              propagation of changes but more DNS queries. Higher values reduce load but slow down updates.
            </p>
          </div>
          <Field label="DNS TTL" help="Seconds before DNS records expire and resolvers re-query. Default: 14400 (4 hours).">
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="form-input w-36 font-mono"
                min="60"
                max="86400"
                {...f('dns_ttl')}
              />
              <span className="text-xs text-gray-400">
                {formatTTL(form.dns_ttl)}
              </span>
            </div>
          </Field>
          <Field label="Nameserver TTL" help="TTL applied specifically to nameserver (NS) records. Default: 86400 (24 hours).">
            <div className="flex items-center gap-2">
              <input
                type="number"
                className="form-input w-36 font-mono"
                min="60"
                max="604800"
                {...f('ns_ttl')}
              />
              <span className="text-xs text-gray-400">
                {formatTTL(form.ns_ttl)}
              </span>
            </div>
          </Field>
          <div className="pt-2 space-y-2 text-xs text-gray-500">
            <p className="font-medium text-gray-600">Common TTL Reference</p>
            {[
              ['300', '5 minutes — aggressive (rapid change)'],
              ['3600', '1 hour — standard short-lived'],
              ['14400', '4 hours — recommended default'],
              ['86400', '24 hours — stable records'],
              ['604800', '7 days — very stable'],
            ].map(([val, label]) => (
              <div key={val} className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => set('dns_ttl', val)}
                  className="font-mono text-brand hover:underline w-10 text-right flex-shrink-0"
                >
                  {val}
                </button>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* ── Card 4: Nameservers ── */}
        <Card title="Nameservers" icon={Globe}>
          {hasNSWarning && (
            <div className="flex gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <AlertTriangle size={14} className="text-amber-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-amber-700">
                No nameservers configured. Domains created on this server may not resolve correctly.
                Add at least NS1 and NS2 pointing to this server.
              </p>
            </div>
          )}

          {namedNS.length > 0 && (
            <div className="p-2.5 bg-gray-50 rounded-lg">
              <p className="text-xs font-medium text-gray-500 mb-1.5">Detected in /etc/named.conf</p>
              <div className="flex flex-wrap gap-1.5">
                {namedNS.map(ns => (
                  <code key={ns} className="text-xs bg-white border border-gray-200 px-2 py-0.5 rounded text-gray-700">{ns}</code>
                ))}
              </div>
            </div>
          )}

          <NSRow
            label="NS1"
            value={form.primary_ns}
            onChange={v => set('primary_ns', v)}
            allNS={nsValues}
          />
          <NSRow
            label="NS2"
            value={form.secondary_ns}
            onChange={v => set('secondary_ns', v)}
            allNS={nsValues}
          />
          <NSRow
            label="NS3"
            value={form.nameserver3}
            onChange={v => set('nameserver3', v)}
            optional
            allNS={nsValues}
          />
          <NSRow
            label="NS4"
            value={form.nameserver4}
            onChange={v => set('nameserver4', v)}
            optional
            allNS={nsValues}
          />

          <div className="p-3 bg-gray-50 rounded-lg text-xs text-gray-500 space-y-1">
            <p className="font-medium text-gray-600">Nameserver setup checklist</p>
            <ul className="space-y-0.5 list-disc list-inside">
              <li>NS1/NS2 hostnames must resolve to this server's IP</li>
              <li>Register glue records with your domain registrar</li>
              <li>Set reverse DNS (rDNS/PTR) for your IP address</li>
              <li>Verify SPF record includes this server's IP</li>
            </ul>
          </div>
        </Card>
      </div>

      {/* Save button */}
      <div className="flex justify-end pt-1">
        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-primary px-10 py-2.5 text-sm flex items-center gap-2 disabled:opacity-60"
        >
          {saving && <Loader2 size={14} className="animate-spin" />}
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>

      <Toast toast={toast} />
    </div>
  )
}

function formatTTL(val) {
  const n = parseInt(val)
  if (isNaN(n) || n <= 0) return ''
  if (n < 60) return `${n}s`
  if (n < 3600) return `${Math.round(n / 60)}m`
  if (n < 86400) return `${Math.round(n / 3600)}h`
  return `${Math.round(n / 86400)}d`
}
