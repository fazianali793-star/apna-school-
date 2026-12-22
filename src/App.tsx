import React, { useEffect, useRef, useState } from 'react';
import { MotionConfig, motion } from 'motion/react';
import {
  LayoutDashboard,
  Building2,
  UserCheck,
  CreditCard,
  KeyRound,
  Megaphone,
  ScrollText,
  Settings,
  Users,
  GraduationCap,
  BookOpen,
  ClipboardList,
  Home,
  ClipboardCheck,
  Award,
  CalendarCheck,
  Wallet,
  Calendar,
  MessageSquare,
  User,
  LogOut,
  ShieldAlert,
  MailCheck,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ApnaSchoolLogo } from './components/ApnaSchoolLogo';
import {
  BiometricLockScreen,
  BiometricSecurityModal,
} from './components/BiometricSecurity';
import {
  clearSessionBiometricUnlocked,
  getStoredBiometricProfile,
  isSessionBiometricUnlocked,
  markSessionBiometricUnlocked,
  StoredBiometricProfile,
} from './lib/biometric';
import { isSuperAdminEmail } from './lib/firebase';
import { SchoolProvider, useSchool } from './context/SchoolContext';
import {
  ChangePasswordModal,
  PageTransition,
} from './components/MotionPrimitives';
import { DesktopLayout, NavItem } from './layouts/DesktopLayout';
import { MobileAppLayout, MobileTabItem } from './layouts/MobileAppLayout';
import { SplashScreen } from './pages/common/SplashScreen';
import { OnboardingPage } from './pages/common/OnboardingPage';
import { LandingPage } from './pages/common/LandingPage';
import { LoginPage } from './pages/common/LoginPage';
import { ForgotPasswordPage } from './pages/common/ForgotPasswordPage';
import { AppDownloadPage } from './pages/common/AppDownloadPage';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SuperAdminPages } from './pages/superadmin/SuperAdminPages';
import { ApkDownloadPage } from './pages/common/ApkDownloadPage';
import { PrincipalPages } from './pages/principal/PrincipalPages';
import { TeacherPages } from './pages/teacher/TeacherPages';
import { PrincipalQuestionPapers, TeacherQuestionPapers } from './pages/shared/QuestionPaperPages';
import { StudentPages } from './pages/student/StudentPages';
import { ParentPages } from './pages/parent/ParentPages';
import {
  BUTTON_VARIANTS,
  ICON_STROKE_WIDTH,
  SURFACES,
} from './theme/designTokens';
import {
  CommonPage,
  ParentPage,
  PrincipalPage,
  StudentPage,
  SuperAdminPage,
  TeacherPage,
  UserRole,
} from './types';

function getDefaultPageForRole(role: UserRole): string {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return 'sa-dashboard';
    case UserRole.PRINCIPAL:
      return 'pr-dashboard';
    case UserRole.TEACHER:
      return 'tc-home';
    case UserRole.STUDENT:
      return 'st-home';
    case UserRole.PARENT:
      return 'pt-home';
  }
}

function getRolePagePrefix(role: UserRole): string {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return 'sa-';
    case UserRole.PRINCIPAL:
      return 'pr-';
    case UserRole.TEACHER:
      return 'tc-';
    case UserRole.STUDENT:
      return 'st-';
    case UserRole.PARENT:
      return 'pt-';
  }
}

function getRoleDisplayName(role: UserRole): string {
  switch (role) {
    case UserRole.SUPER_ADMIN:
      return 'Super Admin';
    case UserRole.PRINCIPAL:
      return 'Principal';
    case UserRole.TEACHER:
      return 'Teacher';
    case UserRole.STUDENT:
      return 'Student';
    case UserRole.PARENT:
      return 'Parent';
  }
}

