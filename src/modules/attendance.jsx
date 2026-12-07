import { useState, useEffect, useRef } from 'react'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import { supabase } from '../supabase.js'
import { useAuth, useLoad } from '../auth.jsx'
import { Empty, Loading, Page, ActionMenu, DateInput, confirmDo } from './ui.jsx'
import { today, dmy, addDays } from './feeutil.js'

const tm = ts => (ts ? new Date(ts).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase() : '—')
const wd = d => new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { weekday: 'short' })
const work = r => { if (!r.in_time || !r.out_time) return '—'; const m = Math.max(0, Math.round((new Date(r.out_time) - new Date(r.in_time)) / 6e4)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
const LABEL = { present: 'Present', absent: 'Absent', leave: 'Leave', holiday: 'Holiday', week_off: 'Week off' }
const useStudents = () => useLoad(() => supabase.from('students').select('id, student_code, status, class_id, classes(name), profiles!inner(full_name)').neq('status', 'inactive').order('created_at'), [])
const useClasses = () => useLoad(() => supabase.from('classes').select('*').order('sort_order'), [])

function Filters({ q, setQ, cls, setCls, classes }) {
  return (<div className="filters"><input placeholder="Search student…" value={q} onChange={e => setQ(e.target.value)} />
    <select value={cls} onChange={e => setCls(e.target.value)}><option value="">All classes</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>)
}
const Box = ({ s, badge, onClick }) => (
  <button className={'sbox ' + (badge?.cls || '')} onClick={onClick}><img src="/logo.png" alt="" /><b>{s.profiles.full_name}</b><small>{s.student_code}</small>{badge && <span className="sbadge">{badge.text}</span>}</button>)
const pick = (list, q, cls) => list.filter(s => (!cls || s.class_id === cls) && (!q || s.profiles.full_name.toLowerCase().includes(q.toLowerCase()) || s.student_code.toLowerCase().includes(q.toLowerCase())))

/* ---------- camera QR scanner ---------- */
function QRScanner({ onCode, onClose }) {
  const video = useRef(null); const cb = useRef(onCode); cb.current = onCode; const [err, setErr] = useState('')
  useEffect(() => {
    let stream, timer, alive = true, last = '', lastAt = 0
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true })
    const tick = () => {
      const v = video.current
      if (alive && v && v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth) {
        const sc = Math.min(1, 640 / v.videoWidth); canvas.width = v.videoWidth * sc; canvas.height = v.videoHeight * sc; ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height), r = jsQR(img.data, img.width, img.height)
        if (r?.data && (r.data !== last || Date.now() - lastAt > 6000)) { last = r.data; lastAt = Date.now(); cb.current(r.data) }
      }
      if (alive) timer = setTimeout(tick, 250)
    }
    if (!navigator.mediaDevices?.getUserMedia) { setErr('This browser cannot open the camera. Use Chrome on your phone.'); return }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then(s => { stream = s; video.current.srcObject = s; video.current.play(); tick() }).catch(() => setErr('Please allow camera permission to scan.'))
    return () => { alive = false; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()) }
  }, [])
  return (<div className="scan"><video ref={video} playsInline muted />{err && <p className="error">{err}</p>}<p className="scan-hint">Hold the student's QR card in front of the camera</p><button className="btn" onClick={onClose}>Close scanner</button></div>)
}

