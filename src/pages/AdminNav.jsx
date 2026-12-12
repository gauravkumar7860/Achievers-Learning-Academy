import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { LayoutDashboard, CalendarCheck, UserCheck, CalendarDays, Sun, QrCode, GraduationCap, PenLine, Layers, BookOpen, Users, UserPlus, RotateCcw,
  IndianRupee, Receipt, Settings2, BarChart3, Megaphone, History, MoreHorizontal, ChevronDown, Menu, X, LogOut } from 'lucide-react'

// the admin menu, grouped. Routes themselves come from registry.jsx (paths here must match).
const GROUPS = [
  { key: 'dash', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'att', label: 'Attendance', icon: CalendarCheck, color: '#2f8a1e', tint: '#e3f3d8', items: [
    ['mark', 'Mark Attendance', 'Tap a student or scan a QR card', UserCheck], ['attendance', 'Attendance Records', 'Day-wise report for every student', CalendarDays],
    ['holidays', 'Holidays & Week Off', 'Plan holidays in advance', Sun], ['id-cards', 'ID Cards (QR)', 'Print student cards with a QR code', QrCode]] },
  { key: 'acad', label: 'Academics', icon: GraduationCap, color: '#6d3fc0', tint: '#ece3fa', items: [
    ['assessments', 'Assessments', 'MCQ tests, timers and results', PenLine], ['classes', 'Classes & Subjects', 'LKG to 12th and their subjects', Layers], ['materials', 'Study Material', 'Upload and publish PDF notes', BookOpen]] },
  { key: 'stu', label: 'Students', icon: Users, color: '#1f5fc9', tint: '#dfeafc', items: [
    ['students', 'Students', 'Add, edit and manage students', Users], ['admissions', 'Admission Enquiries', 'New enquiries and follow-ups', UserPlus], ['leave', 'Leave & Rejoining', 'Track breaks and gap fees', RotateCcw]] },
  { key: 'fee', label: 'Fees', icon: IndianRupee, color: '#b4730a', tint: '#fbefd3', items: [
    ['fees', 'Fee Register', 'Month-wise paid and pending', IndianRupee], ['payments', 'Payments', 'Receipts for every student', Receipt],
    ['fee-setup', 'Fee Setup', 'Monthly fee and billing start', Settings2], ['fee-reports', 'Fee Reports', 'Collection and pending, PDF and Excel', BarChart3]] },
  { key: 'more', label: 'More', icon: MoreHorizontal, color: '#0f7f8a', tint: '#d9f1f3', items: [
    ['announcements', 'Announcements', 'Notify students with a message', Megaphone], ['activity', 'Activity Log', 'Who did what, with downloads', History]] },
]
const initials = n => (n || 'A').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()

export default function AdminNav({ name, onLogout }) {
  const loc = useLocation(); const [open, setOpen] = useState(null); const [mob, setMob] = useState(false); const [user, setUser] = useState(false)
  const timer = useRef(null), ref = useRef(null)
  const hover = typeof window !== 'undefined' && window.matchMedia?.('(hover: hover)').matches
  useEffect(() => { setOpen(null); setMob(false); setUser(false) }, [loc.pathname])
  useEffect(() => {
    const out = e => { if (ref.current && !ref.current.contains(e.target)) { setOpen(null); setUser(false) } }
    const esc = e => { if (e.key === 'Escape') { setOpen(null); setMob(false); setUser(false) } }
    document.addEventListener('mousedown', out); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', out); document.removeEventListener('keydown', esc) }
  }, [])
  const on = g => (g.items ? g.items.some(([p]) => loc.pathname.startsWith('/admin/' + p)) : loc.pathname.replace(/\/$/, '') === '/admin')
  const enter = k => { if (!hover) return; clearTimeout(timer.current); setOpen(k) }
  const leave = () => { if (!hover) return; timer.current = setTimeout(() => setOpen(null), 180) }
  return (<header className="adm-top" ref={ref}>
    <div className="adm-bar">
      <Link to="/admin" className="adm-brand"><span className="adm-logo"><img src="/logo.png" alt="" /></span><span><b>Achievers</b><small>Admin Portal</small></span></Link>
      <nav className="adm-nav" aria-label="Admin">
        {GROUPS.map(g => g.items
          ? <div className="adm-g" key={g.key} style={{ '--gc': g.color, '--gt': g.tint }} onMouseEnter={() => enter(g.key)} onMouseLeave={leave}>
            <button className={'adm-b' + (on(g) ? ' on' : '') + (open === g.key ? ' open' : '')} aria-expanded={open === g.key} onClick={() => setOpen(open === g.key ? null : g.key)}><g.icon size={17} />{g.label}<ChevronDown size={14} className="chev" /></button>
            {open === g.key && <div className="adm-panel"><div className="adm-pgrid">{g.items.map(([p, l, d, Icon]) => <NavLink key={p} to={'/admin/' + p} className="adm-tile"><span className="adm-ti"><Icon size={20} /></span><span><b>{l}</b><small>{d}</small></span></NavLink>)}</div></div>}</div>
          : <NavLink key={g.key} to="/admin" end className={'adm-b adm-link' + (on(g) ? ' on' : '')}><g.icon size={17} />{g.label}</NavLink>)}
      </nav>
      <div className="adm-right">
        <Link className="adm-cta" to="/admin/mark"><UserCheck size={18} /><span>Mark Attendance</span></Link>
        <div className="adm-user"><button className="adm-av" aria-label="Account" onClick={() => setUser(!user)}>{initials(name)}</button>
          {user && <div className="adm-umenu"><div className="adm-uname"><b>{name}</b><small>Administrator</small></div><button onClick={onLogout}><LogOut size={16} /> Logout</button></div>}</div>
        <button className="adm-burger" aria-label="Menu" onClick={() => setMob(!mob)}>{mob ? <X size={22} /> : <Menu size={22} />}</button>
      </div></div>
    {mob && <div className="adm-sheet">
      <NavLink to="/admin" end className="adm-sl"><LayoutDashboard size={18} /> Dashboard</NavLink>
      {GROUPS.filter(g => g.items).map(g => <div className="adm-sg" key={g.key} style={{ '--gc': g.color, '--gt': g.tint }}><h4>{g.label}</h4>
        {g.items.map(([p, l, , Icon]) => <NavLink key={p} to={'/admin/' + p} className="adm-sl"><span className="adm-ti sm"><Icon size={16} /></span>{l}</NavLink>)}</div>)}
      <button className="adm-sl out" onClick={onLogout}><LogOut size={18} /> Logout</button></div>}
  </header>)
}
