export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  PRINCIPAL = 'PRINCIPAL',
  TEACHER = 'TEACHER',
  STUDENT = 'STUDENT',
  PARENT = 'PARENT',
}

export type PlatformType = 'WEB_DESKTOP' | 'MOBILE_APP';

export type CommonPage =
  | 'splash'
  | 'onboarding'
  | 'landing'
  | 'login'
  | 'forgot'
  | 'download';

export type SuperAdminPage =
  | 'sa-dashboard'
  | 'sa-schools'
  | 'sa-principals'
  | 'sa-subscriptions'
  | 'sa-resets'
  | 'sa-announcements'
  | 'sa-logs'
  | 'sa-apk'
  | 'sa-settings';

export type PrincipalPage =
  | 'pr-dashboard'
  | 'pr-teachers'
  | 'pr-staff-attendance'
  | 'pr-payroll'
  | 'pr-homework'
  | 'pr-question-papers'
  | 'pr-students'
  | 'pr-parents'
  | 'pr-classes'
  | 'pr-academics'
  | 'pr-fees'
  | 'pr-notices-resets';

export type TeacherPage =
  | 'tc-home'
  | 'tc-attendance'
  | 'tc-homework'
  | 'tc-question-papers'
  | 'tc-marks'
  | 'tc-timetable'
  | 'tc-messages'
  | 'tc-profile'
  | 'tc-payroll';

export type StudentPage =
  | 'st-home'
  | 'st-attendance'
  | 'st-homework'
  | 'st-timetable'
  | 'st-results'
  | 'st-profile';

export type ParentPage =
  | 'pt-home'
  | 'pt-attendance'
  | 'pt-academics'
  | 'pt-fees'
  | 'pt-notices'
  | 'pt-profile';

export type AnyPage =
  | CommonPage
  | SuperAdminPage
  | PrincipalPage
  | TeacherPage
  | StudentPage
  | ParentPage;

export interface UserAccount {
  id: string; // SUP-001, PRI-0001, TCH-0001, STD-0001, PRT-0001
  uid?: string; // Firebase Auth UID
  email?: string;
  avatarUrl?: string;
  password: string; // Initial temporary password while mustChangePassword is true (or 'ChangedByUser')
  claimStatus?: 'Unclaimed' | 'Claimed';
  name: string;
  role: UserRole;
  schoolId: string;
  principalUid?: string;
  phone?: string;
  mustChangePassword: boolean;
  active?: boolean;
  status: 'Active' | 'Suspended';
  createdAt: string;
  // Role-specific fields
  subject?: string;
  assignedClasses?: string[];
  className?: string;
  sectionName?: string;
  rollNumber?: string;
  attendancePercent?: number;
  linkedStudentId?: string;
  linkedStudentIds?: string[];
  teacherUids?: string[];
  parentUids?: string[];
}

export interface School {
  id: string;
  name: string;
  city: string;
  code: string;
  ownerUid?: string;
  principalUid?: string;
  principalId?: string;
  principalName?: string;
  plan: 'Starter' | 'Standard' | 'Campus Pro';
  studentCount: number;
  teacherCount: number;
  attendanceAvg: number;
  status: 'Active' | 'Pending' | 'Suspended';
  monthlyFee: number;
  billingStatus: 'Paid' | 'Due' | 'Overdue';
  joinedDate: string;
}

export interface ClassRoom {
  id: string;
  schoolId?: string;
  principalUid?: string;
  name: string; // e.g., "Class 10-A"
  grade: string;
  section: string;
  classTeacherId: string;
  classTeacherUid?: string;
  classTeacherName: string;
  room: string;
  studentCount: number;
  attendanceToday: number;
}

export interface SectionItem {
  id: string;
  schoolId: string;
  principalUid: string;
  classId: string;
  className: string;
  name: string;
  room?: string;
  capacity?: number;
}

export interface SubjectItem {
  id: string;
  schoolId: string;
  principalUid: string;
  name: string;
  code?: string;
  className?: string;
  teacherId?: string;
  teacherUid?: string;
  teacherName?: string;
}

export interface TimetableSlot {
  id: string;
  schoolId?: string;
  principalUid?: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
  period: number;
  time: string;
  className: string;
  subject: string;
  teacherId: string;
  teacherUid?: string;
  teacherName: string;
  room: string;
}

