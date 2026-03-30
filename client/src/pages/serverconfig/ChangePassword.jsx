import { useState } from 'react'
import { Shield, Eye, EyeOff, CheckCircle, XCircle, AlertTriangle, LogOut } from 'lucide-react'
import api from '../../utils/api'
import { useAuth } from '../../context/AuthContext'
import { useNavigate } from 'react-router-dom'

function StrengthCheck({ label, ok }) {
  return (
    <div className={`flex items-center gap-1.5 text-xs ${ok ? 'text-green-600' : 'text-gray-400'}`}>
      {ok ? <CheckCircle size={12} /> : <XCircle size={12} />}
      {label}
    </div>
  )
}

function StrengthMeter({ password }) {
  const checks = {
    length: password.length >= 12,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /[0-9]/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  }
  const score = Object.values(checks).filter(Boolean).length
  const colors = ['bg-red-500', 'bg-red-400', 'bg-amber-500', 'bg-amber-400', 'bg-green-500']
  const labels = ['Very Weak', 'Weak', 'Fair', 'Good', 'Strong']

  if (!password) return null

  return (
    <div className="mt-2 space-y-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} className={`h-1.5 flex-1 rounded-full ${i < score ? colors[score - 1] : 'bg-gray-100'}`} />
        ))}
      </div>
      <p className={`text-xs font-medium ${score >= 4 ? 'text-green-600' : score >= 3 ? 'text-amber-600' : 'text-red-500'}`}>
        {labels[score - 1] || 'Too Weak'}
      </p>
      <div className="grid grid-cols-2 gap-1 pt-1">
        <StrengthCheck label="12+ characters" ok={checks.length} />
        <StrengthCheck label="Uppercase letter" ok={checks.uppercase} />
        <StrengthCheck label="Lowercase letter" ok={checks.lowercase} />
        <StrengthCheck label="Number" ok={checks.number} />
        <StrengthCheck label="Special character" ok={checks.special} />
      </div>
    </div>
  )
}

export default function ChangePassword() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [show, setShow] = useState({ current: false, new: false, confirm: false })
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const { logout } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (form.newPassword !== form.confirmPassword) {
      setResult({ type: 'error', text: 'New passwords do not match' })
      return
    }
    setLoading(true)
    setResult(null)
    try {
      const { data } = await api.post('/serverconfig/password/change', form)
      setResult({ type: 'success', text: data.message, linux_changed: data.linux_changed })
      // Force re-login after 3s
      setTimeout(async () => {
        await logout()
        navigate('/login')
      }, 3000)
    } catch (err) {
      setResult({ type: 'error', text: err.response?.data?.error || 'Failed to change password', checks: err.response?.data?.checks })
    } finally { setLoading(false) }
  }

  const f = (key) => ({
    value: form[key],
    onChange: e => setForm(p => ({ ...p, [key]: e.target.value })),
  })

  return (
    <div className="max-w-lg mx-auto space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Change Root Password</h1>
        <p className="text-sm text-gray-500">Changes both the NixPanel admin password and the Linux root password</p>
      </div>

      <div className="card border-l-4 border-amber-400 bg-amber-50">
        <div className="p-4 flex gap-3">
          <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <p className="font-semibold">This changes your actual Linux root password</p>
            <p className="mt-1 text-xs">Running <code className="bg-amber-100 px-1 rounded">echo "root:password" | chpasswd</code> on the system. You will be logged out immediately after.</p>
          </div>
        </div>
      </div>

      {result && (
        <div className={`card p-4 border-l-4 ${result.type === 'success' ? 'border-green-500 bg-green-50' : 'border-red-500 bg-red-50'}`}>
          <div className="flex items-start gap-2">
            {result.type === 'success' ? <CheckCircle size={16} className="text-green-500 flex-shrink-0 mt-0.5" /> : <XCircle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />}
            <div>
              <p className={`text-sm font-medium ${result.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{result.text}</p>
              {result.type === 'success' && <p className="text-xs text-green-600 mt-1 flex items-center gap-1"><LogOut size={11} /> Redirecting to login in 3 seconds...</p>}
              {result.checks && (
                <div className="mt-2 grid grid-cols-2 gap-1">
                  {Object.entries(result.checks).map(([k, v]) => (
                    <StrengthCheck key={k} label={k.replace(/_/g, ' ')} ok={v} />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header"><h2 className="text-sm font-semibold flex items-center gap-2"><Shield size={14} /> Password Change</h2></div>
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div>
            <label className="form-label">Current Password</label>
            <div className="relative">
              <input type={show.current ? 'text' : 'password'} className="form-input pr-10" {...f('currentPassword')} required />
              <button type="button" onClick={() => setShow(s => ({ ...s, current: !s.current }))} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {show.current ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          <div>
            <label className="form-label">New Password <span className="text-gray-400 font-normal">(min 12 chars)</span></label>
            <div className="relative">
              <input type={show.new ? 'text' : 'password'} className="form-input pr-10" {...f('newPassword')} required minLength={12} />
              <button type="button" onClick={() => setShow(s => ({ ...s, new: !s.new }))} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {show.new ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            <StrengthMeter password={form.newPassword} />
          </div>

          <div>
            <label className="form-label">Confirm New Password</label>
            <div className="relative">
              <input type={show.confirm ? 'text' : 'password'} className="form-input pr-10" {...f('confirmPassword')} required />
              <button type="button" onClick={() => setShow(s => ({ ...s, confirm: !s.confirm }))} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {show.confirm ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
            {form.confirmPassword && form.newPassword !== form.confirmPassword && (
              <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
            )}
          </div>

          <button type="submit" disabled={loading || !!result?.type === 'success'}
            className="btn-danger w-full justify-center py-2.5">
            {loading ? 'Changing Password...' : <><Shield size={14} /> Change Root Password</>}
          </button>
        </form>
      </div>
    </div>
  )
}
