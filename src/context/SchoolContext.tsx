import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  clearAllUserCaches,
  type CacheScope,
  type SyncStatus,
} from '../lib/localFirstStorage';
import {
  User as FirebaseUser,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  buildSyntheticEmail,
  db,
  formatAuthError,
  formatFirestoreErrorMessage,
  getProvisioningAuth,
  getSuperAdminCodeForEmail,
  handleFirestoreError,
  getUserProfile,
  isSuperAdminEmail,
  sha256Hex,
  uploadFileToStorage,
} from '../lib/firebase';
import {
  uploadHomeworkAttachment,
  uploadHomeworkSubmission as uploadHomeworkSubmissionFile,
} from '../lib/homeworkFiles';
import {
  markSessionBiometricUnlocked,
  updateBiometricEncryptedPassword,
} from '../lib/biometric';
import { BLUEPRINT_LIMITS, sanitizeId, sanitizeString, todayIsoDate } from '../lib/validation';
import {
  AttendanceEntry,
  AuditLog,
  ChatMessage,
  ClassRoom,
  ExamItem,
  ExamMark,
  FeeChallan,
  HomeworkItem,
  HomeworkSubmission,
  NoticeItem,
  PasswordResetRequest,
  PaymentRecord,
  PlatformSettings,
  PlatformType,
  School,
  SubjectItem,
  TimetableSlot,
  TeacherAttendanceEntry,
  TeacherSalary,
  UserAccount,
  UserRole,
} from '../types';

export function detectRoleFromId(rawId: string): UserRole | null {
  const id = rawId.trim().toUpperCase();
  if (id.startsWith('SUP')) return UserRole.SUPER_ADMIN;
  if (id.startsWith('PRI')) return UserRole.PRINCIPAL;
  if (id.startsWith('TCH')) return UserRole.TEACHER;
  if (id.startsWith('STD')) return UserRole.STUDENT;
  if (id.startsWith('PRT')) return UserRole.PARENT;
  return null;
}

export function getPlatformForRole(role: UserRole): PlatformType {
  return role === UserRole.SUPER_ADMIN || role === UserRole.PRINCIPAL
    ? 'WEB_DESKTOP'
    : 'MOBILE_APP';
}

export function getRoleLabel(role: UserRole): string {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return 'Super Admin · Web & Mobile';
    case UserRole.PRINCIPAL:
      return 'Principal · Web & Mobile';
    case UserRole.TEACHER:
      return 'Teacher · Mobile App';
    case UserRole.STUDENT:
      return 'Student · Mobile App';
    case UserRole.PARENT:
      return 'Parent · Mobile App';
  }
}

export function getRolePrefix(role: UserRole): string {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return 'SUP';
    case UserRole.PRINCIPAL:
      return 'PRI';
    case UserRole.TEACHER:
      return 'TCH';
    case UserRole.STUDENT:
      return 'STD';
    case UserRole.PARENT:
      return 'PRT';
  }
}

function formatTs(val: unknown): string {
  if (!val) return todayIsoDate();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) {
    return val.toDate().toISOString().slice(0, 10);
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = Number((val as { seconds: unknown }).seconds);
    if (!Number.isNaN(secs)) {
      return new Date(secs * 1000).toISOString().slice(0, 10);
    }
  }
  return todayIsoDate();
}

function formatDateTimeTs(val: unknown): string {
  if (!val) return new Date().toLocaleString();
  if (typeof val === 'string') return val;
  if (val instanceof Timestamp) {
    return val.toDate().toLocaleString();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    const secs = Number((val as { seconds: unknown }).seconds);
    if (!Number.isNaN(secs)) {
      return new Date(secs * 1000).toLocaleString();
    }
  }
  return new Date().toLocaleString();
}

function toSchoolCode(name: string, city: string): string {
  const n = name.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'SCH';
  const c = city.replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'CTY';
  const suffix = Math.floor(10 + Math.random() * 89);
  return `${n}-${c}-${suffix}`;
}

interface EnrollmentDoc {
  memberCode: string;
  schoolId: string;
  principalUid: string;
  role: UserRole;
  name: string;
  activationHash: string;
  claimStatus: 'Unclaimed' | 'Claimed';
  claimedByUid?: string;
  subject?: string;
  assignedClasses?: string[];
  className?: string;
  rollNumber?: string;
  linkedStudentId?: string;
  linkedStudentIds?: string[];
  createdAt?: unknown;
}

interface InviteSecretDoc {
  memberCode: string;
  schoolId: string;
  activationCode: string;
}

export interface PasswordResetResult {
  userId: string;
  newPassword: string;
  requiresBlazeAdminSdk?: boolean;
  message?: string;
}

interface SchoolContextValue {
  authReady: boolean;
  loadingData: boolean;
  firebaseUser: FirebaseUser | null;
  currentUser: UserAccount | null;
  schools: School[];
  users: UserAccount[];
  classes: ClassRoom[];
  subjects: SubjectItem[];
  timetable: TimetableSlot[];
  attendance: AttendanceEntry[];
  teacherAttendance: TeacherAttendanceEntry[];
  salaries: TeacherSalary[];
  homework: HomeworkItem[];
  homeworkSubmissionUrls: Record<string, string>;
  homeworkSubmissionFeedbacks: Record<string, string>;
  exams: ExamItem[];
  marks: ExamMark[];
  fees: FeeChallan[];
  payments: PaymentRecord[];
  notices: NoticeItem[];
  messages: ChatMessage[];
  resetRequests: PasswordResetRequest[];
  logs: AuditLog[];
  platformSettings: PlatformSettings;

