import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Copy, KeyRound, Eye, EyeOff, ShieldCheck, Printer } from 'lucide-react';
import { ApnaSchoolLogo } from './ApnaSchoolLogo';
import { copyTextReliably } from '../hooks/usePWAInstall';
import {
  BUTTON_VARIANTS,
  CONTROLS,
  ICON_STROKE_WIDTH,
  TYPE,
} from '../theme/designTokens';

export const EASE_SMOOTH = [0.22, 1, 0.36, 1] as const;

/**
 * Animated number count-up (tabular numerals, ease-out)
 */
export const AnimatedCounter: React.FC<{
  value: number;
  suffix?: string;
  prefix?: string;
  duration?: number;
  className?: string;
}> = ({ value, suffix = '', prefix = '', duration = 450, className = '' }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const start = performance.now();
    const target = Number.isFinite(value) ? value : 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(eased * target));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, duration]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
};

/**
 * Directional page transition (compositor-only opacity + transform)
 */
export const PageTransition: React.FC<{
  pageKey: string;
  direction?: 'forward' | 'back';
  children: React.ReactNode;
  className?: string;
}> = ({ pageKey, direction = 'forward', children, className = '' }) => {
  const enterX = direction === 'forward' ? 12 : -12;
  const exitX = direction === 'forward' ? -8 : 8;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
        initial={{ opacity: 0, x: enterX }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: exitX }}
        transition={{ duration: 0.18, ease: EASE_SMOOTH }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

/**
 * Tactile press button without hover scale bloat
 */
export const PressButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    children: React.ReactNode;
  }
