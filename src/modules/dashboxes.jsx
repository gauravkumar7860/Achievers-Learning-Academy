import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserPlus, UserCheck, IndianRupee, PenLine, Megaphone, BarChart3, LifeBuoy, CalendarCheck } from 'lucide-react'
import { supabase } from '../supabase.js'
import { useLoad } from '../auth.jsx'
import { today, dmy } from './feeutil.js'

/* today's attendance at a glance */
export function TodayCard({ active }) {
  const [d] = useLoad(async () => {
    const t = today()
    const rec = (await supabase.from('attendance').select('student_id, in_time').eq('att_date', t)).data || []
    const hol = (await supabase.from('holidays').select('name').eq('holiday_date', t)).data || []
    const set = (await supabase.from('attendance_settings').select('week_off').eq('id', 1)).data || []
    return { data: [{ present: rec.filter(r => r.in_time).length, holiday: hol[0]?.name || '', weekoff: (set[0]?.week_off || [0]).includes(new Date().getDay()) }] }
  }, [])
  const x = d[0], n = active || 0, pct = x && n ? Math.min(100, Math.round(x.present / n * 100)) : 0
  return (<div className="card dbox"><div className="dbox-head"><span className="dbox-ic g"><CalendarCheck size={20} /></span><div><h3>Today’s attendance</h3><small>{dmy(today())}</small></div></div>
    {!x ? <p className="muted">Loading…</p> : <>
      <div className="today-num"><b>{x.present}</b><span>of {n} present</span></div>
      <div className="bar"><i style={{ width: pct + '%' }} /></div>
      {x.holiday ? <p className="chip holiday">Holiday: {x.holiday}</p> : x.weekoff ? <p className="chip week_off">Week off today</p> : <p className="muted small">{Math.max(0, n - x.present)} not yet arrived</p>}
      <Link className="btn sm" to="/admin/mark"><UserCheck size={15} style={{ verticalAlign: '-3px' }} /> Mark attendance</Link></>}</div>)
}

const MANUAL = [
  ['Mark attendance', 'Open Attendance → Mark Attendance. Tap a student’s box, or press Scan QR and show the ID card. Choose Leaving at the end of class to record the leaving time.'],
  ['Add a holiday', 'Attendance → Holidays & Week Off → Add a holiday. You can add it in advance. Holidays and week-off days are never counted as absent.'],
  ['Add students', 'Students → Add Student, or Bulk Import to add many from a CSV file. Then set the class and the fee.'],
  ['Set a student’s fee', 'Fees → Fee Setup → Actions → Set fee. The months then appear in the Fee Register from the date of joining.'],
  ['Collect a fee', 'Fees → Fee Register → Actions on the month → Collect payment. Choose Cash or Online, save, and download the receipt PDF.'],
  ['Publish an assessment', 'Academics → Assessments → New assessment. Add the questions, then Actions → Publish. Students of that class are notified.'],
  ['Post an announcement', 'More → Announcements. Students see it on their dashboard and in the notification bell.'],
  ['A student forgot the password', 'Students → Actions → Reset password. Enter a new password and tell the student.'],
  ['Read the fee chart', 'Green = received, red = due date passed, blue = pending (not due yet). Use the month box at the top right of the chart to look at one month.'],
]
function Manual({ onClose }) {
  return (<div className="modal" onClick={onClose}><div className="modal-card" onClick={e => e.stopPropagation()}>
    <div className="row"><h3>Quick guide</h3><button className="btn ghost sm" onClick={onClose}>Close</button></div>
    {MANUAL.map(([t, d], i) => <div className="guide" key={t}><b>{i + 1}</b><div><h4>{t}</h4><p>{d}</p></div></div>)}</div></div>)
}

/* shortcuts + the help guide */
export function QuickActions() {
  const [help, setHelp] = useState(false)
  const A = [['/admin/students', 'Add student', UserPlus, 'b'], ['/admin/mark', 'Mark attendance', UserCheck, 'g'], ['/admin/fees', 'Collect fees', IndianRupee, 'y'],
    ['/admin/assessments', 'New assessment', PenLine, 'p'], ['/admin/announcements', 'Announce', Megaphone, 't'], ['/admin/fee-reports', 'Fee reports', BarChart3, 'b']]
  return (<div className="card dbox"><div className="dbox-head"><span className="dbox-ic b"><LifeBuoy size={20} /></span><div><h3>Quick actions</h3><small>Shortcuts and help</small></div></div>
    <div className="qa-grid">{A.map(([to, l, Icon, c]) => <Link key={l} to={to} className="qa"><span className={'dbox-ic ' + c}><Icon size={19} /></span>{l}</Link>)}</div>
    <button className="link help-link" onClick={() => setHelp(true)}>📖 Open the quick guide (how to do everything)</button>{help && <Manual onClose={() => setHelp(false)} />}</div>)
}
