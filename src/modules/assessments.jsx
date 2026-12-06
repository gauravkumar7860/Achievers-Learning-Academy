import { useState, useEffect, useRef } from 'react'
import { supabase } from '../supabase.js'
import { useLoad } from '../auth.jsx'
import { Empty, Loading, Page, ActionMenu, DateInput, confirmDo, fmt, fdt } from './ui.jsx'
import { today, dmy, downloadCSV, parseCSV } from './feeutil.js'

const LET = ['A', 'B', 'C', 'D']
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
const taken = r => (r.submitted_at ? mmss(Math.max(0, Math.round((new Date(r.submitted_at) - new Date(r.started_at)) / 1000))) : '—')
const num = n => Number(n || 0)
const pct = n => (n === null || n === undefined ? '—' : Number(n).toFixed(1).replace(/\.0$/, '') + '%')
const Pass = ({ p, pass }) => <span className={'chip ' + (num(p) >= pass ? 'paid' : 'overdue')}>{num(p) >= pass ? 'Pass' : 'Fail'}</span>

/* ---------- answer review (student and admin) ---------- */
function Review({ attemptId, onClose }) {
  const [d, setD] = useState(null); const [err, setErr] = useState('')
  useEffect(() => { supabase.rpc('get_attempt_review', { p_attempt: attemptId }).then(({ data, error }) => (error ? setErr(error.message) : setD(data))) }, [attemptId])
  return (<div className="modal" onClick={onClose}><div className="modal-card" onClick={e => e.stopPropagation()}>
    <div className="row"><h3>{d ? d.title : 'Review'}</h3><button className="btn ghost sm" onClick={onClose}>Close</button></div>
    {err && <p className="error">{err}</p>}{!d && !err && <Loading />}
    {d && <><p><b>{num(d.score)}</b> / {num(d.total)} marks • <b>{pct(d.percentage)}</b> <Pass p={d.percentage} pass={d.pass_percent} /> <small className="muted">{fdt(d.submitted_at)}</small></p>
      {!d.questions ? <Empty>The academy has chosen not to show the correct answers for this assessment.</Empty> : d.questions.map((q, i) => (
        <div className="card rq" key={i}><small>Question {i + 1} • {num(q.awarded)}/{num(q.marks)} marks {q.chosen ? '' : '• not answered'}</small><h4>{q.question}</h4>
          {LET.map(L => <div key={L} className={'ro' + (q.correct === L ? ' right' : '') + (q.chosen === L && q.correct !== L ? ' wrong' : '')}><b>{L}</b><span>{q[L.toLowerCase()]}</span>{q.chosen === L && <em>your answer</em>}{q.correct === L && <em>correct</em>}</div>)}
          {q.explanation && <p className="expl"><b>Explanation:</b> {q.explanation}</p>}</div>))}</>}
  </div></div>)
}

/* ====================== ADMIN ====================== */
export function Assessments() {
  const [view, setView] = useState({ mode: 'list' })
  const list = () => setView({ mode: 'list' })
  if (view.mode === 'form') return <AssessmentForm a={view.a} onDone={row => (row && !view.a ? setView({ mode: 'questions', a: row }) : list())} />
  if (view.mode === 'questions') return <QuestionsEditor a={view.a} onBack={list} />
  if (view.mode === 'results') return <AssessmentResults a={view.a} onBack={list} />
  return <AssessmentList go={setView} />
}