> = ({ children, className = '', disabled, ...rest }) => {
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.98 }}
      transition={{ duration: 0.12, ease: EASE_SMOOTH }}
      disabled={disabled}
      className={`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {children}
    </motion.button>
  );
};

/**
 * Subtle staggered card reveal (capped at 6 items, 40ms stagger)
 */
export const StaggerCard: React.FC<{
  index?: number;
  children: React.ReactNode;
  className?: string;
}> = ({ index = 0, children, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.28, delay: Math.min(index, 5) * 0.04, ease: EASE_SMOOTH }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Subtle staggered list item reveal (capped at 6 items)
 */
export const StaggerListItem: React.FC<{
  index?: number;
  children: React.ReactNode;
  className?: string;
}> = ({ index = 0, children, className = '' }) => (
  <motion.div
    initial={{ opacity: 0, y: 6 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.22, delay: Math.min(index, 5) * 0.04, ease: EASE_SMOOTH }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Auto-Generated Credentials Panel
 * Displays Auto-Generated ID + Password + Copy Actions
 */
export const AutoCredentialBox: React.FC<{
  userId: string;
  password: string;
  label?: string;
}> = ({ userId, password, label = 'Auto-Generated Credentials' }) => {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedPw, setCopiedPw] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);

  const handleCopyId = async () => {
    await copyTextReliably(userId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleCopyPassword = async () => {
    await copyTextReliably(password);
    setCopiedPw(true);
    setTimeout(() => setCopiedPw(false), 1800);
  };

  const handleCopyBoth = async () => {
    await copyTextReliably(`User ID: ${userId}\nPassword: ${password}`);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1800);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_SMOOTH }}
      className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#15803D]">
          <KeyRound className="w-4 h-4 text-[#16A34A] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
          <span>{label}</span>
        </div>
        <span className="text-xs text-[#15803D]">
          Generated automatically
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-lg bg-white border border-[#BBF7D0]/80 px-3.5 py-2.5 flex flex-col min-[360px]:flex-row min-[360px]:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-xs text-[#64748B]">User ID</div>
            <div className="font-mono text-sm font-semibold text-[#0F2A44] tabular-nums mt-0.5 truncate select-all">
              {userId}
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => void handleCopyId()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F2A44] hover:bg-[#1E3A5F] text-white text-xs font-medium min-h-9 px-3 py-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F2A44] focus-visible:ring-offset-2"
          >
            {copiedId ? (
              <Check className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            ) : (
              <Copy className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            )}
            <span>{copiedId ? 'Copied ID' : 'Copy ID'}</span>
          </motion.button>
        </div>

        <div className="rounded-lg bg-white border border-[#BBF7D0]/80 px-3.5 py-2.5 flex flex-col min-[360px]:flex-row min-[360px]:items-center justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-xs text-[#64748B]">Password</div>
            <div className="font-mono text-sm font-semibold text-[#0F2A44] tabular-nums mt-0.5 truncate select-all">
              {password}
            </div>
          </div>
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            onClick={() => void handleCopyPassword()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium min-h-9 px-3 py-1.5 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A] focus-visible:ring-offset-2"
          >
            {copiedPw ? (
              <Check className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            ) : (
              <Copy className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
            )}
            <span>{copiedPw ? 'Copied Password' : 'Copy Password'}</span>
          </motion.button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2.5 print:hidden">
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined' && typeof window.print === 'function') {
              window.print();
            }
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F2A44] hover:text-[#2563EB] cursor-pointer py-1.5 px-2.5 rounded-lg border border-[#0F2A44]/15 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Printer className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
          <span>Print Slip</span>
        </button>
        <button
          type="button"
          onClick={() => void handleCopyBoth()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer py-1.5 px-3 rounded-lg border border-[#16A34A]/30 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#16A34A]"
        >
          {copiedAll ? (
            <Check className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
          ) : (
            <Copy className="w-3.5 h-3.5" strokeWidth={ICON_STROKE_WIDTH} />
          )}
          <span>{copiedAll ? 'ID & Password Copied!' : 'Copy ID & Password'}</span>
        </button>
      </div>
    </motion.div>
  );
};

/**
 * Clean Checkmark SVG without confetti dots or spring overshoot
 */
export const AnimatedGreenTick: React.FC<{ size?: number }> = ({ size = 72 }) => (
  <div className="relative inline-flex items-center justify-center">
    <motion.div
      initial={{ scale: 0.88, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: 0.24, ease: EASE_SMOOTH }}
      style={{ width: size, height: size }}
      className="rounded-full bg-[#F0FDF4] border-2 border-[#16A34A] flex items-center justify-center"
    >
      <svg
        width={size * 0.48}
        height={size * 0.48}
        viewBox="0 0 24 24"
        fill="none"
        stroke="#16A34A"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <motion.path
          d="M5 13l4 4L19 7"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.28, delay: 0.08, ease: EASE_SMOOTH }}
        />
      </svg>
    </motion.div>
  </div>
);

/**
 * Login Confirmation Screen
 */
export const LoginSuccessOverlay: React.FC<{
  userName: string;
  roleLabel: string;
  onContinue?: () => void;
}> = ({ userName, roleLabel, onContinue }) => (
  <div className="min-h-screen bg-[#F6F8FB] flex items-center justify-center p-4 sm:p-6">
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_SMOOTH }}
      className="w-full max-w-sm bg-white border border-[#0F2A44]/[0.08] rounded-xl p-8 text-center shadow-[0_1px_2px_rgba(15,42,68,0.04)]"
    >
      <div className="mb-6 flex justify-center">
        <ApnaSchoolLogo size="sm" variant="circle" showText={false} />
      </div>

      <div className="mb-5 flex justify-center">
        <AnimatedGreenTick size={76} />
      </div>

      <p className="text-sm font-medium text-[#16A34A]">Signed In</p>

      <h2 className="text-xl font-semibold text-[#0F2A44] mt-1">
        {userName}
      </h2>

      <p className="text-xs text-[#64748B] mt-1">
        {roleLabel}
      </p>

      {onContinue && (
        <PressButton
          type="button"
          onClick={onContinue}
          className={`mt-6 w-full ${BUTTON_VARIANTS.primary}`}
        >
          Open Workspace
        </PressButton>
      )}
    </motion.div>
  </div>
);

/**
 * Confirmation Popup Modal
 */
export const SuccessPopup: React.FC<{
  open: boolean;
  title: string;
  message: string;
  onClose: () => void;
}> = ({ open, title, message, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="success-popup-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 overflow-y-auto bg-[#0F2A44]/25 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-xl border border-[#0F2A44]/[0.08] p-5 sm:p-6 text-center shadow-[0_8px_24px_rgba(15,42,68,0.08)]"
          >
            <div className="flex justify-center mb-4">
              <AnimatedGreenTick size={64} />
            </div>
            <h3 id="success-popup-title" className="text-base font-semibold text-[#0F2A44]">
              {title}
            </h3>
            <p className="text-sm text-[#475569] mt-1.5 leading-relaxed">{message}</p>
            <PressButton
              type="button"
              onClick={onClose}
              className={`mt-5 w-full ${BUTTON_VARIANTS.success}`}
            >
              Done
            </PressButton>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

/**
 * First-Login & Account Password Change Modal
 */
export const ChangePasswordModal: React.FC<{
  open: boolean;
  userId: string;
  userName: string;
  isFirstLogin?: boolean;
  onSave: (newPassword: string) => Promise<{ ok: boolean; error?: string } | void> | void;
  onSkip?: () => void;
}> = ({ open, userId, userName, isFirstLogin = false, onSave, onSkip }) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !onSkip || isFirstLogin) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onSkip, isFirstLogin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await onSave(newPassword.trim());
      if (res && !res.ok) {
        setError(res.error || 'Unable to update password.');
        setSaving(false);
        return;
      }
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-pw-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 overflow-y-auto bg-[#0F2A44]/25 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.2, ease: EASE_SMOOTH }}
            className="w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto bg-white rounded-xl border border-[#0F2A44]/[0.08] p-5 sm:p-6 shadow-[0_8px_24px_rgba(15,42,68,0.08)]"
          >
            <div className="flex items-center gap-3 mb-4">
              <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0" strokeWidth={ICON_STROKE_WIDTH} />
              <div className="min-w-0">
                <h3 id="change-pw-title" className="text-base font-semibold text-[#0F2A44]">
                  {isFirstLogin ? 'Set Account Password' : 'Change Password'}
                </h3>
                <p className="text-xs text-[#64748B] truncate">
                  {userName} · <span className="font-mono text-[#0F2A44]">{userId}</span>
                </p>
              </div>
            </div>

            <p className="text-sm text-[#475569] mb-4 leading-relaxed">
              {isFirstLogin
                ? 'Choose a personal password for your verified ApnaSchool account.'
                : 'Enter a new password (minimum 6 characters) for your ApnaSchool account.'}
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="modal-new-password" className={TYPE.label}>
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="modal-new-password"
                    type={showPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setError('');
                    }}
                    placeholder="Minimum 6 characters"
                    className={`${CONTROLS.input} pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPw(!showPw)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-lg flex items-center justify-center text-[#64748B] hover:text-[#0F2A44] hover:bg-[#EFF3F8] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                  >
                    {showPw ? (
                      <EyeOff className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={ICON_STROKE_WIDTH} />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="modal-confirm-password" className={TYPE.label}>
                  Confirm Password
                </label>
                <input
                  id="modal-confirm-password"
                  type={showPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setError('');
                  }}
                  placeholder="Re-enter new password"
                  className={CONTROLS.input}
                />
              </div>

              {error && (
                <p role="alert" className="text-xs font-medium text-[#DC2626]">
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                {onSkip && !isFirstLogin && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onSkip}
                    className={`flex-1 ${BUTTON_VARIANTS.outline}`}
                  >
                    Cancel
                  </button>
                )}
                <PressButton
                  type="submit"
                  disabled={saving}
                  className={`flex-1 ${BUTTON_VARIANTS.primary}`}
                >
                  {saving ? 'Updating' : 'Update Password'}
                </PressButton>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