/* ---------- spoken messages (uses the phone's built-in voice, nothing to install or pay) ---------- */
const VKEY = 'ala_voice'
const MSG = {
  'en-IN': { in: 'Thank you, {name}. Welcome to Achievers Learning Academy.', out: 'Goodbye, {name}. Take care. See you tomorrow.', already_in: '{name}, your attendance is already marked.', already_out: '{name}, your leaving time is already marked.', error: 'Sorry, attendance could not be marked.' },
  'hi-IN': { in: 'धन्यवाद {name}। अचीवर्स लर्निंग एकेडमी में आपका स्वागत है।', out: 'अलविदा {name}। अपना ध्यान रखना, कल मिलते हैं।', already_in: '{name}, आपकी उपस्थिति पहले से दर्ज है।', already_out: '{name}, आपकी छुट्टी का समय पहले से दर्ज है।', error: 'क्षमा करें, उपस्थिति दर्ज नहीं हो सकी।' },
  'pa-IN': { in: 'ਧੰਨਵਾਦ {name}। ਅਚੀਵਰਜ਼ ਲਰਨਿੰਗ ਅਕੈਡਮੀ ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ।', out: 'ਅਲਵਿਦਾ {name}। ਆਪਣਾ ਖ਼ਿਆਲ ਰੱਖਣਾ, ਕੱਲ੍ਹ ਮਿਲਦੇ ਹਾਂ।', already_in: '{name}, ਤੁਹਾਡੀ ਹਾਜ਼ਰੀ ਪਹਿਲਾਂ ਹੀ ਲੱਗ ਚੁੱਕੀ ਹੈ।', already_out: '{name}, ਤੁਹਾਡੀ ਛੁੱਟੀ ਦਾ ਸਮਾਂ ਪਹਿਲਾਂ ਹੀ ਦਰਜ ਹੈ।', error: 'ਮਾਫ਼ ਕਰਨਾ, ਹਾਜ਼ਰੀ ਦਰਜ ਨਹੀਂ ਹੋ ਸਕੀ।' } }
const PRESETS = {
  in: ['Thank you, {name}. Welcome to Achievers Learning Academy.', '{greeting}, {name}! Welcome.', 'Welcome, {name}. Have a great class.', '{name}, attendance marked at {time}. Learn, grow, achieve!'],
  out: ['Goodbye, {name}. Take care. See you tomorrow.', 'Thank you, {name}. Study well and take care.', 'Well done today, {name}. See you tomorrow.', '{name}, leaving time marked at {time}.'] }
const LABELS = { in: 'When a student arrives', out: 'When a student leaves', already_in: 'Arrival already marked', already_out: 'Leaving already marked', error: 'If something goes wrong' }
const LANGS = { 'en-IN': 'English', 'hi-IN': 'Hindi', 'pa-IN': 'Punjabi' }
const loadVoice = () => { try { return { on: true, lang: 'en-IN', first: true, msgs: {}, ...JSON.parse(localStorage.getItem(VKEY) || '{}') } } catch { return { on: true, lang: 'en-IN', first: true, msgs: {} } } }
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }
function speak(text, lang) {
  const sp = window.speechSynthesis; if (!sp || !text) return
  sp.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.rate = 0.95
  const vs = sp.getVoices(), v = vs.find(x => x.lang.replace('_', '-').toLowerCase() === lang.toLowerCase()) || vs.find(x => x.lang.toLowerCase().startsWith(lang.slice(0, 2)))
  if (v) u.voice = v; sp.speak(u)
}
const template = (voice, kind) => voice.msgs?.[voice.lang]?.[kind] ?? MSG[voice.lang][kind]
const fillMsg = (t, name, time) => t.replace(/\{name\}/g, name).replace(/\{time\}/g, time || '').replace(/\{greeting\}/g, greeting())

function VoicePanel({ voice, setVoice }) {
  const setMsg = (k, v) => setVoice({ ...voice, msgs: { ...voice.msgs, [voice.lang]: { ...(voice.msgs[voice.lang] || {}), [k]: v } } })
  return (<div className="card voice"><h3>🔊 Voice messages</h3>
    <div className="filters"><label className="inl"><input type="checkbox" checked={voice.on} onChange={e => setVoice({ ...voice, on: e.target.checked })} /> Speak after marking</label>
      <label className="inl"><input type="checkbox" checked={voice.first} onChange={e => setVoice({ ...voice, first: e.target.checked })} /> Say first name only</label>
      <select value={voice.lang} onChange={e => setVoice({ ...voice, lang: e.target.value })}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
    {Object.keys(LABELS).map(k => <label key={k}>{LABELS[k]}<input list={'pre-' + k} value={template(voice, k)} onChange={e => setMsg(k, e.target.value)} />
      {voice.lang === 'en-IN' && PRESETS[k] && <datalist id={'pre-' + k}>{PRESETS[k].map(t => <option key={t} value={t} />)}</datalist>}</label>)}
    <p className="muted small">Use <code>{'{name}'}</code>, <code>{'{time}'}</code> and <code>{'{greeting}'}</code> (Good morning / afternoon / evening) in a message. Tap a box above to see English suggestions. Hindi and Punjabi need that voice on your phone (Android Settings → Text-to-speech).</p>
    <p><button className="btn sm" onClick={() => speak(fillMsg(template(voice, 'in'), 'Tarun', '04:32 PM'), voice.lang)}>🔊 Test arrival voice</button> <button className="btn ghost sm" onClick={() => speak(fillMsg(template(voice, 'out'), 'Tarun', '06:10 PM'), voice.lang)}>Test leaving voice</button> <button className="btn ghost sm" onClick={() => setVoice({ ...voice, msgs: { ...voice.msgs, [voice.lang]: {} } })}>Reset messages</button></p></div>)
}