function AssessmentList({ go }) {
  const [rows, loading, reload] = useLoad(() => supabase.from('assessments').select('*, classes(name), subjects(name), assessment_attempts(count)').order('created_at', { ascending: false }), [])
  const toggle = async a => { const { error } = await supabase.from('assessments').update({ published: !a.published }).eq('id', a.id); error ? alert(error.message) : reload() }
  const del = a => confirmDo(`Delete "${a.title}" with all its questions and student attempts? This cannot be undone.`, async () => { await supabase.from('assessments').delete().eq('id', a.id); reload() })
  return (<Page title="Assessments" action={<button className="btn" onClick={() => go({ mode: 'form' })}>+ New assessment</button>}>
    <p className="muted small">Multiple-choice assessments for a class. Add questions, publish, and students solve them on a timer. Marking is automatic and every attempt is saved.</p>
    {loading ? <Loading /> : rows.length === 0 ? <Empty>No assessments yet. Click “New assessment”.</Empty> : <div className="table-wrap"><table><thead><tr><th>Assessment</th><th>Class</th><th>Questions</th><th>Time</th><th>Attempts</th><th>Status</th><th></th></tr></thead><tbody>
      {rows.map(a => <tr key={a.id}><td><b>{a.title}</b>{a.subjects?.name && <><br /><small>{a.subjects.name}</small></>}{(a.available_from || a.available_until) && <><br /><small>{a.available_from ? dmy(a.available_from) : '…'} to {a.available_until ? dmy(a.available_until) : '…'}</small></>}</td>
        <td>{a.classes?.name}</td><td>{a.question_count} • {num(a.total_marks)} marks</td><td>{a.duration_minutes} min</td><td>{a.assessment_attempts?.[0]?.count || 0} done<br /><small>{a.attempts_allowed === 0 ? 'unlimited allowed' : a.attempts_allowed + ' allowed'}</small></td>
        <td><span className={'chip ' + (a.published ? 'paid' : 'unpaid')}>{a.published ? 'Published' : 'Draft'}</span></td>
        <td className="actions"><ActionMenu items={[{ label: 'Questions', onClick: () => go({ mode: 'questions', a }) }, { label: 'Results', onClick: () => go({ mode: 'results', a }) }, { label: 'Edit details', onClick: () => go({ mode: 'form', a }) },
          { label: a.published ? 'Unpublish' : 'Publish', onClick: () => toggle(a) }, { label: 'Delete', danger: true, onClick: () => del(a) }]} /></td></tr>)}</tbody></table></div>}</Page>)
}

