import React, { useEffect, useState } from 'react';
import {
  Building2,
  UserPlus,
  CreditCard,
  KeyRound,
  Megaphone,
  ScrollText,
  Settings,
  Search,
  CheckCircle2,
  UserCheck,
  Plus,
  AlertCircle,
  Fingerprint,
} from 'lucide-react';
import { ApkManagementPage } from './ApkManagementPage';
import { formatFirestoreErrorMessage } from '../../lib/firebase';
import { PasswordResetResult, useSchool } from '../../context/SchoolContext';
import {
  AnimatedCounter,
  AutoCredentialBox,
  PressButton,
  StaggerCard,
  StaggerListItem,
  SuccessPopup,
} from '../../components/MotionPrimitives';
import {
  BUTTON_VARIANTS,
  CONTROLS,
  getGeneralStatusMeta,
  ICON_STROKE_WIDTH,
  SEMANTIC_BADGES,
  SURFACES,
  TYPE,
} from '../../theme/designTokens';
import { School, SuperAdminPage, UserRole } from '../../types';

interface SuperAdminPagesProps {
  activePage: SuperAdminPage;
  onNavigate: (page: SuperAdminPage) => void;
  isMobileView?: boolean;
  onOpenBiometric?: () => void;
  biometricEnabled?: boolean;
}

