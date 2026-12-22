import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Send,
  KeyRound,
  Check,
  X,
  Clock,
  CalendarOff,
  Download,
  ChevronLeft,
  ChevronRight,
  Bell,
  Users,
  HelpCircle,
  Lock,
  ArrowRight,
  LogOut,
  School,
  BookOpen,
  Paperclip,
  ExternalLink,
  Camera,
  AlertCircle,
} from 'lucide-react';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { todayIsoDate } from '../../lib/validation';
import { useSchool } from '../../context/SchoolContext';
import {
  AnimatedCounter,
  PressButton,
  StaggerCard,
  StaggerListItem,
  SuccessPopup,
} from '../../components/MotionPrimitives';
import {
  ATTENDANCE_STATUS_META,
  ATTENDANCE_STATUS_ORDER,
  BUTTON_VARIANTS,
  CONTROLS,
  getGeneralStatusMeta,
  ICON_STROKE_WIDTH,
  SEMANTIC_BADGES,
  SURFACES,
  TYPE,
} from '../../theme/designTokens';
import { ParentPage } from '../../types';

interface ParentPagesProps {
  activePage: ParentPage;
  onNavigate: (page: ParentPage) => void;
  onChangePassword: () => void;
  onLogout?: () => void;
}

type CalendarCellStatus = 'P' | 'A' | 'L' | 'V' | 'H' | 'NONE';

interface CalendarDayCell {
  d: number;
  isoDate: string;
  st: CalendarCellStatus;
}

interface ClaimedTeacherOption {
  uid: string;
  id: string;
  name: string;
}

function buildMonthCalendar(
  year: number,
  monthIndex: number,
  attendanceMap: Map<string, 'Present' | 'Absent' | 'Late' | 'Leave'>
): { leadingBlanks: number; days: CalendarDayCell[] } {
  const firstDay = new Date(year, monthIndex, 1);
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const mm = String(monthIndex + 1).padStart(2, '0');
  const days: CalendarDayCell[] = [];

  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, '0');
    const isoDate = `${year}-${mm}-${dd}`;
    const record = attendanceMap.get(isoDate);
    let st: CalendarCellStatus = 'NONE';
    if (record === 'Present') st = 'P';
    else if (record === 'Absent') st = 'A';
    else if (record === 'Late') st = 'L';
    else if (record === 'Leave') st = 'V';
    else {
      const dow = new Date(year, monthIndex, d).getDay();
      if (dow === 0) st = 'H';
    }
    days.push({ d, isoDate, st });
  }
  return { leadingBlanks, days };
}