function AssessmentForm({ a, onDone }) {
  const [classes] = useLoad(() => supabase.from('classes').select('*, subjects(id,name)').order('sort_order'), [])
  const [f, setF] = useState({ title: a?.title || '', description: a?.description || '', class_id: a?.class_id || '', subject_id: a?.subject_id || '', duration_minutes: a?.duration_minutes ?? 30, attempts_allowed: a?.attempts_allowed ?? 1, pass_percent: a?.pass_percent ?? 40, show_answers: a?.show_answers ?? true, available_from: a?.available_from || '', available_until: a?.available_until || '' })
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const subs = classes.find(c => c.id === f.class_id)?.subjects || []
  const save = async e => {
    e.preventDefault(); setErr('')
    if (f.available_from && f.available_until && f.available_until < f.available_from) return setErr('The closing date cannot be before the opening date.')
    setBusy(true)
    const body = { ...f, subject_id: f.subject_id || null, description: f.description || null, available_from: f.available_from || null, available_until: f.available_until || null, duration_minutes: Number(f.duration_minutes), attempts_allowed: Number(f.attempts_allowed), pass_percent: Number(f.pass_percent) }
    const r = a ? await supabase.from('assessments').update(body).eq('id', a.id).select().single() : await supabase.from('assessments').insert(body).select().single()
    setBusy(false); if (r.error) return setErr(r.error.message); onDone(r.data)
  }
  const set = k => e => setF({ ...f, [k]: e.target.value })
  return (<Page title={a ? 'Edit assessment' : 'New assessment'} action={<button className="btn ghost" onClick={() => onDone(null)}>Cancel</button>}>
    <form className="form card" onSubmit={save}>
      <label className="full">Title<input required value={f.title} onChange={set('title')} placeholder="e.g. Maths – Chapter 3 test" /></label>
      <label>Class<select required value={f.class_id} onChange={e => setF({ ...f, class_id: e.target.value, subject_id: '' })}><option value="">Select…</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Subject (optional)<select value={f.subject_id} onChange={set('subject_id')}><option value="">—</option>{subs.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Time allowed (minutes)<input type="number" min="1" max="300" required value={f.duration_minutes} onChange={set('duration_minutes')} /></label>
      <label>Attempts allowed<select value={f.attempts_allowed} onChange={set('attempts_allowed')}><option value="1">1 attempt</option><option value="2">2 attempts</option><option value="3">3 attempts</option><option value="5">5 attempts</option><option value="0">Unlimited</option></select></label>
      <label>Pass mark (%)<input type="number" min="0" max="100" required value={f.pass_percent} onChange={set('pass_percent')} /></label>
      <label>After submitting, show correct answers<select value={f.show_answers ? '1' : '0'} onChange={e => setF({ ...f, show_answers: e.target.value === '1' })}><option value="1">Yes</option><option value="0">No, only the score</option></select></label>
      <label>Opens on (optional)<DateInput value={f.available_from} onChange={v => setF({ ...f, available_from: v })} /></label>
      <label>Closes on (optional)<DateInput value={f.available_until} onChange={v => setF({ ...f, available_until: v })} /></label>
      <label className="full">Instructions for students (optional)<textarea rows="2" value={f.description} onChange={set('description')} /></label>
      {err && <p className="error full">{err}</p>}<button className="btn" disabled={busy}>{busy ? 'Saving…' : a ? 'Save changes' : 'Save and add questions'}</button></form></Page>)
}

function QuestionsEditor({ a, onBack }) {
  const blank = { question: '', option_a: '', option_b: '', option_c: '', option_d: '', correct: 'A', marks: 1, explanation: '' }
  const [qs, loading, reload] = useLoad(() => supabase.from('assessment_questions').select('*').eq('assessment_id', a.id).order('position').order('created_at'), [])
  const [f, setF] = useState(blank); const [editId, setEditId] = useState(null); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const [imp, setImp] = useState(false); const [impMsg, setImpMsg] = useState('')
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const save = async e => {
    e.preventDefault(); setErr(''); setBusy(true)
    const body = { ...f, marks: Number(f.marks), explanation: f.explanation || null }
    const r = editId ? await supabase.from('assessment_questions').update(body).eq('id', editId) : await supabase.from('assessment_questions').insert({ ...body, assessment_id: a.id, position: qs.length ? Math.max(...qs.map(q => q.position)) + 1 : 1 })
    setBusy(false); if (r.error) return setErr(r.error.message)
    setF(blank); setEditId(null); reload()
  }
  const edit = q => { setEditId(q.id); setF({ question: q.question, option_a: q.option_a, option_b: q.option_b, option_c: q.option_c, option_d: q.option_d, correct: q.correct, marks: q.marks, explanation: q.explanation || '' }); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const del = q => confirmDo('Delete this question?', async () => { const { error } = await supabase.from('assessment_questions').delete().eq('id', q.id); error ? alert(error.message) : reload() })
  const template = () => downloadCSV('questions-template.csv', ['question', 'a', 'b', 'c', 'd', 'correct', 'marks', 'explanation'], [['What is 2 + 2?', '3', '4', '5', '6', 'B', '1', 'Adding two and two gives four']])
  const onFile = async e => {
    setImpMsg(''); const file = e.target.files[0]; if (!file) return
    const p = parseCSV((await file.text()).replace(/^\uFEFF/, '')), head = p[0].map(h => h.trim().toLowerCase())
    const need = ['question', 'a', 'b', 'c', 'd', 'correct']; if (!need.every(h => head.includes(h))) return setImpMsg('The file needs the columns: question, a, b, c, d, correct (and optional marks, explanation). Download the template.')
    const base = qs.length ? Math.max(...qs.map(q => q.position)) : 0, bad = []
    const rows = p.slice(1).map((r, i) => { const o = Object.fromEntries(head.map((h, j) => [h, (r[j] || '').trim()])), c = o.correct.toUpperCase()
      if (!o.question || !o.a || !o.b || !o.c || !o.d || !LET.includes(c)) { bad.push(i + 2); return null }
      return { assessment_id: a.id, position: base + i + 1, question: o.question, option_a: o.a, option_b: o.b, option_c: o.c, option_d: o.d, correct: c, marks: Number(o.marks) > 0 ? Number(o.marks) : 1, explanation: o.explanation || null } }).filter(Boolean)
    if (bad.length) return setImpMsg(`Please fix row(s) ${bad.slice(0, 10).join(', ')}: every row needs a question, four options and a correct letter A–D.`)
    if (!rows.length) return setImpMsg('The file has no questions.')
    const { error } = await supabase.from('assessment_questions').insert(rows); if (error) return setImpMsg(error.message)
    setImpMsg(`${rows.length} questions added.`); e.target.value = ''; reload()
  }
  return (<Page title={`Questions — ${a.title}`} action={<button className="btn ghost" onClick={onBack}>← All assessments</button>}>
    <p className="muted small">{qs.length} question(s) • {qs.reduce((s, q) => s + num(q.marks), 0)} marks. Only multiple-choice questions with four options are supported. Questions are locked once a student attempts the assessment.</p>
    <form className="form card" onSubmit={save}><h3 className="full">{editId ? 'Edit question' : 'Add a question'}</h3>
      <label className="full">Question<textarea required rows="2" value={f.question} onChange={set('question')} /></label>
      {['a', 'b', 'c', 'd'].map(k => <label key={k}>Option {k.toUpperCase()}<input required value={f['option_' + k]} onChange={set('option_' + k)} /></label>)}
      <label>Correct answer<select value={f.correct} onChange={set('correct')}>{LET.map(L => <option key={L}>{L}</option>)}</select></label>
      <label>Marks<input type="number" min="0.5" step="0.5" required value={f.marks} onChange={set('marks')} /></label>
      <label className="full">Explanation shown after submitting (optional)<input value={f.explanation} onChange={set('explanation')} /></label>
      {err && <p className="error full">{err}</p>}<span><button className="btn" disabled={busy}>{editId ? 'Save question' : 'Add question'}</button> {editId && <button type="button" className="btn ghost" onClick={() => { setEditId(null); setF(blank) }}>Cancel edit</button>}</span></form>
    <p><button className="btn ghost sm" onClick={() => setImp(!imp)}>{imp ? 'Close import' : 'Import many questions from a CSV file'}</button></p>
    {imp && <div className="card"><p className="muted small">Columns: <code>question, a, b, c, d, correct, marks, explanation</code>. “correct” is the letter A, B, C or D. In Excel use Save As → CSV.</p><p><button className="btn ghost sm" onClick={template}>Download template</button></p><input type="file" accept=".csv,text/csv" onChange={onFile} />{impMsg && <p className={impMsg.includes('added') ? 'ok' : 'error'}>{impMsg}</p>}</div>}
    {loading ? <Loading /> : qs.length === 0 ? <Empty>No questions yet.</Empty> : qs.map((q, i) => <div className="card rq" key={q.id}><div className="row"><small>Question {i + 1} • {num(q.marks)} mark(s)</small><ActionMenu items={[{ label: 'Edit', onClick: () => edit(q) }, { label: 'Delete', danger: true, onClick: () => del(q) }]} /></div>
      <h4>{q.question}</h4>{LET.map(L => <div key={L} className={'ro' + (q.correct === L ? ' right' : '')}><b>{L}</b><span>{q['option_' + L.toLowerCase()]}</span>{q.correct === L && <em>correct</em>}</div>)}{q.explanation && <p className="expl"><b>Explanation:</b> {q.explanation}</p>}</div>)}</Page>)
}

function AssessmentResults({ a, onBack }) {
  const [rows, loading, reload] = useLoad(() => supabase.from('assessment_attempts').select('*, students(student_code, classes(name), profiles(full_name))').eq('assessment_id', a.id).eq('status', 'submitted').order('submitted_at', { ascending: false }), [])
  const [view, setView] = useState(null)
  const ps = rows.map(r => num(r.percentage)), students = new Set(rows.map(r => r.student_id)).size
  const del = r => confirmDo(`Delete ${r.students.profiles.full_name}'s attempt ${r.attempt_no}? They will be able to attempt again.`, async () => { await supabase.from('assessment_attempts').delete().eq('id', r.id); reload() })
  const csv = () => downloadCSV(`results-${a.title}.csv`, ['Student', 'ID', 'Class', 'Attempt', 'Score', 'Total', 'Percentage', 'Result', 'Time taken', 'Submitted'],
    rows.map(r => [r.students.profiles.full_name, r.students.student_code, r.students.classes?.name || '', r.attempt_no, r.score, r.total, r.percentage, num(r.percentage) >= a.pass_percent ? 'Pass' : 'Fail', taken(r), fdt(r.submitted_at)]))
  return (<Page title={`Results — ${a.title}`} action={<span><button className="btn ghost" disabled={!rows.length} onClick={csv}>Download Excel (CSV)</button> <button className="btn ghost" onClick={onBack}>← All assessments</button></span>}>
    <div className="grid stats"><div className="card stat"><b>{rows.length}</b><span>Attempts submitted</span></div><div className="card stat"><b>{students}</b><span>Students attempted</span></div>
      <div className="card stat"><b>{ps.length ? pct(ps.reduce((s, x) => s + x, 0) / ps.length) : '—'}</b><span>Average score</span></div><div className="card stat"><b>{ps.length ? pct(Math.max(...ps)) : '—'}</b><span>Highest</span></div>
      <div className="card stat"><b>{ps.length ? pct(Math.min(...ps)) : '—'}</b><span>Lowest</span></div><div className="card stat"><b>{ps.length ? Math.round(ps.filter(x => x >= a.pass_percent).length / ps.length * 100) + '%' : '—'}</b><span>Passed (≥ {a.pass_percent}%)</span></div></div>
    {loading ? <Loading /> : rows.length === 0 ? <Empty>No student has submitted this assessment yet.</Empty> : <div className="table-wrap"><table><thead><tr><th>Student</th><th>Attempt</th><th>Score</th><th>%</th><th>Result</th><th>Time taken</th><th>Submitted</th><th></th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id}><td><b>{r.students.profiles.full_name}</b><br /><small>{r.students.student_code} • {r.students.classes?.name}</small></td><td>{r.attempt_no}</td><td>{num(r.score)} / {num(r.total)}</td><td><b>{pct(r.percentage)}</b></td><td><Pass p={r.percentage} pass={a.pass_percent} /></td><td>{taken(r)}</td><td>{fdt(r.submitted_at)}</td>
        <td className="actions"><ActionMenu items={[{ label: 'View answers', onClick: () => setView(r.id) }, { label: 'Delete attempt', danger: true, onClick: () => del(r) }]} /></td></tr>)}</tbody></table></div>}
    {view && <Review attemptId={view} onClose={() => setView(null)} />}</Page>)
}

