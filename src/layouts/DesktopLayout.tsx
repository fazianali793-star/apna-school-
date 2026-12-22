import React, { useState } from 'react';
import { LogOut, KeyRound, Menu, X, Smartphone, Fingerprint, Lock, Download } from 'lucide-react';
import { ApnaSchoolLogo } from '../components/ApnaSchoolLogo';
import { PageTransition, PressButton } from '../components/MotionPrimitives';
import { BUTTON_VARIANTS, ICON_STROKE_WIDTH } from '../theme/designTokens';
import { UserAccount } from '../types';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  badge?: number;
  section?: string;
}

interface DesktopLayoutProps {
  user: UserAccount;
  roleTitle: string;
  navItems: NavItem[];
  activePage: string;
  direction: 'forward' | 'back';
  onSelectPage: (pageId: string) => void;
  onSwitchToMobile?: () => void;
  onChangePassword: () => void;
  onOpenBiometric?: () => void;
  onLockApp?: () => void;
  onOpenDownload?: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const DesktopLayout: React.FC<DesktopLayoutProps> = ({
  user,
  roleTitle,
  navItems,
  activePage,
  direction,
  onSelectPage,
  onSwitchToMobile,
  onChangePassword,
  onOpenBiometric,
  onLockApp,
  onOpenDownload,
  onLogout,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentItem = navItems.find((n) => n.id === activePage) || navItems[0];

  const sections: { title: string; items: NavItem[] }[] = [];
  navItems.forEach((item) => {
    const sectionName = item.section || 'Navigation';
    const existing = sections.find((s) => s.title === sectionName);
    if (existing) {
      existing.items.push(item);
    } else {
      sections.push({ title: sectionName, items: [item] });
    }
  });

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white border-r border-[#0F2A44]/[0.08]">
      <div className="h-16 px-5 border-b border-[#0F2A44]/[0.08] flex items-center justify-between gap-2 shrink-0">
        <ApnaSchoolLogo size="sm" variant="circle" layout="horizontal" />
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden min-h-10 min-w-10 flex items-center justify-center rounded-lg text-[#475569] hover:bg-[#EFF3F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
        >
          <X className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
        </button>
      </div>

      <div className="px-5 py-3.5 border-b border-[#0F2A44]/[0.08] bg-[#F6F8FB]/70">
        <div className="text-xs font-medium text-[#2563EB]">{roleTitle}</div>
        <div className="text-sm font-semibold text-[#0F2A44] truncate mt-0.5">{user.name}</div>
      </div>

      <nav aria-label={`${roleTitle} navigation`} className="flex-1 overflow-y-auto p-3">
        {sections.map((group, sectionIdx) => (
          <div key={group.title} className={sectionIdx === 0 ? 'space-y-1' : 'mt-5 space-y-1'}>
            {sections.length > 1 && (
              <div className="px-3 mb-1.5 text-xs font-medium text-[#64748B]">
                {group.title}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = item.id === activePage;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    onSelectPage(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full h-9 flex items-center justify-between px-3 rounded-lg text-sm font-medium transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    active
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] hover:bg-[#EFF3F8] hover:text-[#0F2A44]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#64748B]'}`}
                      strokeWidth={ICON_STROKE_WIDTH}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`text-xs font-mono font-medium px-1.5 py-0.5 rounded-md tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="p-3 border-t border-[#0F2A44]/[0.08] space-y-1.5">
        {onSwitchToMobile && (
          <button
            type="button"
            onClick={onSwitchToMobile}
            className={`w-full ${BUTTON_VARIANTS.outlineCompact}`}
          >
            <Smartphone className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Mobile App View</span>
          </button>
        )}
        {onOpenBiometric && (
          <button
            type="button"
            onClick={onOpenBiometric}
            className={`w-full ${BUTTON_VARIANTS.ghost} justify-start px-3`}
          >
            <Fingerprint className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Fingerprint Security</span>
          </button>
        )}
        {onLockApp && (
          <button
            type="button"
            onClick={onLockApp}
            className={`w-full ${BUTTON_VARIANTS.ghost} justify-start px-3`}
          >
            <Lock className="w-4 h-4 text-[#0F2A44]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Lock App Now</span>
          </button>
        )}
        {onOpenDownload && (
          <button
            type="button"
            onClick={onOpenDownload}
            className={`w-full ${BUTTON_VARIANTS.ghost} justify-start px-3`}
          >
            <Download className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
            <span>Install &amp; Share App</span>
          </button>
        )}
        <button
          type="button"
          onClick={onChangePassword}
          className={`w-full ${BUTTON_VARIANTS.ghost} justify-start px-3`}
        >
          <KeyRound className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
          <span>Change Password</span>
        </button>
        <PressButton
          type="button"
          onClick={onLogout}
          className={`w-full ${BUTTON_VARIANTS.dangerOutline} justify-start px-3 min-h-9`}
        >
          <LogOut className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
          <span>Sign Out</span>
        </PressButton>
        <div className="pt-2 px-3 text-[11px] text-[#64748B]">
          Built by <span className="font-semibold text-[#0F2A44]">Ranjha Farhan</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex text-[#0F2A44]">
      {/* Fixed Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen shadow-[1px_0_0_rgba(15,42,68,0.04)]">
        <SidebarContent />
      </aside>

      {/* Tablet / Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-sm">
            <SidebarContent />
          </div>
          <button
            type="button"
            aria-label="Dismiss navigation"
            className="flex-1 bg-[#0F2A44]/25 cursor-pointer"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-xs border-b border-[#0F2A44]/[0.08] px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-10 min-w-10 flex items-center justify-center rounded-lg border border-[#0F2A44]/[0.12] text-[#475569] hover:bg-[#EFF3F8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] cursor-pointer"
            >
              <Menu className="w-5 h-5" strokeWidth={ICON_STROKE_WIDTH} />
            </button>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#64748B] truncate">{roleTitle}</div>
              <h1 className="text-lg font-semibold text-[#0F2A44] truncate leading-tight">
                {currentItem?.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {onSwitchToMobile && (
              <button
                type="button"
                onClick={onSwitchToMobile}
                className={BUTTON_VARIANTS.outlineCompact}
                aria-label="Switch to Mobile App View"
              >
                <Smartphone className="w-4 h-4 text-[#2563EB]" strokeWidth={ICON_STROKE_WIDTH} />
                <span className="hidden sm:inline">Mobile View</span>
              </button>
            )}
            <div className="text-right hidden sm:block">
              <div className="text-sm font-semibold text-[#0F2A44] leading-tight">{user.name}</div>
              <div className="text-xs font-mono text-[#64748B] tabular-nums mt-0.5">{user.id}</div>
            </div>
            <div
              className="w-9 h-9 rounded-lg bg-[#0F2A44] text-white flex items-center justify-center text-xs font-semibold shrink-0"
              aria-hidden="true"
            >
              {user.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-7xl min-w-0 flex-1 flex-col justify-start p-4 sm:p-6 lg:p-7">
          <PageTransition pageKey={activePage} direction={direction} className="w-full min-w-0">
            {children}
          </PageTransition>
          <footer className="mt-8 pt-4 border-t border-[#0F2A44]/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
            <span>
              ApnaSchool Campus Platform • <span className="font-semibold text-[#0F2A44]">Built by Ranjha Farhan</span>
            </span>
            {onOpenDownload && (
              <button
                type="button"
                onClick={onOpenDownload}
                className="inline-flex items-center gap-1.5 text-[#2563EB] font-medium hover:underline cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
                <span>Install &amp; Share App Link</span>
              </button>
            )}
          </footer>
        </main>
      </div>
    </div>
  );
};