const AccountBlockedScreen: React.FC<{
  title: string;
  message: string;
  onLogout: () => void;
}> = ({ title, message, onLogout }) => (
  <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4 sm:p-6">
    <div className={`max-w-md w-full ${SURFACES.card} p-6 sm:p-8 text-center space-y-4`}>
      <div className="flex justify-center">
        <ApnaSchoolLogo size="sm" variant="circle" layout="horizontal" />
      </div>
      <div className="w-11 h-11 rounded-lg bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
        <ShieldAlert className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
      </div>
      <h1 className="text-xl font-semibold text-[#0F2A44]">{title}</h1>
      <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">{message}</p>
      <button
        type="button"
        onClick={onLogout}
        className={`w-full ${BUTTON_VARIANTS.outline}`}
      >
        <LogOut className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
        <span>Sign Out</span>
      </button>
    </div>
  </div>
);

const SuperAdminVerifyScreen: React.FC<{
  email: string;
  onResend: () => Promise<{ ok: boolean; error?: string }>;
  onRefresh: () => Promise<{ verified: boolean; error?: string }>;
  onLogout: () => void;
}> = ({ email, onResend, onRefresh, onLogout }) => {
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSend = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const res = await onResend();
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error || 'Unable to send verification email.');
      return;
    }
    setStatusMsg(`Verification link sent to ${email}. Open your Gmail inbox, click the link, then press Check Verification.`);
  };

  const handleCheck = async () => {
    setBusy(true);
    setErrorMsg('');
    setStatusMsg('');
    const res = await onRefresh();
    setBusy(false);
    if (!res.verified) {
      setErrorMsg(res.error || 'Email is still unverified.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4 sm:p-6">
      <div className={`max-w-md w-full ${SURFACES.card} p-6 sm:p-8 text-center space-y-4`}>
        <div className="flex justify-center">
          <ApnaSchoolLogo size="sm" variant="circle" layout="horizontal" />
        </div>
        <div className="w-11 h-11 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center mx-auto">
          <MailCheck className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
        </div>
        <h1 className="text-xl font-semibold text-[#0F2A44]">Verify Super Admin Email</h1>
        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
          Your Super Admin email <span className="font-mono font-semibold text-[#0F2A44]">{email}</span> is signed in, but Firebase requires email verification before granting platform database access.
        </p>

        {statusMsg && (
          <p className="text-xs font-medium text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg p-3 leading-relaxed">
            {statusMsg}
          </p>
        )}
        {errorMsg && (
          <p role="alert" className="text-xs font-medium text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3 leading-relaxed">
            {errorMsg}
          </p>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSend()}
            className={`w-full ${BUTTON_VARIANTS.primary}`}
          >
            <MailCheck className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            <span>{busy ? 'Please wait...' : 'Send Verification Email'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCheck()}
            className={`w-full ${BUTTON_VARIANTS.outline}`}
          >
            <RefreshCw className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            <span>I Verified — Check Again</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onLogout}
            className={`w-full ${BUTTON_VARIANTS.ghost}`}
          >
            <LogOut className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const ApnaSchoolRouter: React.FC = () => {
  const {
    authReady,
    loadingData,
    firebaseUser,
    currentUser,
    logout,
    resendVerificationEmail,
    refreshVerificationStatus,
    changePassword,
    resetRequests,
  } = useSchool();

  const isDirectDownloadUrl =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('page') === 'download' ||
      window.location.pathname === '/download');

  const [commonPage, setCommonPage] = useState<CommonPage>(
    isDirectDownloadUrl ? 'download' : 'splash'
  );
  const [commonDir, setCommonDir] = useState<'forward' | 'back'>('forward');
  const [showDownloadView, setShowDownloadView] = useState(isDirectDownloadUrl);

  const [rolePage, setRolePage] = useState<string>('sa-dashboard');
  const [pageHistory, setPageHistory] = useState<string[]>([]);
  const [roleDir, setRoleDir] = useState<'forward' | 'back'>('forward');

  const [showChangePwModal, setShowChangePwModal] = useState(false);
  const [isFirstLoginModal, setIsFirstLoginModal] = useState(false);
  const [biometricProfile, setBiometricProfile] = useState<StoredBiometricProfile | null>(() =>
    getStoredBiometricProfile()
  );
  const [biometricLocked, setBiometricLocked] = useState(false);
  const [showBiometricModal, setShowBiometricModal] = useState(false);
  const hiddenAtRef = useRef<number | null>(null);
  const [isViewportMobile, setIsViewportMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [adminViewPref, setAdminViewPref] = useState<'auto' | 'desktop' | 'mobile'>('auto');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsViewportMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Ensure rolePage matches currentUser.role whenever session restores or changes
  useEffect(() => {
    if (!currentUser) return;
    const expectedPrefix = getRolePagePrefix(currentUser.role);
    if (!rolePage.startsWith(expectedPrefix)) {
      setRolePage(getDefaultPageForRole(currentUser.role));
      setPageHistory([]);
    }
  }, [currentUser, rolePage]);

  // Enforce biometric app-open lock when opening a fresh session for an enrolled user
  useEffect(() => {
    if (!currentUser) {
      setBiometricLocked(false);
      setShowBiometricModal(false);
      return;
    }
    const activeUid = currentUser.uid || firebaseUser?.uid || currentUser.id;
    const stored = getStoredBiometricProfile();
    setBiometricProfile(stored);
    if (
      stored &&
      stored.uid === activeUid &&
      stored.lockEnabled &&
      !isSessionBiometricUnlocked(activeUid)
    ) {
      setBiometricLocked(true);
    } else {
      setBiometricLocked(false);
    }
  }, [currentUser, firebaseUser?.uid]);

  // Auto-lock when returning after >= 20s in background on mobile/browser
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      const activeUid = currentUser ? currentUser.uid || firebaseUser?.uid || currentUser.id : '';
      if (
        hiddenAt &&
        Date.now() - hiddenAt >= 20000 &&
        currentUser &&
        biometricProfile &&
        biometricProfile.uid === activeUid &&
        biometricProfile.lockEnabled
      ) {
        clearSessionBiometricUnlocked();
        setBiometricLocked(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [currentUser, firebaseUser?.uid, biometricProfile]);

  // Enforce mandatory password change on first login (mustChangePassword === true)
  useEffect(() => {
    if (currentUser?.mustChangePassword) {
      setIsFirstLoginModal(true);
      setShowChangePwModal(true);
    }
  }, [currentUser?.mustChangePassword]);

  const useMobileForAdmin =
    adminViewPref === 'mobile' || (adminViewPref === 'auto' && isViewportMobile);

  const navigateCommon = (target: CommonPage) => {
    const order: CommonPage[] = ['splash', 'onboarding', 'landing', 'login', 'forgot', 'download'];
    setCommonDir(order.indexOf(target) >= order.indexOf(commonPage) ? 'forward' : 'back');
    setCommonPage(target);
  };

  const closeDownloadView = () => {
    setShowDownloadView(false);
    if (typeof window !== 'undefined' && (window.location.search.includes('page=download') || window.location.pathname === '/download')) {
      window.history.replaceState({}, '', '/');
    }
    if (!currentUser) {
      setCommonDir('back');
      setCommonPage('login');
    }
  };

  const navigateRolePage = (nextPage: string) => {
    if (nextPage === rolePage) return;
    setPageHistory((prev) => [...prev, rolePage]);
    setRoleDir('forward');
    setRolePage(nextPage);
  };

  const goBackRolePage = () => {
    if (pageHistory.length > 0) {
      const prev = pageHistory[pageHistory.length - 1];
      setPageHistory((h) => h.slice(0, -1));
      setRoleDir('back');
      setRolePage(prev);
    } else if (currentUser) {
      const home = getDefaultPageForRole(currentUser.role);
      setRoleDir('back');
      setRolePage(home);
    }
  };

  const handleLogout = async () => {
    clearSessionBiometricUnlocked();
    setBiometricLocked(false);
    setShowBiometricModal(false);
    setShowDownloadView(false);
    await logout();
    setShowChangePwModal(false);
    setIsFirstLoginModal(false);
    setAdminViewPref('auto');
    setCommonDir('back');
    setCommonPage('login');
  };

  // Dedicated Share & App Download portal (?page=download or /download or in-app trigger)
  if (showDownloadView || (!currentUser && commonPage === 'download')) {
    return (
      <AppDownloadPage
        onBack={closeDownloadView}
        backLabel={currentUser ? 'Back to Workspace' : 'Back to Login'}
      />
    );
  }

  // Wait for persisted session restoration before showing Splash/Login so signed-in users never re-login
  if (!authReady || (firebaseUser && loadingData && !currentUser)) {
    return (
      <div className="min-h-screen bg-[#F6F8FB] flex flex-col items-center justify-center p-6 gap-4">
        <ApnaSchoolLogo size="md" variant="circle" layout="vertical" />
        <div className="w-40 h-1 bg-[#EFF3F8] rounded-full overflow-hidden">
          <motion.div
            className="h-full w-1/2 bg-[#2563EB] rounded-full"
            initial={{ x: '-100%' }}
            animate={{ x: '200%' }}
            transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
          />
        </div>
        <p className="text-xs font-medium text-[#64748B]">Connecting to ApnaSchool workspace</p>
      </div>
    );
  }

  // Show Splash first only when not yet signed in
  if (commonPage === 'splash' && !firebaseUser) {
    return (
      <SplashScreen
        onComplete={() => {
          setCommonDir('forward');
          setCommonPage('login');
        }}
        onJumpToLogin={() => navigateCommon('login')}
      />
    );
  }

  // Signed into Firebase Auth without an assigned role document
  if (firebaseUser && !currentUser) {
    if (isSuperAdminEmail(firebaseUser.email) && !firebaseUser.emailVerified) {
      return (
        <SuperAdminVerifyScreen
          email={firebaseUser.email || ''}
          onResend={resendVerificationEmail}
          onRefresh={refreshVerificationStatus}
          onLogout={() => void handleLogout()}
        />
      );
    }

    return (
      <AccountBlockedScreen
        title="Account Not Provisioned"
        message="This login does not have an active ApnaSchool role profile. Please sign in with the User ID and Password issued by your School Principal or Super Admin."
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (currentUser && (currentUser.status === 'Suspended' || currentUser.active === false)) {
    return (
      <AccountBlockedScreen
        title="Account Suspended"
        message="Your ApnaSchool account has been temporarily suspended. Contact your School Principal or Super Admin to restore access."
        onLogout={() => void handleLogout()}
      />
    );
  }

  // Unauthenticated Common Pages
  if (!currentUser) {
    return (
      <PageTransition pageKey={commonPage} direction={commonDir}>
        {commonPage === 'onboarding' && (
          <OnboardingPage
            onFinish={() => navigateCommon('landing')}
            onLogin={() => navigateCommon('login')}
          />
        )}
        {commonPage === 'landing' && <LandingPage onNavigate={navigateCommon} />}
        {commonPage === 'login' && <LoginPage onNavigate={navigateCommon} />}
        {commonPage === 'forgot' && <ForgotPasswordPage onNavigate={navigateCommon} />}
        {commonPage === 'download' && <AppDownloadPage onBack={closeDownloadView} />}
      </PageTransition>
    );
  }

  const activeUid = currentUser.uid || firebaseUser?.uid || currentUser.id;

  // Device fingerprint unlock gate when opening or returning to the app
  if (biometricLocked) {
    return (
      <BiometricLockScreen
        user={currentUser}
        roleLabel={getRoleDisplayName(currentUser.role)}
        onUnlocked={() => {
          markSessionBiometricUnlocked(activeUid);
          setBiometricLocked(false);
        }}
        onSignOutFallback={() => void handleLogout()}
      />
    );
  }

  const isBiometricUserMatch = Boolean(biometricProfile && biometricProfile.uid === activeUid);
  const isBiometricConfigured = Boolean(
    isBiometricUserMatch &&
      (biometricProfile?.lockEnabled || biometricProfile?.hasLoginCredential)
  );
  const isBiometricLockOn = Boolean(isBiometricUserMatch && biometricProfile?.lockEnabled);

  const handleOpenBiometric = () => setShowBiometricModal(true);
  const handleLockAppNow = isBiometricLockOn
    ? () => {
        clearSessionBiometricUnlocked();
        setBiometricLocked(true);
      }
    : undefined;

  const biometricSecurityModal = (
    <BiometricSecurityModal
      open={showBiometricModal}
      user={currentUser}
      roleLabel={getRoleDisplayName(currentUser.role)}
      biometricProfile={biometricProfile}
      onProfileChange={(next) => {
        setBiometricProfile(next);
        if (next && next.lockEnabled) {
          markSessionBiometricUnlocked(activeUid);
        }
      }}
      onLockNow={() => {
        clearSessionBiometricUnlocked();
        setBiometricLocked(true);
      }}
      onClose={() => setShowBiometricModal(false)}
    />
  );

  const pendingSaResets = resetRequests.filter(
    (r) => r.authorityRole === UserRole.SUPER_ADMIN && r.status === 'Pending'
  ).length;
  const pendingPrResets = resetRequests.filter(
    (r) => r.authorityRole === UserRole.PRINCIPAL && r.status === 'Pending'
  ).length;

  // 1. SUPER ADMIN — WEB DESKTOP & MOBILE APP (8 Pages)
  if (currentUser.role === UserRole.SUPER_ADMIN) {
    const navItems: NavItem[] = [
      { id: 'sa-dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Overview' },
      { id: 'sa-schools', label: 'Schools', icon: Building2, section: 'Campus Operations' },
      { id: 'sa-principals', label: 'Principals', icon: UserCheck, section: 'Campus Operations' },
      { id: 'sa-subscriptions', label: 'Subscriptions', icon: CreditCard, section: 'Campus Operations' },
      { id: 'sa-resets', label: 'Password Resets', icon: KeyRound, badge: pendingSaResets, section: 'System & Security' },
      { id: 'sa-announcements', label: 'Announcements', icon: Megaphone, section: 'System & Security' },
      { id: 'sa-logs', label: 'Audit Logs', icon: ScrollText, section: 'System & Security' },
      { id: 'sa-apk', label: 'App Distribution', icon: Smartphone, section: 'System & Security' },
      { id: 'sa-settings', label: 'Settings', icon: Settings, section: 'System & Security' },
    ];

    const mobileTabs: MobileTabItem[] = [
      { id: 'sa-dashboard', label: 'Home', icon: Home },
      { id: 'sa-schools', label: 'Schools', icon: Building2 },
      { id: 'sa-principals', label: 'Principals', icon: UserCheck },
      { id: 'sa-resets', label: 'Resets', icon: KeyRound, badge: pendingSaResets },
    ];

    return (
      <>
        {useMobileForAdmin ? (
          <MobileAppLayout
            user={currentUser}
            appName="Super Admin"
            tabs={mobileTabs}
            allPages={navItems}
            activePage={rolePage}
            homePageId="sa-dashboard"
            direction={roleDir}
            onSelectPage={navigateRolePage}
            onBack={goBackRolePage}
            onSwitchToDesktop={() => setAdminViewPref('desktop')}
            onChangePassword={() => {
              setIsFirstLoginModal(false);
              setShowChangePwModal(true);
            }}
            onOpenBiometric={handleOpenBiometric}
            onLockApp={handleLockAppNow}
            onOpenDownload={() => setShowDownloadView(true)}
            onLogout={handleLogout}
          >
            <SuperAdminPages
              activePage={rolePage as SuperAdminPage}
              onNavigate={(p) => navigateRolePage(p)}
              isMobileView
              onOpenBiometric={handleOpenBiometric}
              biometricEnabled={isBiometricConfigured}
            />
          </MobileAppLayout>
        ) : (
          <DesktopLayout
            user={currentUser}
            roleTitle="Super Admin"
            navItems={navItems}
            activePage={rolePage}
            direction={roleDir}
            onSelectPage={navigateRolePage}
            onSwitchToMobile={() => setAdminViewPref('mobile')}
            onChangePassword={() => {
              setIsFirstLoginModal(false);
              setShowChangePwModal(true);
            }}
            onOpenBiometric={handleOpenBiometric}
            onLockApp={handleLockAppNow}
            onOpenDownload={() => setShowDownloadView(true)}
            onLogout={handleLogout}
          >
            <SuperAdminPages
              activePage={rolePage as SuperAdminPage}
              onNavigate={(p) => navigateRolePage(p)}
              isMobileView={false}
              onOpenBiometric={handleOpenBiometric}
              biometricEnabled={isBiometricConfigured}
            />
          </DesktopLayout>
        )}

        <ChangePasswordModal
          open={showChangePwModal}
          userId={currentUser.id}
          userName={currentUser.name}
          isFirstLogin={isFirstLoginModal}
          onSave={async (pw) => {
            const res = await changePassword(currentUser.id, pw);
            if (res.ok) {
              setShowChangePwModal(false);
              setIsFirstLoginModal(false);
            }
            return res;
          }}
          onSkip={() => setShowChangePwModal(false)}
        />
        {biometricSecurityModal}
      </>
    );
  }

  // 2. PRINCIPAL — WEB DESKTOP & MOBILE APP (8 Pages)
  if (currentUser.role === UserRole.PRINCIPAL) {
    const navItems: NavItem[] = [
      { id: 'pr-dashboard', label: 'Dashboard', icon: LayoutDashboard, section: 'Overview' },
      { id: 'pr-teachers', label: 'Teachers', icon: Users, section: 'People & Admissions' },
      { id: 'pr-staff-attendance', label: 'Staff Attendance', icon: CalendarCheck, section: 'People & Admissions' },
      { id: 'pr-payroll', label: 'Payroll', icon: Wallet, section: 'Academics & Finance' },
      { id: 'pr-homework', label: 'School Homework', icon: ClipboardList, section: 'Academics & Finance' },
      { id: 'pr-question-papers', label: 'Question Papers', icon: ClipboardList, section: 'Academics & Finance' },
      { id: 'pr-students', label: 'Students', icon: GraduationCap, section: 'People & Admissions' },
      { id: 'pr-parents', label: 'Parents', icon: UserCheck, section: 'People & Admissions' },
      { id: 'pr-classes', label: 'Classes & Timetable', icon: BookOpen, section: 'Academics & Finance' },
      { id: 'pr-academics', label: 'Attendance & Marks', icon: ClipboardList, section: 'Academics & Finance' },
      { id: 'pr-fees', label: 'Fees & Finance', icon: CreditCard, section: 'Academics & Finance' },
      { id: 'pr-notices-resets', label: 'Notices & Resets', icon: KeyRound, badge: pendingPrResets, section: 'Communications' },
    ];

    const mobileTabs: MobileTabItem[] = [
      { id: 'pr-dashboard', label: 'Home', icon: Home },
      { id: 'pr-students', label: 'Students', icon: GraduationCap },
      { id: 'pr-teachers', label: 'Teachers', icon: Users },
      { id: 'pr-staff-attendance', label: 'Staff Attend', icon: CalendarCheck },
      { id: 'pr-payroll', label: 'Payroll', icon: Wallet },
      { id: 'pr-fees', label: 'Fees', icon: CreditCard },
    ];

    return (
      <>
        {useMobileForAdmin ? (
          <MobileAppLayout
            user={currentUser}
            appName="Principal Portal"
            tabs={mobileTabs}
            allPages={navItems}
            activePage={rolePage}
            homePageId="pr-dashboard"
            direction={roleDir}
            onSelectPage={navigateRolePage}
            onBack={goBackRolePage}
            onSwitchToDesktop={() => setAdminViewPref('desktop')}
            onChangePassword={() => {
              setIsFirstLoginModal(false);
              setShowChangePwModal(true);
            }}
            onOpenBiometric={handleOpenBiometric}
            onLockApp={handleLockAppNow}
            onOpenDownload={() => setShowDownloadView(true)}
            onLogout={handleLogout}
          >
            <PrincipalPages
              activePage={rolePage as PrincipalPage}
              onNavigate={(p) => navigateRolePage(p)}
              isMobileView
            />
          </MobileAppLayout>
        ) : (
          <DesktopLayout
            user={currentUser}
            roleTitle="Principal Portal"
            navItems={navItems}
            activePage={rolePage}
            direction={roleDir}
            onSelectPage={navigateRolePage}
            onSwitchToMobile={() => setAdminViewPref('mobile')}
            onChangePassword={() => {
              setIsFirstLoginModal(false);
              setShowChangePwModal(true);
            }}
            onOpenBiometric={handleOpenBiometric}
            onLockApp={handleLockAppNow}
            onOpenDownload={() => setShowDownloadView(true)}
            onLogout={handleLogout}
          >
            <PrincipalPages
              activePage={rolePage as PrincipalPage}
              onNavigate={(p) => navigateRolePage(p)}
              isMobileView={false}
            />
          </DesktopLayout>
        )}

        <ChangePasswordModal
          open={showChangePwModal}
          userId={currentUser.id}
          userName={currentUser.name}
          isFirstLogin={isFirstLoginModal}
          onSave={async (pw) => {
            const res = await changePassword(currentUser.id, pw);
            if (res.ok) {
              setShowChangePwModal(false);
              setIsFirstLoginModal(false);
            }
            return res;
          }}
          onSkip={() => setShowChangePwModal(false)}
        />
        {biometricSecurityModal}
      </>
    );
  }

  // 3. TEACHER — MOBILE APP ONLY (7 Pages)
  if (currentUser.role === UserRole.TEACHER) {
    const tabs: MobileTabItem[] = [
      { id: 'tc-home', label: 'Home', icon: Home, section: 'Classroom' },
      { id: 'tc-attendance', label: 'Attend', icon: ClipboardCheck, section: 'Classroom' },
      { id: 'tc-homework', label: 'Homework', icon: BookOpen, section: 'Classroom' },
      { id: 'tc-marks', label: 'Marks', icon: Award, section: 'Classroom' },
      { id: 'tc-profile', label: 'Profile', icon: User, section: 'Account' },
    ];
    const allPages: MobileTabItem[] = [
      ...tabs.slice(0, 4),
      { id: 'tc-question-papers', label: 'Question Papers', icon: ClipboardList, section: 'Classroom' },
      { id: 'tc-timetable', label: 'Timetable', icon: Calendar, section: 'Schedule & Comms' },
      { id: 'tc-payroll', label: 'My Payroll', icon: Wallet, section: 'Account' },
      { id: 'tc-messages', label: 'Messages & Notices', icon: MessageSquare, section: 'Schedule & Comms' },
      tabs[4],
    ];

    return (
      <>
        <MobileAppLayout
          user={currentUser}
          appName="Teacher Portal"
          tabs={tabs}
          allPages={allPages}
          activePage={rolePage}
          homePageId="tc-home"
          direction={roleDir}
          onSelectPage={navigateRolePage}
          onBack={goBackRolePage}
          onChangePassword={() => {
            setIsFirstLoginModal(false);
            setShowChangePwModal(true);
          }}
          onOpenBiometric={handleOpenBiometric}
          onLockApp={handleLockAppNow}
          onOpenDownload={() => setShowDownloadView(true)}
          onLogout={handleLogout}
        >
          <TeacherPages
            activePage={rolePage as TeacherPage}
            onNavigate={(p) => navigateRolePage(p)}
            onChangePassword={() => {
              setIsFirstLoginModal(false);
              setShowChangePwModal(true);
            }}
            onLogout={handleLogout}
          />
        </MobileAppLayout>

        <ChangePasswordModal
          open={showChangePwModal}
          userId={currentUser.id}
          userName={currentUser.name}
          isFirstLogin={isFirstLoginModal}
          onSave={async (pw) => {
            const res = await changePassword(currentUser.id, pw);
            if (res.ok) {
              setShowChangePwModal(false);
              setIsFirstLoginModal(false);
            }
            return res;
          }}
          onSkip={() => setShowChangePwModal(false)}
        />
        {biometricSecurityModal}
      </>
    );
  }

  // 4. STUDENT — MOBILE APP ONLY (6 Pages)
  if (currentUser.role === UserRole.STUDENT) {
    const tabs: MobileTabItem[] = [
      { id: 'st-home', label: 'Home', icon: Home, section: 'Learning' },
      { id: 'st-attendance', label: 'Attend', icon: ClipboardCheck, section: 'Learning' },
      { id: 'st-homework', label: 'Homework', icon: BookOpen, section: 'Learning' },
      { id: 'st-results', label: 'Results', icon: Award, section: 'Academic Records' },
      { id: 'st-profile', label: 'Profile', icon: User, section: 'Account' },
    ];
    const allPages: MobileTabItem[] = [
      ...tabs.slice(0, 3),
      { id: 'st-timetable', label: 'Timetable', icon: Calendar, section: 'Academic Records' },
      tabs[3],
      tabs[4],
    ];

    return (
      <>
        <MobileAppLayout
          user={currentUser}
          appName="Student Portal"
          tabs={tabs}
          allPages={allPages}
          activePage={rolePage}
          homePageId="st-home"
          direction={roleDir}
          onSelectPage={navigateRolePage}
          onBack={goBackRolePage}
          onChangePassword={() => {
            setIsFirstLoginModal(false);
            setShowChangePwModal(true);
          }}
          onOpenBiometric={handleOpenBiometric}
          onLockApp={handleLockAppNow}
          onOpenDownload={() => setShowDownloadView(true)}
          onLogout={handleLogout}
        >
          <StudentPages
            activePage={rolePage as StudentPage}
            onNavigate={(p) => navigateRolePage(p)}
            onChangePassword={() => {
              setIsFirstLoginModal(false);
              setShowChangePwModal(true);
            }}
            onLogout={handleLogout}
          />
        </MobileAppLayout>

        <ChangePasswordModal
          open={showChangePwModal}
          userId={currentUser.id}
          userName={currentUser.name}
          isFirstLogin={isFirstLoginModal}
          onSave={async (pw) => {
            const res = await changePassword(currentUser.id, pw);
            if (res.ok) {
              setShowChangePwModal(false);
              setIsFirstLoginModal(false);
            }
            return res;
          }}
          onSkip={() => setShowChangePwModal(false)}
        />
        {biometricSecurityModal}
      </>
    );
  }

  // 5. PARENT — MOBILE APP ONLY (6 Pages)
  const tabs: MobileTabItem[] = [
    { id: 'pt-home', label: 'Home', icon: Home, section: 'Child Overview' },
    { id: 'pt-attendance', label: 'Attend', icon: ClipboardCheck, section: 'Child Overview' },
    { id: 'pt-academics', label: 'Academics', icon: BookOpen, section: 'Child Overview' },
    { id: 'pt-fees', label: 'Fees', icon: CreditCard, section: 'Billing & Comms' },
    { id: 'pt-profile', label: 'Profile', icon: User, section: 'Account' },
  ];
  const allPages: MobileTabItem[] = [
    ...tabs.slice(0, 4),
    { id: 'pt-notices', label: 'Notices & Chat', icon: MessageSquare, section: 'Billing & Comms' },
    tabs[4],
  ];

  return (
    <>
      <MobileAppLayout
        user={currentUser}
        appName="Parent Portal"
        tabs={tabs}
        allPages={allPages}
        activePage={rolePage}
        homePageId="pt-home"
        direction={roleDir}
        onSelectPage={navigateRolePage}
        onBack={goBackRolePage}
        onChangePassword={() => {
          setIsFirstLoginModal(false);
          setShowChangePwModal(true);
        }}
        onOpenBiometric={handleOpenBiometric}
        onLockApp={handleLockAppNow}
        onOpenDownload={() => setShowDownloadView(true)}
        onLogout={handleLogout}
      >
        <ParentPages
          activePage={rolePage as ParentPage}
          onNavigate={(p) => navigateRolePage(p)}
          onChangePassword={() => {
            setIsFirstLoginModal(false);
            setShowChangePwModal(true);
          }}
          onLogout={handleLogout}
        />
      </MobileAppLayout>

      <ChangePasswordModal
        open={showChangePwModal}
        userId={currentUser.id}
        userName={currentUser.name}
        isFirstLogin={isFirstLoginModal}
        onSave={async (pw) => {
          const res = await changePassword(currentUser.id, pw);
          if (res.ok) {
            setShowChangePwModal(false);
            setIsFirstLoginModal(false);
          }
          return res;
        }}
        onSkip={() => setShowChangePwModal(false)}
      />
      {biometricSecurityModal}
    </>
  );
};

export default function App() {
  if (window.location.pathname === '/download') {
    return (
      <ErrorBoundary>
        <ApkDownloadPage />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <SchoolProvider>
          <ApnaSchoolRouter />
          <OfflineIndicator />
        </SchoolProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