/* ---------- admin: tap / scan to mark attendance (made for the phone) ---------- */
export function MarkAttendance() {
  const [mode, setMode] = useState('in'); const [q, setQ] = useState(''); const [cls, setCls] = useState(''); const [scan, setScan] = useState(false); const [msg, setMsg] = useState(null); const [tick, setTick] = useState(0)
  const [voice, setVoiceState] = useState(loadVoice); const [showVoice, setShowVoice] = useState(false)
  const setVoice = v => { setVoiceState(v); try { localStorage.setItem(VKEY, JSON.stringify(v)) } catch { /* ignore */ } }
  const [students, loading] = useStudents(); const [classes] = useClasses()
  const [recs] = useLoad(() => supabase.from('attendance').select('student_id,status,in_time,out_time').eq('att_date', today()), [tick])
  const byId = Object.fromEntries(recs.map(r => [r.student_id, r]))
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 3200); return () => clearTimeout(t) }, [msg])
  const say = (kind, name, time) => { if (voice.on) speak(fillMsg(template(voice, kind), voice.first && name ? name.split(' ')[0] : name || '', time), voice.lang) }
  const show = (r, error) => {
    if (error) { say('error'); return setMsg({ kind: 'bad', title: 'Could not mark', sub: error.message }) }
    const verb = r.mode === 'in' ? 'Arrived' : 'Left'
    if (r.result === 'marked') { say(r.mode, r.name, r.time); setMsg({ kind: 'ok', title: `Thank you, ${r.name}!`, sub: `${verb} at ${r.time}` }) }
    else { say('already_' + r.mode, r.name, r.time); setMsg({ kind: 'warn', title: r.name, sub: `Already marked — ${verb.toLowerCase()} at ${r.time}` }) }
    setTick(t => t + 1)
  }
  const mark = async s => { const { data, error } = await supabase.rpc('mark_attendance', { p_student: s.id, p_mode: mode }); show(data, error) }
  const byCode = async code => { const { data, error } = await supabase.rpc('mark_attendance_by_code', { p_code: code, p_mode: mode }); show(data, error) }
  const list = pick(students, q, cls), inCount = recs.filter(r => r.status === 'present' && r.in_time).length
  const badge = s => { const r = byId[s.id]; if (!r || !r.in_time) return null; return r.out_time ? { cls: 'left', text: `Left ${tm(r.out_time)}` } : { cls: 'done', text: `In ${tm(r.in_time)}` } }
  return (<Page title="Mark Attendance" action={<button className="btn" onClick={() => setScan(true)}>Scan QR</button>}>
    <div className="grid stats"><div className="card stat"><b>{dmy(today())}</b><span>Today</span></div><div className="card stat"><b>{inCount}</b><span>Present today</span></div><div className="card stat"><b>{Math.max(0, students.length - inCount)}</b><span>Not yet arrived</span></div></div>
    <div className="seg"><button className={mode === 'in' ? 'on' : ''} onClick={() => setMode('in')}>Arriving</button><button className={mode === 'out' ? 'on' : ''} onClick={() => setMode('out')}>Leaving</button></div>
    <p><button className="btn ghost sm" onClick={() => setVoice({ ...voice, on: !voice.on })}>{voice.on ? '🔊 Voice on' : '🔇 Voice off'}</button> <button className="btn ghost sm" onClick={() => setShowVoice(!showVoice)}>{showVoice ? 'Close voice settings' : 'Voice settings'}</button></p>
    {showVoice && <VoicePanel voice={voice} setVoice={setVoice} />}
    <Filters q={q} setQ={setQ} cls={cls} setCls={setCls} classes={classes} />
    {loading ? <Loading /> : list.length === 0 ? <Empty>No students found.</Empty> : <div className="sgrid">{list.map(s => <Box key={s.id} s={s} badge={badge(s)} onClick={() => mark(s)} />)}</div>}
    {scan && <QRScanner onCode={byCode} onClose={() => setScan(false)} />}
    {msg && <div className={'thanks ' + msg.kind} onClick={() => setMsg(null)}><img src="/logo.png" alt="" /><h2>{msg.title}</h2><p>{msg.sub}</p></div>}
  </Page>)
}