export const SuperAdminPages: React.FC<SuperAdminPagesProps> = ({
  activePage,
  onNavigate,
  isMobileView = false,
  onOpenBiometric,
  biometricEnabled = false,
}) => {
  const {
    schools,
    users,
    notices,
    resetRequests,
    logs,
    platformSettings,
    addSchool,
    toggleSchoolStatus,
    markSchoolBillingPaid,
    addAutoUser,
    toggleUserStatus,
    previewNextCredentials,
    approvePasswordReset,
    directResetUserPassword,
    addNotice,
    updatePlatformSettings,
  } = useSchool();

  const principals = users.filter((u) => u.role === UserRole.PRINCIPAL);
  const pendingPrincipalResets = resetRequests.filter(
    (r) => r.authorityRole === UserRole.SUPER_ADMIN && r.status === 'Pending'
  );
  const totalStudents = schools.reduce((acc, s) => acc + s.studentCount, 0);
  const avgAttendance = schools.length
    ? Math.round(schools.reduce((acc, s) => acc + s.attendanceAvg, 0) / schools.length)
    : 0;

  // Local UI state for forms
  const [schoolSearch, setSchoolSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<'All' | 'Active' | 'Pending' | 'Suspended'>('All');
  const [newSchoolName, setNewSchoolName] = useState('');
  const [newSchoolCity, setNewSchoolCity] = useState('');
  const [newSchoolPlan, setNewSchoolPlan] = useState<School['plan']>('Standard');

  const [priName, setPriName] = useState('');
  const [priPhone, setPriPhone] = useState('');
  const [priSchoolId, setPriSchoolId] = useState('');
  const [createdPrincipal, setCreatedPrincipal] = useState<{ id: string; password: string; name: string } | null>(null);
  const nextPriPreview = previewNextCredentials(UserRole.PRINCIPAL);

  const [resetResult, setResetResult] = useState<PasswordResetResult | null>(null);
  const [schoolsLimit, setSchoolsLimit] = useState(25);
  const [principalsLimit, setPrincipalsLimit] = useState(25);
  const [logsLimit, setLogsLimit] = useState(25);

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeAudience, setNoticeAudience] = useState<'All' | 'Principals'>('Principals');

  const [logSearch, setLogSearch] = useState('');
  const [academicYear, setAcademicYear] = useState(platformSettings.academicYear);
  const [supportEmail, setSupportEmail] = useState(platformSettings.supportEmail);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    if (!priSchoolId && schools[0]?.id) {
      setPriSchoolId(schools[0].id);
    }
  }, [schools, priSchoolId]);

  useEffect(() => {
    setAcademicYear(platformSettings.academicYear);
    setSupportEmail(platformSettings.supportEmail);
  }, [platformSettings]);

  const [popup, setPopup] = useState<{ open: boolean; title: string; message: string }>({
    open: false,
    title: '',
    message: '',
  });

  const cardPad = isMobileView ? SURFACES.cardPaddingMobile : SURFACES.cardPaddingDesktop;

  // 1. SUPER ADMIN DASHBOARD
  if (activePage === 'sa-dashboard') {
    const mrr = schools.reduce((sum, s) => sum + s.monthlyFee, 0);

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-[#2563EB]">Platform command center</div>
              <h1 className="mt-1 text-xl sm:text-2xl font-semibold text-[#0F2A44]">
                Good day, Super Admin
              </h1>
              <p className="mt-1 text-xs text-[#64748B]">
                Monitor campuses, accounts, subscriptions and support from one workspace.
              </p>
            </div>
            <span className={`${SEMANTIC_BADGES.success} px-3 py-1.5 rounded-full text-xs`}>
              {schools.filter((s) => s.status === 'Active').length} campuses active
            </span>
          </div>
        </div>
        <div
          className={`grid gap-3 ${
            isMobileView ? 'grid-cols-1 min-[360px]:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4'
          }`}
        >
          <StaggerCard index={0} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Registered Schools</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#0F2A44] mt-2`}>
              <AnimatedCounter value={schools.length} />
            </div>
            <div className="text-xs text-[#15803D] font-medium mt-1.5 tabular-nums">
              {schools.filter((s) => s.status === 'Active').length} active campuses
            </div>
          </StaggerCard>

          <StaggerCard index={1} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Active Principals</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#0F2A44] mt-2`}>
              <AnimatedCounter value={principals.length} />
            </div>
            <div className="text-xs text-[#64748B] mt-1.5">Credentialed PRI accounts</div>
          </StaggerCard>

          <StaggerCard index={2} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Total Students</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#2563EB] mt-2`}>
              <AnimatedCounter value={totalStudents} />
            </div>
            <div className="text-xs text-[#64748B] mt-1.5">Enrolled across campuses</div>
          </StaggerCard>

          <StaggerCard index={3} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'} min-w-0 h-full flex flex-col justify-between`}>
            <div className="text-xs font-medium text-[#475569]">Attendance Avg</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#16A34A] mt-2`}>
              <AnimatedCounter value={avgAttendance} suffix="%" />
            </div>
            <div className="text-xs text-[#B45309] font-medium mt-1.5 tabular-nums">
              Billing: PKR {mrr.toLocaleString()}
            </div>
          </StaggerCard>
        </div>

        <div className={`grid gap-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-3 gap-6'}`}>
          <div className={`${isMobileView ? 'p-4' : 'lg:col-span-2 p-6'} ${SURFACES.card}`}>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className={TYPE.sectionTitle}>Campus Attendance &amp; Enrollment</h2>
                <p className={TYPE.helper}>Live percentage across active schools</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('sa-schools')}
                className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer shrink-0 min-h-9 px-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
              >
                Manage Schools
              </button>
            </div>

            {schools.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6 text-center">No campuses registered yet.</p>
            ) : (
              <div className="space-y-4">
                {schools.map((sch, idx) => (
                  <StaggerListItem key={sch.id} index={idx} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm gap-2">
                      <div className="min-w-0">
                        <span className="font-semibold text-[#0F2A44]">{sch.name}</span>
                        <span className="text-xs text-[#64748B] tabular-nums"> · {sch.city} · {sch.studentCount} students</span>
                      </div>
                      <span className="font-mono font-semibold text-[#0F2A44] tabular-nums shrink-0">
                        {sch.attendanceAvg}%
                      </span>
                    </div>
                    <div className="h-2 bg-[#EFF3F8] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#2563EB] rounded-full origin-left transition-transform duration-500 ease-out"
                        style={{ transform: `scaleX(${Math.max(0, Math.min(100, sch.attendanceAvg)) / 100})` }}
                      />
                    </div>
                  </StaggerListItem>
                ))}
              </div>
            )}
          </div>

          <div className={`${SURFACES.card} flex flex-col justify-between ${cardPad}`}>
            <div>
              <h2 className={TYPE.sectionTitle}>Principal Reset Queue</h2>
              <p className={`${TYPE.helper} mt-0.5`}>
                Super Admin authorization required for Principal resets
              </p>

              <div className="mt-4 space-y-2.5">
                {pendingPrincipalResets.length === 0 ? (
                  <div className={`${SURFACES.subCard} px-3.5 py-5 text-center text-xs text-[#64748B]`}>
                    No pending Principal resets.
                  </div>
                ) : (
                  pendingPrincipalResets.map((req) => (
                    <div
                      key={req.id}
                      className={`${SURFACES.subCard} p-3 flex items-center justify-between gap-2`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F2A44] truncate">{req.userName}</div>
                        <div className="text-xs font-mono text-[#64748B] tabular-nums">{req.userId}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('sa-resets')}
                        className={BUTTON_VARIANTS.primaryCompact}
                      >
                        Review
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            <PressButton
              type="button"
              onClick={() => onNavigate('sa-principals')}
              className={`mt-5 w-full ${BUTTON_VARIANTS.navy}`}
            >
              <Plus className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Add New Principal</span>
            </PressButton>
          </div>
        </div>
      </div>
    );
  }

  // 2. SCHOOLS MANAGEMENT
  if (activePage === 'sa-schools') {
    const filteredSchools = schools.filter((s) => {
      const matchSearch =
        s.name.toLowerCase().includes(schoolSearch.toLowerCase()) ||
        s.city.toLowerCase().includes(schoolSearch.toLowerCase());
      const matchStatus = schoolFilter === 'All' || s.status === schoolFilter;
      return matchSearch && matchStatus;
    });

    const handleAddSchool = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newSchoolName.trim() || !newSchoolCity.trim()) return;
      setBusy(true);
      setActionError('');
      try {
        const created = await addSchool({ name: newSchoolName, city: newSchoolCity, plan: newSchoolPlan });
        setNewSchoolName('');
        setNewSchoolCity('');
        setPopup({
          open: true,
          title: 'School Added',
          message: `${created.name} (${created.code}) is now active on ApnaSchool.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <Building2 className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Register New Campus</span>
          </h2>
          <form onSubmit={handleAddSchool} className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-4 items-end'}`}>
            <div>
              <label htmlFor="sa-school-name" className={TYPE.label}>School Name</label>
              <input
                id="sa-school-name"
                required
                value={newSchoolName}
                onChange={(e) => setNewSchoolName(e.target.value)}
                placeholder="Horizon Public School"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="sa-school-city" className={TYPE.label}>City</label>
              <input
                id="sa-school-city"
                required
                value={newSchoolCity}
                onChange={(e) => setNewSchoolCity(e.target.value)}
                placeholder="Lahore"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="sa-school-plan" className={TYPE.label}>Subscription Plan</label>
              <select
                id="sa-school-plan"
                value={newSchoolPlan}
                onChange={(e) => setNewSchoolPlan(e.target.value as School['plan'])}
                className={CONTROLS.select}
              >
                <option value="Starter">Starter</option>
                <option value="Standard">Standard</option>
                <option value="Campus Pro">Campus Pro</option>
              </select>
            </div>
            <PressButton
              type="submit"
              className={`w-full ${BUTTON_VARIANTS.primary}`}
            >
              Add School
            </PressButton>
          </form>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className={`flex flex-wrap items-center justify-between gap-3 ${isMobileView ? 'mb-4' : 'mb-5'}`}>
            <div className={`relative ${isMobileView ? 'w-full' : 'flex-1 min-w-[220px] max-w-sm'}`}>
              <label htmlFor="sa-school-search" className="sr-only">Search schools or cities</label>
              <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={ICON_STROKE_WIDTH} />
              <input
                id="sa-school-search"
                value={schoolSearch}
                onChange={(e) => setSchoolSearch(e.target.value)}
                placeholder="Search schools or cities"
                className={`${CONTROLS.input} pl-10`}
              />
            </div>

            <div className={`flex items-center gap-1 p-1 bg-[#EFF3F8] rounded-lg ${isMobileView ? 'w-full overflow-x-auto' : ''}`}>
              {(['All', 'Active', 'Pending', 'Suspended'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSchoolFilter(tab)}
                  className={`px-3 py-1.5 min-h-9 rounded-md text-xs font-medium transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    schoolFilter === tab
                      ? 'bg-white text-[#0F2A44] font-semibold shadow-xs'
                      : 'text-[#475569] hover:text-[#0F2A44]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredSchools.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No schools match your current search or filter.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {filteredSchools.slice(0, schoolsLimit).map((s, idx) => {
                const statusMeta = getGeneralStatusMeta(s.status);
                const StatusIcon = statusMeta.icon;
                return (
                  <StaggerListItem key={s.id} index={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0F2A44] truncate">{s.name}</div>
                        <div className="text-xs text-[#64748B]">{s.city} · <span className="font-mono">{s.code}</span></div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${statusMeta.badgeClass}`}>
                        <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{s.status}</span>
                      </span>
                    </div>
                    <div className={`${SURFACES.subCard} grid grid-cols-2 gap-2 text-xs text-[#475569] p-2.5`}>
                      <div>
                        <span className="text-[#64748B] block text-xs">Principal</span>
                        <span className="font-medium text-[#0F2A44]">{s.principalName || 'Unassigned'}</span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block text-xs">Plan · Students</span>
                        <span className="font-medium text-[#0F2A44] tabular-nums">{s.plan} · {s.studentCount}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSchoolStatus(s.id)}
                      className={`w-full ${BUTTON_VARIANTS.outlineCompact}`}
                    >
                      {s.status === 'Active' ? 'Suspend Campus' : 'Activate Campus'}
                    </button>
                  </StaggerListItem>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-[680px] w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                    <th scope="col" className="py-3 pr-4">School</th>
                    <th scope="col" className="py-3 px-4">Principal</th>
                    <th scope="col" className="py-3 px-4">Plan</th>
                    <th scope="col" className="py-3 px-4 text-right">Students</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {filteredSchools.slice(0, schoolsLimit).map((s) => {
                    const statusMeta = getGeneralStatusMeta(s.status);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <tr key={s.id} className="hover:bg-[#F6F8FB]/70">
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold text-[#0F2A44]">{s.name}</div>
                          <div className="text-xs text-[#64748B]">{s.city} · <span className="font-mono">{s.code}</span></div>
                        </td>
                        <td className="py-3.5 px-4 text-[#475569]">
                          {s.principalName || 'Unassigned'}
                          {s.principalId && (
                            <span className="ml-1.5 font-mono text-xs text-[#64748B]">({s.principalId})</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-[#475569]">{s.plan}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums">{s.studentCount}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${statusMeta.badgeClass}`}
                          >
                            <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{s.status}</span>
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          <button
                            type="button"
                            onClick={() => toggleSchoolStatus(s.id)}
                            className={BUTTON_VARIANTS.outlineCompact}
                          >
                            {s.status === 'Active' ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filteredSchools.length > schoolsLimit && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setSchoolsLimit((prev) => prev + 25)}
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

  // 3. PRINCIPALS & AUTO-CREDENTIALS
  if (activePage === 'sa-principals') {
    const handleCreatePrincipal = async (e: React.FormEvent) => {
      e.preventDefault();
      const targetSchool = priSchoolId || schools[0]?.id;
      if (!priName.trim() || !targetSchool) {
        setActionError('Please register a school first before creating a Principal account.');
        return;
      }
      setBusy(true);
      setActionError('');
      try {
        const created = await addAutoUser({
          role: UserRole.PRINCIPAL,
          name: priName,
          phone: priPhone,
          schoolId: targetSchool,
        });
        setCreatedPrincipal({ id: created.id, password: created.password, name: created.name });
        setPriName('');
        setPriPhone('');
        setPopup({
          open: true,
          title: 'Principal Account Created',
          message: `User ID ${created.id} and temporary password ${created.password} are ready. Share these credentials securely for first login.`,
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    const preview = createdPrincipal || {
      id: nextPriPreview.id,
      password: nextPriPreview.password,
      name: '',
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        <div className={`${SURFACES.card} ${cardPad}`}>
          <div className="flex items-center gap-2.5 mb-4">
            <UserPlus className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <div>
              <h2 className={TYPE.sectionTitle}>Add New Principal</h2>
              <p className={TYPE.helper}>
                Principal ID (PRI-0001) and temporary password are generated automatically
              </p>
            </div>
          </div>

          <form onSubmit={handleCreatePrincipal} className="space-y-4">
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3 gap-4'}`}>
              <div>
                <label htmlFor="sa-pri-name" className={TYPE.label}>Principal Full Name</label>
                <input
                  id="sa-pri-name"
                  required
                  value={priName}
                  onChange={(e) => setPriName(e.target.value)}
                  placeholder="Dr. Nadeem Akram"
                  className={CONTROLS.input}
                />
              </div>
              <div>
                <label htmlFor="sa-pri-school" className={TYPE.label}>Assign School</label>
                <select
                  id="sa-pri-school"
                  value={priSchoolId}
                  onChange={(e) => setPriSchoolId(e.target.value)}
                  className={CONTROLS.select}
                >
                  {schools.length === 0 ? (
                    <option value="">No schools registered yet</option>
                  ) : (
                    schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="sa-pri-phone" className={TYPE.label}>Phone Number</label>
                <input
                  id="sa-pri-phone"
                  value={priPhone}
                  onChange={(e) => setPriPhone(e.target.value)}
                  placeholder="+92 300 0000000"
                  className={CONTROLS.input}
                />
              </div>
            </div>

            <AutoCredentialBox
              userId={preview.id}
              password={preview.password}
              label={
                createdPrincipal
                  ? `Saved Principal Credentials (${createdPrincipal.name})`
                  : 'Next Auto-Generated Principal Credentials'
              }
            />

            {actionError && <p role="alert" className="text-xs font-medium text-[#DC2626]">{actionError}</p>}

            <div className="flex justify-end">
              <PressButton
                type="submit"
                disabled={busy || schools.length === 0}
                className={`${isMobileView ? 'w-full' : ''} ${BUTTON_VARIANTS.primary}`}
              >
                {busy ? 'Creating' : 'Create Principal Account'}
              </PressButton>
            </div>
          </form>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h3 className={`${TYPE.sectionTitle} mb-4`}>All Principals ({principals.length})</h3>
          {principals.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No principals registered yet.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {principals.slice(0, principalsLimit).map((p, idx) => {
                const sch = schools.find((s) => s.id === p.schoolId);
                const isSuspended = p.status === 'Suspended' || p.active === false;
                const statusLabel = isSuspended ? 'Suspended' : 'Active';
                const statusMeta = getGeneralStatusMeta(statusLabel);
                const StatusIcon = statusMeta.icon;
                return (
                  <StaggerListItem key={p.id} index={idx} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-[#0F2A44] truncate">{p.name}</div>
                      <span className="font-mono text-xs font-semibold text-[#2563EB] shrink-0 tabular-nums">{p.id}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                      <span className="truncate">{sch?.name || p.schoolId}</span>
                      <span className={`inline-flex items-center gap-1 font-medium shrink-0 ${statusMeta.badgeClass}`}>
                        <StatusIcon className="w-3 h-3" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{statusLabel}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1 text-xs gap-2">
                      <span className="font-mono bg-[#F6F8FB] px-2 py-0.5 rounded-md text-[#0F2A44] truncate">
                        {p.password === 'Changed by user' ? 'Changed by user' : `Temp PW: ${p.password}`}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          setActionError('');
                          try {
                            await toggleUserStatus(p.id);
                          } catch (err) {
                            setActionError(formatFirestoreErrorMessage(err));
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className={BUTTON_VARIANTS.outlineCompact}
                      >
                        {isSuspended ? 'Activate' : 'Suspend'}
                      </button>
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
                    <th scope="col" className="py-3 pr-4">User ID</th>
                    <th scope="col" className="py-3 px-4">Principal Name</th>
                    <th scope="col" className="py-3 px-4">Assigned School</th>
                    <th scope="col" className="py-3 px-4">Password</th>
                    <th scope="col" className="py-3 px-4">Status</th>
                    <th scope="col" className="py-3 px-4">Created</th>
                    <th scope="col" className="py-3 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {principals.slice(0, principalsLimit).map((p) => {
                    const sch = schools.find((s) => s.id === p.schoolId);
                    const isSuspended = p.status === 'Suspended' || p.active === false;
                    const statusLabel = isSuspended ? 'Suspended' : 'Active';
                    const statusMeta = getGeneralStatusMeta(statusLabel);
                    const StatusIcon = statusMeta.icon;
                    return (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 font-mono font-semibold text-[#2563EB] tabular-nums">{p.id}</td>
                        <td className="py-3 px-4 font-semibold text-[#0F2A44]">{p.name}</td>
                        <td className="py-3 px-4 text-[#475569]">{sch?.name || p.schoolId}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#0F2A44]">{p.password}</td>
                        <td className="py-3 px-4">
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${statusMeta.badgeClass}`}>
                            <StatusIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{statusLabel}</span>
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-[#64748B] tabular-nums">{p.createdAt}</td>
                        <td className="py-3 pl-4 text-right">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setBusy(true);
                              setActionError('');
                              try {
                                await toggleUserStatus(p.id);
                              } catch (err) {
                                setActionError(formatFirestoreErrorMessage(err));
                              } finally {
                                setBusy(false);
                              }
                            }}
                            className={BUTTON_VARIANTS.outlineCompact}
                          >
                            {isSuspended ? 'Activate' : 'Suspend'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {principals.length > principalsLimit && (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setPrincipalsLimit((prev) => prev + 25)}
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

  // 4. SUBSCRIPTIONS & BILLING
  if (activePage === 'sa-subscriptions') {
    const totalRevenue = schools.reduce((sum, s) => sum + s.monthlyFee, 0);
    const paidCount = schools.filter((s) => s.billingStatus === 'Paid').length;

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-3 gap-4'}`}>
          <StaggerCard index={0} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'}`}>
            <div className="text-xs font-medium text-[#475569]">Monthly Recurring Billing</div>
            <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#2563EB] mt-1.5`}>
              <AnimatedCounter value={totalRevenue} prefix="PKR " />
            </div>
          </StaggerCard>
          <div className={isMobileView ? 'grid grid-cols-1 min-[360px]:grid-cols-2 gap-3' : 'contents'}>
            <StaggerCard index={1} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'}`}>
              <div className="text-xs font-medium text-[#475569]">Paid Campuses</div>
              <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#16A34A] mt-1.5`}>
                <AnimatedCounter value={paidCount} />
              </div>
            </StaggerCard>
            <StaggerCard index={2} className={`${SURFACES.card} ${isMobileView ? 'p-4' : 'p-5'}`}>
              <div className="text-xs font-medium text-[#475569]">Pending Invoices</div>
              <div className={`${isMobileView ? TYPE.metricCompact : TYPE.metricHero} text-[#D97706] mt-1.5`}>
                <AnimatedCounter value={schools.length - paidCount} />
              </div>
            </StaggerCard>
          </div>
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <CreditCard className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Campus Subscription Invoices</span>
          </h2>
          {schools.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No campus subscriptions available.
            </div>
          ) : isMobileView ? (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {schools.map((s, idx) => {
                const billingMeta = getGeneralStatusMeta(s.billingStatus);
                const BillingIcon = billingMeta.icon;
                return (
                  <StaggerListItem key={s.id} index={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-[#0F2A44]">{s.name}</div>
                        <div className="text-xs text-[#64748B]">{s.plan} Plan</div>
                      </div>
                      <span className={`inline-flex items-center gap-1.5 text-xs font-medium shrink-0 ${billingMeta.badgeClass}`}>
                        <BillingIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                        <span>{s.billingStatus}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono text-sm font-semibold text-[#0F2A44] tabular-nums">
                        PKR {s.monthlyFee.toLocaleString()}
                      </span>
                      {s.billingStatus !== 'Paid' ? (
                        <PressButton
                          type="button"
                          onClick={async () => {
                            await markSchoolBillingPaid(s.id);
                            setPopup({
                              open: true,
                              title: 'Invoice Marked Paid',
                              message: `${s.name} subscription has been settled.`,
                            });
                          }}
                          className={BUTTON_VARIANTS.successCompact}
                        >
                          Mark Paid
                        </PressButton>
                      ) : (
                        <span className="text-xs font-medium text-[#64748B]">Settled</span>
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
                    <th scope="col" className="py-3 pr-4">School</th>
                    <th scope="col" className="py-3 px-4">Tier</th>
                    <th scope="col" className="py-3 px-4 text-right">Monthly Fee</th>
                    <th scope="col" className="py-3 px-4">Billing Status</th>
                    <th scope="col" className="py-3 pl-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                  {schools.map((s) => {
                    const billingMeta = getGeneralStatusMeta(s.billingStatus);
                    const BillingIcon = billingMeta.icon;
                    return (
                      <tr key={s.id}>
                        <td className="py-3.5 pr-4 font-semibold text-[#0F2A44]">{s.name}</td>
                        <td className="py-3.5 px-4 text-[#475569]">{s.plan}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                          PKR {s.monthlyFee.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${billingMeta.badgeClass}`}
                          >
                            <BillingIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                            <span>{s.billingStatus}</span>
                          </span>
                        </td>
                        <td className="py-3.5 pl-4 text-right">
                          {s.billingStatus !== 'Paid' ? (
                            <PressButton
                              type="button"
                              onClick={async () => {
                                await markSchoolBillingPaid(s.id);
                                setPopup({
                                  open: true,
                                  title: 'Invoice Marked Paid',
                                  message: `${s.name} subscription has been settled.`,
                                });
                              }}
                              className={BUTTON_VARIANTS.successCompact}
                            >
                              Mark Paid
                            </PressButton>
                          ) : (
                            <span className="text-xs font-medium text-[#64748B]">Settled</span>
                          )}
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

  // 5. PASSWORD RESET REQUESTS (FOR PRINCIPALS)
  if (activePage === 'sa-resets') {
    const saRequests = resetRequests.filter((r) => r.authorityRole === UserRole.SUPER_ADMIN);

    const handleResolveReset = async (reqId: string) => {
      if (busy) return;
      setBusy(true);
      setActionError('');
      try {
        const res = await approvePasswordReset(reqId);
        if (res) {
          setResetResult(res);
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

    const handleDirectReset = async (principalId: string) => {
      if (busy) return;
      setBusy(true);
      setActionError('');
      try {
        const res = await directResetUserPassword(principalId);
        if (res) {
          setResetResult(res);
          if (res.requiresBlazeAdminSdk) {
            setPopup({
              open: true,
              title: 'Password Reset Notice',
              message:
                res.message ||
                `Account ${res.userId} already set a personal password. Direct password reset requires Firebase Blaze Cloud Function.`,
            });
          }
        }
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className={isMobileView ? 'space-y-4' : 'space-y-6'}>
        {actionError && <p role="alert" className="text-xs font-medium text-[#DC2626]">{actionError}</p>}

        {resetResult && resetResult.newPassword && !resetResult.requiresBlazeAdminSdk && (
          <AutoCredentialBox
            userId={resetResult.userId}
            password={resetResult.newPassword}
            label={`Initial Temporary Password for ${resetResult.userId}`}
          />
        )}

        {resetResult && (!resetResult.newPassword || resetResult.requiresBlazeAdminSdk) && (
          <div className="rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" strokeWidth={ICON_STROKE_WIDTH} />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#0F2A44]">
                Credential Lookup: {resetResult.userId}
              </div>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                {resetResult.message ||
                  'This account has already changed its password. Resetting an active password server-side requires deploying the Blaze-plan Cloud Function (adminResetUserPassword).'}
              </p>
            </div>
          </div>
        )}

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h2 className={`${TYPE.sectionTitle} mb-1 flex items-center gap-2`}>
            <KeyRound className="w-5 h-5 text-[#D97706]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Principal Password Reset Queue</span>
          </h2>
          <p className={`${TYPE.helper} mb-4`}>
            Resolve incoming Principal reset tickets, look up unclaimed temporary passwords, or trigger Blaze Admin reset when deployed.
          </p>

          {saRequests.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No Principal password reset requests in queue.
            </div>
          ) : (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {saRequests.map((req, idx) => {
                const reqMeta = getGeneralStatusMeta(req.status);
                const ReqIcon = reqMeta.icon;
                return (
                  <StaggerListItem
                    key={req.id}
                    index={idx}
                    className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-sm text-[#2563EB] tabular-nums">{req.userId}</span>
                        <span className="font-semibold text-sm text-[#0F2A44]">{req.userName}</span>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium ${reqMeta.badgeClass}`}
                        >
                          <ReqIcon className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                          <span>{req.status}</span>
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-1">
                        {req.reason} · Requested {req.requestedAt}
                      </p>
                    </div>

                    {req.status === 'Pending' ? (
                      <PressButton
                        type="button"
                        disabled={busy}
                        onClick={() => handleResolveReset(req.id)}
                        className={`${isMobileView ? 'w-full' : ''} ${BUTTON_VARIANTS.primaryCompact}`}
                      >
                        Resolve Reset
                      </PressButton>
                    ) : (
                      <div className="text-xs font-mono font-medium text-[#15803D]">
                        Completed
                      </div>
                    )}
                  </StaggerListItem>
                );
              })}
            </div>
          )}
        </div>

        <div className={`${SURFACES.card} ${cardPad}`}>
          <h3 className={`${TYPE.sectionTitle} mb-4`}>Principal Credential Lookup &amp; Reset</h3>
          {principals.length === 0 ? (
            <div className={`${SURFACES.subCard} py-6 px-4 text-center text-xs text-[#64748B]`}>
              No Principals available for reset.
            </div>
          ) : (
            <div className={`grid gap-3 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'}`}>
              {principals.map((p) => (
                <div
                  key={p.id}
                  className={`${SURFACES.subCard} p-3.5 flex items-center justify-between gap-3`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A44] truncate">{p.name}</div>
                    <div className="text-xs font-mono text-[#64748B] tabular-nums">{p.id}</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleDirectReset(p.id)}
                    className={BUTTON_VARIANTS.outlineCompact}
                  >
                    Lookup / Reset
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

  // 6. PLATFORM ANNOUNCEMENTS
  if (activePage === 'sa-announcements') {
    const handlePublish = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!noticeTitle.trim() || !noticeBody.trim()) return;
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
          title: 'Broadcast Sent',
          message: 'Platform announcement has been delivered to all target campuses.',
        });
      } catch (err) {
        setActionError(formatFirestoreErrorMessage(err));
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className={`grid gap-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-5 gap-6'}`}>
        <div className={`${isMobileView ? 'p-4' : 'lg:col-span-2 p-6'} ${SURFACES.card} h-fit`}>
          <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
            <Megaphone className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>New Platform Broadcast</span>
          </h2>
          <form onSubmit={handlePublish} className="space-y-4">
            <div>
              <label htmlFor="sa-notice-audience" className={TYPE.label}>Audience</label>
              <select
                id="sa-notice-audience"
                value={noticeAudience}
                onChange={(e) => setNoticeAudience(e.target.value as 'All' | 'Principals')}
                className={CONTROLS.select}
              >
                <option value="Principals">All Principals</option>
                <option value="All">All Campuses (Everyone)</option>
              </select>
            </div>
            <div>
              <label htmlFor="sa-notice-title" className={TYPE.label}>Title</label>
              <input
                id="sa-notice-title"
                required
                value={noticeTitle}
                onChange={(e) => setNoticeTitle(e.target.value)}
                placeholder="Announcement headline"
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="sa-notice-body" className={TYPE.label}>Message</label>
              <textarea
                id="sa-notice-body"
                required
                rows={4}
                value={noticeBody}
                onChange={(e) => setNoticeBody(e.target.value)}
                placeholder="Write platform announcement"
                className={CONTROLS.textarea}
              />
            </div>
            <PressButton
              type="submit"
              className={`w-full ${BUTTON_VARIANTS.primary}`}
            >
              Publish Broadcast
            </PressButton>
          </form>
        </div>

        <div className={`${isMobileView ? 'p-4' : 'lg:col-span-3 p-6'} ${SURFACES.card}`}>
          <h2 className={`${TYPE.sectionTitle} mb-4`}>Published Announcements</h2>
          {notices.length === 0 ? (
            <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
              No announcements published yet.
            </div>
          ) : (
            <div className="divide-y divide-[#0F2A44]/[0.08]">
              {notices.map((n, idx) => (
                <StaggerListItem key={n.id} index={idx} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0F2A44]">{n.title}</h3>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        n.audience === 'Principals' ? SEMANTIC_BADGES.neutral : SEMANTIC_BADGES.primary
                      }`}
                    >
                      {n.audience}
                    </span>
                  </div>
                  <p className="text-sm text-[#475569] mt-1.5">{n.body}</p>
                  <div className="text-xs text-[#64748B] mt-2">
                    {n.authorName} · {n.date}
                  </div>
                </StaggerListItem>
              ))}
            </div>
          )}
        </div>
        <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
      </div>
    );
  }

  // 7. AUDIT & ACTIVITY LOGS
  if (activePage === 'sa-logs') {
    const filteredLogs = logs.filter(
      (l) =>
        l.actorName.toLowerCase().includes(logSearch.toLowerCase()) ||
        l.action.toLowerCase().includes(logSearch.toLowerCase()) ||
        l.target.toLowerCase().includes(logSearch.toLowerCase())
    );

    return (
      <div className={`${SURFACES.card} ${cardPad}`}>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h2 className={`${TYPE.sectionTitle} flex items-center gap-2`}>
            <ScrollText className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Platform Audit Trail</span>
          </h2>
          <div className={isMobileView ? 'w-full' : 'w-full sm:w-64'}>
            <label htmlFor="sa-log-search" className="sr-only">Filter audit logs</label>
            <input
              id="sa-log-search"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Filter logs"
              className={CONTROLS.input}
            />
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className={`${SURFACES.subCard} py-8 px-4 text-center text-sm text-[#64748B]`}>
            No audit log entries match your search.
          </div>
        ) : isMobileView ? (
          <div className="divide-y divide-[#0F2A44]/[0.08]">
            {filteredLogs.slice(0, logsLimit).map((log, idx) => (
              <StaggerListItem key={log.id} index={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F2A44]">{log.actorName}</span>
                  <span className="font-mono text-xs text-[#2563EB] tabular-nums">{log.actorId}</span>
                </div>
                <div className="text-xs font-medium text-[#475569]">{log.action}</div>
                <div className="text-xs text-[#64748B]">{log.target}</div>
                <div className="text-xs font-mono text-[#64748B] tabular-nums pt-0.5">{log.timestamp}</div>
              </StaggerListItem>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-[680px] w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#0F2A44]/[0.08] text-xs font-medium text-[#64748B]">
                  <th scope="col" className="py-3 pr-4">Actor</th>
                  <th scope="col" className="py-3 px-4">Action</th>
                  <th scope="col" className="py-3 px-4">Target</th>
                  <th scope="col" className="py-3 pl-4 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0F2A44]/[0.06] text-sm">
                {filteredLogs.slice(0, logsLimit).map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-4">
                      <span className="font-semibold text-[#0F2A44]">{log.actorName}</span>
                      <span className="ml-1.5 font-mono text-xs text-[#64748B]">({log.actorId})</span>
                    </td>
                    <td className="py-3 px-4 text-[#475569]">{log.action}</td>
                    <td className="py-3 px-4 text-[#64748B]">{log.target}</td>
                    <td className="py-3 pl-4 text-right font-mono text-xs text-[#64748B] tabular-nums">
                      {log.timestamp}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredLogs.length > logsLimit && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => setLogsLimit((prev) => prev + 25)}
              className={BUTTON_VARIANTS.outlineCompact}
            >
              Show more (+25)
            </button>
          </div>
        )}
      </div>
    );
  }

  if (activePage === 'sa-apk') {
    return <ApkManagementPage isMobileView={isMobileView} />;
  }

  // 8. PLATFORM SETTINGS
  return (
    <div className="max-w-3xl space-y-6">
      <div className={`${SURFACES.card} ${cardPad}`}>
        <h2 className={`${TYPE.sectionTitle} mb-4 flex items-center gap-2`}>
          <Settings className="w-5 h-5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
          <span>Global Campus Configuration</span>
        </h2>

        <div className="space-y-4">
          <div className={`grid gap-4 ${isMobileView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <div>
              <label htmlFor="sa-academic-year" className={TYPE.label}>Active Academic Session</label>
              <input
                id="sa-academic-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className={CONTROLS.input}
              />
            </div>
            <div>
              <label htmlFor="sa-support-email" className={TYPE.label}>Support Contact Email</label>
              <input
                id="sa-support-email"
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                className={CONTROLS.input}
              />
            </div>
          </div>

          <div className={`${SURFACES.subCard} p-4 flex items-center justify-between gap-3`}>
            <div>
              <div className="text-sm font-semibold text-[#0F2A44]">Auto ID Prefix Enforcement</div>
              <div className="text-xs text-[#64748B]">
                PRI = Principal, TCH = Teacher, STD = Student, PRT = Parent
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D] shrink-0">
              <CheckCircle2 className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Enabled</span>
            </span>
          </div>

          {onOpenBiometric && (
            <div className={`${SURFACES.subCard} p-4 flex flex-wrap items-center justify-between gap-3`}>
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Fingerprint className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#0F2A44]">
                    Mobile Fingerprint & App Lock
                  </div>
                  <div className="text-xs text-[#64748B]">
                    {biometricEnabled
                      ? 'Fingerprint unlock & 1-tap sign-in active on this device'
                      : 'Protect app opening & enable 1-tap fingerprint sign-in on mobile'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenBiometric}
                className={`${BUTTON_VARIANTS.outlineCompact} whitespace-nowrap`}
              >
                <Fingerprint className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                <span>{biometricEnabled ? 'Manage Fingerprint' : 'Enable Fingerprint'}</span>
              </button>
            </div>
          )}

          {actionError && <p role="alert" className="text-xs font-medium text-[#DC2626]">{actionError}</p>}

          <div className="flex justify-end pt-2">
            <PressButton
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setActionError('');
                try {
                  await updatePlatformSettings({
                    academicYear: academicYear.trim() || '2026 - 2027',
                    supportEmail: supportEmail.trim() || 'support@apnaschool.edu',
                    autoPrefixEnabled: true,
                  });
                  setPopup({
                    open: true,
                    title: 'Settings Saved',
                    message: `Global academic session ${academicYear} saved to Firestore.`,
                  });
                } catch (err) {
                  setActionError(formatFirestoreErrorMessage(err));
                } finally {
                  setBusy(false);
                }
              }}
              className={BUTTON_VARIANTS.primary}
            >
              {busy ? 'Saving' : 'Save Settings'}
            </PressButton>
          </div>
        </div>
      </div>
      <SuccessPopup open={popup.open} title={popup.title} message={popup.message} onClose={() => setPopup({ ...popup, open: false })} />
    </div>
  );
};