export interface AttendanceEntry {
  id: string;
  schoolId?: string;
  principalUid?: string;
  studentId: string;
  studentUid?: string;
  parentUids?: string[];
  studentName: string;
  className: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Leave';
  markedBy: string;
  markedByUid?: string;
}


export interface TeacherAttendanceEntry {
  id: string;
  schoolId: string;
  principalUid: string;
  teacherId: string;
  teacherUid: string;
  teacherName: string;
  date: string;
  status: 'Present' | 'Absent' | 'Late' | 'Leave';
  markedByUid: string;
}

export interface TeacherSalary {
  id: string;
  schoolId: string;
  principalUid: string;
  teacherId: string;
  teacherUid: string;
  teacherName: string;
  month: string;
  baseSalary: number;
  allowances: number;
  deductions: number;
  absentDays: number;
  absentDeduction: number;
  advances: number;
  otherDeductions: number;
  netSalary: number;
  status: 'Paid' | 'Unpaid';
  paidAt?: string;
}

export interface HomeworkItem {
  id: string;
  schoolId?: string;
  principalUid?: string;
  className: string;
  subject: string;
  title: string;
  description: string;
  dueDate: string;
  attachmentUrl?: string;
  assignedBy: string;
  assignedByUid?: string;
  assignedDate: string;
  completedByStudentIds: string[];
}

export interface HomeworkSubmission {
  studentUid: string;
  studentId: string;
  schoolId: string;
  completed: boolean;
  submittedAt?: unknown;
  attachmentUrl?: string;
  feedback?: string;
  reviewedByUid?: string;
  reviewedAt?: unknown;
}

export interface ExamItem {
  id: string;
  schoolId: string;
  principalUid: string;
  name: string;
  className: string;
  subject: string;
  examDate?: string;
  totalMarks: number;
  status: 'Scheduled' | 'Completed';
  createdByUid?: string;
}

export interface ExamMark {
  id: string;
  schoolId?: string;
  principalUid?: string;
  examId?: string;
  studentId: string;
  studentUid?: string;
  parentUids?: string[];
  studentName: string;
  className: string;
  subject: string;
  examName: string;
  obtained: number;
  total: number;
  grade: string;
  remarks: string;
  gradedByUid?: string;
}

export interface FeeChallan {
  id: string;
  schoolId?: string;
  principalUid?: string;
  invoiceNo: string;
  studentId: string;
  studentUid?: string;
  parentUids?: string[];
  studentName: string;
  className: string;
  month: string;
  amount: number;
  dueDate: string;
  status: 'Paid' | 'Pending' | 'Overdue';
  paidAt?: string;
}

export interface PaymentRecord {
  id: string;
  schoolId: string;
  feeId: string;
  invoiceNo?: string;
  studentId: string;
  studentName?: string;
  amount: number;
  method: 'Online' | 'Bank' | 'Cash' | 'Card';
  paidAt: string;
  status: 'Completed';
}

export interface NoticeItem {
  id: string;
  schoolId?: string;
  principalUid?: string;
  title: string;
  body: string;
  audience: 'All' | 'Teachers' | 'Students' | 'Parents' | 'Principals';
  authorUid?: string;
  authorName: string;
  authorRole: UserRole;
  date: string;
  priority: 'Normal' | 'Important';
}

export interface NotificationItem {
  id: string;
  schoolId: string;
  recipientUid: string;
  title: string;
  body: string;
  read: boolean;
  type: 'Notice' | 'Fee' | 'Homework' | 'Attendance' | 'Reset';
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  schoolId?: string;
  principalUid?: string;
  participantUids?: string[];
  fromUid?: string;
  fromId: string;
  fromName: string;
  fromRole: UserRole;
  toId: string;
  toUid?: string;
  toName: string;
  studentContext?: string;
  text: string;
  timestamp: string;
}

export interface PasswordResetRequest {
  id: string;
  schoolId?: string;
  principalUid?: string;
  requestedByUid?: string;
  userId: string;
  userName: string;
  targetRole: UserRole;
  authorityRole: UserRole.PRINCIPAL | UserRole.SUPER_ADMIN;
  reason: string;
  status: 'Pending' | 'Completed';
  requestedAt: string;
  newGeneratedPassword?: string;
}

export interface AuditLog {
  id: string;
  schoolId?: string;
  principalUid?: string;
  actorUid?: string;
  actorId: string;
  actorName: string;
  action: string;
  target: string;
  timestamp: string;
}

export interface PlatformSettings {
  academicYear: string;
  supportEmail: string;
  autoPrefixEnabled: boolean;
}