/* ====================== STUDENT ====================== */
function Take({ id, onFinish, onExit }) {
  const [d, setD] = useState(null); const [err, setErr] = useState(''); const [ans, setAns] = useState({}); const [i, setI] = useState(0); const [left, setLeft] = useState(0); const [busy, setBusy] = useState(false)
  const endAt = useRef(0), sent = useRef(false), ansRef = useRef({}), submitRef = useRef(null); ansRef.current = ans
  useEffect(() => {
    supabase.rpc('start_attempt', { p_assessment: id }).then(({ data, error }) => {
      if (error) return setErr(error.message)
      endAt.current = Date.now() + data.seconds_left * 1000; setLeft(data.seconds_left)
      try { setAns(JSON.parse(localStorage.getItem('ala_ans_' + data.attempt_id) || '{}')) } catch { /* ignore */ }
      setD(data)
    })
  }, [id])
  const submit = async auto => {
    if (sent.current || !d) return; sent.current = true; setBusy(true)
    const { data, error } = await supabase.rpc('submit_attempt', { p_attempt: d.attempt_id, p_answers: ansRef.current })
    if (error) { sent.current = false; setBusy(false); return alert(error.message) }
    try { localStorage.removeItem('ala_ans_' + d.attempt_id) } catch { /* ignore */ }
    onFinish({ ...data, title: d.title, auto })
  }
  submitRef.current = submit
  useEffect(() => {
    if (!d) return
    const t = setInterval(() => { const s = Math.max(0, Math.round((endAt.current - Date.now()) / 1000)); setLeft(s); if (s <= 0) { clearInterval(t); submitRef.current(true) } }, 1000)
    const warn = e => { e.preventDefault(); e.returnValue = '' }; window.addEventListener('beforeunload', warn)
    return () => { clearInterval(t); window.removeEventListener('beforeunload', warn) }
  }, [d])
  if (err) return <Page title="Assessment"><div className="card"><p className="error">{err}</p><button className="btn" onClick={onExit}>Back</button></div></Page>
  if (!d) return <Page title="Assessment"><Loading /></Page>
  const qs = d.questions, q = qs[i], n = qs.length, answered = qs.filter(x => ans[x.id]).length
  const choose = (qid, L) => setAns(prev => { const nx = { ...prev }; if (L) nx[qid] = L; else delete nx[qid]; try { localStorage.setItem('ala_ans_' + d.attempt_id, JSON.stringify(nx)) } catch { /* ignore */ } return nx })
  const confirmSubmit = () => { const un = n - answered; if (window.confirm(un ? `${un} question(s) are not answered. Submit anyway?` : 'Submit your answers now?')) submit(false) }
  return (<div className="exam"><div className="exam-bar"><b>{d.title}</b><span className={'timer' + (left < 60 ? ' low' : '')}>⏱ {mmss(left)}</span><span>{answered}/{n} answered</span></div>
    <div className="card exam-q"><small>Question {i + 1} of {n} • {num(q.marks)} mark{num(q.marks) === 1 ? '' : 's'}</small><h3>{q.question}</h3>
      {LET.map(L => <button key={L} className={'opt' + (ans[q.id] === L ? ' sel' : '')} onClick={() => choose(q.id, L)}><b>{L}</b><span>{q[L.toLowerCase()]}</span></button>)}
      <div className="row"><button className="btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>← Previous</button>{ans[q.id] && <button className="link" onClick={() => choose(q.id, null)}>Clear answer</button>}
        {i < n - 1 ? <button className="btn" onClick={() => setI(i + 1)}>Next →</button> : <button className="btn" disabled={busy} onClick={confirmSubmit}>Submit</button>}</div></div>
    <div className="card"><div className="qpal">{qs.map((x, k) => <button key={x.id} className={(ans[x.id] ? 'ans ' : '') + (k === i ? 'cur' : '')} onClick={() => setI(k)}>{k + 1}</button>)}</div>
      <p className="muted small">Filled = answered. Your answers are kept on this device if the page reloads, but the timer keeps running.</p><button className="btn" disabled={busy} onClick={confirmSubmit}>{busy ? 'Submitting…' : 'Submit assessment'}</button></div></div>)
}