/* ---------- attendance report for one student (admin and student) ---------- */
function AttendanceDetail({ student, canEdit, onBack }) {
  const [from, setFrom] = useState(today().slice(0, 8) + '01'); const [to, setTo] = useState(today()); const [f, setF] = useState('all'); const [tick, setTick] = useState(0); const [legend, setLegend] = useState(false)
  const [rows, loading] = useLoad(async () => (from && to ? { data: (await supabase.rpc('attendance_days', { p_student: student.id, p_from: from, p_to: to })).data || [] } : { data: [] }), [student.id, from, to, tick])
  const n = s => rows.filter(r => r.status === s).length, present = n('present'), absent = n('absent'), denom = present + absent
  const pct = denom ? Math.round(present / denom * 100) : null
  const mins = rows.filter(r => r.in_time && r.out_time).map(r => (new Date(r.out_time) - new Date(r.in_time)) / 6e4), avg = mins.length ? Math.round(mins.reduce((a, b) => a + b, 0) / mins.length) : null
  const shown = rows.filter(r => f === 'all' || r.status === f)
  const setStatus = async (day, status) => { const { error } = await supabase.rpc('set_attendance', { p_student: student.id, p_date: day, p_status: status }); error ? alert(error.message) : setTick(t => t + 1) }
  return (<>
    <div className="page-head no-print"><h2>{student.name} <small className="muted">{student.code}{student.className ? ` • ${student.className}` : ''}</small></h2>{onBack && <button className="btn ghost" onClick={onBack}>← All students</button>}</div>
    <div className="card no-print"><div className="filters"><label>From<DateInput value={from} onChange={setFrom} /></label><label>To<DateInput value={to} onChange={setTo} /></label>
      <button className="btn ghost" onClick={() => setTick(t => t + 1)}>Refresh</button><button className="btn ghost" onClick={() => window.print()}>Print</button><button className="btn ghost" onClick={() => setLegend(!legend)}>Legend</button></div>
      {legend && <p className="small">{Object.entries(LABEL).map(([k, v]) => <span key={k} className={'chip ' + k}>{v}</span>)} Absent = no attendance on a working day. Holidays and week off are not counted. Attendance % = Present ÷ (Present + Absent).</p>}</div>
    <div className="grid stats"><div className="card stat"><b className="c-green">{present}</b><span>Present</span></div><div className="card stat"><b className="c-red">{absent}</b><span>Absent</span></div><div className="card stat"><b className="c-purple">{n('leave')}</b><span>Leave</span></div>
      <div className="card stat"><b className="c-blue">{n('holiday')}</b><span>Holidays</span></div><div className="card stat"><b>{n('week_off')}</b><span>Week off</span></div>
      <div className="card stat"><b>{pct === null ? '—' : pct + '%'}</b><div className="bar"><i style={{ width: (pct || 0) + '%' }} /></div><span>Attendance{avg !== null && ` • avg ${String(Math.floor(avg / 60)).padStart(2, '0')}:${String(avg % 60).padStart(2, '0')} h/day`}</span></div></div>
    <div className="card"><div className="row"><h3>{dmy(from)} to {dmy(to)}</h3><span className="seg no-print">{[['all', `All (${rows.length})`], ['present', 'Present'], ['absent', 'Absent'], ['leave', 'Leave']].map(([k, v]) => <button key={k} className={f === k ? 'on' : ''} onClick={() => setF(k)}>{v}</button>)}</span></div>
      {loading ? <Loading /> : shown.length === 0 ? <Empty>No days to show for this range.</Empty> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Status</th><th>In</th><th>Out</th><th>Work time</th>{canEdit && <th className="no-print"></th>}</tr></thead><tbody>
        {shown.map(r => <tr key={r.day} className={'att-' + r.status}><td><b>{dmy(r.day)}</b><br /><small>{wd(r.day)}</small></td><td><span className={'chip ' + r.status}>{LABEL[r.status]}</span>{r.note && <small> {r.note}</small>}</td><td>{tm(r.in_time)}</td><td>{tm(r.out_time)}</td><td>{work(r)}</td>
          {canEdit && <td className="actions no-print"><ActionMenu items={[{ label: 'Mark present', onClick: () => setStatus(r.day, 'present') }, { label: 'Mark absent', onClick: () => setStatus(r.day, 'absent') }, { label: 'Mark leave', onClick: () => setStatus(r.day, 'leave') }, { label: 'Clear mark', onClick: () => setStatus(r.day, 'clear') }]} /></td>}</tr>)}</tbody></table></div>}</div>
  </>)
}

