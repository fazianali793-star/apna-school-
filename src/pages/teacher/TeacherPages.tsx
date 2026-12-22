import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  BookOpen,
  Award,
  MessageSquare,
  Send,
  KeyRound,
  LogOut,
  Plus,
  AlertCircle,
  Camera,
} from 'lucide-react';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { todayIsoDate } from '../../lib/validation';
import { useSchool } from '../../context/SchoolContext';
import { HomeworkAttachmentButton } from '../../components/HomeworkAttachmentButton';
import { HomeworkSubmissionsPanel } from '../../components/HomeworkSubmissionsPanel';
import { TeacherQuestionPapers } from '../shared/QuestionPaperPages';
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
  AttendanceStatusType,
  BUTTON_VARIANTS,
  CONTROLS,
  ICON_STROKE_WIDTH,
  SEMANTIC_BADGES,
  SURFACES,
  TIMETABLE_PALETTE,
  TYPE,
} from '../../theme/designTokens';
import { TeacherPage, UserRole } from '../../types';

interface TeacherPagesProps {
  activePage: TeacherPage;
  onNavigate: (page: TeacherPage) => void;
  onChangePassword: () => void;
  onLogout?: () => void;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

interface ParentThreadOption {
  toUid: string;
  toId: string;
  toName: string;
  studentContext: string;
}

export const TeacherPages: React.FC<TeacherPagesProps> = ({
  activePage,
  onNavigate,
  onChangePassword,
  onLogout,
}) => {
  const {
    currentUser,
    users,
    classes,
    timetable,
    attendance,
    teacherAttendance,
    salaries,
    homework,
    exams,
    marks,
    notices,
    messages,
    markClassAttendance,
    addHomework,
    upsertExamMark,
    sendMessage,
    updateUserAvatar,
  } = useSchool();

  const students = users.filter((u) => u.role === UserRole.STUDENT);
  const myClasses = useMemo(() => {
    const assigned = currentUser?.assignedClasses?.filter(Boolean) || [];
    if (assigned.length > 0) return assigned;
    return classes.map((c) => c.name);
  }, [currentUser?.assignedClasses, classes]);

  const [selectedClass, setSelectedClass] = useState('');

  // Attendance state
  const classStudents = students.filter((s) => !selectedClass || s.className === selectedClass);
  const [attMap, setAttMap] = useState<Record<string, AttendanceStatusType>>({});

  // Homework state
  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState(currentUser?.subject || 'Mathematics');
  const [hwDesc, setHwDesc] = useState('');
  const [hwDue, setHwDue] = useState(todayIsoDate);
  const [hwFile, setHwFile] = useState<File | null>(null);
  const hwFileInputRef = useRef<HTMLInputElement | null>(null);

  // Marks state
  const [markStudentId, setMarkStudentId] = useState('');
  const [selectedExamId, setSelectedExamId] = useState('CUSTOM');
  const [customExamName, setCustomExamName] = useState('Mid-Term 2026');
  const [markSubject, setMarkSubject] = useState(currentUser?.subject || 'Mathematics');
  const [markObtained, setMarkObtained] = useState(90);
  const [markRemarks, setMarkRemarks] = useState('Consistent performance');

  // Timetable day
  const [selectedDay, setSelectedDay] = useState<(typeof DAYS)[number]>('Mon');

  // Chat state
  const parentThreads = useMemo<ParentThreadOption[]>(() => {
    const map = new Map<string, ParentThreadOption>();
    students.forEach((stu) => {
      (stu.parentUids || []).forEach((pUid) => {
        if (pUid && !map.has(pUid)) {
          map.set(pUid, {
            toUid: pUid,
            toId: stu.id,
            toName: `${stu.name}'s Parent`,
            studentContext: `${stu.name} (${stu.id})`,
          });
        }
      });
    });
    messages.forEach((m) => {
      if (m.fromUid && m.fromUid !== currentUser?.uid && !map.has(m.fromUid)) {
        map.set(m.fromUid, {
          toUid: m.fromUid,
          toId: m.fromId,
          toName: m.fromName,
          studentContext: m.studentContext || '',
        });
      }
    });
    return Array.from(map.values());
  }, [students, messages, currentUser?.uid]);

  const [selectedParentUid, setSelectedParentUid] = useState('');
  const [replyText, setReplyText] = useState('');

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [popup, setPopup] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });

  useEffect(() => {
    if (myClasses.length > 0 && (!selectedClass || !myClasses.includes(selectedClass))) {
      setSelectedClass(myClasses[0]);
    }
  }, [myClasses, selectedClass]);

  useEffect(() => {
    if (students.length > 0 && (!markStudentId || !students.some((s) => s.id === markStudentId))) {
      setMarkStudentId(students[0].id);
    }
  }, [students, markStudentId]);

  useEffect(() => {
    if (parentThreads.length > 0 && (!selectedParentUid || !parentThreads.some((p) => p.toUid === selectedParentUid))) {
      setSelectedParentUid(parentThreads[0].toUid);
    }
  }, [parentThreads, selectedParentUid]);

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

  // 1. TEACHER HOME DASHBOARD
  if (activePage === 'tc-question-papers') {
    return <TeacherQuestionPapers />;
  }

  if (activePage === 'tc-home') {
    const today = todayIsoDate();
    const todayLogs = attendance.filter((a) => a.date === today);
    const todayAttendancePct = (() => {
      if (todayLogs.length > 0) {
        const presentOrLate = todayLogs.filter(
          (a) => a.status === 'Present' || a.status === 'Late'
        ).length;
        return Math.round((presentOrLate / todayLogs.length) * 100);
      }
      const myMatchedClasses = classes.filter(
        (c) => myClasses.includes(c.name) && c.attendanceToday > 0
      );
      if (myMatchedClasses.length > 0) {
        return Math.round(
          myMatchedClasses.reduce((sum, c) => sum + c.attendanceToday, 0) / myMatchedClasses.length
        );
      }
      return 0;
    })();

    const todayWeekday = (['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const)[
      new Date().getDay()
    ];
    const targetDay = todayWeekday === 'Sun' ? 'Mon' : todayWeekday;
    const todaySlots = timetable.filter(
      (t) => t.day === targetDay && (!t.teacherId || t.teacherId === currentUser?.id)
    );

    return (
      <div className="space-y-4">
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#2563EB]">Teacher workspace</div>
              <h1 className="mt-1 text-lg font-semibold text-[#0F2A44]">Today’s teaching plan</h1>
              <p className="mt-1 text-xs text-[#64748B]">
                {todaySlots.length} scheduled periods · {myClasses.length} assigned classes
              </p>
            </div>
            <span className={`${SEMANTIC_BADGES.success} px-3 py-1.5 rounded-full text-xs`}>
              {todayAttendancePct}% attendance
            </span>
          </div>
        </div>
        <StaggerCard index={0} className={`${SURFACES.card} p-4`}>
          <div className="text-xs font-medium text-[#2563EB]">Classroom Overview</div>
          <h2 className="text-lg font-semibold text-[#0F2A44] mt-0.5">{currentUser?.name}</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            {currentUser?.id} · {currentUser?.subject || 'Faculty'}
          </p>
        </StaggerCard>

        {/* Hero Metric: Attendance Today */}
        <StaggerCard index={1} className={`${SURFACES.card} p-4`}>
          <div className="text-xs text-[#475569] font-medium">Attendance Today</div>
          <div className={`${TYPE.metricHero} text-[#16A34A] mt-1`}>
            <AnimatedCounter value={todayAttendancePct} suffix="%" />
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tc-attendance')}
            className="text-xs font-medium text-[#2563EB] hover:underline mt-2 cursor-pointer"
          >
            {todayAttendancePct > 0 ? 'Update Class Attendance' : 'Mark Class Attendance'}
          </button>
        </StaggerCard>

        {/* Secondary Metrics Grid */}
        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-3">
          <StaggerCard index={2} className={`${SURFACES.card} p-4 h-full flex flex-col justify-between`}>
            <div className="text-xs text-[#475569] font-medium">Total Students</div>
            <div className={`${TYPE.metricCompact} text-[#0F2A44] mt-2`}>
              <AnimatedCounter value={students.length} />
            </div>
          </StaggerCard>

          <StaggerCard index={3} className={`${SURFACES.card} p-4 h-full flex flex-col justify-between`}>
            <div className="text-xs text-[#475569] font-medium">Homework Active</div>
            <div className={`${TYPE.metricCompact} text-[#0F2A44] mt-2`}>
              <AnimatedCounter value={homework.length} />
            </div>
          </StaggerCard>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-2 gap-2.5">
          <PressButton
            type="button"
            onClick={() => onNavigate('tc-attendance')}
            className="min-h-12 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white p-3.5 text-left flex items-center gap-2.5 cursor-pointer"
          >
            <ClipboardCheck className="w-4 h-4 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
            <span className="text-xs font-medium">Attendance</span>
          </PressButton>
          <PressButton
            type="button"
            onClick={() => onNavigate('tc-homework')}
            className="min-h-12 rounded-lg bg-[#0F2A44] hover:bg-[#163A5C] text-white p-3.5 text-left flex items-center gap-2.5 cursor-pointer"
          >
            <BookOpen className="w-4 h-4 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
            <span className="text-xs font-medium">Homework</span>
          </PressButton>
          <PressButton
            type="button"
            onClick={() => onNavigate('tc-marks')}
            className="min-h-12 rounded-lg bg-white border border-[#0F2A44]/[0.08] hover:bg-[#F6F8FB] text-[#0F2A44] p-3.5 text-left flex items-center gap-2.5 cursor-pointer"
          >
            <Award className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
            <span className="text-xs font-medium">Enter Marks</span>
          </PressButton>
          <PressButton
            type="button"
            onClick={() => onNavigate('tc-messages')}
            className="min-h-12 rounded-lg bg-white border border-[#0F2A44]/[0.08] hover:bg-[#F6F8FB] text-[#0F2A44] p-3.5 text-left flex items-center gap-2.5 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4 text-[#16A34A] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
            <span className="text-xs font-medium">Messages</span>
          </PressButton>
        </div>

        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className={TYPE.cardTitle}>Today&apos;s Classes</h3>
            <button
              type="button"
              onClick={() => onNavigate('tc-timetable')}
              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
            >
              Full Timetable
            </button>
          </div>
          {todaySlots.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No periods scheduled for {targetDay} yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {todaySlots.map((slot, idx) => (
                <StaggerListItem
                  key={slot.id}
                  index={idx}
                  className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-2`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A44] truncate">{slot.subject}</div>
                    <div className="text-xs text-[#64748B]">{slot.className} · {slot.room}</div>
                  </div>
                  <span className="font-mono text-xs font-medium text-[#2563EB] tabular-nums shrink-0">{slot.time}</span>
                </StaggerListItem>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 2. MARK ATTENDANCE
  if (activePage === 'tc-attendance') {
    const getStatus = (id: string): AttendanceStatusType => attMap[id] || 'Present';
    const presentCount = classStudents.filter((s) => getStatus(s.id) === 'Present').length;
    const lateCount = classStudents.filter((s) => getStatus(s.id) === 'Late').length;
    const absentCount = classStudents.filter((s) => getStatus(s.id) === 'Absent').length;
    const leaveCount = classStudents.filter((s) => getStatus(s.id) === 'Leave').length;
    const classLabel = selectedClass || 'All Assigned';

    const handleSubmitAttendance = async () => {
      if (classStudents.length === 0 || busy) return;
      setActionError('');
      setBusy(true);
      try {
        const records = classStudents.map((s) => ({
          studentId: s.id,
          studentName: s.name,
          status: getStatus(s.id),
        }));
        await markClassAttendance(selectedClass || classStudents[0]?.className || 'Class', todayIsoDate(), records);
        setPopup({
          open: true,
          title: 'Attendance Saved',
          message: `${classLabel} attendance submitted (${presentCount + lateCount}/${classStudents.length} Present).`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    const statusCounts: Record<AttendanceStatusType, number> = {
      Present: presentCount,
      Absent: absentCount,
      Late: lateCount,
      Leave: leaveCount,
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        <div className={`${SURFACES.card} p-4`}>
          <div className="flex items-center justify-between text-xs text-[#475569] font-medium">
            <span className="tabular-nums">Attendance · {todayIsoDate()}</span>
            <span className="font-semibold text-[#0F2A44]">{classLabel}</span>
          </div>
          <div className="mt-3 grid grid-cols-2 min-[380px]:grid-cols-4 gap-2 text-xs font-medium tabular-nums">
            {ATTENDANCE_STATUS_ORDER.map((statusKey) => {
              const meta = ATTENDANCE_STATUS_META[statusKey];
              const StatusIcon = meta.icon;
              return (
                <div
                  key={statusKey}
                  className={`rounded-lg px-2.5 py-1.5 flex items-center justify-center gap-1.5 ${meta.badgeClass}`}
                >
                  <StatusIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>{statusKey}: {statusCounts[statusKey]}</span>
                </div>
              );
            })}
          </div>
        </div>

        {classes.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {classes.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={selectedClass === c.name}
                onClick={() => setSelectedClass(c.name)}
                className={`min-h-11 px-4 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                  selectedClass === c.name
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white border border-[#0F2A44]/[0.08] text-[#475569] hover:bg-[#F6F8FB]'
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3">
          {classStudents.length === 0 ? (
            <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
              {students.length === 0
                ? 'No students assigned to your classes yet.'
                : `No students currently enrolled in ${classLabel}.`}
            </div>
          ) : (
            classStudents.map((student, idx) => {
              const st = getStatus(student.id);
              const activeMeta = ATTENDANCE_STATUS_META[st];
              const ActiveIcon = activeMeta.icon;
              return (
                <StaggerListItem
                  key={student.id}
                  index={idx}
                  className={`${SURFACES.card} p-4`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F2A44] truncate">{student.name}</div>
                      <div className="text-xs font-mono text-[#64748B] tabular-nums">
                        {student.id} · Roll {student.rollNumber || '-'}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${activeMeta.textClass}`}
                    >
                      <ActiveIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>{st}</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 min-[400px]:grid-cols-4 gap-2">
                    {(['Present', 'Late', 'Absent', 'Leave'] as const).map((statusOption) => {
                      const active = st === statusOption;
                      const meta = ATTENDANCE_STATUS_META[statusOption];
                      const BtnIcon = meta.icon;
                      return (
                        <button
                          key={statusOption}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setAttMap({ ...attMap, [student.id]: statusOption })}
                          className={`min-h-11 rounded-lg border text-xs font-medium transition-colors flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                            active ? meta.activeButtonClass : meta.idleButtonClass
                          }`}
                        >
                          <BtnIcon className="w-3.5 h-3.5 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                          <span>{statusOption}</span>
                        </button>
                      );
                    })}
                  </div>
                </StaggerListItem>
              );
            })
          )}
        </div>

        <PressButton
          type="button"
          disabled={classStudents.length === 0 || busy}
          onClick={handleSubmitAttendance}
          className={`w-full min-h-12 ${BUTTON_VARIANTS.primary}`}
        >
          {busy ? 'Saving Attendance' : `Submit Attendance (${classStudents.length} Students)`}
        </PressButton>

        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 3. HOMEWORK & ASSIGNMENTS
  if (activePage === 'tc-homework') {
    const classChoices = classes.length > 0 ? classes.map((c) => c.name) : myClasses;
    const effectiveHwClass = selectedClass || classChoices[0] || '';

    const handleAddHw = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!hwTitle.trim() || !effectiveHwClass || busy) return;
      setActionError('');
      setBusy(true);
      try {
        await addHomework(
          {
            className: effectiveHwClass,
            subject: hwSubject,
            title: hwTitle,
            description: hwDesc || 'Complete neatly in homework notebook.',
            dueDate: hwDue || todayIsoDate(),
            assignedBy: currentUser?.name || 'Teacher',
          },
          hwFile
        );
        setHwTitle('');
        setHwDesc('');
        setHwFile(null);
        if (hwFileInputRef.current) hwFileInputRef.current.value = '';
        setPopup({
          open: true,
          title: 'Homework Assigned',
          message: `${effectiveHwClass} students and parents can now view this task.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        <div className={`${SURFACES.card} p-4`}>
          <h3 className={`${TYPE.sectionTitle} mb-3`}>Assign Homework</h3>
          <form onSubmit={handleAddHw} className="space-y-3">
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor="tc-hw-class" className={TYPE.label}>Class</label>
                <select
                  id="tc-hw-class"
                  disabled={classChoices.length === 0}
                  value={effectiveHwClass}
                  onChange={(e) => setSelectedClass(e.target.value)}
                  className={CONTROLS.select}
                >
                  {classChoices.length === 0 ? (
                    <option value="">No class configured yet</option>
                  ) : (
                    classChoices.map((clsName) => (
                      <option key={clsName} value={clsName}>{clsName}</option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="tc-hw-subject" className={TYPE.label}>Subject</label>
                <input
                  id="tc-hw-subject"
                  required
                  value={hwSubject}
                  onChange={(e) => setHwSubject(e.target.value)}
                  placeholder="Subject"
                  className={CONTROLS.input}
                />
              </div>
            </div>
            <div>
              <label htmlFor="tc-hw-title" className={TYPE.label}>Homework Title</label>
              <input
                id="tc-hw-title"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="Homework Title"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="tc-hw-desc" className={TYPE.label}>Instructions</label>
              <textarea
                id="tc-hw-desc"
                rows={2}
                value={hwDesc}
                onChange={(e) => setHwDesc(e.target.value)}
                placeholder="Homework instructions"
                className={CONTROLS.textarea}
              />
            </div>

            <div>
              <label htmlFor="tc-hw-file" className={TYPE.label}>Attach Worksheet / File (Optional, max 5 MB)</label>
              <div className="flex items-center gap-2">
                <input
                  ref={hwFileInputRef}
                  id="tc-hw-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                  onChange={(e) => setHwFile(e.target.files?.[0] || null)}
                  className="text-xs text-[#475569] file:mr-2.5 file:py-2 file:px-3 file:rounded-lg file:border file:border-[#0F2A44]/[0.08] file:text-xs file:font-medium file:bg-[#F6F8FB] file:text-[#0F2A44] hover:file:bg-[#EFF3F8] w-full cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-col min-[380px]:flex-row min-[380px]:items-end gap-3">
              <div className="min-[380px]:w-40">
                <label htmlFor="tc-hw-due" className={TYPE.label}>Due Date</label>
                <input
                  id="tc-hw-due"
                  type="date"
                  required
                  value={hwDue}
                  onChange={(e) => setHwDue(e.target.value)}
                  className={CONTROLS.input}
                />
              </div>
              <PressButton
                type="submit"
                disabled={busy || !effectiveHwClass}
                className={`flex-1 ${BUTTON_VARIANTS.primary}`}
              >
                <Plus className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                <span>{busy ? 'Assigning' : 'Assign Homework'}</span>
              </PressButton>
            </div>
          </form>
        </div>

        <div className="space-y-2.5">
          {homework.length === 0 ? (
            <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
              No homework assignments posted yet.
            </div>
          ) : (
            homework.map((hw, idx) => (
              <StaggerListItem key={hw.id} index={idx} className={`${SURFACES.card} p-4`}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#0F2A44] font-semibold">{hw.subject} · {hw.className}</span>
                  <span className={`text-xs font-medium tabular-nums shrink-0 ${SEMANTIC_BADGES.warning}`}>
                    Due {hw.dueDate}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[#0F2A44] mt-1">{hw.title}</div>
                <p className="text-xs text-[#475569] mt-1">{hw.description}</p>
                {hw.attachmentUrl && (
                  <HomeworkAttachmentButton
                    homeworkId={hw.id}
                    attachmentUrl={hw.attachmentUrl}
                    label="Download Attachment"
                    className="mt-2"
                  />
                )}
                <HomeworkSubmissionsPanel
                  homeworkId={hw.id}
                  schoolId={hw.schoolId || currentUser?.schoolId || ''}
                  students={students}
                />
              </StaggerListItem>
            ))
          )}
        </div>

        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 4. MARKS & GRADING
  if (activePage === 'tc-marks') {
    const selectedExam = exams.find((ex) => ex.id === selectedExamId);
    const totalMarksForEntry = selectedExam?.totalMarks || 100;
    const examNameForEntry = selectedExam?.name || customExamName.trim() || 'Mid-Term 2026';

    const calcGrade = (score: number, total: number) => {
      const pct = total > 0 ? (score / total) * 100 : 0;
      if (pct >= 90) return 'A+';
      if (pct >= 80) return 'A';
      if (pct >= 70) return 'B+';
      if (pct >= 60) return 'B';
      if (pct >= 50) return 'C';
      return 'F';
    };

    const avgMarks = marks.length
      ? Math.round(marks.reduce((acc, m) => acc + (m.obtained / m.total) * 100, 0) / marks.length)
      : 0;

    const handleSaveMark = async (e: React.FormEvent) => {
      e.preventDefault();
      const stu = students.find((s) => s.id === markStudentId);
      if (!stu || busy) return;
      setActionError('');
      setBusy(true);
      const obtainedNum = Math.max(0, Math.min(totalMarksForEntry, Number(markObtained)));
      const grade = calcGrade(obtainedNum, totalMarksForEntry);
      try {
        await upsertExamMark({
          examId: selectedExam?.id,
          studentId: stu.id,
          studentName: stu.name,
          className: stu.className || selectedClass || 'General',
          subject: markSubject,
          examName: examNameForEntry,
          obtained: obtainedNum,
          total: totalMarksForEntry,
          grade,
          remarks: markRemarks,
        });
        setPopup({
          open: true,
          title: 'Marks Updated',
          message: `${stu.name} scored ${obtainedNum}/${totalMarksForEntry} (${grade}) in ${markSubject} (${examNameForEntry}).`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        <div className={`${SURFACES.card} p-4`}>
          <div className="text-xs text-[#475569] font-medium">Class Average</div>
          <div className={`${TYPE.metricHero} text-[#0F2A44] mt-1`}>
            <AnimatedCounter value={avgMarks} suffix="%" />
          </div>
        </div>

        <div className={`${SURFACES.card} p-4`}>
          <h3 className={`${TYPE.sectionTitle} mb-3`}>Record Exam Marks</h3>
          <form onSubmit={handleSaveMark} className="space-y-3">
            <div>
              <label htmlFor="tc-mark-exam" className={TYPE.label}>Exam</label>
              <select
                id="tc-mark-exam"
                value={selectedExamId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedExamId(nextId);
                  const found = exams.find((ex) => ex.id === nextId);
                  if (found) {
                    setMarkSubject(found.subject);
                  }
                }}
                className={CONTROLS.select}
              >
                <option value="CUSTOM">Custom Assessment / Mid-Term</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.name} · {ex.subject} ({ex.className}, Max {ex.totalMarks})
                  </option>
                ))}
              </select>
            </div>
            {selectedExamId === 'CUSTOM' && (
              <div>
                <label htmlFor="tc-mark-custom-exam" className={TYPE.label}>Assessment Name</label>
                <input
                  id="tc-mark-custom-exam"
                  value={customExamName}
                  onChange={(e) => setCustomExamName(e.target.value)}
                  placeholder="Mid-Term 2026"
                  className={CONTROLS.input}
                />
              </div>
            )}
            <div>
              <label htmlFor="tc-mark-student" className={TYPE.label}>Student</label>
              <select
                id="tc-mark-student"
                disabled={students.length === 0}
                value={markStudentId}
                onChange={(e) => setMarkStudentId(e.target.value)}
                className={CONTROLS.select}
              >
                {students.length === 0 ? (
                  <option value="">No students assigned yet</option>
                ) : (
                  students.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                  ))
                )}
              </select>
            </div>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div>
                <label htmlFor="tc-mark-subject" className={TYPE.label}>Subject</label>
                <input
                  id="tc-mark-subject"
                  required
                  value={markSubject}
                  onChange={(e) => setMarkSubject(e.target.value)}
                  placeholder="Subject"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label htmlFor="tc-mark-score" className={TYPE.label}>Score (out of {totalMarksForEntry})</label>
                <input
                  id="tc-mark-score"
                  type="number"
                  min={0}
                  max={totalMarksForEntry}
                  required
                  value={markObtained}
                  onChange={(e) => setMarkObtained(Number(e.target.value))}
                  placeholder={`Score / ${totalMarksForEntry}`}
                  className={`${CONTROLS.input} font-mono`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="tc-mark-remarks" className={TYPE.label}>Teacher Remarks</label>
              <input
                id="tc-mark-remarks"
                value={markRemarks}
                onChange={(e) => setMarkRemarks(e.target.value)}
                placeholder="Teacher remarks"
                className={CONTROLS.input}
              />
            </div>
            <PressButton
              type="submit"
              disabled={busy || students.length === 0}
              className={`w-full ${BUTTON_VARIANTS.primary}`}
            >
              {busy ? 'Saving' : 'Save Marks'}
            </PressButton>
          </form>
        </div>

        <div className="space-y-2.5">
          {marks.length === 0 ? (
            <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
              No exam marks recorded yet.
            </div>
          ) : (
            marks.map((m, idx) => (
              <StaggerListItem key={m.id} index={idx} className={`${SURFACES.card} p-4 flex items-center justify-between gap-3`}>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#0F2A44] truncate">{m.studentName}</div>
                  <div className="text-xs text-[#64748B] mt-0.5">{m.subject} · {m.remarks}</div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-semibold text-sm text-[#2563EB] tabular-nums">
                    {m.obtained}/{m.total}
                  </div>
                  <div className="text-xs font-medium text-[#16A34A]">Grade {m.grade}</div>
                </div>
              </StaggerListItem>
            ))
          )}
        </div>

        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 5. TIMETABLE
  if (activePage === 'tc-timetable') {
    const daySlots = timetable.filter(
      (t) => t.day === selectedDay && (!t.teacherId || t.teacherId === currentUser?.id)
    );
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {DAYS.map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={selectedDay === day}
              onClick={() => setSelectedDay(day)}
              className={`min-h-11 px-4 rounded-lg text-xs font-medium shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                selectedDay === day
                  ? 'bg-[#0F2A44] text-white'
                  : 'bg-white border border-[#0F2A44]/[0.08] text-[#475569] hover:bg-[#F6F8FB]'
              }`}
            >
              {day}
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {daySlots.length === 0 ? (
            <div className={`${SURFACES.card} p-6 text-center text-sm text-[#64748B]`}>
              No periods scheduled for {selectedDay}.
            </div>
          ) : (
            daySlots.map((slot, idx) => (
              <StaggerListItem key={slot.id} index={idx} className={`${SURFACES.card} p-3.5 flex items-center justify-between gap-3`}>
                <div className="font-mono text-xs font-medium text-[#475569] tabular-nums shrink-0">
                  {slot.time.split(' ')[0]}
                </div>
                <div className={`flex-1 rounded-lg px-3.5 py-2.5 ${TIMETABLE_PALETTE[idx % TIMETABLE_PALETTE.length]}`}>
                  <div className="text-sm font-semibold">{slot.subject}</div>
                  <div className="text-xs opacity-90">
                    {slot.className} · {slot.room}
                  </div>
                </div>
              </StaggerListItem>
            ))
          )}
        </div>
      </div>
    );
  }

  // TEACHER PAYROLL — own read-only salary slips
  if (activePage === 'tc-payroll') {
    const ownAttendance = teacherAttendance.filter((entry) => entry.teacherId === currentUser?.id);
    const ownSalaries = salaries.filter((entry) => entry.teacherId === currentUser?.id).sort((a, b) => b.month.localeCompare(a.month));
    return <div className="space-y-4">{errorBanner}
      <div className={`${SURFACES.card} p-4`}><h2 className={TYPE.sectionTitle}>My Attendance</h2>
        <div className="mt-3 space-y-2">{ownAttendance.length ? ownAttendance.slice().sort((a,b)=>b.date.localeCompare(a.date)).map((row) => <div key={row.id} className="flex justify-between gap-2 border-b border-slate-100 py-2 text-xs"><span>{row.date}</span><strong>{row.status}</strong></div>) : <p className="text-xs text-[#64748B]">No staff attendance records available.</p>}</div>
      </div>
      <div className={`${SURFACES.card} p-4`}><h2 className={TYPE.sectionTitle}>My Salary Slips</h2>
        {ownSalaries.length ? ownSalaries.map((row) => <div key={row.id} className={`${SURFACES.subCard} mt-3 p-3`}>
          <div className="flex items-center justify-between gap-2"><strong className="text-sm">{row.month}</strong><span className="text-xs">{row.status}</span></div>
          <div className="mt-2 space-y-1 text-xs text-[#475569]"><div className="flex justify-between"><span>Basic salary</span><span>PKR {row.baseSalary.toLocaleString()}</span></div><div className="flex justify-between"><span>Allowances</span><span>PKR {row.allowances.toLocaleString()}</span></div><div className="flex justify-between"><span>Deductions</span><span>PKR {(row.deductions + row.absentDeduction + row.advances + row.otherDeductions).toLocaleString()}</span></div><div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-[#0F2A44]"><span>Net salary</span><span>PKR {row.netSalary.toLocaleString()}</span></div>{row.paidAt && <div>Paid on {row.paidAt}</div>}</div>
          <button type="button" onClick={() => window.print()} className={`${BUTTON_VARIANTS.outlineCompact} mt-3`}>Print Salary Slip</button>
        </div>) : <p className="mt-3 text-xs text-[#64748B]">No salary slips published yet.</p>}
      </div>
    </div>;
  }

  // 6. MESSAGES & NOTICES
  if (activePage === 'tc-messages') {
    const activeThread = parentThreads.find((p) => p.toUid === selectedParentUid) || parentThreads[0];
    const threadMessages = activeThread
      ? messages.filter(
          (m) =>
            m.fromUid === activeThread.toUid ||
            m.toUid === activeThread.toUid ||
            m.participantUids?.includes(activeThread.toUid)
        )
      : [];

    const handleSend = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!replyText.trim() || !activeThread || busy) return;
      setActionError('');
      setBusy(true);
      try {
        await sendMessage(
          activeThread.toId,
          activeThread.toName,
          replyText,
          activeThread.studentContext,
          activeThread.toUid
        );
        setReplyText('');
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {errorBanner}
        <div className={`${SURFACES.card} p-4`}>
          <h3 className={`${TYPE.sectionTitle} mb-3`}>Parent Chat</h3>
          {parentThreads.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No parent accounts are linked to students in your classes yet. Once the Principal links a parent account, you can message them here.
            </div>
          ) : (
            <>
              <div className="mb-3">
                <label htmlFor="tc-chat-recipient" className={TYPE.label}>Parent Thread</label>
                <select
                  id="tc-chat-recipient"
                  value={activeThread?.toUid || ''}
                  onChange={(e) => setSelectedParentUid(e.target.value)}
                  className={CONTROLS.select}
                >
                  {parentThreads.map((pt) => (
                    <option key={pt.toUid} value={pt.toUid}>
                      {pt.toName} {pt.studentContext ? `— ${pt.studentContext}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5 max-h-64 overflow-y-auto mb-3 pr-1">
                {threadMessages.length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-4">
                    No messages with {activeThread?.toName} yet. Start the conversation below.
                  </p>
                ) : (
                  threadMessages.map((m) => {
                    const mine = m.fromUid === currentUser?.uid || m.fromId === currentUser?.id;
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3 text-xs ${
                          mine
                            ? 'bg-[#2563EB] text-white ml-6 sm:ml-10'
                            : 'bg-[#EFF3F8] text-[#0F2A44] mr-6 sm:mr-10'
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
                <label htmlFor="tc-chat-reply" className="sr-only">Reply to parent</label>
                <input
                  id="tc-chat-reply"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Reply to parent"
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

        <div className={`${SURFACES.card} p-4`}>
          <h3 className={`${TYPE.sectionTitle} mb-3`}>School Notices</h3>
          {notices.length === 0 ? (
            <div className={`${SURFACES.subCard} p-4 text-center text-xs text-[#64748B]`}>
              No school notices published yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {notices.slice(0, 3).map((n) => (
                <div key={n.id} className={`${SURFACES.subCard} p-3`}>
                  <div className="text-xs font-semibold text-[#0F2A44]">{n.title}</div>
                  <p className="text-xs text-[#475569] mt-1">{n.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 7. TEACHER PROFILE & SECURITY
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
          <div className="w-16 h-16 rounded-full bg-[#0F2A44] text-white flex items-center justify-center text-lg font-semibold mx-auto">
            {currentUser?.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}
          </div>
        )}
        <h2 className="text-lg font-semibold text-[#0F2A44] mt-3">{currentUser?.name}</h2>
        <div className="font-mono text-xs font-medium text-[#2563EB] mt-0.5 tabular-nums">
          Employee ID: {currentUser?.id}
        </div>
        <p className="text-xs text-[#64748B] mt-1">
          {currentUser?.subject || 'Teacher'} · {myClasses.length ? myClasses.join(', ') : 'Faculty'}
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
          <span className="text-[#64748B]">Account Status</span>
          <span className="inline-flex items-center gap-1 font-medium text-[#16A34A]">
            <CheckCircle2 className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Active Faculty</span>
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