export function MyAssessments() {
  const [tick, setTick] = useState(0); const [screen, setScreen] = useState(null); const [review, setReview] = useState(null)
  const [list, loading] = useLoad(() => supabase.from('assessments').select('*, subjects(name)').order('created_at', { ascending: false }), [tick])
  const [atts] = useLoad(() => supabase.from('assessment_attempts').select('id, assessment_id, attempt_no, status, score, total, percentage, started_at, submitted_at').order('attempt_no'), [tick])
  if (screen?.type === 'take') return <Take id={screen.a.id} onExit={() => setScreen(null)} onFinish={r => { setTick(t => t + 1); setScreen({ type: 'done', a: screen.a, r }) }} />
  if (screen?.type === 'done') {
    const { r, a } = screen, ok = num(r.percentage) >= a.pass_percent
    return (<Page title="Assessment submitted"><div className="card result"><div className={'ring ' + (ok ? 'ok' : 'bad')}><b>{pct(r.percentage)}</b></div><h3>{a.title}</h3>
      <p><b>{num(r.score)}</b> out of <b>{num(r.total)}</b> marks • <Pass p={r.percentage} pass={a.pass_percent} /></p>
      {r.late && <p className="error">The time was over, so your answers were not counted.</p>}{r.auto && !r.late && <p className="muted">Time was up, so your answers were submitted automatically.</p>}
      <p><button className="btn" onClick={() => setReview(r.attempt_id)}>Review answers</button> <button className="btn ghost" onClick={() => setScreen(null)}>Back to assessments</button></p></div>
      {review && <Review attemptId={review} onClose={() => setReview(null)} />}</Page>)
  }
  const t = today()
  return (<Page title="Assessments">{loading ? <Loading /> : list.length === 0 ? <Empty>No assessments have been published for your class yet.</Empty> : <div className="grid">{list.map(a => {
    const mine = atts.filter(x => x.assessment_id === a.id), done = mine.filter(x => x.status === 'submitted'), prog = mine.find(x => x.status === 'in_progress'), last = done[done.length - 1]
    const best = done.length ? Math.max(...done.map(x => num(x.percentage))) : null, closed = (a.available_until && t > a.available_until), notYet = (a.available_from && t < a.available_from)
    const leftN = a.attempts_allowed === 0 ? Infinity : a.attempts_allowed - mine.length
    return (<div className="card" key={a.id}><small>{a.subjects?.name || 'Assessment'}{(a.available_from || a.available_until) && ` • ${a.available_from ? dmy(a.available_from) : '…'} to ${a.available_until ? dmy(a.available_until) : '…'}`}</small>
      <h3>{a.title}</h3><p className="muted small">{a.question_count} questions • {num(a.total_marks)} marks • {a.duration_minutes} min • pass {a.pass_percent}%{a.attempts_allowed ? ` • ${a.attempts_allowed} attempt(s)` : ''}</p>
      {a.description && <p className="small">{a.description}</p>}
      <p>{prog ? <span className="chip partial">In progress</span> : done.length ? <span className="chip paid">Best {pct(best)}</span> : <span className="chip unpaid">Not attempted</span>} {done.length > 0 && <small className="muted">{done.length} attempt(s)</small>}</p>
      <div className="row"><span>{prog ? <button className="btn" onClick={() => setScreen({ type: 'take', a })}>Resume</button> : closed ? <span className="muted">Closed</span> : notYet ? <span className="muted">Opens {dmy(a.available_from)}</span> : leftN > 0 ? <button className="btn" onClick={() => confirmDo(`Start "${a.title}"? The timer (${a.duration_minutes} minutes) begins now.`, () => setScreen({ type: 'take', a }))}>{done.length ? 'Retake' : 'Start'}</button> : <span className="muted">No attempts left</span>}</span>
        {last && <button className="link" onClick={() => setReview(last.id)}>View last result</button>}</div></div>) })}</div>}
    {review && <Review attemptId={review} onClose={() => setReview(null)} />}</Page>)
}