/* ---------- admin: all students as boxes -> click for attendance ---------- */
export function AttendanceAdmin() {
  const [q, setQ] = useState(''); const [cls, setCls] = useState(''); const [sel, setSel] = useState(null)
  const [students, loading] = useStudents(); const [classes] = useClasses()
  const [recs] = useLoad(() => supabase.from('attendance').select('student_id,in_time,out_time').eq('att_date', today()), [])
  const byId = Object.fromEntries(recs.map(r => [r.student_id, r]))
  if (sel) return <Page title="Attendance"><AttendanceDetail canEdit student={{ id: sel.id, name: sel.profiles.full_name, code: sel.student_code, className: sel.classes?.name }} onBack={() => setSel(null)} /></Page>
  const list = pick(students, q, cls)
  return (<Page title="Attendance"><p className="muted small">Click a student to see their attendance. The green tag shows who is in today.</p>
    <Filters q={q} setQ={setQ} cls={cls} setCls={setCls} classes={classes} />
    {loading ? <Loading /> : list.length === 0 ? <Empty>No students found.</Empty> : <div className="sgrid">{list.map(s => <Box key={s.id} s={s} onClick={() => setSel(s)} badge={byId[s.id]?.in_time ? { cls: 'done', text: 'In today' } : null} />)}</div>}</Page>)
}

/* ---------- student: own attendance ---------- */
export function MyAttendance() {
  const { profile } = useAuth()
  const [me, loading] = useLoad(() => supabase.from('students').select('id, student_code, classes(name)').maybeSingle().then(r => ({ data: r.data ? [r.data] : [] })), [])
  const s = me[0]
  return (<Page title="My Attendance">{loading ? <Loading /> : !s ? <Empty>Your student record is not set up yet.</Empty> : <AttendanceDetail student={{ id: s.id, name: profile.full_name, code: s.student_code, className: s.classes?.name }} />}</Page>)
}

