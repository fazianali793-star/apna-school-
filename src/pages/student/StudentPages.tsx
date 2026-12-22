import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Check,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Camera,
  AlertCircle,
} from 'lucide-react';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { todayIsoDate } from '../../lib/validation';
import { useSchool } from '../../context/SchoolContext';
import { HomeworkAttachmentButton } from '../../components/HomeworkAttachmentButton';
import { HomeworkSubmissionUpload } from '../../components/HomeworkSubmissionUpload';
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
  getGeneralStatusMeta,
  ICON_STROKE_WIDTH,
  SEMANTIC_BADGES,
  SURFACES,
  TIMETABLE_PALETTE,
  TYPE,
} from '../../theme/designTokens';
import { StudentPage } from '../../types';

interface StudentPagesProps {
  activePage: StudentPage;
  onNavigate: (page: StudentPage) => void;
  onChangePassword: () => void;
  onLogout?: () => void;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

type CalendarCellStatus = 'P' | 'A' | 'L' | 'V' | 'H' | 'NONE';

interface CalendarDayCell {
  d: number;
  isoDate: string;
  st: CalendarCellStatus;
}

function buildMonthCalendar(
  year: number,
  monthIndex: number,
  attendanceMap: Map<string, 'Present' | 'Absent' | 'Late' | 'Leave'>
): { leadingBlanks: number; days: CalendarDayCell[] } {
  const firstDay = new Date(year, monthIndex, 1);
  // Monday=0 .. Sunday=6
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

export const StudentPages: React.FC<StudentPagesProps> = ({
  activePage,
  onNavigate,
  onChangePassword,
  onLogout,
}) => {
  const {
    currentUser,
    attendance,
    homework,
    timetable,
    marks,
    fees,
    notices,
    homeworkSubmissionUrls,
    homeworkSubmissionFeedbacks,
    toggleHomeworkComplete,
    uploadHomeworkSubmission,
    updateUserAvatar,
  } = useSchool();

  const studentId = currentUser?.id || '';
  const myClass = currentUser?.className || '';
  const myHomework = myClass ? homework.filter((h) => h.className === myClass) : homework;
  const myMarks = marks.filter((m) => m.studentId === studentId);
  const myFees = fees.filter((f) => !studentId || f.studentId === studentId);

  // Real attendance % computed from logged records (0% if no attendance logged yet)
  const myAttendancePct = useMemo(() => {
    if (attendance.length === 0) return 0;
    const presentOrLate = attendance.filter(
      (a) => a.status === 'Present' || a.status === 'Late'
    ).length;
    return Math.round((presentOrLate / attendance.length) * 100);
  }, [attendance]);

  const [selectedDay, setSelectedDay] = useState<(typeof DAYS)[number]>('Mon');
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

  // 1. STUDENT HOME DASHBOARD
  if (activePage === 'st-home') {
    const pendingHw = myHomework.filter((h) => !h.completedByStudentIds.includes(studentId)).length;
    return (
      <div className="space-y-4">
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#2563EB]">Student workspace</div>
              <h1 className="mt-1 text-lg font-semibold text-[#0F2A44]">Today at school</h1>
              <p className="mt-1 text-xs text-[#64748B]">
                {pendingHw} homework items pending
              </p>
            </div>
            <span className={`${SEMANTIC_BADGES.success} px-3 py-1.5 rounded-full text-xs`}>
              {myAttendancePct}% attendance
            </span>
          </div>
        </div>
        <StaggerCard index={0} className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#2563EB]">Student Overview</div>
              <h2 className="text-lg font-semibold text-[#0F2A44] mt-0.5 truncate">
                {currentUser?.name}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                {studentId} · {myClass || 'Unassigned'} · Roll {currentUser?.rollNumber || '-'}
              </p>
            </div>
            {currentUser?.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                className="w-10 h-10 rounded-full object-cover border border-[#0F2A44]/[0.08] shrink-0"
              />
            ) : (
              <div
                className="w-10 h-10 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-xs font-semibold shrink-0"
                aria-hidden="true"
              >
                {currentUser?.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
              </div>
            )}
          </div>
        </StaggerCard>

        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-3">
          <StaggerCard index={1} className={`${SURFACES.card} p-4 h-full flex flex-col justify-between`}>
            <div>
              <div className="text-xs text-[#475569] font-medium">My Attendance</div>
              <div className={`${TYPE.metricHero} text-[#16A34A] mt-1`}>
                <AnimatedCounter value={myAttendancePct} suffix="%" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('st-attendance')}
              className="text-xs font-medium text-[#2563EB] hover:underline mt-2 text-left cursor-pointer"
            >
              Open Calendar
            </button>
          </StaggerCard>

          <StaggerCard index={2} className={`${SURFACES.card} p-4 h-full flex flex-col justify-between`}>
            <div>
              <div className="text-xs text-[#475569] font-medium">Pending Tasks</div>
              <div className={`${TYPE.metricHero} text-[#D97706] mt-1`}>
                <AnimatedCounter value={pendingHw} />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('st-homework')}
              className="text-xs font-medium text-[#2563EB] hover:underline mt-2 text-left cursor-pointer"
            >
              Open Homework
            </button>
          </StaggerCard>
        </div>

        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className={TYPE.cardTitle}>Upcoming Homework</h3>
            <button
              type="button"
              onClick={() => onNavigate('st-homework')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              All ({myHomework.length})
            </button>
          </div>
          {myHomework.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No homework assigned yet{myClass ? ` for ${myClass}` : ''}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {myHomework.slice(0, 2).map((hw, idx) => {
                const done = hw.completedByStudentIds.includes(studentId);
                return (
                  <StaggerListItem
                    key={hw.id}
                    index={idx}
                    className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-3`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-[#2563EB]">{hw.subject}</div>
                      <div className="text-sm font-semibold text-[#0F2A44] truncate">{hw.title}</div>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        done ? SEMANTIC_BADGES.success : SEMANTIC_BADGES.warning
                      }`}
                    >
                      {done ? 'Submitted' : 'Pending'}
                    </span>
                  </StaggerListItem>
                );
              })}
            </div>
          )}
        </div>

        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className={TYPE.cardTitle}>Fee Challans</h3>
            <span className="text-xs font-medium text-[#64748B] tabular-nums">
              {myFees.filter((f) => f.status !== 'Paid').length} Due
            </span>
          </div>
          {myFees.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No fee challans issued yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {myFees.slice(0, 3).map((fee, idx) => {
                const feeMeta = getGeneralStatusMeta(fee.status);
                const FeeIcon = feeMeta.icon;
                return (
                  <StaggerListItem
                    key={fee.id}
                    index={idx}
                    className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-3`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F2A44] truncate">{fee.month}</div>
                      <div className="text-xs text-[#64748B] font-mono tabular-nums">
                        PKR {fee.amount.toLocaleString()} · Due {fee.dueDate}
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${feeMeta.badgeClass}`}>
                      <FeeIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>{fee.status}</span>
                    </span>
                  </StaggerListItem>
                );
              })}
            </div>
          )}
        </div>

        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-2">
            <h3 className={TYPE.cardTitle}>School Notices</h3>
            <button
              type="button"
              onClick={() => onNavigate('st-timetable')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              View Timetable
            </button>
          </div>
          {notices.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No school notices published yet.
            </div>
          ) : (
            <div className="space-y-2">
              {notices.slice(0, 3).map((n) => (
                <div key={n.id} className={`${SURFACES.subCard} p-3`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#0F2A44]">{n.title}</div>
                    <span className="text-[11px] font-mono text-[#64748B] shrink-0">{n.date}</span>
                  </div>
                  <p className="text-xs text-[#475569] mt-1">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. MY ATTENDANCE
  if (activePage === 'st-attendance') {
    const attendanceMap = new Map<string, 'Present' | 'Absent' | 'Late' | 'Leave'>();
    attendance.forEach((entry) => {
      attendanceMap.set(entry.date, entry.status);
    });

    const { leadingBlanks, days } = buildMonthCalendar(
      calendarDate.year,
      calendarDate.monthIndex,
      attendanceMap
    );

    const monthTitle = new Date(calendarDate.year, calendarDate.monthIndex, 1).toLocaleDateString(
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

    const getCellClass = (st: CalendarCellStatus) => {
      if (st === 'P') return ATTENDANCE_STATUS_META.Present.calendarCircleClass;
      if (st === 'A') return ATTENDANCE_STATUS_META.Absent.calendarCircleClass;
      if (st === 'L') return ATTENDANCE_STATUS_META.Late.calendarCircleClass;
      if (st === 'V') return ATTENDANCE_STATUS_META.Leave.calendarCircleClass;
      if (st === 'H') return 'bg-[#EFF3F8] text-[#64748B]';
      return 'bg-[#F6F8FB] text-[#64748B]';
    };

    const getStatusLabel = (st: CalendarCellStatus) => {
      if (st === 'P') return 'Present';
      if (st === 'A') return 'Absent';
      if (st === 'L') return 'Late';
      if (st === 'V') return 'Leave';
      if (st === 'H') return 'Weekend';
      return 'Not Marked';
    };

    return (
      <div className="space-y-4">
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div>
                <h2 className={TYPE.sectionTitle}>Attendance</h2>
                <div className="text-xs font-medium text-[#2563EB] mt-0.5">{monthTitle}</div>
              </div>
              <div className="flex items-center">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => shiftMonth(-1)}
                  className="min-w-9 min-h-9 rounded-lg hover:bg-[#EFF3F8] text-[#475569] flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                </button>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => shiftMonth(1)}
                  className="min-w-9 min-h-9 rounded-lg hover:bg-[#EFF3F8] text-[#475569] flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                </button>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#64748B]">Overall</div>
              <div className="text-xl font-semibold text-[#16A34A] tabular-nums">
                <AnimatedCounter value={myAttendancePct} suffix="%" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-[#64748B] mb-2">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <div key={i}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 justify-items-center">
            {Array.from({ length: leadingBlanks }).map((_, idx) => (
              <div key={`blank-${idx}`} className="w-8 h-8 min-[380px]:w-9 min-[380px]:h-9" />
            ))}
            {days.map((cell) => {
              const isToday = cell.isoDate === todayIso;
              return (
                <div
                  key={cell.isoDate}
                  title={`${cell.isoDate}: ${getStatusLabel(cell.st)}${isToday ? ' (Today)' : ''}`}
                  aria-label={`${cell.isoDate}, ${getStatusLabel(cell.st)}${isToday ? ', Today' : ''}`}
                  className={`w-8 h-8 min-[380px]:w-9 min-[380px]:h-9 rounded-full flex items-center justify-center text-xs font-medium font-mono tabular-nums ${getCellClass(
                    cell.st
                  )} ${isToday ? 'ring-2 ring-[#2563EB] ring-offset-2' : ''}`}
                >
                  {cell.d}
                </div>
              );
            })}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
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

          <div className="mt-4 pt-3 border-t border-[#0F2A44]/[0.08] flex items-center justify-between text-xs text-[#64748B] font-normal tabular-nums">
            <span>Highlighted ring marks today ({todayIso})</span>
            <span>{presentDays + lateDays} / {presentDays + absentDays + lateDays + leaveDays} logged</span>
          </div>
        </div>
      </div>
    );
  }

  // 3. MY HOMEWORK
  if (activePage === 'st-homework') {
    const handleToggleHw = async (hwId: string) => {
      if (busy) return;
      setActionError('');
      setBusy(true);
      try {
        await toggleHomeworkComplete(hwId, studentId);
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-3">
        {errorBanner}
        {myHomework.length === 0 ? (
          <div className={`${SURFACES.card} p-6 text-center text-sm text-slate-600`}>
            No homework assigned{myClass ? ` for ${myClass}` : ''}.
          </div>
        ) : (
          myHomework.map((hw, idx) => {
            const done = hw.completedByStudentIds.includes(studentId);
            return (
              <StaggerListItem
                key={hw.id}
                index={idx}
                className={`${SURFACES.card} p-4`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-medium">
                  <span className="text-[#2563EB]">{hw.subject}</span>
                  <span className="text-[#64748B] tabular-nums">Due {hw.dueDate}</span>
                </div>
                <h3 className="text-sm font-semibold text-[#0F2A44] mt-1">{hw.title}</h3>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed">{hw.description}</p>
                {hw.attachmentUrl && (
                  <HomeworkAttachmentButton
                    homeworkId={hw.id}
                    attachmentUrl={hw.attachmentUrl}
                    label="Download Attachment"
                    className="mt-2"
                  />
                )}
                <HomeworkSubmissionUpload
                  homeworkId={hw.id}
                  submissionUrl={homeworkSubmissionUrls[hw.id]}
                  feedback={homeworkSubmissionFeedbacks[hw.id]}
                  onUpload={(file) => uploadHomeworkSubmission(hw.id, file)}
                />
                <div className="mt-3 pt-3 border-t border-[#0F2A44]/[0.08] flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#64748B]">By {hw.assignedBy}</span>
                  <PressButton
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleHw(hw.id)}
                    className={
                      done
                        ? BUTTON_VARIANTS.successCompact
                        : BUTTON_VARIANTS.outlineCompact
                    }
                  >
                    <Check className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>{done ? 'Submitted' : 'Mark Done'}</span>
                  </PressButton>
                </div>
              </StaggerListItem>
            );
          })
        )}
      </div>
    );
  }

  // 4. TIMETABLE
  if (activePage === 'st-timetable') {
    const slots = timetable.filter(
      (t) => (!myClass || t.className === myClass) && t.day === selectedDay
    );
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {DAYS.map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={selectedDay === d}
              onClick={() => setSelectedDay(d)}
              className={`min-h-11 px-4 rounded-lg text-xs font-medium shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                selectedDay === d
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white border border-[#0F2A44]/[0.08] text-[#475569] hover:bg-[#F6F8FB]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {slots.length === 0 ? (
            <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
              No scheduled periods listed for {selectedDay}.
            </div>
          ) : (
            slots.map((s, idx) => (
              <StaggerListItem key={s.id} index={idx} className={`${SURFACES.card} p-3.5 flex items-center justify-between gap-3`}>
                <div className="font-mono text-xs font-medium text-[#475569] tabular-nums shrink-0">
                  {s.time.split(' ')[0]}
                </div>
                <div className={`flex-1 rounded-lg px-3.5 py-2.5 ${TIMETABLE_PALETTE[idx % TIMETABLE_PALETTE.length]}`}>
                  <div className="text-sm font-semibold">{s.subject}</div>
                  <div className="text-xs opacity-90">{s.teacherName} · {s.room}</div>
                </div>
              </StaggerListItem>
            ))
          )}
        </div>
      </div>
    );
  }

  // 5. RESULTS & REPORT CARD
  if (activePage === 'st-results') {
    const avgScore = myMarks.length
      ? Math.round(myMarks.reduce((acc, m) => acc + (m.obtained / m.total) * 100, 0) / myMarks.length)
      : 0;
    const gradeLabel = myMarks.length === 0
      ? '-'
      : avgScore >= 90
        ? 'A+'
        : avgScore >= 80
          ? 'A'
          : avgScore >= 70
            ? 'B+'
            : avgScore >= 60
              ? 'B'
              : avgScore >= 50
                ? 'C'
                : 'F';

    return (
      <div className="space-y-4">
        <StaggerCard index={0} className={`${SURFACES.card} p-5`}>
          <div className="text-xs font-medium text-[#475569] tabular-nums">
            Overall Average · Grade {gradeLabel}
          </div>
          <div className={`${TYPE.metricHero} text-[#2563EB] mt-1`}>
            <AnimatedCounter value={avgScore} suffix="%" />
          </div>
        </StaggerCard>

        {myMarks.length === 0 ? (
          <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
            Exam results have not been published yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {myMarks.map((m, idx) => {
              const pct = Math.max(0, Math.min(100, Math.round((m.obtained / m.total) * 100)));
              return (
                <StaggerListItem key={m.id} index={idx} className={`${SURFACES.card} p-4 space-y-2.5`}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F2A44] truncate">{m.subject}</div>
                      <div className="text-xs text-[#64748B] mt-0.5">{m.remarks}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono font-semibold text-sm text-[#0F2A44] tabular-nums">
                        {m.obtained}/{m.total}
                      </div>
                      <div className="text-xs font-medium text-[#16A34A]">Grade {m.grade}</div>
                    </div>
                  </div>
                  <div className="h-1.5 bg-[#EFF3F8] rounded-full overflow-hidden">
                    <div
                      className="h-full w-full bg-[#2563EB] rounded-full origin-left transition-transform duration-500 ease-out"
                      style={{ transform: `scaleX(${pct / 100})` }}
                    />
                  </div>
                </StaggerListItem>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // 6. STUDENT PROFILE & SECURITY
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
      {errorBanner}
      <div className={`${SURFACES.card} p-5 text-center`}>
        {currentUser?.avatarUrl ? (
          <img
            src={currentUser.avatarUrl}
            alt={currentUser.name}
            className="w-16 h-16 rounded-full object-cover mx-auto border border-[#0F2A44]/[0.08]"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-[#2563EB] text-white flex items-center justify-center text-lg font-semibold mx-auto">
            {currentUser?.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
          </div>
        )}
        <h2 className="text-lg font-semibold text-[#0F2A44] mt-3">{currentUser?.name}</h2>
        <div className="font-mono text-xs font-medium text-[#2563EB] mt-0.5 tabular-nums">{studentId}</div>
        <p className="text-xs text-[#64748B] mt-1">
          {myClass || 'Unassigned'} · Roll No: {currentUser?.rollNumber || '-'}
        </p>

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
          className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
          <span>{busy ? 'Uploading' : 'Upload Profile Photo'}</span>
        </button>

        <div className="mt-5 pt-4 border-t border-[#0F2A44]/[0.08] flex items-center justify-between text-xs">
          <span className="text-[#64748B]">Enrollment</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
            <CheckCircle2 className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Active Student</span>
          </span>
        </div>
      </div>

      <PressButton
        type="button"
        onClick={onChangePassword}
        className={`w-full ${BUTTON_VARIANTS.outline}`}
      >
        <KeyRound className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
        <span>Change Account Password</span>
      </PressButton>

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