function Bars({ data }) {
  const W = 620, H = 230, L = 36, B = 34, n = data.length, bw = Math.min(46, (W - L - 10) / n - 10)
  return (<svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label="Score of each attempt">
    {[0, 50, 100].map(v => { const y = 10 + (H - B - 10) * (1 - v / 100); return <g key={v}><line x1={L} x2={W - 6} y1={y} y2={y} stroke="#e3e8f0" /><text x={L - 6} y={y + 4} textAnchor="end" fontSize="11" fill="#6b7488">{v}</text></g> })}
    {data.map((d, k) => { const x = L + 10 + k * ((W - L - 10) / n), h = (H - B - 10) * (num(d.percentage) / 100), y = H - B - h
      return <g key={d.id}><title>{`${d.assessments?.title}: ${pct(d.percentage)}`}</title><rect x={x} y={y} width={bw} height={Math.max(h, 1)} rx="5" fill={num(d.percentage) >= (d.assessments?.pass_percent ?? 40) ? '#1b3b7a' : '#c0392b'} />
        <text x={x + bw / 2} y={y - 5} textAnchor="middle" fontSize="11" fill="#12295a">{Math.round(num(d.percentage))}</text><text x={x + bw / 2} y={H - 16} textAnchor="middle" fontSize="10" fill="#6b7488">{fmt(d.submitted_at).slice(0, 5)}</text></g> })}</svg>)
}

