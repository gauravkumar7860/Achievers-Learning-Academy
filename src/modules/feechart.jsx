import { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import { useLoad } from '../auth.jsx'
import { money, today } from './feeutil.js'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthLabel = ym => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`

// fetch every invoice (1000 rows at a time)
async function allInvoices() {
  let out = [], from = 0
  for (;;) {
    const { data } = await supabase.from('fee_invoices').select('amount, adj_total, paid_total, balance, due_date').range(from, from + 999)
    out = out.concat(data || []); if (!data || data.length < 1000) break; from += 1000
  }
  return out
}

export default function FeeStatusChart() {
  const [rows, loading] = useLoad(async () => ({ data: await allInvoices() }), [])
  const [month, setMonth] = useState('all'); const [hot, setHot] = useState(null); const [ready, setReady] = useState(false)
  useEffect(() => { const t = setTimeout(() => setReady(true), 80); return () => clearTimeout(t) }, [])
  const t = today()
  const months = [...new Set(rows.map(r => r.due_date.slice(0, 7)))].sort().reverse()
  const list = month === 'all' ? rows : rows.filter(r => r.due_date.slice(0, 7) === month)
  const sum = (arr, f) => arr.reduce((s, r) => s + Number(f(r) || 0), 0)
  const received = sum(list, r => r.paid_total)
  const overdue = sum(list.filter(r => Number(r.balance) > 0 && r.due_date < t), r => r.balance)
  const pending = sum(list.filter(r => Number(r.balance) > 0 && r.due_date >= t), r => r.balance)
  const total = received + overdue + pending
  const parts = [{ k: 'received', label: 'Received', v: received, c: '#3f9b2c' }, { k: 'overdue', label: 'Due (date passed)', v: overdue, c: '#d9534f' }, { k: 'pending', label: 'Pending (not due yet)', v: pending, c: '#1f5fc9' }]
  const R = 70, C = 2 * Math.PI * R; let acc = 0
  const arcs = parts.map(p => { const len = total ? (p.v / total) * C : 0, a = { ...p, len, off: acc }; acc += len; return a })
  const cur = hot ? parts.find(p => p.k === hot) : null
  const rate = total ? Math.round(received / total * 100) : 0
  return (<div className="fee-chart"><div className="fc-head"><h3>Fee status</h3>
    <select value={month} onChange={e => setMonth(e.target.value)} aria-label="Month"><option value="all">All till date</option>{months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></div>
    <div className="card fc-card">{loading ? <p className="muted pad">Loading…</p> : total === 0 ? <p className="muted pad">No fees to show for this period.</p> : <>
      <svg viewBox="0 0 200 200" className="donut" role="img" aria-label="Fee status chart">
        <circle cx="100" cy="100" r={R} fill="none" stroke="#eef2f9" strokeWidth="34" />
        {arcs.filter(a => a.len > 0).map(a => <circle key={a.k} cx="100" cy="100" r={R} fill="none" stroke={a.c} strokeWidth={hot === a.k ? 40 : 34} strokeDasharray={`${ready ? Math.max(a.len - 1.5, 0.5) : 0} ${C}`} strokeDashoffset={-a.off} transform="rotate(-90 100 100)"
          style={{ transition: 'stroke-dasharray .9s cubic-bezier(.2,.7,.2,1), stroke-width .2s', cursor: 'pointer' }} onMouseEnter={() => setHot(a.k)} onMouseLeave={() => setHot(null)} onClick={() => setHot(hot === a.k ? null : a.k)}><title>{`${a.label}: ${money(a.v)}`}</title></circle>)}
        <text x="100" y="94" textAnchor="middle" className="d-big">{cur ? Math.round(cur.v / total * 100) + '%' : rate + '%'}</text>
        <text x="100" y="114" textAnchor="middle" className="d-small">{cur ? cur.label.split(' (')[0] : 'collected'}</text></svg>
      <div className="fc-legend">{parts.map(p => <div key={p.k} className={'fc-row' + (hot === p.k ? ' hot' : '')} onMouseEnter={() => setHot(p.k)} onMouseLeave={() => setHot(null)}>
        <i style={{ background: p.c }} /><span>{p.label}</span><b>{money(p.v)}</b><small>{total ? Math.round(p.v / total * 100) : 0}%</small></div>)}
        <div className="fc-total"><span>Total billed</span><b>{money(total)}</b></div></div></>}</div></div>)
}
