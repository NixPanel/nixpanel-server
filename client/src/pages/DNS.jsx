import { useState, useEffect } from 'react'
import { Globe, Plus, Trash2, RefreshCw, ChevronDown, ChevronRight, Edit2 } from 'lucide-react'
import api from '../utils/api'

const RECORD_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SRV', 'PTR', 'CAA']

export default function DNS() {
  const [zones, setZones] = useState([])
  const [selectedZone, setSelectedZone] = useState(null)
  const [zoneDetail, setZoneDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showAddZone, setShowAddZone] = useState(false)
  const [showAddRecord, setShowAddRecord] = useState(false)
  const [newZone, setNewZone] = useState({ domain: '', ip_address: '' })
  const [newRecord, setNewRecord] = useState({ type: 'A', name: '@', value: '', ttl: 3600, priority: '' })
  const [message, setMessage] = useState(null)

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/dns')
      setZones(data)
    } finally { setLoading(false) }
  }

  const loadZone = async (id) => {
    const { data } = await api.get(`/dns/${id}`)
    setZoneDetail(data)
  }

  useEffect(() => { load() }, [])
  useEffect(() => { if (selectedZone) loadZone(selectedZone) }, [selectedZone])

  const handleCreateZone = async (e) => {
    e.preventDefault()
    try {
      await api.post('/dns', newZone)
      setMessage({ type: 'success', text: `Zone ${newZone.domain} created` })
      setShowAddZone(false)
      setNewZone({ domain: '', ip_address: '' })
      await load()
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to create zone' })
    }
  }

  const handleDeleteZone = async (id, domain) => {
    if (!confirm(`Delete zone for ${domain}? This will remove all DNS records.`)) return
    await api.delete(`/dns/${id}`)
    if (selectedZone === id) { setSelectedZone(null); setZoneDetail(null) }
    await load()
  }

  const handleAddRecord = async (e) => {
    e.preventDefault()
    try {
      await api.post(`/dns/${selectedZone}/records`, {
        ...newRecord,
        priority: newRecord.priority ? parseInt(newRecord.priority) : undefined,
      })
      setShowAddRecord(false)
      setNewRecord({ type: 'A', name: '@', value: '', ttl: 3600, priority: '' })
      await loadZone(selectedZone)
    } catch (err) {
      setMessage({ type: 'error', text: err.response?.data?.error || 'Failed to add record' })
    }
  }

  const handleDeleteRecord = async (recordId) => {
    await api.delete(`/dns/records/${recordId}`)
    await loadZone(selectedZone)
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900">DNS Zone Manager</h1>
          <p className="text-sm text-gray-500">{zones.length} zones configured</p>
        </div>
        <button onClick={() => setShowAddZone(true)} className="btn-primary">
          <Plus size={14} /> Add Zone
        </button>
      </div>

      {message && (
        <div className={`flex items-center gap-2 p-3 rounded-lg text-sm border ${
          message.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {message.text}
          <button onClick={() => setMessage(null)} className="ml-auto">×</button>
        </div>
      )}

      {/* Add Zone Modal */}
      {showAddZone && (
        <div className="card p-4">
          <h3 className="text-sm font-semibold mb-3">Create DNS Zone</h3>
          <form onSubmit={handleCreateZone} className="flex gap-3">
            <input type="text" className="form-input flex-1" placeholder="domain.com"
              value={newZone.domain} onChange={e => setNewZone(f => ({ ...f, domain: e.target.value }))} required />
            <input type="text" className="form-input flex-1" placeholder="IP Address (optional)"
              value={newZone.ip_address} onChange={e => setNewZone(f => ({ ...f, ip_address: e.target.value }))} />
            <button type="submit" className="btn-primary">Create</button>
            <button type="button" onClick={() => setShowAddZone(false)} className="btn-secondary">Cancel</button>
          </form>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        {/* Zone list */}
        <div className="card overflow-hidden">
          <div className="card-header">
            <h2 className="text-sm font-semibold">DNS Zones</h2>
            <button onClick={load} className="btn-ghost p-1"><RefreshCw size={13} /></button>
          </div>
          <div className="divide-y divide-gray-100 max-h-screen overflow-y-auto">
            {loading ? (
              <div className="p-4 text-center text-gray-400">Loading...</div>
            ) : zones.length === 0 ? (
              <div className="p-6 text-center text-gray-400">
                <Globe size={32} className="mx-auto mb-2 opacity-30" />
                No zones configured
              </div>
            ) : zones.map(zone => (
              <div
                key={zone.id}
                onClick={() => setSelectedZone(zone.id)}
                className={`flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-gray-50 ${selectedZone === zone.id ? 'bg-blue-50 border-l-2 border-brand' : ''}`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{zone.domain}</p>
                  <p className="text-xs text-gray-400">{zone.record_count} records · {zone.status}</p>
                </div>
                <button
                  onClick={e => { e.stopPropagation(); handleDeleteZone(zone.id, zone.domain) }}
                  className="btn-ghost p-1 text-red-400 flex-shrink-0"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Zone records */}
        <div className="card col-span-2 overflow-hidden">
          {!selectedZone ? (
            <div className="p-8 text-center text-gray-400">
              <Globe size={40} className="mx-auto mb-3 opacity-20" />
              Select a zone to manage DNS records
            </div>
          ) : (
            <>
              <div className="card-header">
                <div>
                  <h2 className="text-sm font-semibold">{zoneDetail?.domain}</h2>
                  <p className="text-xs text-gray-400">{zoneDetail?.records?.length || 0} records</p>
                </div>
                <button onClick={() => setShowAddRecord(true)} className="btn-primary text-xs py-1">
                  <Plus size={12} /> Add Record
                </button>
              </div>

              {showAddRecord && (
                <div className="px-4 py-3 bg-blue-50 border-b border-blue-100">
                  <form onSubmit={handleAddRecord} className="flex gap-2 flex-wrap">
                    <select className="form-select text-xs py-1 w-20"
                      value={newRecord.type} onChange={e => setNewRecord(f => ({ ...f, type: e.target.value }))}>
                      {RECORD_TYPES.map(t => <option key={t}>{t}</option>)}
                    </select>
                    <input type="text" className="form-input text-xs py-1 w-24" placeholder="Name"
                      value={newRecord.name} onChange={e => setNewRecord(f => ({ ...f, name: e.target.value }))} required />
                    <input type="text" className="form-input text-xs py-1 flex-1 min-w-32" placeholder="Value"
                      value={newRecord.value} onChange={e => setNewRecord(f => ({ ...f, value: e.target.value }))} required />
                    <input type="number" className="form-input text-xs py-1 w-20" placeholder="TTL"
                      value={newRecord.ttl} onChange={e => setNewRecord(f => ({ ...f, ttl: e.target.value }))} />
                    {['MX', 'SRV'].includes(newRecord.type) && (
                      <input type="number" className="form-input text-xs py-1 w-20" placeholder="Priority"
                        value={newRecord.priority} onChange={e => setNewRecord(f => ({ ...f, priority: e.target.value }))} />
                    )}
                    <button type="submit" className="btn-primary text-xs py-1">Add</button>
                    <button type="button" onClick={() => setShowAddRecord(false)} className="btn-secondary text-xs py-1">Cancel</button>
                  </form>
                </div>
              )}

              <div className="overflow-auto">
                <table className="table-auto w-full">
                  <thead><tr><th>Name</th><th>Type</th><th>Value</th><th>TTL</th><th>Priority</th><th></th></tr></thead>
                  <tbody>
                    {zoneDetail?.records?.map(r => (
                      <tr key={r.id}>
                        <td className="font-mono text-xs">{r.name}</td>
                        <td><span className="badge-blue font-mono">{r.type}</span></td>
                        <td className="font-mono text-xs max-w-48 truncate" title={r.value}>{r.value}</td>
                        <td className="text-gray-500 text-xs">{r.ttl}</td>
                        <td className="text-gray-500 text-xs">{r.priority ?? '—'}</td>
                        <td>
                          <button onClick={() => handleDeleteRecord(r.id)} className="btn-ghost p-1 text-red-400">
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!zoneDetail?.records?.length && (
                      <tr><td colSpan={6} className="text-center py-6 text-gray-400">No records</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