/* ---------- admin: holidays and weekly off ---------- */
export function Holidays() {
  const [rows, loading, reload] = useLoad(() => supabase.from('holidays').select('*').order('holiday_date', { ascending: false }), [])
  const [wk, , reloadWk] = useLoad(() => supabase.from('attendance_settings').select('week_off').eq('id', 1), [])
  const [f, setF] = useState({ name: '', from: '', to: '' }); const [err, setErr] = useState(''); const [msg, setMsg] = useState('')
  const off = wk[0]?.week_off || [0]
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const toggle = async d => { const next = off.includes(d) ? off.filter(x => x !== d) : [...off, d].sort(); const { error } = await supabase.from('attendance_settings').update({ week_off: next }).eq('id', 1); error ? setErr(error.message) : reloadWk() }
  const add = async e => {
    e.preventDefault(); setErr(''); setMsg('')
    if (!f.from) return setErr('Enter the holiday date as DD/MM/YYYY.')
    const end = f.to || f.from; if (end < f.from) return setErr('The last date cannot be before the first date.')
    const days = []; for (let d = f.from; d <= end && days.length < 60; d = addDays(d, 1)) days.push({ holiday_date: d, name: f.name })
    const { error } = await supabase.from('holidays').upsert(days, { onConflict: 'holiday_date' })
    if (error) return setErr(error.message); setMsg(`${days.length} day(s) added.`); setF({ name: '', from: '', to: '' }); reload()
  }
  const del = h => confirmDo(`Remove holiday "${h.name}" on ${dmy(h.holiday_date)}?`, async () => { await supabase.from('holidays').delete().eq('id', h.id); reload() })
  return (<Page title="Holidays & Week Off">
    <div className="card"><h3>Weekly off days</h3><p className="muted small">These days are never counted as absent.</p>
      <div className="seg">{DAYS.map((n, i) => <button key={n} className={off.includes(i) ? 'on' : ''} onClick={() => toggle(i)}>{n}</button>)}</div></div>
    <form className="form card" onSubmit={add}><h3 className="full">Add a holiday (can be added in advance)</h3>
      <label>Holiday name<input required value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <label>Date (or first date)<DateInput required value={f.from} onChange={v => setF({ ...f, from: v })} /></label>
      <label>Last date (optional, for several days)<DateInput value={f.to} onChange={v => setF({ ...f, to: v })} /></label>
      {err && <p className="error full">{err}</p>}{msg && <p className="ok full">{msg}</p>}<button className="btn">Add holiday</button></form>
    {loading ? <Loading /> : rows.length === 0 ? <Empty>No holidays added yet.</Empty> : <div className="table-wrap"><table><thead><tr><th>Date</th><th>Day</th><th>Holiday</th><th></th></tr></thead><tbody>
      {rows.map(h => <tr key={h.id}><td>{dmy(h.holiday_date)} {h.holiday_date > today() && <span className="chip holiday">upcoming</span>}</td><td>{wd(h.holiday_date)}</td><td>{h.name}</td><td><button className="link danger" onClick={() => del(h)}>Delete</button></td></tr>)}</tbody></table></div>}</Page>)
}

/* ---------- admin: printable ID cards with QR ---------- */
function QR({ text }) {
  const [src, setSrc] = useState('')
  useEffect(() => { QRCode.toDataURL(text, { margin: 1, width: 220 }).then(setSrc) }, [text])
  return src ? <img src={src} alt={'QR ' + text} className="qr" /> : null
}
export function IdCards() {
  const [cls, setCls] = useState(''); const [q, setQ] = useState('')
  const [students, loading] = useStudents(); const [classes] = useClasses()
  const list = pick(students, q, cls)
  return (<Page title="ID Cards (QR)" action={<button className="btn" onClick={() => window.print()}>Print cards</button>}>
    <p className="muted small no-print">Print these and give one to each student. At the door, tap "Scan QR" on the Mark Attendance page and hold the card to the camera.</p>
    <div className="no-print"><Filters q={q} setQ={setQ} cls={cls} setCls={setCls} classes={classes} /></div>
    {loading ? <Loading /> : list.length === 0 ? <Empty>No students found.</Empty> : <div className="cards-grid">{list.map(s => <div className="idcard" key={s.id}>
      <div className="idhead"><img src="/logo.png" alt="" /><div><b>Achievers Learning Academy</b><small>Learn • Grow • Achieve</small></div></div>
      <QR text={s.student_code} /><b className="idname">{s.profiles.full_name}</b><span>{s.student_code}{s.classes?.name ? ` • ${s.classes.name}` : ''}</span></div>)}</div>}</Page>)
}