  loginWithUserId: (identifier: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ ok: boolean; error?: string }>;
  resendVerificationEmail: () => Promise<{ ok: boolean; error?: string }>;
  refreshVerificationStatus: () => Promise<{ verified: boolean; error?: string }>;
  logout: () => Promise<void>;
  changePassword: (userId: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  updateUserAvatar: (file: File) => Promise<string>;
  previewNextCredentials: (role: UserRole) => { id: string; password: string };
  addAutoUser: (input: {
    role: UserRole;
    name: string;
    schoolId?: string;
    phone?: string;
    subject?: string;
    assignedClasses?: string[];
    className?: string;
    sectionName?: string;
    rollNumber?: string;
    linkedStudentId?: string;
    linkedStudentIds?: string[];
  }) => Promise<UserAccount>;
  updateParentChildren: (parentId: string, studentIds: string[]) => Promise<void>;
  toggleUserStatus: (userId: string) => Promise<void>;
  updateMemberDetails: (
    userId: string,
    patch: {
      name?: string;
      subject?: string;
      assignedClasses?: string[];
      className?: string;
      sectionName?: string;
      rollNumber?: string;
      linkedStudentIds?: string[];
    }
  ) => Promise<void>;
  addSchool: (input: { name: string; city: string; plan: School['plan'] }) => Promise<School>;
  toggleSchoolStatus: (schoolId: string) => Promise<void>;
  markSchoolBillingPaid: (schoolId: string) => Promise<void>;
  submitResetRequest: (
    userId: string,
    reason: string
  ) => Promise<{ ok: boolean; authority?: string; error?: string }>;
  markTeacherAttendance: (date: string, records: { teacherId: string; teacherUid: string; teacherName: string; status: TeacherAttendanceEntry['status'] }[]) => Promise<void>;
  saveTeacherSalary: (input: Omit<TeacherSalary, 'id' | 'schoolId' | 'principalUid' | 'netSalary' | 'status' | 'paidAt'>) => Promise<void>;
  markSalaryPaid: (salaryId: string) => Promise<void>;
  approvePasswordReset: (requestId: string) => Promise<PasswordResetResult | null>;
  directResetUserPassword: (userId: string) => Promise<PasswordResetResult | null>;
  markClassAttendance: (
    className: string,
    date: string,
    records: { studentId: string; studentName: string; status: 'Present' | 'Absent' | 'Late' | 'Leave' }[]
  ) => Promise<void>;
  addHomework: (
    item: Omit<HomeworkItem, 'id' | 'assignedDate' | 'completedByStudentIds'>,
    attachmentFile?: File | null
  ) => Promise<void>;
  toggleHomeworkComplete: (homeworkId: string, studentId: string) => Promise<void>;
  uploadHomeworkSubmission: (homeworkId: string, file: File) => Promise<void>;
  addExam: (input: {
    name: string;
    className: string;
    subject: string;
    examDate?: string;
    totalMarks: number;
  }) => Promise<void>;
  toggleExamStatus: (examId: string) => Promise<void>;
  deleteExam: (examId: string) => Promise<void>;
  upsertExamMark: (mark: Omit<ExamMark, 'id'>) => Promise<void>;
  payFeeChallan: (feeId: string, method?: PaymentRecord['method']) => Promise<void>;
  createFeeChallan: (input: { studentId: string; month: string; amount: number; dueDate: string }) => Promise<void>;
  addNotice: (input: {
    title: string;
    body: string;
    audience: NoticeItem['audience'];
    priority: NoticeItem['priority'];
  }) => Promise<void>;
  sendMessage: (
    toId: string,
    toName: string,
    text: string,
    studentContext?: string,
    toUid?: string
  ) => Promise<void>;
  addClassRoom: (input: {
    name: string;
    grade: string;
    section: string;
    classTeacherId: string;
    room: string;
  }) => Promise<void>;
  addSubject: (input: {
    name: string;
    code?: string;
    className?: string;
    teacherId?: string;
  }) => Promise<void>;
  deleteSubject: (subjectId: string) => Promise<void>;
  addTimetableSlot: (input: {
    day: TimetableSlot['day'];
    period: number;
    time: string;
    className: string;
    subject: string;
    teacherId: string;
    room: string;
  }) => Promise<void>;
  deleteTimetableSlot: (slotId: string) => Promise<void>;
  updatePlatformSettings: (settings: PlatformSettings) => Promise<void>;
}

const SchoolContext = createContext<SchoolContextValue | null>(null);

const DEFAULT_SETTINGS: PlatformSettings = {
  academicYear: '2026 - 2027',
  supportEmail: 'support@apnaschool.edu',
  autoPrefixEnabled: true,
};

export const SchoolProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [profileDoc, setProfileDoc] = useState<UserAccount | null>(null);
  const [privatePhone, setPrivatePhone] = useState<string>('');
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Firestore synced collections
  const [schools, setSchools] = useState<School[]>([]);
  const [claimedUsers, setClaimedUsers] = useState<UserAccount[]>([]);
  const [enrollments, setEnrollments] = useState<EnrollmentDoc[]>([]);
  const [inviteSecrets, setInviteSecrets] = useState<Record<string, InviteSecretDoc>>({});
  const [studentDocs, setStudentDocs] = useState<UserAccount[]>([]);
  const [teacherDocs, setTeacherDocs] = useState<UserAccount[]>([]);
  const [parentDocs, setParentDocs] = useState<UserAccount[]>([]);

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [attendance, setAttendance] = useState<AttendanceEntry[]>([]);
  const [teacherAttendance, setTeacherAttendance] = useState<TeacherAttendanceEntry[]>([]);
  const [salaries, setSalaries] = useState<TeacherSalary[]>([]);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [submittedHomeworkIds, setSubmittedHomeworkIds] = useState<Record<string, string[]>>({});
  const [homeworkSubmissionUrls, setHomeworkSubmissionUrls] = useState<Record<string, string>>({});
  const [homeworkSubmissionFeedbacks, setHomeworkSubmissionFeedbacks] = useState<Record<string, string>>({});
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [marks, setMarks] = useState<ExamMark[]>([]);
  const [fees, setFees] = useState<FeeChallan[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [campusNotices, setCampusNotices] = useState<NoticeItem[]>([]);
  const [platformNotices, setPlatformNotices] = useState<NoticeItem[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings>(DEFAULT_SETTINGS);

  const syncingLinksRef = useRef(false);

  // Throw fatal Firestore errors on render so ErrorBoundary catches them cleanly
  if (fatalError) {
    throw fatalError;
  }

  const triggerBoundaryError = useCallback(
    (err: unknown, op: OperationType, path: string) => {
      try {
        handleFirestoreError(err, op, path);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
    []
  );

  // Merge /users docs + legacy enrollments + invite secrets into unified directory for UI
  const users = useMemo<UserAccount[]>(() => {
    const byId = new Map<string, UserAccount>();

    [...teacherDocs, ...studentDocs, ...parentDocs].forEach((u) => {
      byId.set(u.id, u);
    });

    enrollments.forEach((enr) => {
      const existing = byId.get(enr.memberCode);
      const secret = inviteSecrets[enr.memberCode]?.activationCode;
      byId.set(enr.memberCode, {
        ...existing,
        id: enr.memberCode,
        uid: enr.claimedByUid || existing?.uid,
        name: enr.name || existing?.name || enr.memberCode,
        role: enr.role,
        schoolId: enr.schoolId,
        principalUid: enr.principalUid,
        subject: enr.subject ?? existing?.subject,
        assignedClasses: enr.assignedClasses ?? existing?.assignedClasses,
        className: enr.className ?? existing?.className,
        rollNumber: enr.rollNumber ?? existing?.rollNumber,
        linkedStudentId: (enr.linkedStudentIds?.[0] || enr.linkedStudentId) ?? existing?.linkedStudentId,
        linkedStudentIds: enr.linkedStudentIds?.length ? enr.linkedStudentIds : (enr.linkedStudentId ? [enr.linkedStudentId] : existing?.linkedStudentIds),
        claimStatus: enr.claimStatus,
        password: secret || (enr.claimStatus === 'Claimed' ? 'Changed by user' : 'Protected'),
        mustChangePassword: enr.claimStatus === 'Unclaimed',
        status: existing?.status || 'Active',
        active: existing?.active ?? true,
        createdAt: existing?.createdAt || formatTs(enr.createdAt),
      });
    });

    claimedUsers.forEach((cu) => {
      const prev = byId.get(cu.id);
      const secret = inviteSecrets[cu.id]?.activationCode;
      const displayPw =
        cu.mustChangePassword === false ? 'Changed by user' : secret || prev?.password || 'Protected';
      byId.set(cu.id, {
        ...prev,
        ...cu,
        password: displayPw,
        claimStatus: cu.mustChangePassword ? 'Unclaimed' : 'Claimed',
        teacherUids: prev?.teacherUids,
        parentUids: prev?.parentUids,
      });
    });

    if (profileDoc && !byId.has(profileDoc.id)) {
      byId.set(profileDoc.id, { ...profileDoc, phone: privatePhone || profileDoc.phone });
    }

    return Array.from(byId.values());
  }, [teacherDocs, studentDocs, parentDocs, enrollments, inviteSecrets, claimedUsers, profileDoc, privatePhone]);

  const notices = useMemo<NoticeItem[]>(() => {
    const role = profileDoc?.role;
    const filteredPlatform = platformNotices.filter((n) => {
      if (role === UserRole.SUPER_ADMIN) return true;
      if (role === UserRole.PRINCIPAL) return n.audience === 'All' || n.audience === 'Principals';
      return n.audience === 'All';
    });
    const merged = new Map<string, NoticeItem>();
    [...campusNotices, ...filteredPlatform].forEach((n) => {
      merged.set(n.id, n);
    });
    return Array.from(merged.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [campusNotices, platformNotices, profileDoc?.role]);

  // Merge per-student submission completions into homework items
  const enrichedHomework = useMemo<HomeworkItem[]>(() => {
    return homework.map((hw) => ({
      ...hw,
      completedByStudentIds: submittedHomeworkIds[hw.id] ?? hw.completedByStudentIds ?? [],
    }));
  }, [homework, submittedHomeworkIds]);

  const clearDomainData = useCallback(() => {
    setSchools([]);
    setClaimedUsers([]);
    setEnrollments([]);
    setInviteSecrets({});
    setStudentDocs([]);
    setTeacherDocs([]);
    setParentDocs([]);
    setClasses([]);
    setSubjects([]);
    setTimetable([]);
    setAttendance([]);
    setTeacherAttendance([]);
    setSalaries([]);
    setHomework([]);
    setSubmittedHomeworkIds({});
    setHomeworkSubmissionUrls({});
    setHomeworkSubmissionFeedbacks({});
    setExams([]);
    setMarks([]);
    setFees([]);
    setPayments([]);
    setCampusNotices([]);
    setPlatformNotices([]);
    setMessages([]);
    setResetRequests([]);
    setLogs([]);
    setPlatformSettings(DEFAULT_SETTINGS);
  }, []);

  // 1. Subscribe to Firebase Auth & /users/{uid} profile (+ auto-bootstrap Super Admin)
  useEffect(() => {
    let unsubUserDoc: (() => void) | null = null;
    let unsubPrivateDoc: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }
      if (unsubPrivateDoc) {
        unsubPrivateDoc();
        unsubPrivateDoc = null;
      }

      setFirebaseUser(fbUser);

      if (!fbUser) {
        setProfileDoc(null);
        setPrivatePhone('');
        clearDomainData();
        setLoadingData(false);
        setAuthReady(true);
        return;
      }

      setLoadingData(true);

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const isBootstrapSuperAdmin =
          fbUser.emailVerified && isSuperAdminEmail(fbUser.email);
        // Super Admin authorization is read from the Firestore profile; callable claims sync is optional.
        const snap = await getUserProfile(fbUser.uid);

        if (
          !snap &&
          fbUser.emailVerified &&
          isSuperAdminEmail(fbUser.email)
        ) {
          // Auto-bootstrap verified Super Admin profile
          const supCode = getSuperAdminCodeForEmail(fbUser.email);
          const supEmail = fbUser.email || '';
          const batch = writeBatch(db);
          batch.set(userRef, {
            uid: fbUser.uid,
            id: supCode,
            name: sanitizeString(fbUser.displayName || 'Platform Super Admin', BLUEPRINT_LIMITS.USER_NAME_MAX),
            role: UserRole.SUPER_ADMIN,
            schoolId: 'PLATFORM',
            status: 'Active',
            active: true,
            mustChangePassword: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', fbUser.uid, 'private', 'info'), {
            uid: fbUser.uid,
            email: supEmail,
            phone: '',
            schoolId: 'PLATFORM',
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'authLookup', supCode.toLowerCase()), {
            userId: supCode,
            authEmail: supEmail,
            schoolId: 'PLATFORM',
            role: UserRole.SUPER_ADMIN,
            active: true,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }

        unsubUserDoc = onSnapshot(
          userRef,
          (docSnap) => {
            if (!docSnap.exists()) {
              setProfileDoc(null);
              setLoadingData(false);
            } else {
              const d = docSnap.data();
              const isActive = d.active !== false && d.status !== 'Suspended';
              setProfileDoc({
                uid: d.uid,
                id: d.id,
                email: fbUser.email || '',
                avatarUrl: d.avatarUrl || fbUser.photoURL || undefined,
                password: 'Protected',
                claimStatus: d.mustChangePassword ? 'Unclaimed' : 'Claimed',
                name: d.name,
                role: d.role as UserRole,
                schoolId: d.schoolId,
                principalUid: d.principalUid,
                subject: d.subject,
                assignedClasses: d.assignedClasses,
                className: d.className,
                sectionName: d.sectionName,
                rollNumber: d.rollNumber,
                attendancePercent: d.attendancePercent,
                linkedStudentId: d.linkedStudentId,
                linkedStudentIds: d.linkedStudentIds,
                mustChangePassword: Boolean(d.mustChangePassword),
                status: isActive ? 'Active' : 'Suspended',
                active: isActive,
                createdAt: formatTs(d.createdAt),
              });
            }
            setAuthReady(true);
          },
          (err) => {
            setAuthReady(true);
            setLoadingData(false);
            console.warn('[ApnaSchool] User profile listener failed; keeping the session alive.', { uid: fbUser.uid, code: err.code, message: err.message });
            setProfileDoc(null);
          }
        );

        unsubPrivateDoc = onSnapshot(
          doc(db, 'users', fbUser.uid, 'private', 'info'),
          (privSnap) => {
            if (privSnap.exists()) {
              setPrivatePhone(String(privSnap.data().phone || ''));
            }
          },
          () => {
            // Optional private info doc may not exist
          }
        );
      } catch (err) {
        setAuthReady(true);
        setLoadingData(false);
        console.warn('[ApnaSchool] Unable to load user profile; login will remain available for retry.', err);
        setProfileDoc(null);
      }
    });

    return () => {
      unsubAuth();
      if (unsubUserDoc) unsubUserDoc();
      if (unsubPrivateDoc) unsubPrivateDoc();
    };
  }, [clearDomainData, triggerBoundaryError]);

  // 2. Role-scoped Real-Time Firestore Listeners (strictly matches firestore.rules allow get / allow list)
  useEffect(() => {
    if (!firebaseUser || !profileDoc) {
      return;
    }

    if (profileDoc.status === 'Suspended' || profileDoc.active === false) {
      setLoadingData(false);
      return;
    }

    const uid = firebaseUser.uid;
    const role = profileDoc.role;
    const schoolId = profileDoc.schoolId;
    const unsubs: (() => void)[] = [];

    setLoadingData(true);

    // Settings document
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'global'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setPlatformSettings({
              academicYear: String(d.academicYear || DEFAULT_SETTINGS.academicYear),
              supportEmail: String(d.supportEmail || DEFAULT_SETTINGS.supportEmail),
              autoPrefixEnabled: d.autoPrefixEnabled !== false,
            });
          }
        },
        () => {}
      )
    );

    // SUPER ADMIN LISTENERS
    if (role === UserRole.SUPER_ADMIN) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'schools'), limit(200)),
          (snap) => {
            const list: School[] = snap.docs.map((d) => {
              const x = d.data();
              return {
                id: x.id,
                name: x.name,
                city: x.city,
                code: x.code,
                ownerUid: x.ownerUid,
                principalUid: x.principalUid,
                principalId: x.principalCode,
                principalName: x.principalName,
                plan: x.plan,
                studentCount: x.studentCount ?? 0,
                teacherCount: x.teacherCount ?? 0,
                attendanceAvg: x.attendanceAvg ?? 0,
                status: x.status,
                monthlyFee: x.monthlyFee ?? 12000,
                billingStatus: x.billingStatus,
                joinedDate: x.joinedDate || formatTs(x.createdAt),
              };
            });
            setSchools(list);
            setLoadingData(false);

            list.forEach((sch) => {
              getDocs(query(collection(db, 'schools', sch.id, 'inviteSecrets'), limit(50)))
                .then((secSnap) => {
                  setInviteSecrets((prev) => {
                    const next = { ...prev };
                    secSnap.docs.forEach((sd) => {
                      const sdata = sd.data() as InviteSecretDoc;
                      next[sdata.memberCode] = sdata;
                    });
                    return next;
                  });
                })
                .catch(() => {});
            });
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'schools')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(200)),
          (snap) => {
            setClaimedUsers(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  uid: x.uid,
                  id: x.id,
                  avatarUrl: x.avatarUrl,
                  password: 'Protected',
                  claimStatus: x.mustChangePassword ? 'Unclaimed' : 'Claimed',
                  name: x.name,
                  role: x.role as UserRole,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  subject: x.subject,
                  assignedClasses: x.assignedClasses,
                  className: x.className,
                  sectionName: x.sectionName,
                  rollNumber: x.rollNumber,
                  attendancePercent: x.attendancePercent,
                  linkedStudentId: x.linkedStudentId,
                  linkedStudentIds: x.linkedStudentIds,
                  mustChangePassword: Boolean(x.mustChangePassword),
                  status: x.status || 'Active',
                  active: x.active !== false && x.status !== 'Suspended',
                  createdAt: formatTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'users')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'enrollments'), limit(200)),
          (snap) => {
            setEnrollments(snap.docs.map((d) => d.data() as EnrollmentDoc));
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'enrollments')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'announcements'), limit(200)),
          (snap) => {
            const list = snap.docs.map((d) => {
              const x = d.data();
              return {
                id: x.id,
                schoolId: x.schoolId,
                principalUid: x.principalUid,
                title: x.title,
                body: x.body,
                audience: x.audience,
                authorUid: x.authorUid,
                authorName: x.authorName,
                authorRole: x.authorRole as UserRole,
                date: x.date || formatTs(x.createdAt),
                priority: x.priority || 'Normal',
              } as NoticeItem;
            });
            setCampusNotices(list.sort((a, b) => b.date.localeCompare(a.date)));
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'announcements')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'resetRequests'), limit(200)),
          (snap) => {
            setResetRequests(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: x.id,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  requestedByUid: x.requestedByUid,
                  userId: x.userId,
                  userName: x.userName,
                  targetRole: x.targetRole as UserRole,
                  authorityRole: x.authorityRole as UserRole.PRINCIPAL | UserRole.SUPER_ADMIN,
                  reason: x.reason,
                  status: x.status,
                  requestedAt: x.requestedAt || formatDateTimeTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'resetRequests')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'logs'), limit(100)),
          (snap) => {
            setLogs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: x.id,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  actorUid: x.actorUid,
                  actorId: x.actorId,
                  actorName: x.actorName,
                  action: x.action,
                  target: x.target,
                  timestamp: x.timestamp || formatDateTimeTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'logs')
        )
      );
    }

    // PRINCIPAL LISTENERS (Scoped to principalUid == uid and schoolId)
    if (role === UserRole.PRINCIPAL && schoolId && schoolId !== 'PLATFORM') {
      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId),
          (snap) => {
            if (snap.exists()) {
              const x = snap.data();
              setSchools([
                {
                  id: x.id,
                  name: x.name,
                  city: x.city,
                  code: x.code,
                  ownerUid: x.ownerUid,
                  principalUid: x.principalUid,
                  principalId: x.principalCode,
                  principalName: x.principalName,
                  plan: x.plan,
                  studentCount: x.studentCount ?? 0,
                  teacherCount: x.teacherCount ?? 0,
                  attendanceAvg: x.attendanceAvg ?? 0,
                  status: x.status,
                  monthlyFee: x.monthlyFee ?? 12000,
                  billingStatus: x.billingStatus,
                  joinedDate: x.joinedDate || formatTs(x.createdAt),
                },
              ]);
            }
            setLoadingData(false);
          },
          (err) => triggerBoundaryError(err, OperationType.GET, `schools/${schoolId}`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), where('principalUid', '==', uid), limit(200)),
          (snap) => {
            setClaimedUsers(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  uid: x.uid,
                  id: x.id,
                  avatarUrl: x.avatarUrl,
                  password: 'Protected',
                  claimStatus: x.mustChangePassword ? 'Unclaimed' : 'Claimed',
                  name: x.name,
                  role: x.role as UserRole,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  subject: x.subject,
                  assignedClasses: x.assignedClasses,
                  className: x.className,
                  sectionName: x.sectionName,
                  rollNumber: x.rollNumber,
                  attendancePercent: x.attendancePercent,
                  linkedStudentId: x.linkedStudentId,
                  linkedStudentIds: x.linkedStudentIds,
                  mustChangePassword: Boolean(x.mustChangePassword),
                  status: x.status || 'Active',
                  active: x.active !== false && x.status !== 'Suspended',
                  createdAt: formatTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'users')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'enrollments'), where('principalUid', '==', uid), limit(200)),
          (snap) => setEnrollments(snap.docs.map((d) => d.data() as EnrollmentDoc)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'enrollments')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'schools', schoolId, 'inviteSecrets'), where('principalUid', '==', uid), limit(200)),
          (snap) => {
            const map: Record<string, InviteSecretDoc> = {};
            snap.docs.forEach((d) => {
              const item = d.data() as InviteSecretDoc;
              map[item.memberCode] = item;
            });
            setInviteSecrets(map);
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, `schools/${schoolId}/inviteSecrets`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'students'), where('principalUid', '==', uid), limit(200)),
          (snap) => {
            setStudentDocs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: x.id,
                  uid: x.studentUid,
                  password: 'Protected',
                  name: x.name,
                  role: UserRole.STUDENT,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  className: x.className,
                  sectionName: x.sectionName,
                  rollNumber: x.rollNumber,
                  attendancePercent: x.attendancePercent,
                  teacherUids: x.teacherUids,
                  parentUids: x.parentUids,
                  mustChangePassword: !x.studentUid,
                  status: x.status || 'Active',
                  active: x.status !== 'Suspended',
                  createdAt: formatTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'students')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'teachers'), where('principalUid', '==', uid), limit(200)),
          (snap) => {
            setTeacherDocs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: x.id,
                  uid: x.teacherUid,
                  password: 'Protected',
                  name: x.name,
                  role: UserRole.TEACHER,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  subject: x.subject,
                  assignedClasses: x.assignedClasses,
                  mustChangePassword: !x.teacherUid,
                  status: x.status || 'Active',
                  active: x.status !== 'Suspended',
                  createdAt: formatTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'teachers')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'parents'), where('principalUid', '==', uid), limit(200)),
          (snap) => {
            setParentDocs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: x.id,
                  uid: x.parentUid,
                  password: 'Protected',
                  name: x.name,
                  role: UserRole.PARENT,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  linkedStudentId: x.linkedStudentId,
                  linkedStudentIds: x.linkedStudentIds,
                  mustChangePassword: !x.parentUid,
                  status: x.status || 'Active',
                  active: x.status !== 'Suspended',
                  createdAt: formatTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'parents')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'classes'), where('principalUid', '==', uid), limit(200)),
          (snap) => setClasses(snap.docs.map((d) => d.data() as ClassRoom)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'classes')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'subjects'), where('principalUid', '==', uid), limit(200)),
          (snap) => setSubjects(snap.docs.map((d) => d.data() as SubjectItem)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'subjects')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'timetable'), where('principalUid', '==', uid), limit(200)),
          (snap) => setTimetable(snap.docs.map((d) => d.data() as TimetableSlot)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'timetable')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'teacherAttendance'), where('principalUid', '==', uid), limit(200)),
          (snap) => setTeacherAttendance(snap.docs.map((d) => d.data() as TeacherAttendanceEntry)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'teacherAttendance')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'salaries'), where('principalUid', '==', uid), limit(200)),
          (snap) => setSalaries(snap.docs.map((d) => d.data() as TeacherSalary)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'salaries')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('principalUid', '==', uid), limit(200)),
          (snap) => setAttendance(snap.docs.map((d) => d.data() as AttendanceEntry)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'attendance')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'homework'), where('principalUid', '==', uid), limit(200)),
          (snap) =>
            setHomework(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  completedByStudentIds: x.completedByStudentIds || [],
                } as HomeworkItem;
              })
            ),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'homework')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'exams'), where('principalUid', '==', uid), limit(200)),
          (snap) => setExams(snap.docs.map((d) => d.data() as ExamItem)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'exams')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'results'), where('principalUid', '==', uid), limit(200)),
          (snap) => setMarks(snap.docs.map((d) => d.data() as ExamMark)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'results')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'fees'), where('principalUid', '==', uid), limit(200)),
          (snap) => setFees(snap.docs.map((d) => d.data() as FeeChallan)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'fees')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'payments'), where('principalUid', '==', uid), limit(200)),
          (snap) =>
            setPayments(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  paidAt: formatTs(x.paidAt),
                } as PaymentRecord;
              })
            ),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'payments')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'announcements'), where('principalUid', '==', uid), limit(200)),
          (snap) =>
            setCampusNotices(
              snap.docs
                .map((d) => {
                  const x = d.data();
                  return {
                    ...x,
                    date: x.date || formatTs(x.createdAt),
                  } as NoticeItem;
                })
                .sort((a, b) => b.date.localeCompare(a.date))
            ),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'announcements')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'announcements'), where('schoolId', '==', 'PLATFORM'), limit(50)),
          (snap) =>
            setPlatformNotices(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  date: x.date || formatTs(x.createdAt),
                } as NoticeItem;
              })
            ),
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'resetRequests'), where('principalUid', '==', uid), limit(200)),
          (snap) =>
            setResetRequests(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  requestedAt: x.requestedAt || formatDateTimeTs(x.createdAt),
                } as PasswordResetRequest;
              })
            ),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'resetRequests')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'logs'), where('principalUid', '==', uid), limit(100)),
          (snap) =>
            setLogs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  timestamp: x.timestamp || formatDateTimeTs(x.createdAt),
                } as AuditLog;
              })
            ),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'logs')
        )
      );
    }

    // TEACHER, STUDENT, PARENT SHARED CAMPUS FEED LISTENERS (/schools/{schoolId}/feeds/*)
    if (
      (role === UserRole.TEACHER || role === UserRole.STUDENT || role === UserRole.PARENT) &&
      schoolId &&
      schoolId !== 'PLATFORM'
    ) {
      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId),
          (snap) => {
            if (snap.exists()) {
              const x = snap.data();
              setSchools([
                {
                  id: x.id,
                  name: x.name,
                  city: x.city,
                  code: x.code,
                  ownerUid: x.ownerUid,
                  principalUid: x.principalUid,
                  principalId: x.principalCode,
                  principalName: x.principalName,
                  plan: x.plan,
                  studentCount: x.studentCount ?? 0,
                  teacherCount: x.teacherCount ?? 0,
                  attendanceAvg: x.attendanceAvg ?? 0,
                  status: x.status,
                  monthlyFee: x.monthlyFee ?? 12000,
                  billingStatus: x.billingStatus,
                  joinedDate: x.joinedDate || formatTs(x.createdAt),
                },
              ]);
            }
            setLoadingData(false);
          },
          (err) => triggerBoundaryError(err, OperationType.GET, `schools/${schoolId}`)
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'feeds', 'classes'),
          (snap) => {
            if (snap.exists()) {
              setClasses((snap.data().items || []) as ClassRoom[]);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'feeds', 'subjects'),
          (snap) => {
            if (snap.exists()) {
              setSubjects((snap.data().items || []) as SubjectItem[]);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'feeds', 'exams'),
          (snap) => {
            if (snap.exists()) {
              setExams((snap.data().items || []) as ExamItem[]);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'feeds', 'timetable'),
          (snap) => {
            if (snap.exists()) {
              setTimetable((snap.data().items || []) as TimetableSlot[]);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'feeds', 'homework'),
          (snap) => {
            if (snap.exists()) {
              const items = (snap.data().items || []) as HomeworkItem[];
              setHomework(
                items.map((item) => ({
                  ...item,
                  completedByStudentIds: item.completedByStudentIds || [],
                }))
              );
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'schools', schoolId, 'feeds', 'notices'),
          (snap) => {
            if (snap.exists()) {
              setCampusNotices((snap.data().items || []) as NoticeItem[]);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'announcements'), where('schoolId', '==', 'PLATFORM'), limit(50)),
          (snap) =>
            setPlatformNotices(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  date: x.date || formatTs(x.createdAt),
                } as NoticeItem;
              })
            ),
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'messages'), where('participantUids', 'array-contains', uid), limit(200)),
          (snap) =>
            setMessages(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  ...x,
                  timestamp: x.timestamp || formatDateTimeTs(x.createdAt),
                } as ChatMessage;
              })
            ),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'messages')
        )
      );
    }

    // TEACHER SPECIFIC LISTENERS
    if (role === UserRole.TEACHER) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'students'), where('teacherUids', 'array-contains', uid), limit(200)),
          (snap) => {
            setStudentDocs(
              snap.docs.map((d) => {
                const x = d.data();
                return {
                  id: x.id,
                  uid: x.studentUid,
                  password: 'Protected',
                  name: x.name,
                  role: UserRole.STUDENT,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  className: x.className,
                  sectionName: x.sectionName,
                  rollNumber: x.rollNumber,
                  attendancePercent: x.attendancePercent,
                  teacherUids: x.teacherUids,
                  parentUids: x.parentUids,
                  mustChangePassword: false,
                  status: x.status || 'Active',
                  createdAt: formatTs(x.createdAt),
                };
              })
            );
          },
          (err) => triggerBoundaryError(err, OperationType.LIST, 'students')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('markedByUid', '==', uid), limit(200)),
          (snap) => setAttendance(snap.docs.map((d) => d.data() as AttendanceEntry)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'attendance')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'results'), where('gradedByUid', '==', uid), limit(200)),
          (snap) => setMarks(snap.docs.map((d) => d.data() as ExamMark)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'results')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'teacherAttendance'), where('teacherId', '==', profileDoc.id), limit(200)),
          (snap) => setTeacherAttendance(snap.docs.map((d) => d.data() as TeacherAttendanceEntry)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'teacherAttendance')
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'salaries'), where('teacherId', '==', profileDoc.id), limit(200)),
          (snap) => setSalaries(snap.docs.map((d) => d.data() as TeacherSalary)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'salaries')
        )
      );
    }

    // STUDENT SPECIFIC LISTENERS
    if (role === UserRole.STUDENT) {
      unsubs.push(
        onSnapshot(
          doc(db, 'students', profileDoc.id),
          (snap) => {
            if (snap.exists()) {
              const x = snap.data();
              setStudentDocs([
                {
                  id: x.id,
                  uid: x.studentUid,
                  password: 'Protected',
                  name: x.name,
                  role: UserRole.STUDENT,
                  schoolId: x.schoolId,
                  principalUid: x.principalUid,
                  className: x.className,
                  sectionName: x.sectionName,
                  rollNumber: x.rollNumber,
                  attendancePercent: x.attendancePercent,
                  mustChangePassword: false,
                  status: x.status || 'Active',
                  createdAt: formatTs(x.createdAt),
                },
              ]);
            }
          },
          () => {}
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('studentUid', '==', uid), limit(200)),
          (snap) => setAttendance(snap.docs.map((d) => d.data() as AttendanceEntry)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'attendance')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'results'), where('studentUid', '==', uid), limit(200)),
          (snap) => setMarks(snap.docs.map((d) => d.data() as ExamMark)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'results')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'fees'), where('studentUid', '==', uid), limit(200)),
          (snap) => setFees(snap.docs.map((d) => d.data() as FeeChallan)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'fees')
        )
      );
    }

    // PARENT SPECIFIC LISTENERS (supports single or multiple linked children)
    if (role === UserRole.PARENT) {
      const linkedIds = Array.from(
        new Set(
          [
            ...(profileDoc.linkedStudentIds || []),
            ...(profileDoc.linkedStudentId ? [profileDoc.linkedStudentId] : []),
          ].filter(Boolean)
        )
      );

      if (linkedIds.length > 0) {
        const studentMap = new Map<string, UserAccount>();
        linkedIds.forEach((sid) => {
          unsubs.push(
            onSnapshot(
              doc(db, 'students', sid),
              (snap) => {
                if (snap.exists()) {
                  const x = snap.data();
                  studentMap.set(sid, {
                    id: x.id,
                    uid: x.studentUid,
                    password: 'Protected',
                    name: x.name,
                    role: UserRole.STUDENT,
                    schoolId: x.schoolId,
                    principalUid: x.principalUid,
                    className: x.className,
                    sectionName: x.sectionName,
                    rollNumber: x.rollNumber,
                    attendancePercent: x.attendancePercent,
                    teacherUids: x.teacherUids,
                    parentUids: x.parentUids,
                    mustChangePassword: false,
                    status: x.status || 'Active',
                    createdAt: formatTs(x.createdAt),
                  });
                  setStudentDocs(Array.from(studentMap.values()));
                }
              },
              () => {}
            )
          );
        });
      }

      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('parentUids', 'array-contains', uid), limit(200)),
          (snap) => setAttendance(snap.docs.map((d) => d.data() as AttendanceEntry)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'attendance')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'results'), where('parentUids', 'array-contains', uid), limit(200)),
          (snap) => setMarks(snap.docs.map((d) => d.data() as ExamMark)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'results')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'fees'), where('parentUids', 'array-contains', uid), limit(200)),
          (snap) => setFees(snap.docs.map((d) => d.data() as FeeChallan)),
          (err) => triggerBoundaryError(err, OperationType.LIST, 'fees')
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, profileDoc, triggerBoundaryError]);

  // Load Student homework completion submissions for Student or Parent
  useEffect(() => {
    if (!firebaseUser || !profileDoc) return;
    if (profileDoc.role !== UserRole.STUDENT && profileDoc.role !== UserRole.PARENT) return;
    if (homework.length === 0) return;

    const studentTargets: { id: string; uid: string }[] =
      profileDoc.role === UserRole.STUDENT
        ? [{ id: profileDoc.id, uid: firebaseUser.uid }]
        : studentDocs
            .filter((s) => Boolean(s.uid))
            .map((s) => ({ id: s.id, uid: s.uid as string }));

    if (studentTargets.length === 0) return;

    let cancelled = false;
    Promise.all(
      homework.map(async (hw) => {
        const completedIds: string[] = [];
        let submissionUrl = '';
        let submissionFeedback = '';
        await Promise.all(
          studentTargets.map(async (st) => {
            try {
              const subSnap = await getDoc(doc(db, 'homework', hw.id, 'submissions', st.uid));
              if (subSnap.exists()) {
                const submission = subSnap.data() as HomeworkSubmission;
                if (submission.completed === true) completedIds.push(st.id);
                if (
                  profileDoc.role === UserRole.STUDENT &&
                  typeof submission.attachmentUrl === 'string'
                ) {
                  submissionUrl = submission.attachmentUrl;
                }
                if (
                  profileDoc.role === UserRole.STUDENT &&
                  typeof submission.feedback === 'string'
                ) {
                  submissionFeedback = submission.feedback;
                }
              }
            } catch {
              // ignore unreadable individual submission
            }
          })
        );
        return { hwId: hw.id, completedIds, submissionUrl, submissionFeedback };
      })
    ).then((results) => {
      if (cancelled) return;
      const map: Record<string, string[]> = {};
      const submissionUrls: Record<string, string> = {};
      const submissionFeedbacks: Record<string, string> = {};
      results.forEach((r) => {
        map[r.hwId] = r.completedIds;
        if (r.submissionUrl) submissionUrls[r.hwId] = r.submissionUrl;
        if (r.submissionFeedback) submissionFeedbacks[r.hwId] = r.submissionFeedback;
      });
      setSubmittedHomeworkIds(map);
      setHomeworkSubmissionUrls(submissionUrls);
      setHomeworkSubmissionFeedbacks(submissionFeedbacks);
    });

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, profileDoc, homework, studentDocs]);

  // Automatic Campus UID Propagation for Principals (ensures linked UIDs stay synced on students/fees/results/attendance)
  useEffect(() => {
    if (!firebaseUser || profileDoc?.role !== UserRole.PRINCIPAL) return;
    if (profileDoc.status === 'Suspended' || profileDoc.active === false) return;
    if (syncingLinksRef.current) return;

    const tasks: (() => void)[] = [];
    const batch = writeBatch(db);
    let opCount = 0;

    // 1. Sync teacherUids & parentUids onto student docs
    studentDocs.forEach((stu) => {
      const matchedTeacherUids = teacherDocs
        .filter(
          (t) =>
            Boolean(t.uid) &&
            (!t.assignedClasses?.length || t.assignedClasses.includes(stu.className || ''))
        )
        .map((t) => t.uid as string)
        .slice(0, BLUEPRINT_LIMITS.TEACHER_UIDS_MAX);

      const matchedParentUids = parentDocs
        .filter((p) => Boolean(p.uid) && (p.linkedStudentId === stu.id || p.linkedStudentIds?.includes(stu.id)))
        .map((p) => p.uid as string)
        .slice(0, BLUEPRINT_LIMITS.PARENT_UIDS_MAX);

      const prevT = stu.teacherUids || [];
      const prevP = stu.parentUids || [];
      const tChanged =
        matchedTeacherUids.length !== prevT.length ||
        matchedTeacherUids.some((id) => !prevT.includes(id));
      const pChanged =
        matchedParentUids.length !== prevP.length ||
        matchedParentUids.some((id) => !prevP.includes(id));

      if (tChanged || pChanged) {
        batch.update(doc(db, 'students', stu.id), {
          teacherUids: matchedTeacherUids,
          parentUids: matchedParentUids,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }
    });

    // 2. Sync classTeacherUid onto classes
    classes.forEach((cls) => {
      const t = teacherDocs.find((td) => td.id === cls.classTeacherId);
      if (t?.uid && cls.classTeacherUid !== t.uid) {
        batch.update(doc(db, 'classes', cls.id), {
          classTeacherUid: t.uid,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }
    });

    // 3. Sync teacherUid onto timetable
    timetable.forEach((slot) => {
      const t = teacherDocs.find((td) => td.id === slot.teacherId);
      if (t?.uid && slot.teacherUid !== t.uid) {
        batch.update(doc(db, 'timetable', slot.id), {
          teacherUid: t.uid,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }
    });

    // 4. Sync studentUid & parentUids onto fees, results, attendance
    fees.forEach((fee) => {
      const stu = studentDocs.find((s) => s.id === fee.studentId);
      if (!stu || fee.status === 'Paid') return;
      const desiredParents = stu.parentUids || [];
      const desiredStudentUid = stu.uid || '';
      const pChanged =
        desiredParents.length !== (fee.parentUids?.length || 0) ||
        desiredParents.some((id) => !fee.parentUids?.includes(id));
      const sChanged = desiredStudentUid && fee.studentUid !== desiredStudentUid;
      if (pChanged || sChanged) {
        batch.update(doc(db, 'fees', fee.id), {
          studentUid: desiredStudentUid,
          parentUids: desiredParents,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }
    });

    resultsLoop: for (const m of marks) {
      const stu = studentDocs.find((s) => s.id === m.studentId);
      if (!stu) continue resultsLoop;
      const desiredParents = stu.parentUids || [];
      const desiredStudentUid = stu.uid || '';
      const pChanged =
        desiredParents.length !== (m.parentUids?.length || 0) ||
        desiredParents.some((id) => !m.parentUids?.includes(id));
      const sChanged = desiredStudentUid && m.studentUid !== desiredStudentUid;
      if (pChanged || sChanged) {
        batch.update(doc(db, 'results', m.id), {
          studentUid: desiredStudentUid,
          parentUids: desiredParents,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }
    }

    attendance.forEach((att) => {
      const stu = studentDocs.find((s) => s.id === att.studentId);
      if (!stu) return;
      const desiredParents = stu.parentUids || [];
      const desiredStudentUid = stu.uid || '';
      const pChanged =
        desiredParents.length !== (att.parentUids?.length || 0) ||
        desiredParents.some((id) => !att.parentUids?.includes(id));
      const sChanged = desiredStudentUid && att.studentUid !== desiredStudentUid;
      if (pChanged || sChanged) {
        batch.update(doc(db, 'attendance', att.id), {
          studentUid: desiredStudentUid,
          parentUids: desiredParents,
          updatedAt: serverTimestamp(),
        });
        opCount++;
      }
    });

    if (opCount > 0 && opCount <= 400) {
      syncingLinksRef.current = true;
      batch
        .commit()
        .catch(() => {
          // Non-fatal background link sync
        })
        .finally(() => {
          syncingLinksRef.current = false;
        });
    }
    tasks.forEach((fn) => fn());
  }, [firebaseUser, profileDoc, studentDocs, teacherDocs, parentDocs, classes, timetable, fees, marks, attendance]);

  // Helper: refresh /schools/{schoolId}/feeds/{feedType}
  const syncFeedBundle = useCallback(
    async (
      schoolId: string,
      feedType: 'notices' | 'timetable' | 'homework' | 'classes' | 'subjects' | 'exams',
      items: unknown[]
    ) => {
      if (!auth.currentUser || !schoolId || schoolId === 'PLATFORM') return;
      await setDoc(doc(db, 'schools', schoolId, 'feeds', feedType), {
        schoolId,
        feedType,
        items: items.slice(0, BLUEPRINT_LIMITS.FEED_ITEMS_MAX),
        updatedByUid: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    },
    []
  );

  // Write Audit Log safely
  const writeAuditLog = useCallback(
    async (action: string, target: string, actorOverride?: { uid: string; id: string; name: string; schoolId?: string; principalUid?: string }) => {
      const actorUid = actorOverride?.uid || auth.currentUser?.uid;
      if (!actorUid) return;
      const logId = `LOG-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
      await setDoc(doc(db, 'logs', logId), {
        id: logId,
        schoolId: actorOverride?.schoolId || profileDoc?.schoolId || 'PLATFORM',
        principalUid: actorOverride?.principalUid || profileDoc?.principalUid || (profileDoc?.role === UserRole.PRINCIPAL ? actorUid : ''),
        actorUid,
        actorId: actorOverride?.id || profileDoc?.id || 'USER',
        actorName: sanitizeString(actorOverride?.name || profileDoc?.name || 'User', BLUEPRINT_LIMITS.USER_NAME_MAX),
        action: sanitizeString(action, 120),
        target: sanitizeString(target, 160),
        timestamp: new Date().toLocaleString(),
        createdAt: serverTimestamp(),
      });
    },
    [profileDoc]
  );

  // ============================================================================
  // ID + PASSWORD AUTHENTICATION ACTIONS (Top-down only, zero public signup)
  // ============================================================================

  const loginWithUserId = async (identifier: string, password: string) => {
    const clean = identifier.trim();
    if (!clean || !password) {
      return { ok: false, error: 'Please enter both User ID and Password.' };
    }

    try {
      if (clean.includes('@')) {
        const cleanEmail = clean.toLowerCase();
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          markSessionBiometricUnlocked(cred.user.uid);
          return { ok: true };
        } catch (signInErr) {
          const code =
            typeof signInErr === 'object' && signInErr !== null && 'code' in signInErr
              ? String((signInErr as { code: unknown }).code)
              : '';
          if (
            isSuperAdminEmail(cleanEmail) &&
            (code === 'auth/invalid-credential' || code === 'auth/user-not-found')
          ) {
            try {
              const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
              try {
                await sendEmailVerification(cred.user);
              } catch {
                // Verification email can also be resent on the verification screen
              }
              return { ok: true };
            } catch (createErr) {
              const createCode =
                typeof createErr === 'object' && createErr !== null && 'code' in createErr
                  ? String((createErr as { code: unknown }).code)
                  : '';
              if (createCode === 'auth/email-already-in-use') {
                return {
                  ok: false,
                  error:
                    'This Super Admin Gmail is already registered with a different password (or Google sign-in). Click "Forgot Password" → "Super Admin Email" to set your password.',
                };
              }
              return { ok: false, error: formatAuthError(createErr) };
            }
          }
          throw signInErr;
        }
      }

      const lookupId = sanitizeId(clean.toLowerCase());
      const lookupSnap = await getDoc(doc(db, 'authLookup', lookupId));
      if (!lookupSnap.exists()) {
        if (lookupId === 'sup-001' || lookupId === 'sup-002' || lookupId === 'sup-003') {
          return {
            ok: false,
            error: 'Please sign in with your Super Admin Gmail address first to activate this ID.',
          };
        }
        return { ok: false, error: 'Invalid User ID or Password.' };
      }

      const lookup = lookupSnap.data() as {
        authEmail: string;
        active?: boolean;
      };
      if (lookup.active === false) {
        return {
          ok: false,
          error: 'This account is suspended. Contact your School Principal or Super Admin.',
        };
      }

      const cred = await signInWithEmailAndPassword(auth, lookup.authEmail, password);
      markSessionBiometricUnlocked(cred.user.uid);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) {
      return { ok: false, error: 'Not signed in.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  };

  const refreshVerificationStatus = async () => {
    if (!auth.currentUser) {
      return { verified: false, error: 'Not signed in.' };
    }
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const fbUser = auth.currentUser;
      setFirebaseUser(fbUser);

      if (!fbUser.emailVerified) {
        return { verified: false, error: 'Email is not verified yet. Please click the verification link in your Gmail inbox.' };
      }

      if (isSuperAdminEmail(fbUser.email)) {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getUserProfile(fbUser.uid);
        if (!snap) {
          const supCode = getSuperAdminCodeForEmail(fbUser.email);
          const supEmail = fbUser.email || '';
          const batch = writeBatch(db);
          batch.set(userRef, {
            uid: fbUser.uid,
            id: supCode,
            name: sanitizeString(fbUser.displayName || 'Platform Super Admin', BLUEPRINT_LIMITS.USER_NAME_MAX),
            role: UserRole.SUPER_ADMIN,
            schoolId: 'PLATFORM',
            status: 'Active',
            active: true,
            mustChangePassword: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'users', fbUser.uid, 'private', 'info'), {
            uid: fbUser.uid,
            email: supEmail,
            phone: '',
            schoolId: 'PLATFORM',
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'authLookup', supCode.toLowerCase()), {
            userId: supCode,
            authEmail: supEmail,
            schoolId: 'PLATFORM',
            role: UserRole.SUPER_ADMIN,
            active: true,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        }
      }

      return { verified: true };
    } catch (err) {
      return { verified: false, error: formatAuthError(err) };
    }
  };

  const logout = async () => {
    const uid = auth.currentUser?.uid;
    await signOut(auth);
    if (uid) {
      await clearAllUserCaches(uid).catch(() => {});
    }
  };

  const changePassword = async (_userId: string, newPassword: string) => {
    if (!auth.currentUser) return { ok: false, error: 'Not signed in.' };
    try {
      await updatePassword(auth.currentUser, newPassword);
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        mustChangePassword: false,
        updatedAt: serverTimestamp(),
      });
      await updateBiometricEncryptedPassword(auth.currentUser.uid, newPassword);
      await writeAuditLog('Updated Account Password', profileDoc?.id || auth.currentUser.uid);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: formatAuthError(err) };
    }
  };

  const updateUserAvatar = async (file: File): Promise<string> => {
    if (!auth.currentUser || !profileDoc) {
      throw new Error('Please sign in first.');
    }
    const ext = (file.name.split('.').pop() || 'png').replace(/[^a-zA-Z0-9]/g, '');
    const url = await uploadFileToStorage(`avatars/${auth.currentUser.uid}/avatar.${ext}`, file, 2 * 1024 * 1024);
    await updateDoc(doc(db, 'users', auth.currentUser.uid), {
      avatarUrl: url,
      updatedAt: serverTimestamp(),
    });
    return url;
  };

  // ============================================================================
  // ID & STRONG TEMPORARY PASSWORD HELPERS
  // ============================================================================

  const generateNextId = (role: UserRole): string => {
    const prefix = getRolePrefix(role);
    const nums = users
      .filter((u) => u.id.startsWith(`${prefix}-`))
      .map((u) => parseInt(u.id.split('-')[1] || '0', 10))
      .filter((n) => !Number.isNaN(n));
    const nextNum = (nums.length > 0 ? Math.max(...nums) : 0) + 1;
    return `${prefix}-${String(nextNum).padStart(4, '0')}`;
  };

  const generateStrongTempPassword = (): string => {
    const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lower = 'abcdefghijkmnpqrstuvwxyz';
    const digits = '23456789';
    const symbols = '@#$%&';
    const all = upper + lower + digits + symbols;
    const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];

    const chars = [
      pick(upper),
      pick(lower),
      pick(digits),
      pick(symbols),
      pick(upper),
      pick(lower),
      pick(digits),
      pick(upper),
      pick(lower),
      pick(all),
    ];
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  };

  const resolveUniqueMemberCode = async (role: UserRole): Promise<string> => {
    const prefix = getRolePrefix(role);
    let candidate = generateNextId(role);
    let num = parseInt(candidate.split('-')[1] || '1', 10) || 1;
    for (let attempt = 0; attempt < 25; attempt++) {
      candidate = `${prefix}-${String(num).padStart(4, '0')}`;
      const existingLookup = await getDoc(doc(db, 'authLookup', candidate.toLowerCase()));
      if (!existingLookup.exists()) {
        return candidate;
      }
      num++;
    }
    return `${prefix}-${Math.floor(10000 + Math.random() * 89999)}`;
  };

  const previewNextCredentials = (role: UserRole) => ({
    id: generateNextId(role),
    password: generateStrongTempPassword(),
  });

  // ============================================================================
  // FIRESTORE TOP-DOWN PROVISIONING & CRUD MUTATIONS
  // ============================================================================

  const addAutoUser: SchoolContextValue['addAutoUser'] = async (input) => {
    if (!auth.currentUser || !profileDoc) {
      throw new Error('Authentication required.');
    }

    const memberCode = await resolveUniqueMemberCode(input.role);
    const tempPassword = generateStrongTempPassword();
    const targetSchoolId = input.schoolId || profileDoc.schoolId;
    const school = schools.find((s) => s.id === targetSchoolId);
    const cleanName = sanitizeString(input.name, BLUEPRINT_LIMITS.USER_NAME_MAX);
    const cleanSubject = sanitizeString(input.subject, BLUEPRINT_LIMITS.SUBJECT_MAX);
    const cleanClass = sanitizeString(input.className, BLUEPRINT_LIMITS.CLASS_NAME_MAX);
    const cleanSection = sanitizeString(input.sectionName, 32);
    const cleanRoll = sanitizeString(input.rollNumber, BLUEPRINT_LIMITS.ROLL_MAX);
    const cleanPhone = sanitizeString(input.phone || '', BLUEPRINT_LIMITS.PHONE_MAX);
    const linkedList = input.linkedStudentIds?.length
      ? input.linkedStudentIds.slice(0, 6)
      : input.linkedStudentId
        ? [input.linkedStudentId]
        : [];
    const primaryLinkedId = input.linkedStudentId || linkedList[0];

    const syntheticEmail = buildSyntheticEmail(memberCode, school?.code || targetSchoolId);

    // Create Firebase Auth account on isolated secondary app so admin session stays logged in
    const provAuth = getProvisioningAuth();
    let newUid = '';
    try {
      const cred = await createUserWithEmailAndPassword(provAuth, syntheticEmail, tempPassword);
      await updateProfile(cred.user, { displayName: cleanName });
      newUid = cred.user.uid;
    } finally {
      await signOut(provAuth).catch(() => {});
    }

    const effectivePrincipalUid =
      input.role === UserRole.PRINCIPAL
        ? newUid
        : profileDoc.role === UserRole.PRINCIPAL
          ? auth.currentUser.uid
          : school?.principalUid || auth.currentUser.uid;

    const batch = writeBatch(db);

    const userPayload: Record<string, unknown> = {
      uid: newUid,
      id: memberCode,
      name: cleanName,
      role: input.role,
      schoolId: targetSchoolId,
      principalUid: effectivePrincipalUid,
      status: 'Active',
      active: true,
      mustChangePassword: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanSubject) userPayload.subject = cleanSubject;
    if (input.assignedClasses?.length) userPayload.assignedClasses = input.assignedClasses.slice(0, 15);
    if (cleanClass) userPayload.className = cleanClass;
    if (cleanSection) userPayload.sectionName = cleanSection;
    if (cleanRoll) userPayload.rollNumber = cleanRoll;
    if (input.role === UserRole.STUDENT) userPayload.attendancePercent = 100;
    if (primaryLinkedId) {
      userPayload.linkedStudentId = primaryLinkedId;
      userPayload.linkedStudentIds = linkedList;
    }

    batch.set(doc(db, 'users', newUid), userPayload);
    batch.set(doc(db, 'users', newUid, 'private', 'info'), {
      uid: newUid,
      email: syntheticEmail,
      phone: cleanPhone,
      schoolId: targetSchoolId,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'authLookup', memberCode.toLowerCase()), {
      userId: memberCode,
      authEmail: syntheticEmail,
      schoolId: targetSchoolId,
      role: input.role,
      active: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'schools', targetSchoolId, 'inviteSecrets', memberCode), {
      memberCode,
      schoolId: targetSchoolId,
      principalUid: effectivePrincipalUid,
      activationCode: tempPassword,
      role: input.role,
      name: cleanName,
      updatedAt: serverTimestamp(),
    });

    if (input.role === UserRole.PRINCIPAL && targetSchoolId) {
      batch.update(doc(db, 'schools', targetSchoolId), {
        principalUid: newUid,
        principalCode: memberCode,
        principalName: cleanName,
        status: 'Active',
        updatedAt: serverTimestamp(),
      });
    } else if (input.role === UserRole.TEACHER) {
      batch.set(doc(db, 'teachers', memberCode), {
        id: memberCode,
        schoolId: targetSchoolId,
        principalUid: effectivePrincipalUid,
        teacherUid: newUid,
        memberCode,
        name: cleanName,
        subject: cleanSubject || 'General',
        assignedClasses: input.assignedClasses || [],
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (school) {
        batch.update(doc(db, 'schools', targetSchoolId), {
          teacherCount: (school.teacherCount || teacherDocs.length) + 1,
          updatedAt: serverTimestamp(),
        });
      }
    } else if (input.role === UserRole.STUDENT) {
      const matchedTeacherUids = teacherDocs
        .filter((t) => Boolean(t.uid) && (!t.assignedClasses?.length || t.assignedClasses.includes(cleanClass)))
        .map((t) => t.uid as string)
        .slice(0, BLUEPRINT_LIMITS.TEACHER_UIDS_MAX);

      batch.set(doc(db, 'students', memberCode), {
        id: memberCode,
        schoolId: targetSchoolId,
        principalUid: effectivePrincipalUid,
        studentUid: newUid,
        teacherUids: matchedTeacherUids,
        parentUids: [],
        memberCode,
        name: cleanName,
        className: cleanClass || 'Unassigned',
        ...(cleanSection ? { sectionName: cleanSection } : {}),
        rollNumber: cleanRoll || memberCode,
        attendancePercent: 100,
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (school) {
        batch.update(doc(db, 'schools', targetSchoolId), {
          studentCount: (school.studentCount || studentDocs.length) + 1,
          updatedAt: serverTimestamp(),
        });
      }
    } else if (input.role === UserRole.PARENT && primaryLinkedId) {
      batch.set(doc(db, 'parents', memberCode), {
        id: memberCode,
        schoolId: targetSchoolId,
        principalUid: effectivePrincipalUid,
        parentUid: newUid,
        memberCode,
        name: cleanName,
        linkedStudentId: primaryLinkedId,
        linkedStudentIds: linkedList,
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    await writeAuditLog(`Provisioned ${input.role}`, `${memberCode} (${cleanName})`);

    return {
      uid: newUid,
      id: memberCode,
      email: syntheticEmail,
      password: tempPassword,
      claimStatus: 'Unclaimed',
      name: cleanName,
      role: input.role,
      schoolId: targetSchoolId,
      principalUid: effectivePrincipalUid,
      phone: cleanPhone,
      subject: cleanSubject || undefined,
      assignedClasses: input.assignedClasses,
      className: cleanClass || undefined,
      sectionName: cleanSection || undefined,
      rollNumber: cleanRoll || undefined,
      attendancePercent: input.role === UserRole.STUDENT ? 100 : undefined,
      linkedStudentId: primaryLinkedId,
      linkedStudentIds: linkedList.length ? linkedList : undefined,
      mustChangePassword: true,
      status: 'Active',
      active: true,
      createdAt: todayIsoDate(),
    };
  };

  const updateParentChildren: SchoolContextValue['updateParentChildren'] = async (parentId, studentIds) => {
    if (!auth.currentUser || profileDoc?.role !== UserRole.PRINCIPAL) throw new Error('Only the school Principal can edit parent links.');
    const parent = users.find((u) => u.id === parentId && u.role === UserRole.PARENT && u.schoolId === profileDoc.schoolId);
    const normalized = Array.from(new Set(studentIds)).filter((id) => studentDocs.some((stu) => stu.id === id && stu.schoolId === profileDoc.schoolId)).slice(0, 6);
    if (!parent || normalized.length === 0) throw new Error('Select at least one student from this school.');
    const linkedStudentId = normalized[0];
    const batch = writeBatch(db);
    batch.set(doc(db, 'parents', parentId), { linkedStudentId, linkedStudentIds: normalized, updatedAt: serverTimestamp() }, { merge: true });
    if (parent.uid) batch.set(doc(db, 'users', parent.uid), { linkedStudentId, linkedStudentIds: normalized, updatedAt: serverTimestamp() }, { merge: true });
    const enrSnap = await getDoc(doc(db, 'enrollments', parentId));
    if (enrSnap.exists()) batch.set(doc(db, 'enrollments', parentId), { linkedStudentId, linkedStudentIds: normalized, updatedAt: serverTimestamp() }, { merge: true });
    await batch.commit();
    await writeAuditLog('Updated Parent Linked Children', `${parentId} · ${normalized.join(', ')}`);
  };

  const toggleUserStatus = async (userId: string) => {
    const target = users.find((u) => u.id === userId);
    if (!target || target.role === UserRole.SUPER_ADMIN) return;
    const nextStatus: 'Active' | 'Suspended' = target.status === 'Suspended' ? 'Active' : 'Suspended';
    const nextActive = nextStatus === 'Active';

    const batch = writeBatch(db);
    if (target.uid) {
      batch.update(doc(db, 'users', target.uid), {
        status: nextStatus,
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
    }

    const lkRef = doc(db, 'authLookup', target.id.toLowerCase());
    const lkSnap = await getDoc(lkRef);
    if (lkSnap.exists()) {
      batch.update(lkRef, {
        active: nextActive,
        updatedAt: serverTimestamp(),
      });
    }

    if (target.role === UserRole.TEACHER) {
      batch.update(doc(db, 'teachers', target.id), { status: nextStatus, updatedAt: serverTimestamp() });
    } else if (target.role === UserRole.STUDENT) {
      batch.update(doc(db, 'students', target.id), { status: nextStatus, updatedAt: serverTimestamp() });
    } else if (target.role === UserRole.PARENT) {
      batch.update(doc(db, 'parents', target.id), { status: nextStatus, updatedAt: serverTimestamp() });
    }

    await batch.commit();
    await writeAuditLog(`Set Account ${nextStatus}`, `${target.id} (${target.name})`);
  };

  const updateMemberDetails: SchoolContextValue['updateMemberDetails'] = async (userId, patch) => {
    const target = users.find((u) => u.id === userId);
    if (!target || target.role === UserRole.SUPER_ADMIN) return;

    const batch = writeBatch(db);
    const cleanName = patch.name !== undefined ? sanitizeString(patch.name, BLUEPRINT_LIMITS.USER_NAME_MAX) : undefined;
    const cleanSubject = patch.subject !== undefined ? sanitizeString(patch.subject, BLUEPRINT_LIMITS.SUBJECT_MAX) : undefined;
    const cleanClass = patch.className !== undefined ? sanitizeString(patch.className, BLUEPRINT_LIMITS.CLASS_NAME_MAX) : undefined;
    const cleanSection = patch.sectionName !== undefined ? sanitizeString(patch.sectionName, 32) : undefined;
    const cleanRoll = patch.rollNumber !== undefined ? sanitizeString(patch.rollNumber, BLUEPRINT_LIMITS.ROLL_MAX) : undefined;
    const linkedList = patch.linkedStudentIds?.slice(0, 6);

    const userPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (cleanName) userPatch.name = cleanName;
    if (cleanSubject !== undefined) userPatch.subject = cleanSubject;
    if (patch.assignedClasses !== undefined) userPatch.assignedClasses = patch.assignedClasses.slice(0, 15);
    if (cleanClass !== undefined) userPatch.className = cleanClass;
    if (cleanSection !== undefined) userPatch.sectionName = cleanSection;
    if (cleanRoll !== undefined) userPatch.rollNumber = cleanRoll;
    if (linkedList && linkedList.length > 0) {
      userPatch.linkedStudentIds = linkedList;
      userPatch.linkedStudentId = linkedList[0];
    }

    if (target.uid) {
      batch.update(doc(db, 'users', target.uid), userPatch);
    }

    if (target.role === UserRole.TEACHER) {
      const tPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (cleanName) tPatch.name = cleanName;
      if (cleanSubject !== undefined) tPatch.subject = cleanSubject;
      if (patch.assignedClasses !== undefined) tPatch.assignedClasses = patch.assignedClasses.slice(0, 15);
      batch.update(doc(db, 'teachers', target.id), tPatch);
    } else if (target.role === UserRole.STUDENT) {
      const sPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (cleanName) sPatch.name = cleanName;
      if (cleanClass !== undefined) sPatch.className = cleanClass;
      if (cleanSection !== undefined) sPatch.sectionName = cleanSection;
      if (cleanRoll !== undefined) sPatch.rollNumber = cleanRoll;
      batch.update(doc(db, 'students', target.id), sPatch);
    } else if (target.role === UserRole.PARENT) {
      const pPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (cleanName) pPatch.name = cleanName;
      if (linkedList && linkedList.length > 0) {
        pPatch.linkedStudentIds = linkedList;
        pPatch.linkedStudentId = linkedList[0];
      }
      batch.update(doc(db, 'parents', target.id), pPatch);
    }

    await batch.commit();
    await writeAuditLog('Updated Member Profile', `${target.id} (${cleanName || target.name})`);
  };

  const addSchool: SchoolContextValue['addSchool'] = async (input) => {
    if (!auth.currentUser || !profileDoc) {
      throw new Error('Authentication required.');
    }
    const cleanName = sanitizeString(input.name, BLUEPRINT_LIMITS.SCHOOL_NAME_MAX);
    const cleanCity = sanitizeString(input.city, BLUEPRINT_LIMITS.CITY_MAX);
    const schoolId = `SCH-${String(schools.length + 1).padStart(3, '0')}-${Math.floor(10 + Math.random() * 89)}`;
    const feeMap = { Starter: 7500, Standard: 12000, 'Campus Pro': 18500 };
    const code = toSchoolCode(cleanName, cleanCity);

    await setDoc(doc(db, 'schools', schoolId), {
      id: schoolId,
      name: cleanName,
      city: cleanCity,
      code,
      ownerUid: auth.currentUser.uid,
      principalUid: '',
      principalCode: '',
      principalName: 'Unassigned',
      plan: input.plan,
      studentCount: 0,
      teacherCount: 0,
      attendanceAvg: 0,
      status: 'Active',
      monthlyFee: feeMap[input.plan],
      billingStatus: 'Paid',
      joinedDate: todayIsoDate(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await writeAuditLog('Registered School', `${cleanName} (${cleanCity})`);

    return {
      id: schoolId,
      name: cleanName,
      city: cleanCity,
      code,
      ownerUid: auth.currentUser.uid,
      principalName: 'Unassigned',
      plan: input.plan,
      studentCount: 0,
      teacherCount: 0,
      attendanceAvg: 0,
      status: 'Active',
      monthlyFee: feeMap[input.plan],
      billingStatus: 'Paid',
      joinedDate: todayIsoDate(),
    };
  };

  const toggleSchoolStatus = async (schoolId: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    const nextStatus = target.status === 'Active' ? 'Suspended' : 'Active';
    await updateDoc(doc(db, 'schools', schoolId), { status: nextStatus, updatedAt: serverTimestamp() });
    await writeAuditLog(`Set School ${nextStatus}`, `${target.name} (${schoolId})`);
  };

  const markSchoolBillingPaid = async (schoolId: string) => {
    const target = schools.find((s) => s.id === schoolId);
    if (!target) return;
    await updateDoc(doc(db, 'schools', schoolId), { billingStatus: 'Paid', updatedAt: serverTimestamp() });
    await writeAuditLog('Marked Billing Paid', `${target.name} (${schoolId})`);
  };

  const submitResetRequest = async (rawId: string, reason: string) => {
    if (!auth.currentUser) {
      return { ok: false, error: 'Please sign in first to submit a password reset request.' };
    }
    const cleanId = sanitizeId(rawId.toUpperCase());
    if (!BLUEPRINT_LIMITS.MEMBER_CODE_PATTERN.test(cleanId)) {
      return { ok: false, error: 'Enter a valid User ID (e.g. STD-0001, TCH-0001, PRT-0001, or PRI-0001).' };
    }
    const targetRole = detectRoleFromId(cleanId);
    if (!targetRole || targetRole === UserRole.SUPER_ADMIN) {
      return { ok: false, error: 'Super Admin accounts use Email password reset.' };
    }

    try {
      const lookupSnap = await getDoc(doc(db, 'authLookup', cleanId.toLowerCase()));
      const matchedUser = users.find((u) => u.id === cleanId);
      const targetSchoolId = lookupSnap.exists()
        ? String(lookupSnap.data().schoolId)
        : matchedUser?.schoolId || profileDoc?.schoolId;

      if (!targetSchoolId || targetSchoolId === 'PLATFORM') {
        return { ok: false, error: `User ID "${cleanId}" was not found.` };
      }

      const targetName = matchedUser?.name || cleanId;
      const targetPrincipalUid = matchedUser?.principalUid || '';

      const authorityRole =
        targetRole === UserRole.PRINCIPAL ? UserRole.SUPER_ADMIN : UserRole.PRINCIPAL;
      const reqId = `RST-${Date.now()}`;

      await setDoc(doc(db, 'resetRequests', reqId), {
        id: reqId,
        schoolId: targetSchoolId,
        principalUid: targetPrincipalUid,
        requestedByUid: auth.currentUser.uid,
        userId: cleanId,
        userName: targetName,
        targetRole,
        authorityRole,
        reason: sanitizeString(reason || 'Password reset requested', BLUEPRINT_LIMITS.REASON_MAX),
        status: 'Pending',
        requestedAt: new Date().toLocaleString(),
        createdAt: serverTimestamp(),
      });

      return {
        ok: true,
        authority: authorityRole === UserRole.SUPER_ADMIN ? 'Super Admin' : 'School Principal',
      };
    } catch (err) {
      return { ok: false, error: formatFirestoreErrorMessage(err) };
    }
  };

  const resolveAdminPasswordLookup = async (userId: string): Promise<PasswordResetResult> => {
    const user = users.find((u) => u.id === userId);
    const activeSecret = inviteSecrets[userId]?.activationCode;

    if (user?.mustChangePassword && activeSecret) {
      return {
        userId,
        newPassword: activeSecret,
        requiresBlazeAdminSdk: false,
        message: `Initial temporary password is still active for ${userId} (user has not changed it yet).`,
      };
    }

    return {
      userId,
      newPassword: '',
      requiresBlazeAdminSdk: true,
      message: `${userId} has already changed their personal password. Overwriting an existing Firebase Auth password requires the Blaze Cloud Function (adminResetUserPassword) with firebase-admin.`,
    };
  };

  const approvePasswordReset = async (requestId: string): Promise<PasswordResetResult | null> => {
    const req = resetRequests.find((r) => r.id === requestId);
    if (!req || !req.schoolId) return null;
    const result = await resolveAdminPasswordLookup(req.userId);
    await updateDoc(doc(db, 'resetRequests', requestId), {
      status: 'Completed',
      resolvedAt: serverTimestamp(),
    });
    await writeAuditLog('Resolved Password Reset Ticket', `${req.userId} (${req.userName})`);
    return result;
  };

  const directResetUserPassword = async (userId: string): Promise<PasswordResetResult | null> => {
    const user = users.find((u) => u.id === userId);
    if (!user || user.role === UserRole.SUPER_ADMIN) return null;
    const result = await resolveAdminPasswordLookup(userId);
    await writeAuditLog('Checked Account Credentials', `${user.id} (${user.name})`);
    return result;
  };

  const markTeacherAttendance: SchoolContextValue['markTeacherAttendance'] = async (date, records) => {
    if (!auth.currentUser || profileDoc?.role !== UserRole.PRINCIPAL) throw new Error('Only the school Principal can mark staff attendance.');
    const principalUid = auth.currentUser.uid;
    const schoolId = profileDoc.schoolId;
    const batch = writeBatch(db);
    const existing = await Promise.all(records.map((record) => getDoc(doc(db, 'teacherAttendance', sanitizeId(`TAT-${date}-${record.teacherId}`)))));
    records.forEach((record, index) => {
      if (!record.teacherId || !['Present', 'Absent', 'Late', 'Leave'].includes(record.status)) throw new Error('Invalid teacher attendance record.');
      const id = sanitizeId(`TAT-${date}-${record.teacherId}`);
      const old = existing[index];
      batch.set(doc(db, 'teacherAttendance', id), {
        id, schoolId, principalUid,
        teacherId: record.teacherId, teacherUid: record.teacherUid,
        teacherName: sanitizeString(record.teacherName, BLUEPRINT_LIMITS.USER_NAME_MAX),
        date, status: record.status, markedByUid: principalUid,
        createdAt: old.exists() ? old.data().createdAt : serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    await writeAuditLog('Marked Staff Attendance', `${date} · ${records.length} staff`);
  };

  const saveTeacherSalary: SchoolContextValue['saveTeacherSalary'] = async (input) => {
    if (!auth.currentUser || profileDoc?.role !== UserRole.PRINCIPAL) throw new Error('Only the school Principal can manage payroll.');
    const numeric = [input.baseSalary, input.allowances, input.deductions, input.absentDays, input.absentDeduction, input.advances, input.otherDeductions];
    if (numeric.some((v) => !Number.isFinite(v) || v < 0) || !input.teacherId || !/^\d{4}-\d{2}$/.test(input.month)) throw new Error('Enter valid salary details.');
    const netSalary = Math.max(0, input.baseSalary + input.allowances - input.deductions - input.absentDeduction - input.advances - input.otherDeductions);
    const id = sanitizeId(`SAL-${input.month}-${input.teacherId}`);
    const teacherName = sanitizeString(input.teacherName, BLUEPRINT_LIMITS.USER_NAME_MAX);
    const salaryRef = doc(db, 'salaries', id);
    const existingSalary = await getDoc(salaryRef);
    await setDoc(salaryRef, {
      ...input, id, teacherName, schoolId: profileDoc.schoolId, principalUid: auth.currentUser.uid,
      netSalary, status: 'Unpaid', updatedAt: serverTimestamp(),
      createdAt: existingSalary.exists() ? existingSalary.data().createdAt : serverTimestamp(),
    }, { merge: true });
    await writeAuditLog('Updated Teacher Salary', `${teacherName} · ${input.month} · PKR ${netSalary}`);
  };

  const markSalaryPaid: SchoolContextValue['markSalaryPaid'] = async (salaryId) => {
    if (!auth.currentUser || profileDoc?.role !== UserRole.PRINCIPAL) throw new Error('Only the school Principal can mark salaries paid.');
    const salary = salaries.find((item) => item.id === salaryId);
    if (!salary || salary.schoolId !== profileDoc.schoolId) throw new Error('Salary record not found in this school.');
    await setDoc(doc(db, 'salaries', salaryId), { status: 'Paid', paidAt: todayIsoDate(), updatedAt: serverTimestamp() }, { merge: true });
    await writeAuditLog('Marked Teacher Salary Paid', `${salary.teacherName} · ${salary.month} · PKR ${salary.netSalary}`);
  };

  const markClassAttendance: SchoolContextValue['markClassAttendance'] = async (
    className,
    date,
    records
  ) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const batch = writeBatch(db);

    records.forEach((r) => {
      const stu = studentDocs.find((s) => s.id === r.studentId);
      const entryId = sanitizeId(`ATT-${date}-${r.studentId}`);
      const existingAtt = attendance.find((a) => a.id === entryId);
      const ref = doc(db, 'attendance', entryId);

      if (existingAtt) {
        batch.update(ref, {
          status: r.status,
          markedBy: profileDoc.id,
          markedByUid: auth.currentUser!.uid,
          studentUid: stu?.uid || existingAtt.studentUid || '',
          parentUids: stu?.parentUids || existingAtt.parentUids || [],
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          id: entryId,
          schoolId,
          principalUid,
          studentId: r.studentId,
          studentUid: stu?.uid || '',
          parentUids: stu?.parentUids || [],
          studentName: sanitizeString(r.studentName, BLUEPRINT_LIMITS.USER_NAME_MAX),
          className: sanitizeString(className, BLUEPRINT_LIMITS.CLASS_NAME_MAX),
          date,
          status: r.status,
          markedBy: profileDoc.id,
          markedByUid: auth.currentUser!.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    const presentCount = records.filter((r) => r.status === 'Present' || r.status === 'Late').length;
    const pct = records.length ? Math.round((presentCount / records.length) * 100) : 0;

    const targetClass = classes.find((c) => c.name === className);
    if (targetClass) {
      batch.update(doc(db, 'classes', targetClass.id), {
        attendanceToday: pct,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    if (targetClass) {
      const nextClasses = classes.map((c) => (c.id === targetClass.id ? { ...c, attendanceToday: pct } : c));
      await syncFeedBundle(schoolId, 'classes', nextClasses);
    }
  };

  const addHomework: SchoolContextValue['addHomework'] = async (item, attachmentFile) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const hwId = `HW-${Date.now()}`;

    let attachmentUrl = '';
    if (attachmentFile) {
      attachmentUrl = await uploadHomeworkAttachment(hwId, attachmentFile);
    }

    const newHw: HomeworkItem = {
      id: hwId,
      schoolId,
      principalUid,
      className: sanitizeString(item.className, BLUEPRINT_LIMITS.CLASS_NAME_MAX),
      subject: sanitizeString(item.subject, BLUEPRINT_LIMITS.SUBJECT_MAX),
      title: sanitizeString(item.title, BLUEPRINT_LIMITS.TITLE_MAX),
      description: sanitizeString(item.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
      dueDate: item.dueDate,
      attachmentUrl: attachmentUrl || undefined,
      assignedBy: sanitizeString(item.assignedBy || profileDoc.name, BLUEPRINT_LIMITS.USER_NAME_MAX),
      assignedByUid: auth.currentUser.uid,
      assignedDate: todayIsoDate(),
      completedByStudentIds: [],
    };

    await setDoc(doc(db, 'homework', hwId), {
      id: newHw.id,
      schoolId,
      principalUid,
      className: newHw.className,
      subject: newHw.subject,
      title: newHw.title,
      description: newHw.description,
      dueDate: newHw.dueDate,
      attachmentUrl: attachmentUrl || '',
      assignedBy: newHw.assignedBy,
      assignedByUid: auth.currentUser.uid,
      assignedDate: newHw.assignedDate,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await syncFeedBundle(schoolId, 'homework', [newHw, ...homework]);
  };

  const toggleHomeworkComplete = async (homeworkId: string, studentId: string) => {
    if (!auth.currentUser || !profileDoc) return;
    const prevDone = (submittedHomeworkIds[homeworkId] || []).includes(studentId);
    const nextDone = !prevDone;

    await setDoc(doc(db, 'homework', homeworkId, 'submissions', auth.currentUser.uid), {
      studentUid: auth.currentUser.uid,
      studentId,
      schoolId: profileDoc.schoolId,
      completed: nextDone,
      submittedAt: serverTimestamp(),
    }, { merge: true });

    setSubmittedHomeworkIds((prev) => ({
      ...prev,
      [homeworkId]: nextDone ? [studentId] : [],
    }));
  };

  const uploadHomeworkSubmission = async (homeworkId: string, file: File) => {
    if (!auth.currentUser || profileDoc?.role !== UserRole.STUDENT) {
      throw new Error('Sign in as a student to submit homework.');
    }
    const submissionUrl = await uploadHomeworkSubmissionFile(homeworkId, file);
    setHomeworkSubmissionUrls((previous) => ({ ...previous, [homeworkId]: submissionUrl }));
    setSubmittedHomeworkIds((previous) => ({
      ...previous,
      [homeworkId]: Array.from(new Set([...(previous[homeworkId] || []), profileDoc.id])),
    }));
  };

  const addExam: SchoolContextValue['addExam'] = async (input) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const examId = `EXM-${Date.now()}`;
    const exam: ExamItem = {
      id: examId,
      schoolId,
      principalUid,
      name: sanitizeString(input.name, 120),
      className: sanitizeString(input.className, BLUEPRINT_LIMITS.CLASS_NAME_MAX),
      subject: sanitizeString(input.subject, BLUEPRINT_LIMITS.SUBJECT_MAX),
      examDate: input.examDate || todayIsoDate(),
      totalMarks: Math.max(1, Math.min(1000, Number(input.totalMarks) || 100)),
      status: 'Scheduled',
      createdByUid: auth.currentUser.uid,
    };

    await setDoc(doc(db, 'exams', examId), {
      ...exam,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await syncFeedBundle(schoolId, 'exams', [exam, ...exams]);
  };

  const toggleExamStatus = async (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return;
    const nextStatus: ExamItem['status'] = target.status === 'Scheduled' ? 'Completed' : 'Scheduled';
    await updateDoc(doc(db, 'exams', examId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    const nextExams = exams.map((e) => (e.id === examId ? { ...e, status: nextStatus } : e));
    await syncFeedBundle(target.schoolId, 'exams', nextExams);
  };

  const deleteExam = async (examId: string) => {
    const target = exams.find((e) => e.id === examId);
    if (!target) return;
    await deleteDoc(doc(db, 'exams', examId));
    const nextExams = exams.filter((e) => e.id !== examId);
    await syncFeedBundle(target.schoolId, 'exams', nextExams);
  };

  const upsertExamMark: SchoolContextValue['upsertExamMark'] = async (mark) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const stu = studentDocs.find((s) => s.id === mark.studentId);

    const existing = marks.find(
      (m) =>
        m.studentId === mark.studentId &&
        m.subject === mark.subject &&
        m.examName === mark.examName
    );
    const resId = existing?.id || sanitizeId(`MRK-${mark.studentId}-${mark.subject}-${Date.now()}`);
    const ref = doc(db, 'results', resId);

    if (existing) {
      await updateDoc(ref, {
        ...(mark.examId ? { examId: mark.examId } : {}),
        obtained: Number(mark.obtained),
        total: Number(mark.total),
        grade: sanitizeString(mark.grade, 8),
        remarks: sanitizeString(mark.remarks, BLUEPRINT_LIMITS.REMARKS_MAX),
        gradedByUid: auth.currentUser.uid,
        studentUid: stu?.uid || existing.studentUid || '',
        parentUids: stu?.parentUids || existing.parentUids || [],
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: resId,
        schoolId,
        principalUid,
        ...(mark.examId ? { examId: mark.examId } : {}),
        examName: sanitizeString(mark.examName, 120),
        studentId: mark.studentId,
        studentUid: stu?.uid || '',
        parentUids: stu?.parentUids || [],
        studentName: sanitizeString(mark.studentName, BLUEPRINT_LIMITS.USER_NAME_MAX),
        className: sanitizeString(mark.className, BLUEPRINT_LIMITS.CLASS_NAME_MAX),
        subject: sanitizeString(mark.subject, BLUEPRINT_LIMITS.SUBJECT_MAX),
        obtained: Number(mark.obtained),
        total: Number(mark.total),
        grade: sanitizeString(mark.grade, 8),
        remarks: sanitizeString(mark.remarks, BLUEPRINT_LIMITS.REMARKS_MAX),
        gradedByUid: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const payFeeChallan = async (feeId: string, method: PaymentRecord['method'] = 'Online') => {
    if (!auth.currentUser || !profileDoc) return;
    if (
      ![UserRole.PRINCIPAL, UserRole.SUPER_ADMIN].includes(profileDoc.role) ||
      !['Cash', 'Bank'].includes(method)
    ) {
      throw new Error('Only school administrators can record a verified cash or bank fee payment.');
    }
    const target = fees.find((f) => f.id === feeId);
    if (!target || target.status === 'Paid') return;

    const paymentId = `PAY-${Date.now()}`;
    const paidDate = todayIsoDate();
    const batch = writeBatch(db);

    batch.update(doc(db, 'fees', feeId), {
      status: 'Paid',
      paidAt: paidDate,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'payments', paymentId), {
      id: paymentId,
      schoolId: target.schoolId || profileDoc.schoolId,
      principalUid: target.principalUid || profileDoc.principalUid || auth.currentUser.uid,
      feeId,
      invoiceNo: target.invoiceNo,
      studentId: target.studentId,
      studentUid: target.studentUid || '',
      parentUids: target.parentUids || [],
      studentName: target.studentName,
      amount: target.amount,
      method,
      paidByUid: auth.currentUser.uid,
      status: 'Completed',
      paidAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  };

  const createFeeChallan: SchoolContextValue['createFeeChallan'] = async (input) => {
    if (!auth.currentUser || !profileDoc) return;
    const student = users.find((u) => u.id === input.studentId) || studentDocs.find((s) => s.id === input.studentId);
    if (!student) return;

    const feeId = `FEE-${Date.now()}`;
    const invoiceNo = `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';

    await setDoc(doc(db, 'fees', feeId), {
      id: feeId,
      schoolId,
      principalUid,
      invoiceNo,
      studentId: student.id,
      studentUid: student.uid || '',
      parentUids: student.parentUids || [],
      studentName: sanitizeString(student.name, BLUEPRINT_LIMITS.USER_NAME_MAX),
      className: sanitizeString(student.className || 'General', BLUEPRINT_LIMITS.CLASS_NAME_MAX),
      month: sanitizeString(input.month, 40),
      amount: Number(input.amount),
      dueDate: input.dueDate,
      status: 'Pending',
      createdByUid: auth.currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const addNotice: SchoolContextValue['addNotice'] = async (input) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const noticeId = `NOT-${Date.now()}`;
    const today = todayIsoDate();

    const newNotice: NoticeItem = {
      id: noticeId,
      schoolId,
      principalUid,
      title: sanitizeString(input.title, BLUEPRINT_LIMITS.TITLE_MAX),
      body: sanitizeString(input.body, BLUEPRINT_LIMITS.NOTICE_BODY_MAX),
      audience: input.audience,
      authorUid: auth.currentUser.uid,
      authorName: sanitizeString(profileDoc.name, BLUEPRINT_LIMITS.USER_NAME_MAX),
      authorRole: profileDoc.role,
      date: today,
      priority: input.priority,
    };

    await setDoc(doc(db, 'announcements', noticeId), {
      ...newNotice,
      createdAt: serverTimestamp(),
    });

    if (schoolId !== 'PLATFORM') {
      await syncFeedBundle(schoolId, 'notices', [newNotice, ...campusNotices]);
    }
  };

  const sendMessage: SchoolContextValue['sendMessage'] = async (
    toId,
    toName,
    text,
    studentContext,
    toUid
  ) => {
    if (!auth.currentUser || !profileDoc || !text.trim()) return;
    const recipientUid = toUid || users.find((u) => u.id === toId)?.uid;
    if (!recipientUid) {
      throw new Error('Recipient account UID is unavailable.');
    }

    const msgId = `MSG-${Date.now()}`;
    await setDoc(doc(db, 'messages', msgId), {
      id: msgId,
      schoolId: profileDoc.schoolId,
      principalUid: profileDoc.principalUid || '',
      participantUids: [auth.currentUser.uid, recipientUid],
      fromUid: auth.currentUser.uid,
      fromId: profileDoc.id,
      fromName: sanitizeString(profileDoc.name, BLUEPRINT_LIMITS.USER_NAME_MAX),
      fromRole: profileDoc.role,
      toId: sanitizeString(toId, 32),
      toUid: recipientUid,
      toName: sanitizeString(toName, BLUEPRINT_LIMITS.USER_NAME_MAX),
      studentContext: sanitizeString(studentContext, 140),
      text: sanitizeString(text, BLUEPRINT_LIMITS.MESSAGE_MAX),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      createdAt: serverTimestamp(),
    });
  };

  const addClassRoom: SchoolContextValue['addClassRoom'] = async (input) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const teacher = users.find((u) => u.id === input.classTeacherId);
    const clsId = `CLS-${Date.now()}`;

    const cls: ClassRoom = {
      id: clsId,
      schoolId,
      principalUid,
      name: sanitizeString(input.name, BLUEPRINT_LIMITS.CLASS_NAME_MAX),
      grade: sanitizeString(input.grade || '10', 16),
      section: sanitizeString(input.section || 'A', 16),
      classTeacherId: input.classTeacherId || '',
      classTeacherUid: teacher?.uid || '',
      classTeacherName: teacher?.name || 'Unassigned',
      room: sanitizeString(input.room || 'Room 101', BLUEPRINT_LIMITS.ROOM_MAX),
      studentCount: 0,
      attendanceToday: 0,
    };

    await setDoc(doc(db, 'classes', clsId), {
      ...cls,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await syncFeedBundle(schoolId, 'classes', [...classes, cls]);
  };

  const addSubject: SchoolContextValue['addSubject'] = async (input) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const teacher = users.find((u) => u.id === input.teacherId);
    const subId = `SUB-${Date.now()}`;

    const subj: SubjectItem = {
      id: subId,
      schoolId,
      principalUid,
      name: sanitizeString(input.name, BLUEPRINT_LIMITS.SUBJECT_MAX),
      code: sanitizeString(input.code || input.name.slice(0, 4).toUpperCase(), 24),
      className: sanitizeString(input.className || 'All Classes', BLUEPRINT_LIMITS.CLASS_NAME_MAX),
      teacherId: input.teacherId || '',
      teacherUid: teacher?.uid || '',
      teacherName: teacher?.name || 'Unassigned',
    };

    await setDoc(doc(db, 'subjects', subId), {
      ...subj,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await syncFeedBundle(schoolId, 'subjects', [...subjects, subj]);
  };

  const deleteSubject = async (subjectId: string) => {
    const target = subjects.find((s) => s.id === subjectId);
    if (!target) return;
    await deleteDoc(doc(db, 'subjects', subjectId));
    const next = subjects.filter((s) => s.id !== subjectId);
    await syncFeedBundle(target.schoolId, 'subjects', next);
  };

  const addTimetableSlot: SchoolContextValue['addTimetableSlot'] = async (input) => {
    if (!auth.currentUser || !profileDoc) return;
    const schoolId = profileDoc.schoolId;
    const principalUid = profileDoc.role === UserRole.PRINCIPAL ? auth.currentUser.uid : profileDoc.principalUid || '';
    const teacher = users.find((u) => u.id === input.teacherId);
    const slotId = `TT-${Date.now()}`;

    const slot: TimetableSlot = {
      id: slotId,
      schoolId,
      principalUid,
      day: input.day,
      period: Number(input.period) || 1,
      time: sanitizeString(input.time, 32),
      className: sanitizeString(input.className, BLUEPRINT_LIMITS.CLASS_NAME_MAX),
      subject: sanitizeString(input.subject, BLUEPRINT_LIMITS.SUBJECT_MAX),
      teacherId: input.teacherId || '',
      teacherUid: teacher?.uid || '',
      teacherName: teacher?.name || 'Faculty',
      room: sanitizeString(input.room || 'Room 101', BLUEPRINT_LIMITS.ROOM_MAX),
    };

    await setDoc(doc(db, 'timetable', slotId), {
      ...slot,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await syncFeedBundle(schoolId, 'timetable', [...timetable, slot]);
  };

  const deleteTimetableSlot = async (slotId: string) => {
    const target = timetable.find((t) => t.id === slotId);
    if (!target) return;
    await deleteDoc(doc(db, 'timetable', slotId));
    const next = timetable.filter((t) => t.id !== slotId);
    const targetSchoolId = target.schoolId || profileDoc?.schoolId;
    if (targetSchoolId) {
      await syncFeedBundle(targetSchoolId, 'timetable', next);
    }
  };

  const updatePlatformSettings = async (settings: PlatformSettings) => {
    if (!auth.currentUser) return;
    await setDoc(doc(db, 'settings', 'global'), {
      academicYear: sanitizeString(settings.academicYear, 32),
      supportEmail: sanitizeString(settings.supportEmail, 120),
      autoPrefixEnabled: Boolean(settings.autoPrefixEnabled),
      updatedByUid: auth.currentUser.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog('Updated Platform Settings', settings.academicYear);
  };

  const currentUser = useMemo<UserAccount | null>(() => {
    if (!profileDoc) return null;
    return {
      ...profileDoc,
      phone: privatePhone || profileDoc.phone,
    };
  }, [profileDoc, privatePhone]);

  return (
    <SchoolContext.Provider
      value={{
        authReady,
        loadingData,
        firebaseUser,
        currentUser,
        schools,
        users,
        classes,
        subjects,
        timetable,
        attendance,
        teacherAttendance,
        salaries,
        homework: enrichedHomework,
        homeworkSubmissionUrls,
        homeworkSubmissionFeedbacks,
        exams,
        marks,
        fees,
        payments,
        notices,
        messages,
        resetRequests,
        logs,
        platformSettings,
        loginWithUserId,
        sendPasswordReset,
        resendVerificationEmail,
        refreshVerificationStatus,
        logout,
        changePassword,
        updateUserAvatar,
        previewNextCredentials,
        addAutoUser,
        updateParentChildren,
        toggleUserStatus,
        updateMemberDetails,
        addSchool,
        toggleSchoolStatus,
        markSchoolBillingPaid,
        submitResetRequest,
        approvePasswordReset,
        directResetUserPassword,
        markClassAttendance,
        markTeacherAttendance,
        saveTeacherSalary,
        markSalaryPaid,
        addHomework,
        toggleHomeworkComplete,
        uploadHomeworkSubmission,
        addExam,
        toggleExamStatus,
        deleteExam,
        upsertExamMark,
        payFeeChallan,
        createFeeChallan,
        addNotice,
        sendMessage,
        addClassRoom,
        addSubject,
        deleteSubject,
        addTimetableSlot,
        deleteTimetableSlot,
        updatePlatformSettings,
      }}
    >
      {children}
    </SchoolContext.Provider>
  );
};

export function useSchool() {
  const ctx = useContext(SchoolContext);
  if (!ctx) throw new Error('useSchool must be used within SchoolProvider');
  return ctx;
}