export function MyPerformance() {
  const [rows, loading] = useLoad(() => supabase.from('assessment_attempts').select('*, assessments(title, pass_percent, subjects(name))').eq('status', 'submitted').order('submitted_at', { ascending: true }), [])
  const [review, setReview] = useState(null)
  const ps = rows.map(r => num(r.percentage)), bySub = {}
  rows.forEach(r => { const k = r.assessments?.subjects?.name || 'General'; (bySub[k] = bySub[k] || []).push(num(r.percentage)) })
  return (<Page title="My Performance">{loading ? <Loading /> : rows.length === 0 ? <Empty>Your results will appear here after you complete an assessment.</Empty> : <>
    <div className="grid stats"><div className="card stat"><b>{rows.length}</b><span>Attempts</span></div><div className="card stat"><b>{pct(ps.reduce((s, x) => s + x, 0) / ps.length)}</b><span>Average</span></div>
      <div className="card stat"><b>{pct(Math.max(...ps))}</b><span>Best</span></div><div className="card stat"><b>{pct(ps[ps.length - 1])}</b><span>Latest</span></div></div>
    <div className="card"><h3>Your last {Math.min(12, rows.length)} attempts</h3><Bars data={rows.slice(-12)} /></div>
    <div className="card"><h3>Average by subject</h3>{Object.entries(bySub).map(([k, v]) => { const a = v.reduce((s, x) => s + x, 0) / v.length; return <div className="subrow" key={k}><span>{k}</span><div className="bar"><i style={{ width: a + '%' }} /></div><b>{pct(a)}</b></div> })}</div>
    <h3>All records</h3><div className="table-wrap"><table><thead><tr><th>Date</th><th>Assessment</th><th>Attempt</th><th>Score</th><th>%</th><th>Result</th><th></th></tr></thead><tbody>
      {[...rows].reverse().map(r => <tr key={r.id}><td>{fmt(r.submitted_at)}</td><td>{r.assessments?.title}<br /><small>{r.assessments?.subjects?.name}</small></td><td>{r.attempt_no}</td><td>{num(r.score)} / {num(r.total)}</td><td><b>{pct(r.percentage)}</b></td><td><Pass p={r.percentage} pass={r.assessments?.pass_percent ?? 40} /></td>
        <td><button className="link" onClick={() => setReview(r.id)}>Review</button></td></tr>)}</tbody></table></div></>}
    {review && <Review attemptId={review} onClose={() => setReview(null)} />}</Page>)
}
