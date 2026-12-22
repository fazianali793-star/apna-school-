import React, { useState } from 'react';
import { ArrowLeft, LogOut, KeyRound, LayoutGrid, Monitor, X, ChevronRight, Fingerprint, Lock, Download } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ApnaSchoolLogo } from '../components/ApnaSchoolLogo';
import { EASE_SMOOTH, PageTransition, PressButton } from '../components/MotionPrimitives';
import { BUTTON_VARIANTS, ICON_STROKE_WIDTH } from '../theme/designTokens';
import { UserAccount } from '../types';

export interface MobileTabItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: number;
  section?: string;
}

interface MobileAppLayoutProps {
  user: UserAccount;
  appName: string;
  tabs: MobileTabItem[];
  allPages: MobileTabItem[];
  activePage: string;
  homePageId: string;
  direction: 'forward' | 'back';
  onSelectPage: (pageId: string) => void;
  onBack: () => void;
  onSwitchToDesktop?: () => void;
  onChangePassword: () => void;
  onOpenBiometric?: () => void;
  onLockApp?: () => void;
  onOpenDownload?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const MobileAppLayout: React.FC<MobileAppLayoutProps> = ({
  user,
  appName,
  tabs,
  allPages,
  activePage,
  homePageId,
  direction,
  onSelectPage,
  onBack,
  onSwitchToDesktop,
  onChangePassword,
  onOpenBiometric,
  onLockApp,
  onOpenDownload,
  onLogout,
  children,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const isSubPage = activePage !== homePageId;
  const showMoreTab = tabs.length < 5 && allPages.length > tabs.length;
  const extraPages = allPages.filter((p) => !tabs.some((t) => t.id === p.id));
  const extraBadgeSum = extraPages.reduce((sum, p) => sum + (p.badge || 0), 0);
  const isExtraActive = extraPages.some((p) => p.id === activePage);
  const currentTitle = allPages.find((p) => p.id === activePage)?.label || appName;

  const drawerSections: { title: string; items: MobileTabItem[] }[] = [];
  allPages.forEach((pg) => {
    const groupTitle = pg.section || 'Workspace';
    const existing = drawerSections.find((s) => s.title === groupTitle);
    if (existing) {
      existing.items.push(pg);
    } else {
      drawerSections.push({ title: groupTitle, items: [pg] });
    }
  });

  return (
    <div className="min-h-screen min-w-0 bg-[#F6F8FB] lg:py-6 lg:px-6 flex items-start justify-center gap-6">
      {/* Clean Responsive Mobile App Surface */}
      <div className="w-full min-w-0 lg:max-w-3xl xl:max-w-2xl min-h-screen lg:min-h-[calc(100vh-3rem)] bg-[#F6F8FB] xl:bg-white xl:rounded-xl xl:border xl:border-[#0F2A44]/[0.08] xl:shadow-[0_1px_2px_rgba(15,42,68,0.04)] flex flex-col relative">
        {/* Compact Sticky Top Bar (56px) */}
        <header className="h-14 shrink-0 bg-white border-b border-[#0F2A44]/[0.08] px-2 sm:px-4 flex items-center justify-between sticky top-0 z-30">
          <div className="w-11 flex items-center justify-start">
            {isSubPage && (
              <button
                type="button"
                aria-label="Go Back"
                onClick={onBack}
                className="min-h-11 min-w-11 flex items-center justify-center text-[#0F2A44] hover:bg-[#EFF3F8] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <ApnaSchoolLogo size="xs" variant="circle" layout="horizontal" />
            <span className="hidden sm:inline text-xs font-medium text-[#64748B] truncate">
              · {currentTitle}
            </span>
          </div>

          <div className="w-11 flex items-center justify-end">
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign Out"
              className="min-h-11 min-w-11 flex items-center justify-center text-[#64748B] hover:text-[#DC2626] rounded-lg hover:bg-[#FEF2F2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            </button>
          </div>
        </header>

        {/* Scrollable Content Feed */}
        <main className="flex-1 min-w-0 bg-[#F6F8FB] p-4 sm:p-5 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6 flex flex-col justify-start">
          <PageTransition pageKey={activePage} direction={direction} className="w-full min-w-0">
            {children}
          </PageTransition>

          <footer className="mt-8 pt-4 border-t border-[#0F2A44]/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
            <span>
              Built by <span className="font-semibold text-[#0F2A44]">Ranjha Farhan</span>
            </span>
            <div className="flex items-center gap-3">
              {onOpenBiometric && (
                <button
                  type="button"
                  onClick={onOpenBiometric}
                  className="inline-flex items-center gap-1 text-[#0F2A44] font-medium hover:text-[#2563EB] cursor-pointer"
                >
                  <Fingerprint className="w-3.5 h-3.5 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>Fingerprint</span>
                </button>
              )}
              {onOpenDownload && (
                <button
                  type="button"
                  onClick={onOpenDownload}
                  className="inline-flex items-center gap-1 text-[#2563EB] font-medium hover:underline cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>Install &amp; Share App</span>
                </button>
              )}
            </div>
          </footer>
        </main>

        {/* Structured Sectioned More Navigation Sheet */}
        <AnimatePresence>
          {moreOpen && (
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${appName} navigation menu`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-[#0F2A44]/30 backdrop-blur-[2px] flex flex-col justify-end lg:items-center lg:justify-center lg:p-4"
              onClick={() => setMoreOpen(false)}
            >
              <motion.div
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 32, opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg bg-white rounded-t-xl lg:rounded-xl border-t lg:border border-[#0F2A44]/[0.08] p-5 pb-6 max-h-[82vh] overflow-y-auto shadow-sm"
              >
                <div className="flex items-center justify-between pb-3.5 mb-4 border-b border-[#0F2A44]/[0.08]">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0F2A44] truncate">{user.name}</div>
                    <div className="text-xs text-[#64748B] truncate mt-0.5">
                      {appName} · <span className="font-mono tabular-nums">{user.id}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close Menu"
                    onClick={() => setMoreOpen(false)}
                    className="min-h-10 min-w-10 rounded-lg bg-[#EFF3F8] text-[#475569] hover:bg-slate-200 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                  </button>
                </div>

                <div className="space-y-4">
                  {drawerSections.map((group) => (
                    <div key={group.title}>
                      <div className="text-xs font-medium text-[#64748B] px-1 mb-1.5">
                        {group.title}
                      </div>
                      <div className="bg-white rounded-xl border border-[#0F2A44]/[0.08] divide-y divide-[#0F2A44]/[0.06] overflow-hidden">
                        {group.items.map((pg) => {
                          const Icon = pg.icon;
                          const active = activePage === pg.id;
                          return (
                            <button
                              key={pg.id}
                              type="button"
                              aria-current={active ? 'page' : undefined}
                              onClick={() => {
                                onSelectPage(pg.id);
                                setMoreOpen(false);
                              }}
                              className={`w-full min-h-11 px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] cursor-pointer ${
                                active
                                  ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                                  : 'bg-white text-[#0F2A44] hover:bg-[#F6F8FB] font-medium'
                              }`}
                            >
                              <span className="flex items-center gap-3 min-w-0">
                                <Icon
                                  className={`w-4 h-4 shrink-0 ${active ? 'text-[#2563EB]' : 'text-[#64748B]'}`}
                                  strokeWidth={ICON_STROKE_WIDTH}
                                />
                                <span className="text-sm truncate">{pg.label}</span>
                              </span>
                              <span className="flex items-center gap-2 shrink-0">
                                {pg.badge !== undefined && pg.badge > 0 && (
                                  <span className="text-xs font-mono font-medium px-1.5 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309] tabular-nums">
                                    {pg.badge}
                                  </span>
                                )}
                                <ChevronRight className="w-4 h-4 text-[#64748B]" strokeWidth={ICON_STROKE_WIDTH} />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-5 pt-4 border-t border-[#0F2A44]/[0.08] space-y-2">
                  {onSwitchToDesktop && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onSwitchToDesktop();
                      }}
                      className={`hidden lg:flex w-full ${BUTTON_VARIANTS.outline}`}
                    >
                      <Monitor className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>Switch to Desktop Workspace</span>
                    </button>
                  )}
                  {onOpenBiometric && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenBiometric();
                      }}
                      className={`w-full ${BUTTON_VARIANTS.outline}`}
                    >
                      <Fingerprint className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>Fingerprint Security</span>
                    </button>
                  )}
                  {onLockApp && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onLockApp();
                      }}
                      className={`w-full ${BUTTON_VARIANTS.navy}`}
                    >
                      <Lock className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>Lock App Now</span>
                    </button>
                  )}
                  {onOpenDownload && (
                    <button
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onOpenDownload();
                      }}
                      className={`w-full ${BUTTON_VARIANTS.outline}`}
                    >
                      <Download className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
                      <span>Install &amp; Share App</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onChangePassword();
                    }}
                    className={`w-full ${BUTTON_VARIANTS.outline}`}
                  >
                    <KeyRound className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
                    <span>Change Password</span>
                  </button>
                  <div className="pt-2 text-center text-xs text-[#64748B]">
                    Built by <span className="font-semibold text-[#0F2A44]">Ranjha Farhan</span>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Bottom Tab Bar (56px sticky footer, <= 15% budget) */}
        <nav
          aria-label="Bottom Navigation"
          className="h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 bg-white/95 backdrop-blur-xs border-t border-[#0F2A44]/[0.08] grid grid-cols-5 items-center px-1 pb-[env(safe-area-inset-bottom)] fixed bottom-0 left-0 right-0 lg:sticky lg:bottom-0 z-30"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setMoreOpen(false);
                  onSelectPage(tab.id);
                }}
                className={`min-h-12 flex flex-col items-center justify-center rounded-lg px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                  active ? 'text-[#2563EB]' : 'text-[#475569] hover:text-[#0F2A44]'
                }`}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-md bg-[#D97706] text-white text-[10px] leading-none font-semibold flex items-center justify-center tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[11px] leading-tight mt-0.5 truncate max-w-full ${
                    active ? 'font-semibold' : 'font-medium'
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}

          {showMoreTab && (
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`min-h-12 flex flex-col items-center justify-center rounded-lg px-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                moreOpen || isExtraActive
                  ? 'text-[#2563EB]'
                  : 'text-[#475569] hover:text-[#0F2A44]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <LayoutGrid className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
                {extraBadgeSum > 0 && (
                  <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-md bg-[#D97706] text-white text-[10px] leading-none font-semibold flex items-center justify-center tabular-nums">
                    {extraBadgeSum}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-tight mt-0.5 truncate max-w-full ${
                  moreOpen || isExtraActive ? 'font-semibold' : 'font-medium'
                }`}
              >
                More
              </span>
            </button>
          )}
        </nav>
      </div>

      {/* Desktop Companion Sidebar Navigation */}
      <aside className="hidden xl:flex flex-col w-72 shrink-0 bg-white rounded-xl border border-[#0F2A44]/[0.08] p-5 shadow-[0_1px_2px_rgba(15,42,68,0.04)] sticky top-6">
        <div className="flex items-center justify-between pb-4 border-b border-[#0F2A44]/[0.08]">
          <ApnaSchoolLogo size="xs" variant="circle" layout="horizontal" />
          <span className="text-xs font-medium text-[#2563EB]">{appName}</span>
        </div>

        <div className="py-4 border-b border-[#0F2A44]/[0.08]">
          <div className="text-xs text-[#64748B]">Signed in as</div>
          <div className="text-sm font-semibold text-[#0F2A44] mt-0.5 truncate">{user.name}</div>
          <div className="text-xs font-mono text-[#64748B] mt-0.5 tabular-nums">{user.id}</div>
        </div>

        <div className="py-4 flex-1 space-y-5">
          {drawerSections.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-2.5 mb-1.5 text-xs font-medium text-[#64748B]">{group.title}</div>
              {group.items.map((pg) => {
                const Icon = pg.icon;
                const active = activePage === pg.id;
                return (
                  <button
                    key={pg.id}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => onSelectPage(pg.id)}
                    className={`w-full h-9 flex items-center justify-between gap-2 px-3 rounded-lg text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#475569] hover:bg-[#EFF3F8] hover:text-[#0F2A44]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
                      <span className="truncate">{pg.label}</span>
                    </span>
                    {pg.badge !== undefined && pg.badge > 0 && (
                      <span
                        className={`text-xs font-mono font-medium px-1.5 py-0.5 rounded-md tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {pg.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="pt-4 border-t border-[#0F2A44]/[0.08] space-y-1.5">
          {onSwitchToDesktop && (
            <button
              type="button"
              onClick={onSwitchToDesktop}
              className={`w-full ${BUTTON_VARIANTS.outlineCompact}`}
            >
              <Monitor className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Desktop Workspace</span>
            </button>
          )}
          {onOpenBiometric && (
            <button
              type="button"
              onClick={onOpenBiometric}
              className={`w-full ${BUTTON_VARIANTS.ghost} justify-center border border-[#0F2A44]/[0.1]`}
            >
              <Fingerprint className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Fingerprint Security</span>
            </button>
          )}
          {onLockApp && (
            <button
              type="button"
              onClick={onLockApp}
              className={`w-full ${BUTTON_VARIANTS.outlineCompact}`}
            >
              <Lock className="w-4 h-4 text-[#0F2A44]" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Lock App Now</span>
            </button>
          )}
          {onOpenDownload && (
            <button
              type="button"
              onClick={onOpenDownload}
              className={`w-full ${BUTTON_VARIANTS.outlineCompact}`}
            >
              <Download className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
              <span>Install &amp; Share App</span>
            </button>
          )}
          <button
            type="button"
            onClick={onChangePassword}
            className={`w-full ${BUTTON_VARIANTS.ghost} justify-center border border-[#0F2A44]/[0.1]`}
          >
            <KeyRound className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Change Password</span>
          </button>
          <PressButton
            type="button"
            onClick={onLogout}
            className={`w-full ${BUTTON_VARIANTS.navyCompact} min-h-10`}
          >
            <LogOut className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Sign Out</span>
          </PressButton>
          <div className="pt-2 text-center text-[11px] text-[#64748B]">
            Built by <span className="font-semibold text-[#0F2A44]">Ranjha Farhan</span>
          </div>
        </div>
      </aside>
    </div>
  );
};
