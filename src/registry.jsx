// ONE place to register dashboard modules. Phase 2 = add files + append entries here.
import * as A from './modules/admin.jsx'
import * as S from './modules/student.jsx'
import * as F from './modules/fees.jsx'
import * as T from './modules/attendance.jsx'
import * as AS from './modules/assessments.jsx'

export const adminModules = [
  { path: '', label: 'Dashboard', icon: '▦', element: <A.Dashboard /> },
  { path: 'mark', label: 'Mark Attendance', icon: '✔', element: <T.MarkAttendance /> },
  { path: 'attendance', label: 'Attendance', icon: '▦', element: <T.AttendanceAdmin /> },
  { path: 'holidays', label: 'Holidays', icon: '☀', element: <T.Holidays /> },
  { path: 'id-cards', label: 'ID Cards (QR)', icon: '▣', element: <T.IdCards /> },
  { path: 'assessments', label: 'Assessments', icon: '✍', element: <AS.Assessments /> },
  { path: 'students', label: 'Students', icon: '☺', element: <A.Students /> },
  { path: 'fees', label: 'Fee Register', icon: '₹', element: <F.Fees /> },
  { path: 'payments', label: 'Payments', icon: '▣', element: <F.Payments /> },
  { path: 'fee-setup', label: 'Fee Setup', icon: '⚙', element: <F.FeeSetup /> },
  { path: 'leave', label: 'Leave & Rejoining', icon: '↺', element: <F.Leave /> },
  { path: 'fee-reports', label: 'Fee Reports', icon: '▤', element: <F.FeeReports /> },
  { path: 'classes', label: 'Classes & Subjects', icon: '☰', element: <A.Classes /> },
  { path: 'materials', label: 'Study Material', icon: '▤', element: <A.Materials /> },
  { path: 'announcements', label: 'Announcements', icon: '✉', element: <A.Announcements /> },
  { path: 'admissions', label: 'Admissions', icon: '✎', element: <A.Admissions /> },
  { path: 'activity', label: 'Activity Log', icon: '⏱', element: <A.Activity /> },
  // PHASE 2: Fees, Leave, Tests, Results, Reports go here
]
export const studentModules = [
  { path: '', label: 'Dashboard', icon: '▦', element: <S.Home /> },
  { path: 'materials', label: 'Study Material', icon: '▤', element: <S.Materials /> },
  { path: 'assessments', label: 'Assessments', icon: '✍', element: <AS.MyAssessments /> },
  { path: 'performance', label: 'My Performance', icon: '📈', element: <AS.MyPerformance /> },
  { path: 'attendance', label: 'My Attendance', icon: '✔', element: <T.MyAttendance /> },
  { path: 'fees', label: 'My Fees', icon: '₹', element: <F.MyFees /> },
  { path: 'announcements', label: 'Announcements', icon: '✉', element: <S.Announcements /> },
  { path: 'notifications', label: 'Notifications', icon: '🔔', element: <S.Notifications /> },
  { path: 'profile', label: 'My Profile', icon: '☺', element: <S.Profile /> },
  // PHASE 2: Tests, Results, Fees go here
]