export const ParentPages: React.FC<ParentPagesProps> = ({
  activePage,
  onNavigate,
  onChangePassword,
  onLogout,
}) => {
  const {
    currentUser,
    users,
    schools,
    classes,
    timetable,
    attendance,
    homework,
    marks,
    fees,
    notices,
    messages,
    payFeeChallan,
    sendMessage,
    updateUserAvatar,
  } = useSchool();

  const linkedStudentIds = useMemo(() => {
    const raw = [
      ...(currentUser?.linkedStudentIds || []),
      ...(currentUser?.linkedStudentId ? [currentUser.linkedStudentId] : []),
    ].filter(Boolean);
    return Array.from(new Set(raw));
  }, [currentUser?.linkedStudentId, currentUser?.linkedStudentIds]);

  const [selectedChildId, setSelectedChildId] = useState('');

  useEffect(() => {
    if (linkedStudentIds.length > 0 && (!selectedChildId || !linkedStudentIds.includes(selectedChildId))) {
      setSelectedChildId(linkedStudentIds[0]);
    }
  }, [linkedStudentIds, selectedChildId]);

  const childId = selectedChildId || linkedStudentIds[0] || '';
  const child = childId ? users.find((u) => u.id === childId) : undefined;
  const school = schools.find((s) => s.id === currentUser?.schoolId) || schools[0];
  const childClass = child?.className || '';
  const childHomework = childClass ? homework.filter((h) => h.className === childClass) : [];
  const childMarks = childId ? marks.filter((m) => m.studentId === childId) : [];
  const childFees = childId ? fees.filter((f) => f.studentId === childId) : [];

  // Real attendance % computed from logged records (0% if none logged yet)
  const childAttendancePct = useMemo(() => {
    const logsForChild = childId ? attendance.filter((a) => a.studentId === childId) : attendance;
    if (logsForChild.length === 0) return 0;
    const presentOrLate = logsForChild.filter(
      (a) => a.status === 'Present' || a.status === 'Late'
    ).length;
    return Math.round((presentOrLate / logsForChild.length) * 100);
  }, [attendance, childId]);

  // Discover claimed teachers for the child's class
  const claimedTeachers = useMemo<ClaimedTeacherOption[]>(() => {
    const map = new Map<string, ClaimedTeacherOption>();
    classes.forEach((c) => {
      if (c.classTeacherUid && (!childClass || c.name === childClass) && !map.has(c.classTeacherUid)) {
        map.set(c.classTeacherUid, {
          uid: c.classTeacherUid,
          id: c.classTeacherId || 'TCH',
          name: c.classTeacherName || 'Class Teacher',
        });
      }
    });
    timetable.forEach((t) => {
      if (t.teacherUid && (!childClass || t.className === childClass) && !map.has(t.teacherUid)) {
        map.set(t.teacherUid, {
          uid: t.teacherUid,
          id: t.teacherId || 'TCH',
          name: t.teacherName || 'Subject Teacher',
        });
      }
    });
    messages.forEach((m) => {
      if (m.fromUid && m.fromUid !== currentUser?.uid && !map.has(m.fromUid)) {
        map.set(m.fromUid, {
          uid: m.fromUid,
          id: m.fromId,
          name: m.fromName,
        });
      }
    });
    return Array.from(map.values());
  }, [classes, timetable, messages, childClass, currentUser?.uid]);

  const [acadTab, setAcadTab] = useState<'homework' | 'results'>('homework');
  const [hwFilter, setHwFilter] = useState<'pending' | 'completed'>('pending');
  const [commTab, setCommTab] = useState<'notices' | 'chat'>('notices');
  const [selectedTeacherUid, setSelectedTeacherUid] = useState('');
  const [chatText, setChatText] = useState('');
  const [calendarDate, setCalendarDate] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), monthIndex: now.getMonth() };
  });

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [popup, setPopup] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });

  useEffect(() => {
    if (claimedTeachers.length > 0 && (!selectedTeacherUid || !claimedTeachers.some((t) => t.uid === selectedTeacherUid))) {
      setSelectedTeacherUid(claimedTeachers[0].uid);
    }
  }, [claimedTeachers, selectedTeacherUid]);

  useEffect(() => {
    setActionError('');
  }, [activePage]);

  const errorBanner = actionError ? (
    <div
      role="alert"
      className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#DC2626] font-medium flex items-center gap-2"
    >
      <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
      <span>{actionError}</span>
    </div>
  ) : null;

  const childSwitcher =
    linkedStudentIds.length > 1 ? (
      <div className={`${SURFACES.card} p-3 flex items-center justify-between gap-2`}>
        <label htmlFor="pt-child-switch" className="text-xs font-medium text-[#475569] shrink-0">
          Viewing Child
        </label>
        <select
          id="pt-child-switch"
          value={childId}
          onChange={(e) => setSelectedChildId(e.target.value)}
          className={`${CONTROLS.select} max-w-[220px] min-h-9 py-1.5 text-xs`}
        >
          {linkedStudentIds.map((id) => {
            const stu = users.find((u) => u.id === id);
            return (
              <option key={id} value={id}>
                {stu ? `${stu.name} (${stu.className || id})` : id}
              </option>
            );
          })}
        </select>
      </div>
    ) : null;

  // 1. PARENT HOME DASHBOARD
  if (activePage === 'pt-home') {
    const dueFees = childFees.filter((f) => f.status !== 'Paid');
    const dueTotal = dueFees.reduce((sum, f) => sum + f.amount, 0);
    const pendingHwCount = childHomework.filter(
      (h) => !h.completedByStudentIds.includes(childId)
    ).length;

    return (
      <div className="space-y-4">
        {childSwitcher}
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#2563EB]">Parent workspace</div>
              <h1 className="mt-1 text-lg font-semibold text-[#0F2A44]">
                Child progress summary
              </h1>
              <p className="mt-1 text-xs text-[#64748B]">
                {pendingHwCount} homework items pending
              </p>
            </div>
            <span className={`${SEMANTIC_BADGES.success} px-3 py-1.5 rounded-full text-xs`}>
              {childAttendancePct}% attendance
            </span>
          </div>
        </div>
        <StaggerCard index={0} className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#2563EB]">Family Overview</div>
              <h2 className="text-lg font-semibold text-[#0F2A44] mt-0.5 truncate">
                {currentUser?.name}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {child ? `${child.name} — ${child.className || 'Unassigned'}` : childId ? `Student ID: ${childId}` : 'Loading linked student'}
              </p>
            </div>
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                className="w-11 h-11 rounded-full object-cover border border-[#0F2A44]/[0.08] shrink-0"
              />
            ) : (
              <div
                className="w-11 h-11 rounded-full bg-[#0F2A44] text-white flex items-center justify-center text-sm font-semibold shrink-0"
                aria-hidden="true"
              >
                {currentUser?.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
            <button
              type="button"
              onClick={() => onNavigate('pt-attendance')}
              className={`${SURFACES.subCard} p-3 text-left hover:border-[#2563EB]/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer`}
            >
              <div className="text-xs font-medium text-[#2563EB]">Attendance</div>
              <div className="text-xl font-semibold text-[#0F2A44] mt-1 tabular-nums">
                <AnimatedCounter value={childAttendancePct} suffix="%" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('pt-academics')}
              className={`${SURFACES.subCard} p-3 text-left hover:border-[#2563EB]/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer`}
            >
              <div className="text-xs font-medium text-[#15803D]">Homework</div>
              <div className="text-lg sm:text-xl font-semibold text-[#0F2A44] mt-1 tabular-nums">
                {pendingHwCount} Pending
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('pt-fees')}
              className={`col-span-2 sm:col-span-1 ${SURFACES.subCard} p-3 text-left hover:border-[#2563EB]/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer`}
            >
              <div className="text-xs font-medium text-[#B45309]">Pending Fees</div>
              <div className="text-lg font-semibold text-[#0F2A44] mt-1 font-mono tabular-nums">
                PKR {dueTotal.toLocaleString()}
              </div>
            </button>
          </div>
        </StaggerCard>

        {/* Activity Feed */}
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className={TYPE.cardTitle}>Recent Activity</h3>
            <button
              type="button"
              onClick={() => onNavigate('pt-notices')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Messages &amp; Notices
            </button>
          </div>
          {childHomework.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No recent classroom activity{childClass ? ` for ${childClass}` : ''}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {childHomework.slice(0, 3).map((hw, idx) => {
                const done = hw.completedByStudentIds.includes(childId);
                return (
                  <StaggerListItem
                    key={hw.id}
                    index={idx}
                    className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-2`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                      ) : (
                        <Clock className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#0F2A44] truncate">{hw.title}</div>
                        <div className="text-xs text-[#64748B] tabular-nums">
                          {hw.subject} · Due {hw.dueDate}
                        </div>
                      </div>
                    </div>
                    <span className={`text-xs font-medium shrink-0 ${done ? 'text-[#15803D]' : 'text-[#B45309]'}`}>
                      {done ? 'Done' : 'Due'}
                    </span>
                  </StaggerListItem>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. CHILD ATTENDANCE
  if (activePage === 'pt-attendance') {
    const attendanceMap = new Map<string, 'Present' | 'Absent' | 'Late' | 'Leave'>();
    attendance
      .filter((entry) => !childId || entry.studentId === childId)
      .forEach((entry) => {
        attendanceMap.set(entry.date, entry.status);
      });

    const { leadingBlanks, days } = buildMonthCalendar(
      calendarDate.year,
      calendarDate.monthIndex,
      attendanceMap
    );

    const monthLabel = new Date(calendarDate.year, calendarDate.monthIndex, 1).toLocaleDateString(
      'en-US',
      { month: 'long', year: 'numeric' }
    );
    const todayIso = todayIsoDate();

    const presentDays = days.filter((c) => c.st === 'P').length;
    const absentDays = days.filter((c) => c.st === 'A').length;
    const lateDays = days.filter((c) => c.st === 'L').length;
    const leaveDays = days.filter((c) => c.st === 'V').length;
    const counts = {
      Present: presentDays,
      Absent: absentDays,
      Late: lateDays,
      Leave: leaveDays,
    };

    const shiftMonth = (delta: number) => {
      const next = new Date(calendarDate.year, calendarDate.monthIndex + delta, 1);
      setCalendarDate({ year: next.getFullYear(), monthIndex: next.getMonth() });
    };

    return (
      <div className="space-y-4">
        {childSwitcher}
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-3">
            <h2 className={TYPE.sectionTitle}>Child Attendance</h2>
            <span className="text-base font-semibold text-[#16A34A] tabular-nums">
              <AnimatedCounter value={childAttendancePct} suffix="%" />
            </span>
          </div>

          <div className={`flex items-center justify-between ${SURFACES.subCard} px-3 py-1.5 mb-4`}>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F2A44] min-w-0 truncate">
              <span className="truncate">{child?.name || childId || 'Student'}</span>
              <span className="text-[#64748B]" aria-hidden="true">·</span>
              <span className="text-[#2563EB] shrink-0">{monthLabel}</span>
            </div>
            <div className="flex items-center shrink-0">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => shiftMonth(-1)}
                className="min-w-10 min-h-10 rounded-lg hover:bg-[#EFF3F8] text-[#475569] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => shiftMonth(1)}
                className="min-w-10 min-h-10 rounded-lg hover:bg-[#EFF3F8] text-[#475569] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
              </button>
            </div>
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[#64748B] mb-2">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <div key={i}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {Array.from({ length: leadingBlanks }).map((_, idx) => (
              <div key={`blank-${idx}`} className="py-1.5" />
            ))}
            {days.map((cell) => {
              const isPresent = cell.st === 'P';
              const isAbsent = cell.st === 'A';
              const isLate = cell.st === 'L';
              const isLeave = cell.st === 'V';
              const isToday = cell.isoDate === todayIso;
              return (
                <div
                  key={cell.isoDate}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-lg ${
                    isToday ? 'bg-[#EFF6FF] ring-1 ring-[#2563EB]' : 'bg-[#F6F8FB]'
                  }`}
                >
                  <span className="text-[11px] font-mono font-medium text-[#475569] mb-1 tabular-nums">
                    {cell.d}
                  </span>
                  {isPresent ? (
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center ${ATTENDANCE_STATUS_META.Present.calendarCircleClass}`}>
                      <Check className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    </span>
                  ) : isAbsent ? (
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center ${ATTENDANCE_STATUS_META.Absent.calendarCircleClass}`}>
                      <X className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    </span>
                  ) : isLate ? (
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center ${ATTENDANCE_STATUS_META.Late.calendarCircleClass}`}>
                      <Clock className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    </span>
                  ) : isLeave ? (
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center ${ATTENDANCE_STATUS_META.Leave.calendarCircleClass}`}>
                      <CalendarOff className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    </span>
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#EFF3F8] text-[#64748B] flex items-center justify-center text-xs font-medium">
                      -
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {ATTENDANCE_STATUS_ORDER.map((statusKey) => {
              const meta = ATTENDANCE_STATUS_META[statusKey];
              const StatusIcon = meta.icon;
              return (
                <div
                  key={statusKey}
                  className={`rounded-lg px-3 py-2 flex items-center justify-between text-xs font-medium tabular-nums ${meta.badgeClass}`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <StatusIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>{meta.label}</span>
                  </span>
                  <span>{counts[statusKey]}</span>
                </div>
              );
            })}
          </div>

          <div className={`mt-3 ${SURFACES.subCard} px-3 py-2.5 text-center text-xs font-medium text-[#15803D] tabular-nums`}>
            Present: {presentDays} · Absent: {absentDays} · Late: {lateDays} · Leave: {leaveDays}
          </div>
        </div>
      </div>
    );
  }

  // 3. CHILD HOMEWORK & RESULTS
  if (activePage === 'pt-academics') {
    const pendingList = childHomework.filter((h) => !h.completedByStudentIds.includes(childId));
    const completedList = childHomework.filter((h) => h.completedByStudentIds.includes(childId));
    const displayedHw = hwFilter === 'pending' ? pendingList : completedList;
    const avgScore = childMarks.length
      ? Math.round(childMarks.reduce((s, m) => s + (m.obtained / m.total) * 100, 0) / childMarks.length)
      : 0;

    const handleDownloadReport = () => {
      const lines = [
        `APNASCHOOL PROGRESS REPORT CARD`,
        `========================================`,
        `School: ${school?.name || 'ApnaSchool Campus'} (${school?.city || ''})`,
        `Student: ${child?.name || 'Student'} (${childId})`,
        `Class: ${child?.className || '-'} | Roll No: ${child?.rollNumber || '-'}`,
        `Generated: ${todayIsoDate()}`,
        ``,
        `Attendance Overall: ${childAttendancePct}%`,
        `Exam Average Score: ${avgScore}%`,
        ``,
        `SUBJECT RESULTS:`,
        ...childMarks.map(
          (m) => `- ${m.subject} (${m.examName}): ${m.obtained}/${m.total} (${m.grade}) — ${m.remarks}`
        ),
        childMarks.length === 0 ? 'No exam marks recorded yet.' : '',
      ];
      const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ReportCard-${childId || 'student'}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setPopup({
        open: true,
        title: 'Report Card Downloaded',
        message: `${child?.name || childId}'s Report Card (${avgScore}%) saved to your device.`,
      });
    };

    return (
      <div className="space-y-4">
        {childSwitcher}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFF3F8] rounded-lg">
          <button
            type="button"
            aria-pressed={acadTab === 'homework'}
            onClick={() => setAcadTab('homework')}
            className={`min-h-10 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
              acadTab === 'homework' ? 'bg-white text-[#0F2A44] shadow-xs' : 'text-[#475569] hover:text-[#0F2A44]'
            }`}
          >
            Homework
          </button>
          <button
            type="button"
            aria-pressed={acadTab === 'results'}
            onClick={() => setAcadTab('results')}
            className={`min-h-10 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
              acadTab === 'results' ? 'bg-white text-[#0F2A44] shadow-xs' : 'text-[#475569] hover:text-[#0F2A44]'
            }`}
          >
            Reports &amp; Performance
          </button>
        </div>

        {acadTab === 'homework' ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-pressed={hwFilter === 'pending'}
                onClick={() => setHwFilter('pending')}
                className={
                  hwFilter === 'pending'
                    ? BUTTON_VARIANTS.primaryCompact
                    : BUTTON_VARIANTS.outlineCompact
                }
              >
                Pending ({pendingList.length})
              </button>
              <button
                type="button"
                aria-pressed={hwFilter === 'completed'}
                onClick={() => setHwFilter('completed')}
                className={
                  hwFilter === 'completed'
                    ? BUTTON_VARIANTS.successCompact
                    : BUTTON_VARIANTS.outlineCompact
                }
              >
                Completed ({completedList.length})
              </button>
            </div>

            {displayedHw.length === 0 ? (
              <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
                No {hwFilter} homework items.
              </div>
            ) : (
              displayedHw.map((hw, idx) => (
                <StaggerListItem
                  key={hw.id}
                  index={idx}
                  className={`${SURFACES.card} p-4 flex items-start gap-3`}
                >
                  <BookOpen className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" strokeWidth={ICON_STROKE_WIDTH} />
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A44]">
                      {hw.subject} — {hw.title}
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">{hw.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <span className={`text-xs font-medium tabular-nums ${SEMANTIC_BADGES.warning}`}>
                        Due {hw.dueDate}
                      </span>
                      {hw.attachmentUrl && (
                        <a
                          href={hw.attachmentUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                        >
                          <Paperclip className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                          <span>Attachment</span>
                          <ExternalLink className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                        </a>
                      )}
                    </div>
                  </div>
                </StaggerListItem>
              ))
            )}
          </div>
        ) : (
          <div className={`${SURFACES.card} p-4 space-y-4`}>
            <div>
              <h3 className={TYPE.sectionTitle}>Reports &amp; Performance</h3>
              <div className="mt-2 flex items-center justify-between text-xs font-medium text-[#0F2A44]">
                <span>Overall Score</span>
                <span className="font-mono font-semibold text-[#2563EB] tabular-nums">
                  <AnimatedCounter value={avgScore} suffix="%" />
                </span>
              </div>
              <div className="h-1.5 bg-[#EFF3F8] rounded-full overflow-hidden mt-2">
                <div
                  className="h-full w-full bg-[#2563EB] rounded-full origin-left transition-transform duration-500 ease-out"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(100, avgScore)) / 100})` }}
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="text-xs font-medium text-[#64748B]">Subjects</div>
              {childMarks.length === 0 ? (
                <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
                  No exam marks published yet for {child?.name || childId}.
                </div>
              ) : (
                childMarks.map((m, idx) => (
                  <StaggerListItem
                    key={m.id}
                    index={idx}
                    className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-2`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                      <span className="text-sm font-semibold text-[#0F2A44] truncate">{m.subject}</span>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#0F2A44] tabular-nums shrink-0">
                      {Math.round((m.obtained / m.total) * 100)}% · {m.grade}
                    </span>
                  </StaggerListItem>
                ))
              )}
            </div>

            <PressButton
              type="button"
              disabled={childMarks.length === 0}
              onClick={handleDownloadReport}
              className={`w-full ${BUTTON_VARIANTS.outline}`}
            >
              <Download className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Download Report Card</span>
            </PressButton>
          </div>
        )}
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 4. FEES PAYMENT
  if (activePage === 'pt-fees') {
    const handlePayNow = async (feeId: string, invoiceNo: string, amount: number) => {
      if (busy) return;
      setActionError('');
      setBusy(true);
      try {
        await payFeeChallan(feeId, 'Online');
        setPopup({
          open: true,
          title: 'Fee Paid',
          message: `Challan ${invoiceNo} (PKR ${amount.toLocaleString()}) has been settled.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-3">
        {childSwitcher}
        {errorBanner}
        {childFees.length === 0 ? (
          <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
            No fee challans found{child?.name ? ` for ${child.name}` : ''}.
          </div>
        ) : (
          childFees.map((fee, idx) => {
            const feeMeta = getGeneralStatusMeta(fee.status);
            const FeeIcon = feeMeta.icon;
            const activityFee = Math.min(500, Math.round(fee.amount * 0.1));
            const tuitionFee = Math.max(0, fee.amount - activityFee);
            return (
              <StaggerListItem key={fee.id} index={idx} className={`${SURFACES.card} p-4`}>
                <div className="text-xs font-medium text-[#64748B]">Fees Payment</div>
                <div className="flex items-baseline justify-between gap-2 mt-1">
                  <div className="text-sm font-semibold text-[#0F2A44]">{fee.month}</div>
                  <div className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${feeMeta.badgeClass}`}>
                    <FeeIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>{fee.status}</span>
                  </div>
                </div>

                <div className="text-2xl font-semibold text-[#0F2A44] font-mono tabular-nums mt-1">
                  PKR {fee.amount.toLocaleString()}
                </div>
                <div className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                  Due: {fee.dueDate} · Invoice {fee.invoiceNo}
                </div>

                <div className="mt-3 pt-3 border-t border-[#0F2A44]/[0.08] space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#475569]">
                    <span>Tuition Fee</span>
                    <span className="font-mono tabular-nums">PKR {tuitionFee.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-[#475569]">
                    <span>Lab &amp; Activity Fee</span>
                    <span className="font-mono tabular-nums">PKR {activityFee.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-[#0F2A44] pt-1 border-t border-[#0F2A44]/[0.08]">
                    <span>Total Amount</span>
                    <span className="font-mono tabular-nums">PKR {fee.amount.toLocaleString()}</span>
                  </div>
                </div>

                {fee.status !== 'Paid' ? (
                  <div className="mt-4 space-y-2">
                    <PressButton
                      type="button"
                      disabled={busy}
                      onClick={() => handlePayNow(fee.id, fee.invoiceNo, fee.amount)}
                      className={`w-full ${BUTTON_VARIANTS.primary}`}
                    >
                      <span>{busy ? 'Processing Payment' : 'Pay Now'}</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                    </PressButton>
                    <div className="flex items-center justify-center gap-1.5 text-xs font-normal text-[#64748B]">
                      <Lock className="w-3.5 h-3.5 text-[#16A34A]" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>Card / Bank / Wallet · Secure Payment</span>
                    </div>
                  </div>
                ) : (
                  <div className={`mt-3 ${SURFACES.subCard} py-2 text-center text-xs font-medium text-[#15803D] tabular-nums`}>
                    Paid on {fee.paidAt}
                  </div>
                )}
              </StaggerListItem>
            );
          })
        )}

        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 5. SCHOOL NOTICES & TEACHER CHAT
  if (activePage === 'pt-notices') {
    const activeTeacher =
      claimedTeachers.find((t) => t.uid === selectedTeacherUid) || claimedTeachers[0];
    const threadMessages = activeTeacher
      ? messages.filter(
          (m) =>
            m.fromUid === activeTeacher.uid ||
            m.toUid === activeTeacher.uid ||
            m.participantUids?.includes(activeTeacher.uid)
        )
      : [];

    const handleSend = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!chatText.trim() || !activeTeacher || busy) return;
      setActionError('');
      setBusy(true);
      try {
        await sendMessage(
          activeTeacher.id,
          activeTeacher.name,
          chatText,
          `${child?.name || 'Student'} (${childId})`,
          activeTeacher.uid
        );
        setChatText('');
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {childSwitcher}
        {errorBanner}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#EFF3F8] rounded-lg">
          <button
            type="button"
            aria-pressed={commTab === 'notices'}
            onClick={() => setCommTab('notices')}
            className={`min-h-10 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
              commTab === 'notices' ? 'bg-white text-[#0F2A44] shadow-xs' : 'text-[#475569] hover:text-[#0F2A44]'
            }`}
          >
            School Notices
          </button>
          <button
            type="button"
            aria-pressed={commTab === 'chat'}
            onClick={() => setCommTab('chat')}
            className={`min-h-10 rounded-md text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
              commTab === 'chat' ? 'bg-white text-[#0F2A44] shadow-xs' : 'text-[#475569] hover:text-[#0F2A44]'
            }`}
          >
            Teacher Chat
          </button>
        </div>

        {commTab === 'notices' ? (
          notices.length === 0 ? (
            <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
              No school notices published yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {notices.map((n, idx) => (
                <StaggerListItem key={n.id} index={idx} className={`${SURFACES.card} p-4`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-medium">
                    <span className={SEMANTIC_BADGES.primary}>{n.audience}</span>
                    <span className="text-[#64748B] tabular-nums">{n.date}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#0F2A44] mt-1.5">{n.title}</div>
                  <p className="text-xs text-[#475569] mt-1 leading-relaxed">{n.body}</p>
                </StaggerListItem>
              ))}
            </div>
          )
        ) : (
          <div className={`${SURFACES.card} p-4`}>
            <div className="text-xs font-semibold text-[#0F2A44] mb-3">
              Chat with Class Teacher
            </div>
            {claimedTeachers.length === 0 ? (
              <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
                No teacher has been assigned to {childClass || 'this class'} yet. Once the Principal assigns a class teacher, you can message them here.
              </div>
            ) : (
              <>
                <div className="mb-3">
                  <label htmlFor="pt-teacher-select" className={TYPE.label}>Teacher</label>
                  <select
                    id="pt-teacher-select"
                    value={activeTeacher?.uid || ''}
                    onChange={(e) => setSelectedTeacherUid(e.target.value)}
                    className={CONTROLS.select}
                  >
                    {claimedTeachers.map((t) => (
                      <option key={t.uid} value={t.uid}>
                        {t.name} ({t.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2.5 max-h-64 overflow-y-auto mb-3 pr-1">
                  {threadMessages.length === 0 ? (
                    <p className="text-xs text-[#64748B] text-center py-4">
                      No messages with {activeTeacher?.name} yet.
                    </p>
                  ) : (
                    threadMessages.map((m) => {
                      const mine = m.fromUid === currentUser?.uid || m.fromId === currentUser?.id;
                      return (
                        <div
                          key={m.id}
                          className={`rounded-xl p-3 text-xs ${
                            mine ? 'bg-[#2563EB] text-white ml-6 sm:ml-10' : 'bg-[#EFF3F8] text-[#0F2A44] mr-6 sm:mr-10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-semibold">{m.fromName}</span>
                            <span className={`text-[11px] ${mine ? 'text-blue-100' : 'text-[#64748B]'}`}>
                              {m.timestamp}
                            </span>
                          </div>
                          <div className="leading-relaxed">{m.text}</div>
                        </div>
                      );
                    })
                  )}
                </div>
                <form onSubmit={handleSend} className="flex gap-2">
                  <label htmlFor="pt-chat-input" className="sr-only">Message teacher</label>
                  <input
                    id="pt-chat-input"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Message teacher"
                    className={`${CONTROLS.input} flex-1`}
                  />
                  <PressButton
                    type="submit"
                    disabled={busy}
                    aria-label="Send message"
                    className="min-h-11 min-w-11 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center cursor-pointer"
                  >
                    <Send className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                  </PressButton>
                </form>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // 6. PARENT PROFILE
  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || busy) return;
    setActionError('');
    setBusy(true);
    try {
      await updateUserAvatar(file);
      setPopup({
        open: true,
        title: 'Photo Updated',
        message: 'Your profile photo has been uploaded securely.',
      });
    } catch (err) {
      setActionError(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3.5">
      {childSwitcher}
      {errorBanner}
      <div className={`${SURFACES.card} p-5 text-center`}>
        {currentUser?.avatarUrl ? (
          <img
            src={currentUser.avatarUrl}
            alt={currentUser.name}
            className="w-16 h-16 rounded-full object-cover mx-auto border border-[#0F2A44]/[0.08]"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#0F2A44] text-white flex items-center justify-center text-lg font-semibold mx-auto">
            {currentUser?.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
          </div>
        )}
        <h2 className="text-lg font-semibold text-[#0F2A44] mt-3">{currentUser?.name}</h2>
        <div className="font-mono text-xs font-medium text-[#2563EB] mt-0.5 tabular-nums">{currentUser?.id}</div>

        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          onChange={handleAvatarChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => avatarInputRef.current?.click()}
          className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
          <span>{busy ? 'Uploading' : 'Upload Profile Photo'}</span>
        </button>

        <div className="mt-4 pt-4 border-t border-[#0F2A44]/[0.08] space-y-2.5 text-left text-xs">
          <div className="flex items-center gap-2 text-[#0F2A44]">
            <Users className="w-4 h-4 text-[#2563EB] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
            <span>
              Child: <span className="font-semibold">{child?.name || childId || 'Not linked'}</span>
              {child ? ` — ${child.className || 'Unassigned'} (${child.id})` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[#475569]">
            <School className="w-4 h-4 text-[#0F2A44] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
            <span>School: {school ? `${school.name}, ${school.city}` : 'Loading campus details'}</span>
          </div>
        </div>
      </div>

      <div className={`${SURFACES.card} divide-y divide-[#0F2A44]/[0.08] overflow-hidden`}>
        <button
          type="button"
          onClick={onChangePassword}
          className="w-full min-h-12 px-4 py-3 flex items-center justify-between text-xs font-medium text-[#0F2A44] hover:bg-[#F6F8FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <KeyRound className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Change Account Password</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" strokeWidth={ICON_STROKE_WIDTH} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('pt-notices')}
          className="w-full min-h-12 px-4 py-3 flex items-center justify-between text-xs font-medium text-[#0F2A44] hover:bg-[#F6F8FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-[#D97706]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>School Notifications</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" strokeWidth={ICON_STROKE_WIDTH} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('pt-academics')}
          className="w-full min-h-12 px-4 py-3 flex items-center justify-between text-xs font-medium text-[#0F2A44] hover:bg-[#F6F8FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Linked Children Reports</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" strokeWidth={ICON_STROKE_WIDTH} />
        </button>
        <button
          type="button"
          onClick={() => onNavigate('pt-notices')}
          className="w-full min-h-12 px-4 py-3 flex items-center justify-between text-xs font-medium text-[#0F2A44] hover:bg-[#F6F8FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <HelpCircle className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Help &amp; Contact Principal</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#64748B]" strokeWidth={ICON_STROKE_WIDTH} />
        </button>
      </div>

      {onLogout && (
        <PressButton
          type="button"
          onClick={onLogout}
          className={`w-full ${BUTTON_VARIANTS.dangerOutline}`}
        >
          <LogOut className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
          <span>Logout</span>
        </PressButton>
      )}
      <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
    </div>
  );
};
