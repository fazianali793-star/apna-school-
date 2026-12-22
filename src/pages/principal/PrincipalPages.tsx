import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  BookOpen,
  CreditCard,
  KeyRound,
  Megaphone,
  Calendar,
  ClipboardCheck,
  Award,
  AlertCircle,
  Clock,
  Plus,
  Trash2,
  Pencil,
} from 'lucide-react';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { todayIsoDate } from '../../lib/validation';
import { PasswordResetResult, useSchool } from '../../context/SchoolContext';
import { PrincipalQuestionPapers } from '../shared/QuestionPaperPages';
import {
  AnimatedCounter,
  AutoCredentialBox,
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
import { PrincipalPage, TimetableSlot, UserAccount, UserRole } from '../../types';

interface PrincipalPagesProps {
  activePage: PrincipalPage;
  onNavigate: (page: PrincipalPage) => void;
  isMobileView?: boolean;
}

const TIMETABLE_DAYS: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function defaultDueDate(): string {
  return new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
}

export const PrincipalPages: React.FC<PrincipalPagesProps> = ({
  activePage,
  onNavigate,
  isMobileView = false,
}) => {
  const {
    currentUser,
    schools,
    users,
    classes,
    subjects,
    timetable,
    attendance,
    teacherAttendance,
    salaries,
    homework,
    exams,
    marks,
    fees,
    notices,
    resetRequests,
    addAutoUser,
    markTeacherAttendance,
    saveTeacherSalary,
    markSalaryPaid,
    updateParentChildren,
    toggleUserStatus,
    updateMemberDetails,
    previewNextCredentials,
    addClassRoom,
    addSubject,
    deleteSubject,
    addTimetableSlot,
    deleteTimetableSlot,
    addExam,
    toggleExamStatus,
    deleteExam,
    payFeeChallan,
    createFeeChallan,
    addNotice,
    approvePasswordReset,
    directResetUserPassword,
  } = useSchool();

  const schoolId = currentUser?.schoolId || '';
  const mySchool = schools.find((s) => s.id === schoolId) || schools[0];
  const teachers = users.filter((u) => u.role === UserRole.TEACHER && u.schoolId === schoolId);
  const students = users.filter((u) => u.role === UserRole.STUDENT && u.schoolId === schoolId);
  const parents = users.filter((u) => u.role === UserRole.PARENT && u.schoolId === schoolId);
  const principalResets = resetRequests.filter((r) => r.authorityRole === UserRole.PRINCIPAL);

  // Compute real campus attendance average from logged attendance or active classes (0% if empty)
  const campusAttendanceAvg = (() => {
    const today = todayIsoDate();
    const todayLogs = attendance.filter((a) => a.date === today);
    if (todayLogs.length > 0) {
      const presentOrLate = todayLogs.filter(
        (a) => a.status === 'Present' || a.status === 'Late'
      ).length;
      return Math.round((presentOrLate / todayLogs.length) * 100);
    }
    const activeClasses = classes.filter((c) => typeof c.attendanceToday === 'number' && c.attendanceToday > 0);
    if (activeClasses.length > 0) {
      return Math.round(
        activeClasses.reduce((sum, c) => sum + c.attendanceToday, 0) / activeClasses.length
      );
    }
    return 0;
  })();

  // Add Teacher form state
  const [tchName, setTchName] = useState('');
  const [tchSubject, setTchSubject] = useState('Mathematics');
  const [tchClass, setTchClass] = useState('');
  const [tchPhone, setTchPhone] = useState('');
  const [createdTch, setCreatedTch] = useState<{ id: string; password: string; name: string } | null>(null);

  // Add Student form state
  const [stdName, setStdName] = useState('');
  const [stdClass, setStdClass] = useState('');
  const [stdRoll, setStdRoll] = useState('');
  const [stdSearch, setStdSearch] = useState('');
  const [stdClassFilter, setStdClassFilter] = useState('All');
  const [createdStd, setCreatedStd] = useState<{ id: string; password: string; name: string } | null>(null);

  // Add Parent form state
  const [prtName, setPrtName] = useState('');
  const [prtPhone, setPrtPhone] = useState('');
  const [prtChildId, setPrtChildId] = useState('');
  const [prtChildIds, setPrtChildIds] = useState<string[]>([]);
  const [parentStudentSearch, setParentStudentSearch] = useState('');
  const parentStudentOptions = students.filter((student) =>
    `${student.name} ${student.id} ${student.rollNumber || ''} ${student.className || ''}`
      .toLowerCase()
      .includes(parentStudentSearch.toLowerCase())
  );
  const [parentEditIds, setParentEditIds] = useState<Record<string, string[]>>({});
  const [staffDate, setStaffDate] = useState(todayIsoDate());
  const [staffStatuses, setStaffStatuses] = useState<Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'>>({});
  const [salaryTeacherId, setSalaryTeacherId] = useState('');
  const [salaryMonth, setSalaryMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [salaryBase, setSalaryBase] = useState(0);
  const [salaryAllowances, setSalaryAllowances] = useState(0);
  const [salaryDeductions, setSalaryDeductions] = useState(0);
  const [salaryAdvances, setSalaryAdvances] = useState(0);
  const [salaryOther, setSalaryOther] = useState(0);
  const [salaryAbsentRate, setSalaryAbsentRate] = useState(0);
  const [homeworkClassFilter, setHomeworkClassFilter] = useState('All');
  const [homeworkTeacherFilter, setHomeworkTeacherFilter] = useState('All');
  const [prtExtraChildIds, setPrtExtraChildIds] = useState<string[]>([]);
  const [createdPrt, setCreatedPrt] = useState<{ id: string; password: string; name: string } | null>(null);

  // Edit Member state
  const [editingMember, setEditingMember] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editClassName, setEditClassName] = useState('');
  const [editRollNumber, setEditRollNumber] = useState('');
  const [editLinkedStudentIds, setEditLinkedStudentIds] = useState<string[]>([]);

  // Pagination state
  const [studentsLimit, setStudentsLimit] = useState(25);
  const [feesLimit, setFeesLimit] = useState(25);

  // Classes & Timetable state
  const [clsName, setClsName] = useState('');
  const [clsRoom, setClsRoom] = useState('');
  const [clsTeacherId, setClsTeacherId] = useState('');
  const [selectedTimetableClass, setSelectedTimetableClass] = useState('');

  // Subjects state
  const [subName, setSubName] = useState('');
  const [subCode, setSubCode] = useState('');
  const [subClassName, setSubClassName] = useState('');
  const [subTeacherId, setSubTeacherId] = useState('');

  // Add Timetable Slot state
  const [ttDay, setTtDay] = useState<TimetableSlot['day']>('Mon');
  const [ttPeriod, setTtPeriod] = useState(1);
  const [ttTime, setTtTime] = useState('08:30 - 09:15');
  const [ttSubject, setTtSubject] = useState('');
  const [ttTeacherId, setTtTeacherId] = useState('');
  const [ttRoom, setTtRoom] = useState('');

  // Exams state
  const [examName, setExamName] = useState('');
  const [examClassName, setExamClassName] = useState('');
  const [examSubject, setExamSubject] = useState('');
  const [examDate, setExamDate] = useState(todayIsoDate);
  const [examTotalMarks, setExamTotalMarks] = useState(100);

  // Fees state
  const [feeStudentId, setFeeStudentId] = useState('');
  const [feeMonth, setFeeMonth] = useState(() =>
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );
  const [feeAmount, setFeeAmount] = useState(8500);
  const [feeDueDate, setFeeDueDate] = useState(defaultDueDate);

  // Notices & Resets state
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeAudience, setNoticeAudience] = useState<'All' | 'Teachers' | 'Students' | 'Parents'>('All');
  const [resetBox, setResetBox] = useState<PasswordResetResult | null>(null);

  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [popup, setPopup] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });

  // Synchronize default dropdown selections when Firestore collections load
  useEffect(() => {
    if (classes.length > 0) {
      if (!tchClass) setTchClass(classes[0].name);
      if (!stdClass) setStdClass(classes[0].name);
      if (!selectedTimetableClass) setSelectedTimetableClass(classes[0].name);
      if (!subClassName) setSubClassName(classes[0].name);
      if (!examClassName) setExamClassName(classes[0].name);
    }
  }, [classes, tchClass, stdClass, selectedTimetableClass, subClassName, examClassName]);

  useEffect(() => {
    if (students.length > 0) {
      if (!prtChildId || !students.some((s) => s.id === prtChildId)) {
        setPrtChildId(students[0].id);
      }
      if (prtChildIds.length === 0) setPrtChildIds(prtChildId ? [prtChildId] : [students[0].id]);
      if (!feeStudentId || !students.some((s) => s.id === feeStudentId)) {
        setFeeStudentId(students[0].id);
      }
    } else {
      if (prtChildId) setPrtChildId('');
      if (feeStudentId) setFeeStudentId('');
    }
  }, [students, prtChildId, feeStudentId]);

  useEffect(() => {
    if (teachers.length > 0) {
      if (!clsTeacherId || !teachers.some((t) => t.id === clsTeacherId)) {
        setClsTeacherId(teachers[0].id);
      }
      if (!ttTeacherId || !teachers.some((t) => t.id === ttTeacherId)) {
        setTtTeacherId(teachers[0].id);
      }
      if (!subTeacherId || !teachers.some((t) => t.id === subTeacherId)) {
        setSubTeacherId(teachers[0].id);
      }
    } else {
      if (clsTeacherId) setClsTeacherId('');
      if (ttTeacherId) setTtTeacherId('');
      if (subTeacherId) setSubTeacherId('');
    }
  }, [teachers, clsTeacherId, ttTeacherId, subTeacherId]);

  useEffect(() => {
    setStaffStatuses({});
  }, [staffDate]);

  // Clear stale action error when changing page
  // Clear stale action error or edit dialog when changing page
  useEffect(() => {
    setActionError('');
    setEditingMember(null);
  }, [activePage]);

  const cardPad = isMobileView ? SURFACES.cardPaddingMobile : SURFACES.cardPaddingDesktop;

  const errorBanner = actionError ? (
    <div
      role="alert"
      className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#DC2626] font-medium flex items-center gap-2"
    >
      <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
      <span>{actionError}</span>
    </div>
  ) : null;

  const formatMemberAccess = (
    mustChangePassword?: boolean,
    pw?: string,
    claimStatus?: 'Unclaimed' | 'Claimed'
  ) => {
    if (
      mustChangePassword === false ||
      claimStatus === 'Claimed' ||
      pw === 'Changed by user' ||
      pw === 'Protected' ||
      pw === 'Claimed'
    ) {
      return 'Changed by user';
    }
    return pw || 'Pending';
  };

  const openMemberEdit = (member: UserAccount) => {
    setEditingMember(member);
    setEditName(member.name);
    setEditSubject(member.subject || '');
    setEditClassName(
      member.role === UserRole.TEACHER
        ? member.assignedClasses?.[0] || ''
        : member.className || ''
    );
    setEditRollNumber(member.rollNumber || '');
    setEditLinkedStudentIds(
      member.linkedStudentIds?.length
        ? member.linkedStudentIds
        : member.linkedStudentId
          ? [member.linkedStudentId]
          : []
    );
  };

  const handleToggleStatus = async (userId: string) => {
    if (busy) return;
    setActionError('');
    setBusy(true);
    try {
      await toggleUserStatus(userId);
    } catch (err) {
      setActionError(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !editName.trim() || busy) return;
    setActionError('');
    setBusy(true);
    try {
      if (editingMember.role === UserRole.TEACHER) {
        await updateMemberDetails(editingMember.id, {
          name: editName.trim(),
          subject: editSubject.trim(),
          assignedClasses: editClassName ? [editClassName] : [],
        });
      } else if (editingMember.role === UserRole.STUDENT) {
        await updateMemberDetails(editingMember.id, {
          name: editName.trim(),
          className: editClassName || 'Unassigned',
          rollNumber: editRollNumber.trim(),
        });
      } else if (editingMember.role === UserRole.PARENT) {
        await updateMemberDetails(editingMember.id, {
          name: editName.trim(),
          linkedStudentIds: editLinkedStudentIds,
        });
      }
      setEditingMember(null);
      setPopup({
        open: true,
        title: 'Member Updated',
        message: `${editName.trim()} (${editingMember.id}) details saved.`,
      });
    } catch (err) {
      setActionError(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // 1. PRINCIPAL DASHBOARD
  if (activePage === 'pr-question-papers') {
    return <PrincipalQuestionPapers />;
  }

  if (activePage === 'pr-dashboard') {
    const collectedFees = fees.filter((f) => f.status === 'Paid').reduce((s, f) => s + f.amount, 0);
    const pendingResetsCount = principalResets.filter((r) => r.status === 'Pending').length;

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        <div className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'}`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#2563EB]">Principal workspace</div>
              <h1 className="mt-1 text-xl sm:text-2xl font-semibold text-[#0F2A44]">
                Campus operations overview
              </h1>
              <p className="mt-1 text-xs text-[#64748B]">
                Today’s students, staff, attendance and fee activity in one view.
              </p>
            </div>
            <span className={`${SEMANTIC_BADGES.success} px-3 py-1.5 rounded-full text-xs`}>
              {campusAttendanceAvg}% attendance
            </span>
          </div>
        </div>
        <div className={`${SURFACES.card} flex flex-wrap items-center justify-between gap-3 ${isMobileView ? 'p-4' : 'p-5'}`}>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#2563EB]">Campus Command</div>
            <h2 className={`${isMobileView ? 'text-lg' : 'text-xl'} font-semibold text-[#0F2A44] mt-0.5 truncate`}>
              {mySchool?.name || 'Your Campus'}
            </h2>
            <p className={`${TYPE.helper} mt-0.5`}>
              {mySchool ? `${mySchool.city} · Code ${mySchool.code}` : 'Loading campus workspace'}
            </p>
          </div>
          <div className={`flex flex-wrap gap-2 ${isMobileView ? 'w-full' : ''}`}>
            <PressButton
              type="button"
              onClick={() => onNavigate('pr-students')}
              className={`${isMobileView ? 'flex-1' : ''} ${BUTTON_VARIANTS.primaryCompact}`}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Add Student</span>
            </PressButton>
            <PressButton
              type="button"
              onClick={() => onNavigate('pr-teachers')}
              className={`${isMobileView ? 'flex-1' : ''} ${BUTTON_VARIANTS.outlineCompact}`}
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Add Teacher</span>
            </PressButton>
          </div>
        </div>

        <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1 min-[360px]:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4'}`}>
          <StaggerCard index={0} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Total Students</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#2563EB] mt-2`}>
              <AnimatedCounter value={students.length} />
            </div>
            <div className="text-xs text-[#64748B] mt-1.5">Active STD accounts</div>
          </StaggerCard>

          <StaggerCard index={1} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Teachers</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#0F2A44] mt-2`}>
              <AnimatedCounter value={teachers.length} />
            </div>
            <div className="text-xs text-[#64748B] mt-1.5">Active TCH accounts</div>
          </StaggerCard>

          <StaggerCard index={2} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Attendance</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#16A34A] mt-2`}>
              <AnimatedCounter value={campusAttendanceAvg} suffix="%" />
            </div>
            <div className="text-xs text-[#64748B] mt-1.5">
              {campusAttendanceAvg > 0 ? 'Campus average today' : 'No attendance marked today'}
            </div>
          </StaggerCard>

          <StaggerCard index={3} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Fees Paid</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#0F2A44] mt-2`}>
              <AnimatedCounter value={collectedFees} prefix="PKR " />
            </div>
            <div className="text-xs text-[#B45309] font-medium mt-1.5 tabular-nums">
              {pendingResetsCount} Pending Resets
            </div>
          </StaggerCard>
        </div>

        <div className={`grid gap-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-3 gap-6'}`}>
          <div className={`${isMobileView ? 'p-4' : 'lg:col-span-2 p-6'} ${SURFACES.card}`}>
            <h3 className={`${TYPE.sectionTitle} mb-4`}>Class-Wise Attendance Today</h3>
            {classes.length === 0 ? (
              <div className={`${SURFACES.subCard} py-6 px-4 text-center space-y-2`}>
                <p className="text-xs text-[#64748B]">No class sections configured yet.</p>
                <button
                  type="button"
                  onClick={() => onNavigate('pr-classes')}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Create your first Class Section
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {classes.map((c, idx) => (
                  <StaggerListItem key={c.id} index={idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#0F2A44]">{c.name}</span>
                        <span className="text-xs text-[#64748B]"> · {c.classTeacherName} · {c.room}</span>
                      </div>
                      <span className="font-mono font-semibold text-[#0F2A44] tabular-nums shrink-0">{c.attendanceToday}%</span>
                    </div>
                    <div className="h-2 bg-[#EFF3F8] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#16A34A] rounded-full origin-left transition-transform duration-500 ease-out"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(100, c.attendanceToday)) / 100})` }}
                      />
                    </div>
                  </StaggerListItem>
                ))}
              </div>
            )}
          </div>

          <div className={`${SURFACES.card} ${cardPad}`}>
            <div className="flex items-center justify-between mb-4">
              <h3 className={TYPE.sectionTitle}>Reset Requests</h3>
              <button
                type="button"
                onClick={() => onNavigate('pr-notices-resets')}
                className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer min-h-9 px-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                Open Desk
              </button>
            </div>
            {principalResets.length === 0 ? (
              <div className={`${SURFACES.subCard} px-3.5 py-5 text-center text-xs text-[#64748B]`}>
                No password reset requests right now.
              </div>
            ) : (
              <div className="space-y-2.5">
                {principalResets.slice(0, 3).map((req) => (
                  <div key={req.id} className={`${SURFACES.subCard} p-3`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F2A44] truncate">{req.userName}</span>
                      <span className="font-mono text-xs text-[#2563EB] shrink-0 tabular-nums">{req.userId}</span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-1">{req.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. TEACHERS MANAGEMENT
  if (activePage === 'pr-teachers') {
    const nextPreview = previewNextCredentials(UserRole.TEACHER);
    const displayCreds = createdTch || { id: nextPreview.id, password: nextPreview.password, name: '' };

    const handleAddTeacher = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!tchName.trim() || busy) return;
      setActionError('');
      setBusy(true);
      try {
        const created = await addAutoUser({
          role: UserRole.TEACHER,
          name: tchName,
          subject: tchSubject,
          assignedClasses: tchClass ? [tchClass] : [],
          phone: tchPhone,
        });
        setCreatedTch({ id: created.id, password: created.password, name: created.name });
        setTchName('');
        setTchPhone('');
        setPopup({
          open: true,
          title: 'Teacher Account Created',
          message: `Share User ID ${created.id} & Temporary Password ${created.password} so ${created.name} can sign in to the Teacher Mobile App.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {errorBanner}
        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <div>
              <h2 className={TYPE.sectionTitle}>Add New Teacher</h2>
              <p className={TYPE.helper}>
                Teacher ID (TCH-0001) &amp; strong temporary password are generated automatically
              </p>
            </div>
          </div>

          <form onSubmit={handleAddTeacher} className="space-y-4">
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}`}>
              <div>
                <label htmlFor="pr-tch-name" className={TYPE.label}>Teacher Full Name</label>
                <input
                  id="pr-tch-name"
                  required
                  value={tchName}
                  onChange={(e) => setTchName(e.target.value)}
                  placeholder="Ms. Ayesha Tariq"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label htmlFor="pr-tch-subject" className={TYPE.label}>Subject</label>
                <input
                  id="pr-tch-subject"
                  value={tchSubject}
                  onChange={(e) => setTchSubject(e.target.value)}
                  placeholder="Subject"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label htmlFor="pr-tch-class" className={TYPE.label}>Assigned Class</label>
                <select
                  id="pr-tch-class"
                  value={tchClass}
                  onChange={(e) => setTchClass(e.target.value)}
                  className={CONTROLS.select}
                >
                  {classes.length === 0 ? (
                    <option value="">Unassigned (add class later)</option>
                  ) : (
                    <>
                      {classes.map((c) => (
                        <option key={c.id} value={c.name}>{c.name}</option>
                      ))}
                      <option value="">Unassigned</option>
                    </>
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="pr-tch-phone" className={TYPE.label}>Phone Number</label>
                <input
                  id="pr-tch-phone"
                  value={tchPhone}
                  onChange={(e) => setTchPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className={CONTROLS.input}
                />
              </div>
            </div>

            <AutoCredentialBox
              userId={displayCreds.id}
              password={displayCreds.password}
              label={createdTch ? `Saved Teacher Credentials (${createdTch.name})` : 'Auto-Generated Teacher Credentials'}
            />

            <div className="flex justify-end">
              <PressButton
                type="submit"
                disabled={busy}
                className={`${isMobileView ? 'w-full' : ''} ${BUTTON_VARIANTS.primary}`}
              >
                {busy ? 'Saving' : 'Add Teacher'}
              </PressButton>
            </div>
          </form>
        </div>

        {editingMember?.role === UserRole.TEACHER && (
          <form onSubmit={handleSaveMemberEdit} className={`${SURFACES.card} ${cardPad} space-y-3 border-[#2563EB]/30`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className={TYPE.sectionTitle}>Edit Teacher · {editingMember.id}</h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F2A44] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
              <div>
                <label className={TYPE.label}>Full Name</label>
                <input required value={editName} onChange={(e) => setEditName(e.target.value)} className={CONTROLS.input} />
              </div>
              <div>
                <label className={TYPE.label}>Subject</label>
                <input value={editSubject} onChange={(e) => setEditSubject(e.target.value)} className={CONTROLS.input} />
              </div>
              <div>
                <label className={TYPE.label}>Assigned Class</label>
                <select value={editClassName} onChange={(e) => setEditClassName(e.target.value)} className={CONTROLS.select}>
                  <option value="">Unassigned</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <PressButton type="submit" disabled={busy} className={BUTTON_VARIANTS.primaryCompact}>
                {busy ? 'Saving' : 'Save Changes'}
              </PressButton>
            </div>
          </form>
        )}

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h3 className={`${TYPE.sectionTitle} mb-4`}>Faculty Directory ({teachers.length})</h3>
          {teachers.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No teachers added yet.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {teachers.map((t, idx) => {
                const isSuspended = t.status === 'Suspended' || t.active === false;
                const statusLabel = isSuspended ? 'Suspended' : 'Active';
                const statusMeta = getGeneralStatusMeta(statusLabel);
                const StatusIcon = statusMeta.icon;
                return (
                  <StaggerListItem key={t.id} index={idx} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F2A44] truncate">{t.name}</span>
                      <span className="font-mono text-xs font-semibold text-[#2563EB] shrink-0 tabular-nums">{t.id}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span>{t.subject || 'General'} · {t.assignedClasses?.length ? t.assignedClasses.join(', ') : 'Unassigned'}</span>
                      <span className={`inline-flex items-center gap-1 font-medium shrink-0 ${statusMeta.badgeClass}`}>
                        <StatusIcon className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <span className="font-mono text-[#0F2A44] truncate">
                        PW: {formatMemberAccess(t.mustChangePassword, t.password, t.claimStatus)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => openMemberEdit(t)} className={BUTTON_VARIANTS.outlineCompact}>
                          Edit
                        </button>
                        <button type="button" disabled={busy} onClick={() => handleToggleStatus(t.id)} className={BUTTON_VARIANTS.outlineCompact}>
                          {isSuspended ? 'Activate' : 'Suspend'}
                        </button>
                      </div>
                    </div>
                  </StaggerListItem>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">Teacher ID</th>
                    <th scope="col" className="py-3 px-4">Name</th>
                    <th scope="col" className="py-3 px-4">Subject</th>
                    <th scope="col" className="py-3 px-4">Assigned Classes</th>
                    <th scope="col" className="py-3 px-4">Password</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {teachers.map((t) => {
                    const isSuspended = t.status === 'Suspended' || t.active === false;
                    const statusLabel = isSuspended ? 'Suspended' : 'Active';
                    const statusMeta = getGeneralStatusMeta(statusLabel);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <tr key={t.id}>
                        <td className="py-3 pr-4 font-mono font-semibold text-[#2563EB] tabular-nums">{t.id}</td>
                        <td className="py-3 px-4 font-semibold text-[#0F2A44]">{t.name}</td>
                        <td className="py-3 px-4 text-[#475569]">{t.subject || 'General'}</td>
                        <td className="py-3 px-4 text-[#475569]">
                          {t.assignedClasses?.length ? t.assignedClasses.join(', ') : 'Unassigned'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#0F2A44]">
                          {formatMemberAccess(t.mustChangePassword, t.password, t.claimStatus)}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${statusMeta.badgeClass}`}>
                            <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{statusLabel}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button type="button" onClick={() => openMemberEdit(t)} className={BUTTON_VARIANTS.outlineCompact}>
                              <Pencil className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                              <span>Edit</span>
                            </button>
                            <button type="button" disabled={busy} onClick={() => handleToggleStatus(t.id)} className={BUTTON_VARIANTS.outlineCompact}>
                              {isSuspended ? 'Activate' : 'Suspend'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 3. STUDENTS MANAGEMENT
  if (activePage === 'pr-students') {
    const nextPreview = previewNextCredentials(UserRole.STUDENT);
    const displayCreds = createdStd || { id: nextPreview.id, password: nextPreview.password, name: '' };

    const handleAddStudent = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!stdName.trim() || busy) return;
      setActionError('');
      setBusy(true);
      try {
        const chosenClass = stdClass || 'Unassigned';
        const created = await addAutoUser({
          role: UserRole.STUDENT,
          name: stdName,
          className: chosenClass,
          rollNumber: stdRoll || `${chosenClass.replace(/\D/g, '') || 'S'}-${students.length + 1}`,
        });
        setCreatedStd({ id: created.id, password: created.password, name: created.name });
        setStdName('');
        setStdRoll('');
        setPopup({
          open: true,
          title: 'Student Enrolled',
          message: `Share User ID ${created.id} & Temporary Password ${created.password} so ${created.name} can sign in to the Student Mobile App.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    const filteredStudents = students.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(stdSearch.toLowerCase()) ||
        s.id.toLowerCase().includes(stdSearch.toLowerCase());
      const matchClass = stdClassFilter === 'All' || s.className === stdClassFilter;
      return matchSearch && matchClass;
    });

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {errorBanner}
        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <div>
              <h2 className={TYPE.sectionTitle}>Enroll New Student</h2>
              <p className={TYPE.helper}>
                Student ID (STD-0001) &amp; strong temporary password are generated automatically
              </p>
            </div>
          </div>

          <form onSubmit={handleAddStudent} className="space-y-4">
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
              <div>
                <label htmlFor="pr-std-name" className={TYPE.label}>Student Full Name</label>
                <input
                  id="pr-std-name"
                  required
                  value={stdName}
                  onChange={(e) => setStdName(e.target.value)}
                  placeholder="Hamza Farooq"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label htmlFor="pr-std-class" className={TYPE.label}>Class</label>
                <select
                  id="pr-std-class"
                  value={stdClass}
                  onChange={(e) => setStdClass(e.target.value)}
                  className={CONTROLS.select}
                >
                  {classes.length === 0 ? (
                    <option value="">Unassigned (add class later)</option>
                  ) : (
                    classes.map((c) => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="pr-std-roll" className={TYPE.label}>Roll Number</label>
                <input
                  id="pr-std-roll"
                  value={stdRoll}
                  onChange={(e) => setStdRoll(e.target.value)}
                  placeholder="10A-05"
                  className={CONTROLS.input}
                />
              </div>
            </div>

            <AutoCredentialBox
              userId={displayCreds.id}
              password={displayCreds.password}
              label={createdStd ? `Saved Student Credentials (${createdStd.name})` : 'Auto-Generated Student Credentials'}
            />

            <div className="flex justify-end">
              <PressButton
                type="submit"
                disabled={busy}
                className={`${isMobileView ? 'w-full' : ''} ${BUTTON_VARIANTS.primary}`}
              >
                {busy ? 'Enrolling' : 'Enroll Student'}
              </PressButton>
            </div>
          </form>
        </div>

        {editingMember?.role === UserRole.STUDENT && (
          <form onSubmit={handleSaveMemberEdit} className={`${SURFACES.card} ${cardPad} space-y-3 border-[#2563EB]/30`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className={TYPE.sectionTitle}>Edit Student · {editingMember.id}</h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F2A44] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
              <div>
                <label className={TYPE.label}>Full Name</label>
                <input required value={editName} onChange={(e) => setEditName(e.target.value)} className={CONTROLS.input} />
              </div>
              <div>
                <label className={TYPE.label}>Class</label>
                <select value={editClassName} onChange={(e) => setEditClassName(e.target.value)} className={CONTROLS.select}>
                  <option value="Unassigned">Unassigned</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={TYPE.label}>Roll Number</label>
                <input value={editRollNumber} onChange={(e) => setEditRollNumber(e.target.value)} className={CONTROLS.input} />
              </div>
            </div>
            <div className="flex justify-end">
              <PressButton type="submit" disabled={busy} className={BUTTON_VARIANTS.primaryCompact}>
                {busy ? 'Saving' : 'Save Changes'}
              </PressButton>
            </div>
          </form>
        )}

        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className={`relative ${isMobileView ? 'w-full' : 'flex-1 min-w-[220px] max-w-sm'}`}>
              <label htmlFor="pr-std-search" className="sr-only">Search students</label>
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={ICON_STROKE_WIDTH} />
              <input
                id="pr-std-search"
                value={stdSearch}
                onChange={(e) => setStdSearch(e.target.value)}
                placeholder="Search student name or STD ID"
                className={`${CONTROLS.input} pl-10`}
              />
            </div>

            <div className={isMobileView ? 'w-full' : 'w-auto'}>
              <label htmlFor="pr-std-filter" className="sr-only">Filter by class</label>
              <select
                id="pr-std-filter"
                value={stdClassFilter}
                onChange={(e) => setStdClassFilter(e.target.value)}
                className={CONTROLS.select}
              >
                <option value="All">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredStudents.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No students match your current search or class filter.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {filteredStudents.slice(0, studentsLimit).map((s, idx) => {
                const isSuspended = s.status === 'Suspended' || s.active === false;
                const statusLabel = isSuspended ? 'Suspended' : 'Active';
                const statusMeta = getGeneralStatusMeta(statusLabel);
                const StatusIcon = statusMeta.icon;
                return (
                  <StaggerListItem key={s.id} index={idx} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F2A44] truncate">{s.name}</span>
                      <span className="font-mono text-xs font-semibold text-[#2563EB] shrink-0 tabular-nums">{s.id}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#64748B]">
                      <span>{s.className || 'Unassigned'} · Roll {s.rollNumber || '-'}</span>
                      <span className={`inline-flex items-center gap-1 font-medium shrink-0 ${statusMeta.badgeClass}`}>
                        <StatusIcon className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <span className="font-mono text-[#0F2A44] truncate">
                        PW: {formatMemberAccess(s.mustChangePassword, s.password, s.claimStatus)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => openMemberEdit(s)} className={BUTTON_VARIANTS.outlineCompact}>
                          Edit
                        </button>
                        <button type="button" disabled={busy} onClick={() => handleToggleStatus(s.id)} className={BUTTON_VARIANTS.outlineCompact}>
                          {isSuspended ? 'Activate' : 'Suspend'}
                        </button>
                      </div>
                    </div>
                  </StaggerListItem>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">Student ID</th>
                    <th scope="col" className="py-3 px-4">Name</th>
                    <th scope="col" className="py-3 px-4">Class</th>
                    <th scope="col" className="py-3 px-4">Roll No</th>
                    <th scope="col" className="py-3 px-4">Password</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {filteredStudents.slice(0, studentsLimit).map((s) => {
                    const isSuspended = s.status === 'Suspended' || s.active === false;
                    const statusLabel = isSuspended ? 'Suspended' : 'Active';
                    const statusMeta = getGeneralStatusMeta(statusLabel);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <tr key={s.id}>
                        <td className="py-3 pr-4 font-mono font-semibold text-[#2563EB] tabular-nums">{s.id}</td>
                        <td className="py-3 px-4 font-semibold text-[#0F2A44]">{s.name}</td>
                        <td className="py-3 px-4 text-[#475569]">{s.className || 'Unassigned'}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#64748B]">{s.rollNumber || '-'}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#0F2A44]">
                          {formatMemberAccess(s.mustChangePassword, s.password, s.claimStatus)}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${statusMeta.badgeClass}`}>
                            <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{statusLabel}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button type="button" onClick={() => openMemberEdit(s)} className={BUTTON_VARIANTS.outlineCompact}>
                              <Pencil className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                              <span>Edit</span>
                            </button>
                            <button type="button" disabled={busy} onClick={() => handleToggleStatus(s.id)} className={BUTTON_VARIANTS.outlineCompact}>
                              {isSuspended ? 'Activate' : 'Suspend'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredStudents.length > studentsLimit && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setStudentsLimit((prev) => prev + 25)}
                className={BUTTON_VARIANTS.outlineCompact}
              >
                Show more (+25)
              </button>
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 4. PARENTS MANAGEMENT
  if (activePage === 'pr-parents') {
    const nextPreview = previewNextCredentials(UserRole.PARENT);
    const displayCreds = createdPrt || { id: nextPreview.id, password: nextPreview.password, name: '' };

    const handleAddParent = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!prtName.trim() || !prtChildId || busy) return;
      setActionError('');
      setBusy(true);
      try {
        const linkedIds = Array.from(new Set([...prtChildIds, prtChildId, ...prtExtraChildIds].filter(Boolean))).slice(0, 6);
        const created = await addAutoUser({
          role: UserRole.PARENT,
          name: prtName,
          phone: prtPhone,
          linkedStudentId: linkedIds[0] || prtChildId,
          linkedStudentIds: linkedIds,
        });
        setCreatedPrt({ id: created.id, password: created.password, name: created.name });
        setPrtName('');
        setPrtPhone('');
        setPrtChildIds([]);
        setPrtExtraChildIds([]);
        setPopup({
          open: true,
          title: 'Parent Account Created',
          message: `Share User ID ${created.id} & Temporary Password ${created.password} for ${created.name} (linked to ${linkedIds.join(', ')}).`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    const beginParentEdit = (parent: (typeof parents)[number]) => {
      setParentEditIds((prev) => ({
        ...prev,
        [parent.id]: prev[parent.id] || parent.linkedStudentIds || (parent.linkedStudentId ? [parent.linkedStudentId] : []),
      }));
    };
    const saveParentLinks = async (parentId: string) => {
      setBusy(true); setActionError('');
      try {
        await updateParentChildren(parentId, parentEditIds[parentId] || []);
        setPopup({ open: true, title: 'Parent Links Updated', message: 'Linked children have been updated.' });
      } catch (err) { setActionError(formatFirestoreErrorMessage(err)); }
      finally { setBusy(false); }
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {errorBanner}
        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex items-center gap-2 mb-4">
            <UserPlus className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <div>
              <h2 className={TYPE.sectionTitle}>Add Parent Account</h2>
              <p className={TYPE.helper}>
                Parent ID (PRT-0001) &amp; strong temporary password are generated automatically
              </p>
            </div>
          </div>

          <form onSubmit={handleAddParent} className="space-y-4">
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3'}`}>
              <div>
                <label htmlFor="pr-prt-name" className={TYPE.label}>Parent / Guardian Name</label>
                <input
                  id="pr-prt-name"
                  required
                  value={prtName}
                  onChange={(e) => setPrtName(e.target.value)}
                  placeholder="Tariq Mahmood"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label className={TYPE.label}>Linked Children (select one or more)</label>
                <input aria-label="Search students by name, roll number or class" value={parentStudentSearch} onChange={(e) => setParentStudentSearch(e.target.value)} placeholder="Search name, roll number or class" className={CONTROLS.input + ' mb-2'}/>
                <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-300 p-2 space-y-1">
                  {parentStudentOptions.map((student) => (
                    <label key={student.id} className="flex items-center gap-2 min-h-9 px-1 text-xs text-[#0F2A44]">
                      <input type="checkbox" checked={prtChildIds.includes(student.id)}
                        onChange={(e) => setPrtChildIds((prev) => e.target.checked ? [...prev, student.id].slice(0, 6) : prev.filter((id) => id !== student.id))}
                      />
                      <span>{student.name} · {student.id} · {student.className || 'Unassigned'}</span>
                    </label>
                  ))}
                  {students.length === 0 && <span className="text-xs text-[#64748B]">Enroll a student first</span>}
                </div>
                <label htmlFor="pr-prt-child" className={TYPE.label}>Primary Linked Student</label>
                <select
                  id="pr-prt-child"
                  required
                  disabled={students.length === 0}
                  value={prtChildId}
                  onChange={(e) => setPrtChildId(e.target.value)}
                  className={CONTROLS.select}
                >
                  {students.length === 0 ? (
                    <option value="">Enroll a student first</option>
                  ) : (
                    students.map((s) => (
                      <option key={s.id} value={s.id}>
                        Child: {s.name} ({s.id})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="pr-prt-phone" className={TYPE.label}>Phone Number</label>
                <input
                  id="pr-prt-phone"
                  value={prtPhone}
                  onChange={(e) => setPrtPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className={CONTROLS.input}
                />
              </div>
            </div>

            {students.length > 1 && (
              <div>
                <div className={TYPE.label}>Additional Siblings (Optional)</div>
                <div className="flex flex-wrap gap-2 mt-1">
                  {students
                    .filter((s) => s.id !== prtChildId)
                    .map((s) => {
                      const checked = prtExtraChildIds.includes(s.id);
                      return (
                        <label
                          key={s.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#0F2A44]/[0.1] bg-[#F6F8FB] text-xs text-[#0F2A44] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setPrtExtraChildIds((prev) => [...prev, s.id]);
                              } else {
                                setPrtExtraChildIds((prev) => prev.filter((id) => id !== s.id));
                              }
                            }}
                          />
                          <span>{s.name} ({s.id})</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            )}

            {students.length === 0 && (
              <p className="text-xs text-[#B45309] font-medium">
                Enroll at least one student first so the parent account can be linked to their child.
              </p>
            )}

            <AutoCredentialBox
              userId={displayCreds.id}
              password={displayCreds.password}
              label={createdPrt ? `Saved Parent Credentials (${createdPrt.name})` : 'Auto-Generated Parent Credentials'}
            />

            <div className="flex justify-end">
              <PressButton
                type="submit"
                disabled={busy || students.length === 0 || prtChildIds.length === 0}
                className={`${isMobileView ? 'w-full' : ''} ${BUTTON_VARIANTS.primary}`}
              >
                {busy ? 'Creating' : 'Create Parent Account'}
              </PressButton>
            </div>
          </form>
        </div>

        {editingMember?.role === UserRole.PARENT && (
          <form onSubmit={handleSaveMemberEdit} className={`${SURFACES.card} ${cardPad} space-y-3 border-[#2563EB]/30`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className={TYPE.sectionTitle}>Edit Parent · {editingMember.id}</h3>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="text-xs font-medium text-[#64748B] hover:text-[#0F2A44] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div>
              <label className={TYPE.label}>Parent / Guardian Name</label>
              <input required value={editName} onChange={(e) => setEditName(e.target.value)} className={CONTROLS.input} />
            </div>
            {students.length > 0 && (
              <div>
                <div className={TYPE.label}>Linked Students</div>
                <div className="flex flex-wrap gap-2 mt-1">
                  {students.map((s) => {
                    const checked = editLinkedStudentIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#0F2A44]/[0.1] bg-[#F6F8FB] text-xs text-[#0F2A44] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setEditLinkedStudentIds((prev) => [...prev, s.id]);
                            } else {
                              setEditLinkedStudentIds((prev) => prev.filter((id) => id !== s.id));
                            }
                          }}
                        />
                        <span>{s.name} ({s.id})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="flex justify-end">
              <PressButton type="submit" disabled={busy} className={BUTTON_VARIANTS.primaryCompact}>
                {busy ? 'Saving' : 'Save Changes'}
              </PressButton>
            </div>
          </form>
        )}

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h3 className={`${TYPE.sectionTitle} mb-4`}>Registered Parents ({parents.length})</h3>
          {parents.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No parent accounts created yet.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {parents.map((p, idx) => {
                const linkedIds = p.linkedStudentIds?.length
                  ? p.linkedStudentIds
                  : p.linkedStudentId
                    ? [p.linkedStudentId]
                    : [];
                const linkedText =
                  linkedIds
                    .map((id) => {
                      const stu = students.find((s) => s.id === id);
                      return stu ? `${stu.name} (${stu.id})` : id;
                    })
                    .join(', ') || '-';
                const isSuspended = p.status === 'Suspended' || p.active === false;
                const statusLabel = isSuspended ? 'Suspended' : 'Active';
                const statusMeta = getGeneralStatusMeta(statusLabel);
                const StatusIcon = statusMeta.icon;
                return (
                  <StaggerListItem key={p.id} index={idx} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0F2A44] truncate">{p.name}</span>
                      <span className="font-mono text-xs font-semibold text-[#2563EB] shrink-0 tabular-nums">{p.id}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="truncate">Children: {linkedText}</span>
                      <span className={`inline-flex items-center gap-1 font-medium shrink-0 ${statusMeta.badgeClass}`}>
                        <StatusIcon className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <span className="font-mono text-[#0F2A44] truncate">
                        PW: {formatMemberAccess(p.mustChangePassword, p.password, p.claimStatus)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button type="button" onClick={() => openMemberEdit(p)} className={BUTTON_VARIANTS.outlineCompact}>
                          Edit
                        </button>
                        <button type="button" disabled={busy} onClick={() => handleToggleStatus(p.id)} className={BUTTON_VARIANTS.outlineCompact}>
                          {isSuspended ? 'Activate' : 'Suspend'}
                        </button>
                      </div>
                    </div>
                    <details className="mt-2 rounded-lg border border-slate-200 p-2">
                      <summary onClick={() => beginParentEdit(p)} className="cursor-pointer text-xs font-semibold text-[#2563EB]">Manage linked children</summary>
                      <div className="mt-2 space-y-1">{parentStudentOptions.map((student) => <label key={student.id} className="flex items-center gap-2 py-1 text-xs"><input type="checkbox" checked={(parentEditIds[p.id] || p.linkedStudentIds || [p.linkedStudentId].filter(Boolean) as string[]).includes(student.id)} onChange={(e) => setParentEditIds((prev) => { const current = prev[p.id] || p.linkedStudentIds || (p.linkedStudentId ? [p.linkedStudentId] : []); return { ...prev, [p.id]: e.target.checked ? [...current, student.id].slice(0, 6) : current.filter((id) => id !== student.id) }; })}/>{student.name} · {student.id} · {student.className}</label>)}</div>
                      <button type="button" disabled={busy || !(parentEditIds[p.id] || p.linkedStudentIds || (p.linkedStudentId ? [p.linkedStudentId] : [])).length} onClick={() => void saveParentLinks(p.id)} className={BUTTON_VARIANTS.primaryCompact + ' mt-2'}>Save Children</button>
                    </details>
                  </StaggerListItem>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">Parent ID</th>
                    <th scope="col" className="py-3 px-4">Parent Name</th>
                    <th scope="col" className="py-3 px-4">Linked Student(s)</th>
                    <th scope="col" className="py-3 px-4">Password</th>
                    <th scope="col" className="py-3 px-4">Phone</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {parents.map((p) => {
                    const linkedIds = p.linkedStudentIds?.length
                      ? p.linkedStudentIds
                      : p.linkedStudentId
                        ? [p.linkedStudentId]
                        : [];
                    const linkedText =
                      linkedIds
                        .map((id) => {
                          const stu = students.find((s) => s.id === id);
                          return stu ? `${stu.name} (${stu.id})` : id;
                        })
                        .join(', ') || '-';
                    const isSuspended = p.status === 'Suspended' || p.active === false;
                    const statusLabel = isSuspended ? 'Suspended' : 'Active';
                    const statusMeta = getGeneralStatusMeta(statusLabel);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-mono font-semibold text-[#2563EB] tabular-nums">{p.id}</td>
                        <td className="py-3 px-4 font-semibold text-[#0F2A44]">{p.name}</td>
                        <td className="py-3 px-4 text-[#475569]">
                          <div>{linkedText}</div>
                          <details className="mt-1">
                            <summary onClick={() => beginParentEdit(p)} className="cursor-pointer text-xs font-semibold text-[#2563EB]">Edit children</summary>
                            <div className="mt-2 space-y-1">{students.map((student) => <label key={student.id} className="flex items-center gap-1 text-xs"><input type="checkbox" checked={(parentEditIds[p.id] || p.linkedStudentIds || (p.linkedStudentId ? [p.linkedStudentId] : [])).includes(student.id)} onChange={(e) => setParentEditIds((prev) => { const current = prev[p.id] || p.linkedStudentIds || (p.linkedStudentId ? [p.linkedStudentId] : []); return { ...prev, [p.id]: e.target.checked ? [...current, student.id].slice(0, 6) : current.filter((id) => id !== student.id) }; })}/>{student.name}</label>)}</div>
                            <button type="button" disabled={busy || !(parentEditIds[p.id] || p.linkedStudentIds || (p.linkedStudentId ? [p.linkedStudentId] : [])).length} onClick={() => void saveParentLinks(p.id)} className={BUTTON_VARIANTS.primaryCompact + ' mt-2'}>Save</button>
                          </details>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#0F2A44]">
                          {formatMemberAccess(p.mustChangePassword, p.password, p.claimStatus)}
                        </td>
                        <td className="py-3 px-4 text-[#64748B] font-mono text-xs tabular-nums">{p.phone || '-'}</td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${statusMeta.badgeClass}`}>
                            <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{statusLabel}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button type="button" onClick={() => openMemberEdit(p)} className={BUTTON_VARIANTS.outlineCompact}>
                              <Pencil className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                              <span>Edit</span>
                            </button>
                            <button type="button" disabled={busy} onClick={() => handleToggleStatus(p.id)} className={BUTTON_VARIANTS.outlineCompact}>
                              {isSuspended ? 'Activate' : 'Suspend'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 5. CLASSES & TIMETABLE
  if (activePage === 'pr-classes') {
    const activeTimetableClass = selectedTimetableClass || classes[0]?.name || '';
    const classSlots = timetable.filter((t) => t.className === activeTimetableClass);

    const handleAddClass = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!clsName.trim() || busy) return;
      setActionError('');
      setBusy(true);
      const nameCopy = clsName.trim();
      try {
        await addClassRoom({
          name: nameCopy,
          grade: nameCopy.replace(/\D/g, '') || '10',
          section: 'A',
          classTeacherId: clsTeacherId,
          room: clsRoom || 'Room 101',
        });
        setSelectedTimetableClass(nameCopy);
        setClsName('');
        setClsRoom('');
        setPopup({
          open: true,
          title: 'Class Added',
          message: `${nameCopy} has been added to the campus schedule.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    const handleAddTimetableSlot = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!activeTimetableClass || !ttSubject.trim() || busy) return;
      setActionError('');
      setBusy(true);
      try {
        await addTimetableSlot({
          day: ttDay,
          period: Number(ttPeriod) || 1,
          time: ttTime.trim() || '08:30 - 09:15',
          className: activeTimetableClass,
          subject: ttSubject.trim(),
          teacherId: ttTeacherId,
          room: ttRoom.trim() || 'Room 101',
        });
        setTtSubject('');
        setPopup({
          open: true,
          title: 'Period Scheduled',
          message: `Added ${ttDay} Period ${ttPeriod} (${ttSubject.trim()}) for ${activeTimetableClass}.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {errorBanner}
        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <BookOpen className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Create Class Section</span>
          </h2>
          <form onSubmit={handleAddClass} className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-4 items-end'}`}>
            <div>
              <label htmlFor="pr-cls-name" className={TYPE.label}>Class Name</label>
              <input
                id="pr-cls-name"
                required
                value={clsName}
                onChange={(e) => setClsName(e.target.value)}
                placeholder="Class 10-A"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-cls-room" className={TYPE.label}>Room</label>
              <input
                id="pr-cls-room"
                value={clsRoom}
                onChange={(e) => setClsRoom(e.target.value)}
                placeholder="Room 205"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-cls-teacher" className={TYPE.label}>Class Teacher</label>
              <select
                id="pr-cls-teacher"
                value={clsTeacherId}
                onChange={(e) => setClsTeacherId(e.target.value)}
                className={CONTROLS.select}
              >
                {teachers.length === 0 ? (
                  <option value="">Unassigned (add teacher later)</option>
                ) : (
                  <>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>Teacher: {t.name}</option>
                    ))}
                    <option value="">Unassigned</option>
                  </>
                )}
              </select>
            </div>
            <PressButton
              type="submit"
              disabled={busy}
              className={`w-full ${BUTTON_VARIANTS.primary}`}
            >
              {busy ? 'Adding' : 'Add Class'}
            </PressButton>
          </form>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h3 className={`${TYPE.sectionTitle} flex items-center gap-2`}>
              <Calendar className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Weekly Timetable</span>
            </h3>
            {classes.length > 0 && (
              <div className={`flex items-center gap-1 p-1 bg-[#EFF3F8] rounded-lg ${isMobileView ? 'w-full overflow-x-auto' : ''}`}>
                {classes.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedTimetableClass(c.name)}
                    className={`px-3 py-1.5 min-h-9 rounded-md text-xs font-medium cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                      activeTimetableClass === c.name
                        ? 'bg-white text-[#0F2A44] font-semibold shadow-xs'
                        : 'text-[#475569] hover:text-[#0F2A44]'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {classes.length > 0 && (
            <form
              onSubmit={handleAddTimetableSlot}
              className={`${SURFACES.subCard} p-3.5 mb-4 grid gap-2.5 ${
                isMobileView ? 'grid-cols-1' : 'grid-cols-2 lg:grid-cols-6 items-end'
              }`}
            >
              <div>
                <label htmlFor="pr-tt-day" className={TYPE.label}>Day</label>
                <select
                  id="pr-tt-day"
                  value={ttDay}
                  onChange={(e) => setTtDay(e.target.value as TimetableSlot['day'])}
                  className={CONTROLS.select}
                >
                  {TIMETABLE_DAYS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pr-tt-time" className={TYPE.label}>Time</label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={ICON_STROKE_WIDTH} />
                  <input
                    id="pr-tt-time"
                    value={ttTime}
                    onChange={(e) => setTtTime(e.target.value)}
                    placeholder="08:30 - 09:15"
                    className={`${CONTROLS.input} pl-8 font-mono text-xs`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="pr-tt-subject" className={TYPE.label}>Subject</label>
                <input
                  id="pr-tt-subject"
                  required
                  value={ttSubject}
                  onChange={(e) => setTtSubject(e.target.value)}
                  placeholder="Mathematics"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label htmlFor="pr-tt-teacher" className={TYPE.label}>Teacher</label>
                <select
                  id="pr-tt-teacher"
                  value={ttTeacherId}
                  onChange={(e) => setTtTeacherId(e.target.value)}
                  className={CONTROLS.select}
                >
                  {teachers.length === 0 ? (
                    <option value="">Unassigned</option>
                  ) : (
                    teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="pr-tt-period" className={TYPE.label}>Period &amp; Room</label>
                <div className="flex gap-1.5">
                  <input
                    id="pr-tt-period"
                    type="number"
                    min={1}
                    max={10}
                    value={ttPeriod}
                    onChange={(e) => setTtPeriod(Number(e.target.value))}
                    className={`${CONTROLS.input} w-16 font-mono text-center`}
                    aria-label="Period number"
                  />
                  <input
                    value={ttRoom}
                    onChange={(e) => setTtRoom(e.target.value)}
                    placeholder="Room 101"
                    className={`${CONTROLS.input} flex-1`}
                    aria-label="Room"
                  />
                </div>
              </div>
              <PressButton
                type="submit"
                disabled={busy}
                className={`w-full ${BUTTON_VARIANTS.outlineCompact} min-h-11`}
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                <span>Add Period</span>
              </PressButton>
            </form>
          )}

          {classes.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              Create a class section above first to schedule weekly timetable periods.
            </div>
          ) : classSlots.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No timetable periods scheduled for {activeTimetableClass} yet.
            </div>
          ) : (
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
              {classSlots.map((slot, idx) => (
                <StaggerListItem key={slot.id} index={idx} className={`${SURFACES.subCard} p-3.5`}>
                  <div className="flex items-center justify-between text-xs font-medium text-[#2563EB]">
                    <span>{slot.day} · Period {slot.period}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#64748B] tabular-nums">{slot.time}</span>
                      <button
                        type="button"
                        aria-label="Delete timetable slot"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await deleteTimetableSlot(slot.id);
                          } catch (err) {
                            setActionError(formatFirestoreErrorMessage(err));
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="text-[#DC2626] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-[#0F2A44] mt-1">{slot.subject}</div>
                  <div className="text-xs text-[#64748B] mt-1">
                    {slot.teacherName} · {slot.room}
                  </div>
                </StaggerListItem>
              ))}
            </div>
          )}
        </div>

        {/* SUBJECTS DIRECTORY */}
        <div className={`${SURFACES.card} ${cardPad}`}>
          <h3 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <BookOpen className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Campus Subjects ({subjects.length})</span>
          </h3>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!subName.trim() || busy) return;
              setActionError('');
              setBusy(true);
              try {
                await addSubject({
                  name: subName.trim(),
                  code: subCode.trim(),
                  className: subClassName || 'All Classes',
                  teacherId: subTeacherId,
                });
                setSubName('');
                setSubCode('');
                setPopup({
                  open: true,
                  title: 'Subject Added',
                  message: `${subName.trim()} added to curriculum.`,
                });
              } catch (err) {
                setActionError(formatFirestoreErrorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
            className={`grid gap-2.5 mb-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-5 items-end'}`}
          >
            <div>
              <label htmlFor="pr-sub-name" className={TYPE.label}>Subject Name</label>
              <input
                id="pr-sub-name"
                required
                value={subName}
                onChange={(e) => setSubName(e.target.value)}
                placeholder="Physics"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-sub-code" className={TYPE.label}>Code</label>
              <input
                id="pr-sub-code"
                value={subCode}
                onChange={(e) => setSubCode(e.target.value)}
                placeholder="PHY-10"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-sub-class" className={TYPE.label}>Class</label>
              <select
                id="pr-sub-class"
                value={subClassName}
                onChange={(e) => setSubClassName(e.target.value)}
                className={CONTROLS.select}
              >
                <option value="All Classes">All Classes</option>
                {classes.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pr-sub-teacher" className={TYPE.label}>Lead Teacher</label>
              <select
                id="pr-sub-teacher"
                value={subTeacherId}
                onChange={(e) => setSubTeacherId(e.target.value)}
                className={CONTROLS.select}
              >
                <option value="">Unassigned</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <PressButton type="submit" disabled={busy} className={`w-full ${BUTTON_VARIANTS.outlineCompact} min-h-11`}>
              <Plus className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Add Subject</span>
            </PressButton>
          </form>

          {subjects.length === 0 ? (
            <div className={`${SURFACES.subCard} py-6 px-4 text-center text-xs text-[#64748B]`}>
              No subjects added yet.
            </div>
          ) : (
            <div className={`grid gap-2.5 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
              {subjects.map((sub) => (
                <div key={sub.id} className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-2`}>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A44] truncate">
                      {sub.name} <span className="font-mono text-xs text-[#2563EB]">({sub.code})</span>
                    </div>
                    <div className="text-xs text-[#64748B] truncate">
                      {sub.className || 'All Classes'} · {sub.teacherName || 'Unassigned'}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Delete subject"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await deleteSubject(sub.id);
                      } catch (err) {
                        setActionError(formatFirestoreErrorMessage(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="text-[#DC2626] hover:text-[#B91C1C] p-1 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 6. ATTENDANCE & ACADEMICS OVERVIEW
  if (activePage === 'pr-academics') {
    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {errorBanner}
        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <Calendar className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Examinations Schedule ({exams.length})</span>
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!examName.trim() || !examSubject.trim() || busy) return;
              setActionError('');
              setBusy(true);
              try {
                await addExam({
                  name: examName.trim(),
                  className: examClassName || classes[0]?.name || 'General',
                  subject: examSubject.trim(),
                  examDate: examDate || todayIsoDate(),
                  totalMarks: Number(examTotalMarks) || 100,
                });
                setExamName('');
                setExamSubject('');
                setPopup({
                  open: true,
                  title: 'Exam Scheduled',
                  message: `${examName.trim()} (${examSubject.trim()}) added for ${examClassName || 'campus'}.`,
                });
              } catch (err) {
                setActionError(formatFirestoreErrorMessage(err));
              } finally {
                setBusy(false);
              }
            }}
            className={`grid gap-2.5 mb-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-6 items-end'}`}
          >
            <div className="sm:col-span-2">
              <label htmlFor="pr-exm-name" className={TYPE.label}>Exam Title</label>
              <input
                id="pr-exm-name"
                required
                value={examName}
                onChange={(e) => setExamName(e.target.value)}
                placeholder="Mid-Term 2026"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-exm-class" className={TYPE.label}>Class</label>
              <select
                id="pr-exm-class"
                value={examClassName}
                onChange={(e) => setExamClassName(e.target.value)}
                className={CONTROLS.select}
              >
                {classes.length === 0 ? (
                  <option value="General">General</option>
                ) : (
                  classes.map((c) => (
                    <option key={c.id} value={c.name}>{c.name}</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="pr-exm-sub" className={TYPE.label}>Subject</label>
              <input
                id="pr-exm-sub"
                required
                value={examSubject}
                onChange={(e) => setExamSubject(e.target.value)}
                placeholder="Mathematics"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-exm-date" className={TYPE.label}>Date &amp; Max</label>
              <div className="flex gap-1.5">
                <input
                  id="pr-exm-date"
                  type="date"
                  value={examDate}
                  onChange={(e) => setExamDate(e.target.value)}
                  className={`${CONTROLS.input} flex-1 text-xs`}
                />
                <input
                  type="number"
                  min={10}
                  max={1000}
                  value={examTotalMarks}
                  onChange={(e) => setExamTotalMarks(Number(e.target.value))}
                  aria-label="Total marks"
                  className={`${CONTROLS.input} w-16 font-mono text-center`}
                />
              </div>
            </div>
            <PressButton type="submit" disabled={busy} className={`w-full ${BUTTON_VARIANTS.primary}`}>
              <Plus className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Add Exam</span>
            </PressButton>
          </form>

          {exams.length === 0 ? (
            <div className={`${SURFACES.subCard} py-6 px-4 text-center text-xs text-[#64748B]`}>
              No exams scheduled yet.
            </div>
          ) : (
            <div className="space-y-2">
              {exams.map((ex) => {
                const statusMeta = getGeneralStatusMeta(ex.status === 'Completed' ? 'Paid' : 'Pending');
                return (
                  <div key={ex.id} className={`${SURFACES.subCard} p-3 flex flex-wrap items-center justify-between gap-2`}>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F2A44]">
                        {ex.name} · {ex.subject}
                      </div>
                      <div className="text-xs text-[#64748B] tabular-nums">
                        {ex.className} · {ex.examDate} · Total {ex.totalMarks} marks
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-medium ${statusMeta.badgeClass}`}>{ex.status}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleExamStatus(ex.id)}
                        className={BUTTON_VARIANTS.outlineCompact}
                      >
                        {ex.status === 'Scheduled' ? 'Mark Completed' : 'Reopen'}
                      </button>
                      <button
                        type="button"
                        aria-label="Delete exam"
                        disabled={busy}
                        onClick={() => deleteExam(ex.id)}
                        className="text-[#DC2626] hover:text-[#B91C1C] p-1 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className={`${TYPE.sectionTitle} flex items-center gap-2`}>
              <ClipboardCheck className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Recent Daily Attendance Register</span>
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              {ATTENDANCE_STATUS_ORDER.map((statusKey) => {
                const meta = ATTENDANCE_STATUS_META[statusKey];
                const StatusIcon = meta.icon;
                return (
                  <span
                    key={statusKey}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${meta.textClass}`}
                  >
                    <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>{meta.label}</span>
                  </span>
                );
              })}
            </div>
          </div>

          {attendance.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No attendance records logged yet.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {attendance.slice(0, 12).map((a, idx) => {
                const attMeta = ATTENDANCE_STATUS_META[a.status] || ATTENDANCE_STATUS_META.Present;
                const AttIcon = attMeta.icon;
                return (
                  <StaggerListItem key={a.id} index={idx} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#0F2A44] truncate">{a.studentName}</div>
                      <div className="text-xs text-[#64748B]">
                        {a.className} · <span className="font-mono tabular-nums">{a.date}</span>
                      </div>
                    </div>
                    <span className={`inline-flex items-center gap-1 text-xs font-medium shrink-0 ${attMeta.textClass}`}>
                      <AttIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>{a.status}</span>
                    </span>
                  </StaggerListItem>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">Date</th>
                    <th scope="col" className="py-3 px-4">Student</th>
                    <th scope="col" className="py-3 px-4">Class</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Marked By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {attendance.slice(0, 12).map((a) => {
                    const attMeta = ATTENDANCE_STATUS_META[a.status] || ATTENDANCE_STATUS_META.Present;
                    const AttIcon = attMeta.icon;
                    return (
                      <tr key={a.id}>
                        <td className="py-3 pr-4 font-mono text-xs text-[#64748B] tabular-nums">{a.date}</td>
                        <td className="py-3 px-4 font-semibold text-[#0F2A44]">
                          {a.studentName} <span className="font-mono text-xs text-[#64748B]">({a.studentId})</span>
                        </td>
                        <td className="py-3 px-4 text-[#475569]">{a.className}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${attMeta.textClass}`}
                          >
                            <AttIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{a.status}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right font-mono text-xs text-[#64748B]">{a.markedBy}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <Award className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Examination Results</span>
          </h2>
          {marks.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No exam marks published yet.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {marks.map((m, idx) => (
                <StaggerListItem key={m.id} index={idx} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F2A44]">{m.studentName}</span>
                    <span className="font-mono text-sm font-semibold text-[#2563EB] tabular-nums">
                      {m.obtained}/{m.total} ({m.grade})
                    </span>
                  </div>
                  <div className="text-xs text-[#64748B] mt-1">{m.subject} · {m.remarks}</div>
                </StaggerListItem>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">Student</th>
                    <th scope="col" className="py-3 px-4">Subject</th>
                    <th scope="col" className="py-3 px-4 text-right">Marks</th>
                    <th scope="col" className="py-3 px-4">Grade</th>
                    <th scope="col" className="py-3 pl-4">Teacher Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {marks.map((m) => (
                    <tr key={m.id}>
                      <td className="py-3 pr-4 font-semibold text-[#0F2A44]">{m.studentName}</td>
                      <td className="py-3 px-4 text-[#475569]">{m.subject}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                        {m.obtained}/{m.total}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#2563EB]">{m.grade}</td>
                      <td className="py-3 pl-4 text-[#475569]">{m.remarks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // STAFF ATTENDANCE — Principal managed
  if (activePage === 'pr-staff-attendance') {
    const todayRows = teacherAttendance.filter((entry) => entry.date === staffDate);
    const setStatus = (teacherId: string, status: 'Present' | 'Absent' | 'Late' | 'Leave') =>
      setStaffStatuses((prev) => ({ ...prev, [teacherId]: status }));
    const save = async () => {
      setBusy(true); setActionError('');
      try {
        await markTeacherAttendance(staffDate, teachers.map((teacher) => ({
          teacherId: teacher.id, teacherUid: teacher.uid || '', teacherName: teacher.name,
          status: staffStatuses[teacher.id] || (todayRows.find((row) => row.teacherId === teacher.id)?.status || 'Present'),
        })));
        setPopup({ open: true, title: 'Attendance Saved', message: 'Staff attendance has been saved.' });
      } catch (err) { setActionError(formatFirestoreErrorMessage(err)); }
      finally { setBusy(false); }
    };
    return <div className="space-y-4">{errorBanner}
      <div className={`${SURFACES.card} ${cardPad}`}>
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className={TYPE.sectionTitle}>Staff Attendance</h2><p className={TYPE.helper}>Daily attendance for all teachers</p></div>
          <input aria-label="Attendance date" type="date" value={staffDate} onChange={(e) => setStaffDate(e.target.value)} className={CONTROLS.input + ' max-w-48'} />
        </div>
        {teachers.length === 0 ? <p className="py-8 text-center text-sm text-[#64748B]">No teachers registered.</p> :
          <div className="mt-4 divide-y divide-slate-100">{teachers.map((teacher) => {
            const current = staffStatuses[teacher.id] || todayRows.find((row) => row.teacherId === teacher.id)?.status || 'Present';
            return <div key={teacher.id} className="py-3 flex flex-wrap items-center justify-between gap-2"><div><div className="text-sm font-semibold text-[#0F2A44]">{teacher.name}</div><div className="text-xs text-[#64748B]">{teacher.id} · {teacher.subject || 'Teacher'}</div></div>
              <select aria-label={`Attendance for ${teacher.name}`} value={current} onChange={(e) => setStatus(teacher.id, e.target.value as 'Present' | 'Absent' | 'Late' | 'Leave')} className={CONTROLS.select + ' max-w-36'}>
                {['Present','Absent','Late','Leave'].map((status) => <option key={status}>{status}</option>)}
              </select></div>;
          })}</div>}
        <PressButton type="button" disabled={busy || teachers.length === 0} onClick={save} className={BUTTON_VARIANTS.primary}>{busy ? 'Saving' : 'Save Attendance'}</PressButton>
      </div>
      <div className={`${SURFACES.card} ${cardPad}`}><h3 className={TYPE.sectionTitle}>Monthly Summary</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">{teachers.map((teacher) => {
          const rows = teacherAttendance.filter((entry) => entry.teacherId === teacher.id && entry.date.startsWith(staffDate.slice(0,7)));
          return <div key={teacher.id} className={`${SURFACES.subCard} p-3 text-xs`}><strong>{teacher.name}</strong><div className="mt-1 text-[#64748B]">Present {rows.filter((x) => x.status === 'Present').length} · Absent {rows.filter((x) => x.status === 'Absent').length} · Late {rows.filter((x) => x.status === 'Late').length} · Leave {rows.filter((x) => x.status === 'Leave').length}</div></div>;
        })}</div>
      </div><SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
    </div>;
  }

  // PAYROLL — monthly salary register
  if (activePage === 'pr-payroll') {
    const teacher = teachers.find((item) => item.id === salaryTeacherId) || teachers[0];
    const absentDays = teacher ? teacherAttendance.filter((entry) => entry.teacherId === teacher.id && entry.date.startsWith(salaryMonth) && entry.status === 'Absent').length : 0;
    const absentDeduction = Math.round((salaryAbsentRate || salaryBase / 30) * absentDays);
    const net = Math.max(0, salaryBase + salaryAllowances - salaryDeductions - absentDeduction - salaryAdvances - salaryOther);
    const saveSalary = async (e: React.FormEvent) => {
      e.preventDefault(); if (!teacher) return;
      setBusy(true); setActionError('');
      try {
        await saveTeacherSalary({ teacherId: teacher.id, teacherUid: teacher.uid || '', teacherName: teacher.name, month: salaryMonth, baseSalary: salaryBase, allowances: salaryAllowances, deductions: salaryDeductions, absentDays, absentDeduction, advances: salaryAdvances, otherDeductions: salaryOther });
        setPopup({ open: true, title: 'Salary Saved', message: `Net salary: PKR ${net.toLocaleString()}` });
      } catch (err) { setActionError(formatFirestoreErrorMessage(err)); }
      finally { setBusy(false); }
    };
    return <div className="space-y-4">{errorBanner}
      <div className={`${SURFACES.card} ${cardPad}`}><h2 className={TYPE.sectionTitle}>Monthly Payroll</h2><p className={TYPE.helper}>Calculate and manage teacher salaries</p>
        <form onSubmit={saveSalary} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div><label className={TYPE.label}>Teacher</label><select value={teacher?.id || ''} onChange={(e) => setSalaryTeacherId(e.target.value)} className={CONTROLS.select}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.id})</option>)}</select></div>
          <div><label className={TYPE.label}>Month</label><input type="month" value={salaryMonth} onChange={(e) => setSalaryMonth(e.target.value)} className={CONTROLS.input}/></div>
          {[[salaryBase,setSalaryBase,'Base Salary'],[salaryAllowances,setSalaryAllowances,'Allowances'],[salaryDeductions,setSalaryDeductions,'Deductions'],[salaryAdvances,setSalaryAdvances,'Advances'],[salaryOther,setSalaryOther,'Other Deductions']].map(([value,setter,label]) => <div key={String(label)}><label className={TYPE.label}>{String(label)} (PKR)</label><input type="number" min="0" value={Number(value)} onChange={(e) => (setter as (v:number)=>void)(Number(e.target.value))} className={CONTROLS.input}/></div>)}
          <div><label className={TYPE.label}>Absent deduction per day (PKR, 0 = auto)</label><input type="number" min="0" value={salaryAbsentRate} onChange={(e) => setSalaryAbsentRate(Number(e.target.value))} className={CONTROLS.input}/></div>
          <div className={SURFACES.subCard + ' p-3 text-xs'}><div>Absent days: <strong>{absentDays}</strong></div><div>Absent deduction: <strong>PKR {absentDeduction.toLocaleString()}</strong></div><div className="mt-2 text-lg font-bold text-[#0F2A44]">Net: PKR {net.toLocaleString()}</div></div>
          <PressButton type="submit" disabled={busy || !teacher} className={BUTTON_VARIANTS.primary}>Save Salary</PressButton>
        </form>
      </div>
      <div className={`${SURFACES.card} ${cardPad}`}><h3 className={TYPE.sectionTitle}>Salary Register</h3>
        {salaries.filter((row) => row.month === salaryMonth).map((row) => <div key={row.id} className="border-b border-slate-100 py-3 flex flex-wrap items-center justify-between gap-2"><div><strong className="text-sm text-[#0F2A44]">{row.teacherName}</strong><div className="text-xs text-[#64748B]">{row.month} · PKR {row.netSalary.toLocaleString()} · {row.status}</div></div><div className="flex gap-2"><button type="button" onClick={() => window.print()} className={BUTTON_VARIANTS.outlineCompact}>Print Slip</button>{row.status !== 'Paid' && <button type="button" onClick={async () => { try { await markSalaryPaid(row.id); } catch (err) { setActionError(formatFirestoreErrorMessage(err)); } }} className={BUTTON_VARIANTS.successCompact}>Mark Paid</button>}</div></div>)}
      </div><SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
    </div>;
  }

  // SCHOOL HOMEWORK — read-only overview
  if (activePage === 'pr-homework') {
    const schoolHomework = homework.filter((item) => item.schoolId === schoolId &&
      (homeworkClassFilter === 'All' || item.className === homeworkClassFilter) &&
      (homeworkTeacherFilter === 'All' || item.assignedBy === homeworkTeacherFilter));
    return <div className={SURFACES.card + ' ' + cardPad}><h2 className={TYPE.sectionTitle}>School Homework</h2><p className={TYPE.helper}>Read-only overview of all homework assigned across your school</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div><label className={TYPE.label}>Filter by class</label><select value={homeworkClassFilter} onChange={(e) => setHomeworkClassFilter(e.target.value)} className={CONTROLS.select}><option>All</option>{classes.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></div>
        <div><label className={TYPE.label}>Filter by teacher</label><select value={homeworkTeacherFilter} onChange={(e) => setHomeworkTeacherFilter(e.target.value)} className={CONTROLS.select}><option>All</option>{teachers.map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}</select></div>
      </div>
      <div className="mt-4 space-y-2">{schoolHomework.length ? schoolHomework.map((item) => <div key={item.id} className={SURFACES.subCard + ' p-3'}><div className="flex justify-between gap-2"><strong className="text-sm text-[#0F2A44]">{item.title}</strong><span className="text-xs text-[#64748B]">{item.dueDate}</span></div><div className="text-xs text-[#64748B] mt-1">{item.className} · {item.subject} · {item.assignedBy}</div><p className="text-xs text-[#475569] mt-2">{item.description}</p></div>) : <p className="py-8 text-center text-xs text-[#64748B]">No homework matches these filters.</p>}</div>
    </div>;
  }

  // 7. FEES & FINANCE MANAGEMENT
  if (activePage === 'pr-fees') {
    const paidSum = fees.filter((f) => f.status === 'Paid').reduce((s, f) => s + f.amount, 0);
    const pendingSum = fees.filter((f) => f.status !== 'Paid').reduce((s, f) => s + f.amount, 0);

    const handleCreateChallan = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!feeStudentId || busy) return;
      setActionError('');
      setBusy(true);
      try {
        await createFeeChallan({
          studentId: feeStudentId,
          month: feeMonth,
          amount: Number(feeAmount) || 8500,
          dueDate: feeDueDate || defaultDueDate(),
        });
        setPopup({
          open: true,
          title: 'Fee Challan Issued',
          message: `Challan for ${feeMonth} issued and synced to Student & Parent app.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    const handlePayFee = async (feeId: string) => {
      if (busy) return;
      setActionError('');
      setBusy(true);
      try {
        await payFeeChallan(feeId, 'Cash');
        setPopup({
          open: true,
          title: 'Fee Settled',
          message: 'Fee challan status updated and payment receipt recorded.',
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {errorBanner}
        <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1 min-[360px]:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 gap-4'}`}>
          <StaggerCard index={0} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0`}>
            <div className="text-xs font-medium text-[#475569]">Fees Collected</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#16A34A] mt-1.5`}>
              <AnimatedCounter value={paidSum} prefix="PKR " />
            </div>
          </StaggerCard>
          <StaggerCard index={1} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0`}>
            <div className="text-xs font-medium text-[#475569]">Outstanding Dues</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#D97706] mt-1.5`}>
              <AnimatedCounter value={pendingSum} prefix="PKR " />
            </div>
          </StaggerCard>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <CreditCard className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Issue New Fee Challan</span>
          </h2>
          <form onSubmit={handleCreateChallan} className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-5 items-end'}`}>
            <div>
              <label htmlFor="pr-fee-student" className={TYPE.label}>Student</label>
              <select
                id="pr-fee-student"
                disabled={students.length === 0}
                value={feeStudentId}
                onChange={(e) => setFeeStudentId(e.target.value)}
                className={CONTROLS.select}
              >
                {students.length === 0 ? (
                  <option value="">Enroll a student first</option>
                ) : (
                  students.map((s) => (
                    <option key={s.id} value={s.id}>{s.name} ({s.id})</option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label htmlFor="pr-fee-month" className={TYPE.label}>Billing Month</label>
              <input
                id="pr-fee-month"
                required
                value={feeMonth}
                onChange={(e) => setFeeMonth(e.target.value)}
                placeholder="Billing Month"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-fee-amount" className={TYPE.label}>Amount (PKR)</label>
              <input
                id="pr-fee-amount"
                type="number"
                min={1}
                required
                value={feeAmount}
                onChange={(e) => setFeeAmount(Number(e.target.value))}
                className={`${CONTROLS.input} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="pr-fee-due" className={TYPE.label}>Due Date</label>
              <input
                id="pr-fee-due"
                type="date"
                required
                value={feeDueDate}
                onChange={(e) => setFeeDueDate(e.target.value)}
                className={CONTROLS.input}
              />
            </div>
            <PressButton
              type="submit"
              disabled={busy || students.length === 0}
              className={`w-full ${BUTTON_VARIANTS.primary}`}
            >
              {busy ? 'Issuing' : 'Generate Challan'}
            </PressButton>
          </form>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h3 className={`${TYPE.sectionTitle} mb-4`}>Student Fee Ledger</h3>
          {fees.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No fee challans recorded yet.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {fees.slice(0, feesLimit).map((f, idx) => {
                const feeMeta = getGeneralStatusMeta(f.status);
                const FeeIcon = feeMeta.icon;
                return (
                  <StaggerListItem key={f.id} index={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#0F2A44]">{f.studentName}</div>
                        <div className="text-xs text-[#64748B]">
                          {f.month} · <span className="font-mono">{f.invoiceNo}</span>
                        </div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${feeMeta.badgeClass}`}>
                        <FeeIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{f.status}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-sm font-semibold text-[#0F2A44] tabular-nums">
                        PKR {f.amount.toLocaleString()}
                      </span>
                      {f.status !== 'Paid' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handlePayFee(f.id)}
                          className={BUTTON_VARIANTS.successCompact}
                        >
                          Mark Paid
                        </button>
                      ) : (
                        <span className="text-xs font-medium text-[#64748B]">Paid {f.paidAt}</span>
                      )}
                    </div>
                  </StaggerListItem>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">Invoice</th>
                    <th scope="col" className="py-3 px-4">Student</th>
                    <th scope="col" className="py-3 px-4">Month</th>
                    <th scope="col" className="py-3 px-4 text-right">Amount</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {fees.slice(0, feesLimit).map((f) => {
                    const feeMeta = getGeneralStatusMeta(f.status);
                    const FeeIcon = feeMeta.icon;
                    return (
                      <tr key={f.id}>
                        <td className="py-3 pr-4 font-mono text-xs text-[#64748B] tabular-nums">{f.invoiceNo}</td>
                        <td className="py-3 px-4 font-semibold text-[#0F2A44]">
                          {f.studentName} <span className="font-mono text-xs text-[#64748B]">({f.studentId})</span>
                        </td>
                        <td className="py-3 px-4 text-[#475569]">{f.month}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">PKR {f.amount.toLocaleString()}</td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${feeMeta.badgeClass}`}
                          >
                            <FeeIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{f.status}</span>
                          </span>
                        </td>
                        <td className="py-3 pl-4 text-right">
                          {f.status !== 'Paid' ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handlePayFee(f.id)}
                              className={BUTTON_VARIANTS.successCompact}
                            >
                              Mark Paid
                            </button>
                          ) : (
                            <span className="text-xs font-medium text-[#64748B]">Paid {f.paidAt}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {fees.length > feesLimit && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setFeesLimit((prev) => prev + 25)}
                className={BUTTON_VARIANTS.outlineCompact}
              >
                Show more (+25)
              </button>
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 8. NOTICES & PRINCIPAL PASSWORD RESET DESK
  const schoolMembers = users.filter(
    (u) => u.role === UserRole.TEACHER || u.role === UserRole.STUDENT || u.role === UserRole.PARENT
  );

  const handlePublishNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim() || busy) return;
    setActionError('');
    setBusy(true);
    try {
      await addNotice({
        title: noticeTitle,
        body: noticeBody,
        audience: noticeAudience,
        priority: 'Important',
      });
      setNoticeTitle('');
      setNoticeBody('');
      setPopup({
        open: true,
        title: 'Notice Published',
        message: 'School notice is now live on Teacher, Student, and Parent mobile apps.',
      });
    } catch (err) {
      setActionError(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveReset = async (reqId: string) => {
    if (busy) return;
    setActionError('');
    setBusy(true);
    try {
      const res = await approvePasswordReset(reqId);
      if (res) {
        setResetBox(res);
        setPopup({
          open: true,
          title: res.requiresBlazeAdminSdk
            ? 'Password Reset Requires Blaze Admin SDK'
            : 'Temporary Password Retrieved',
          message:
            res.message ||
            `Temporary password ${res.newPassword} is active for ${res.userId}.`,
        });
      }
    } catch (err) {
      setActionError(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDirectReset = async (memberId: string) => {
    if (busy) return;
    setActionError('');
    setBusy(true);
    try {
      const res = await directResetUserPassword(memberId);
      if (res) {
        setResetBox(res);
        setPopup({
          open: true,
          title: res.requiresBlazeAdminSdk
            ? 'Password Reset Notice'
            : 'Temporary Password Retrieved',
          message:
            res.message ||
            `Share temporary password ${res.newPassword} with ${res.userId} for first login.`,
        });
      }
    } catch (err) {
      setActionError(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
      {errorBanner}
      {resetBox && resetBox.newPassword && !resetBox.requiresBlazeAdminSdk && (
        <AutoCredentialBox
          userId={resetBox.userId}
          password={resetBox.newPassword}
          label={`Initial Temporary Password for ${resetBox.userId}`}
        />
      )}

      {resetBox && (!resetBox.newPassword || resetBox.requiresBlazeAdminSdk) && (
        <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" strokeWidth={ICON_STROKE_WIDTH} />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#0F2A44]">
              Credential Lookup: {resetBox.userId}
            </div>
            <p className="text-xs text-[#475569] mt-1 leading-relaxed">
              {resetBox.message ||
                'This account has already changed its password. Direct server-side reset requires deploying the Blaze-plan Cloud Function (adminResetUserPassword).'}
            </p>
          </div>
        </div>
      )}

      <div className={`grid gap-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2 gap-6'}`}>
        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-1 flex items-center gap-2`}>
            <KeyRound className="w-5 h-5 text-[#D97706]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Password Reset Requests</span>
          </h2>
          <p className={`${TYPE.helper} mb-4`}>
            Resolve reset requests, view unclaimed temporary passwords, or trigger Blaze Admin reset when deployed
          </p>

          {principalResets.length === 0 ? (
            <div className={`${SURFACES.subCard} py-6 px-4 text-center text-xs text-[#64748B]`}>
              No pending reset requests from teachers, students, or parents.
            </div>
          ) : (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {principalResets.map((req) => (
                <div key={req.id} className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A44]">
                      {req.userName} <span className="font-mono text-xs text-[#2563EB]">({req.userId})</span>
                    </div>
                    <p className="text-xs text-[#64748B] mt-0.5">{req.reason}</p>
                  </div>
                  {req.status === 'Pending' ? (
                    <PressButton
                      type="button"
                      disabled={busy}
                      onClick={() => handleApproveReset(req.id)}
                      className={`${isMobileView ? 'w-full' : ''} ${BUTTON_VARIANTS.primaryCompact}`}
                    >
                      Resolve Reset
                    </PressButton>
                  ) : (
                    <span className="text-xs font-mono font-medium text-[#15803D]">
                      {req.newGeneratedPassword || 'Completed'}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-[#0F2A44]/[0.08]">
            <div className="text-xs font-medium text-[#475569] mb-2.5">Quick Reset Any School User</div>
            {schoolMembers.length === 0 ? (
              <p className="text-xs text-[#64748B]">No campus members enrolled yet.</p>
            ) : (
              <div className={`grid gap-2 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {schoolMembers.slice(0, 6).map((m) => (
                  <div key={m.id} className={`${SURFACES.subCard} flex items-center justify-between px-3 py-2 text-xs`}>
                    <span className="truncate font-medium text-[#0F2A44]">
                      {m.id} · {m.name}
                    </span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDirectReset(m.id)}
                      className="text-[#2563EB] font-medium hover:underline ml-2 cursor-pointer shrink-0 min-h-7 px-1.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                    >
                      Reset
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <Megaphone className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Post School Notice</span>
          </h2>
          <form onSubmit={handlePublishNotice} className="space-y-3.5">
            <div>
              <label htmlFor="pr-notice-audience" className={TYPE.label}>Target Audience</label>
              <select
                id="pr-notice-audience"
                value={noticeAudience}
                onChange={(e) => setNoticeAudience(e.target.value as 'All' | 'Teachers' | 'Students' | 'Parents')}
                className={CONTROLS.select}
              >
                <option value="All">All (Teachers, Students &amp; Parents)</option>
                <option value="Teachers">Teachers Only</option>
                <option value="Students">Students Only</option>
                <option value="Parents">Parents Only</option>
              </select>
            </div>
            <div>
              <label htmlFor="pr-notice-title" className={TYPE.label}>Notice Title</label>
              <input
                id="pr-notice-title"
                required
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="Notice Title"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="pr-notice-body" className={TYPE.label}>Notice Details</label>
              <textarea
                id="pr-notice-body"
                required
                rows={3}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Notice details"
                className={CONTROLS.textarea}
              />
            </div>
            <PressButton
              type="submit"
              disabled={busy}
              className={`w-full ${BUTTON_VARIANTS.primary}`}
            >
              {busy ? 'Publishing' : 'Publish School Notice'}
            </PressButton>
          </form>

          <div className="mt-5 pt-4 border-t border-[#0F2A44]/[0.08] space-y-2.5">
            {notices.length === 0 ? (
              <p className="text-xs text-[#64748B] text-center py-3">No notices published yet.</p>
            ) : (
              notices.slice(0, 3).map((n) => (
                <div key={n.id} className={`${SURFACES.subCard} p-3`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#0F2A44]">
                    <span>{n.title}</span>
                    <span className={`text-xs font-medium shrink-0 ${n.audience === 'All' ? SEMANTIC_BADGES.primary : SEMANTIC_BADGES.neutral}`}>
                      {n.audience}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] mt-1">{n.body}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
      <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
    </div>
  );
};
