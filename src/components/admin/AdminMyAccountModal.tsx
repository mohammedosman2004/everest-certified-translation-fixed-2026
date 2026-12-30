import React, { useState } from 'react';
import { KeyRound, ShieldAlert, UserCheck, X } from 'lucide-react';
import type { Lang, StaffSession } from '../../types';

interface AdminMyAccountModalProps {
  lang: Lang;
  staffSession: StaffSession;
  forcedReset?: boolean;
  onSessionUpdated: (nextSession: StaffSession) => void;
  onClose?: () => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminMyAccountModal: React.FC<AdminMyAccountModalProps> = ({
  lang,
  staffSession,
  forcedReset = false,
  onSessionUpdated,
  onClose,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const acc = staffSession.account;
  const isExternalSuperAdmin = acc.id === 'env-super-admin' || acc.id === 'firebase-super-admin';

  const [fullName, setFullName] = useState(acc.fullName);
  const [username, setUsername] = useState(acc.username);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if ((forcedReset || isExternalSuperAdmin) && newPassword.length < 6) {
      setError(
        isAr
          ? 'يرجى تعيين كلمة مرور جديدة (6 أحرف أو أرقام على الأقل) للمتابعة.'
          : 'Please choose a new password (at least 6 characters) to continue.'
      );
      return;
    }
    if (newPassword.length > 0 && newPassword.length < 6) {
      setError(isAr ? 'كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف/أرقام.' : 'Password must be at least 6 characters.');
      return;
    }
    if (newPassword.length > 0 && newPassword !== confirmPassword) {
      setError(isAr ? 'كلمتا المرور الجديدتان غير متطابقتين.' : 'New passwords do not match.');
      return;
    }
    if (!forcedReset && !isExternalSuperAdmin && newPassword.length > 0 && !currentPassword) {
      setError(isAr ? 'يرجى إدخال كلمة المرور الحالية لتأكيد التغيير.' : 'Enter your current password to confirm.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/staff-auth/my-account', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffSession.token}`,
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim(),
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Could not update account');
      }
      onSessionUpdated({ token: json.token, account: json.account });
      onToast(
        forcedReset
          ? isAr ? 'تم تعيين كلمة المرور الجديدة وفتح حسابك بنجاح' : 'Password updated — workspace unlocked'
          : isAr ? 'تم تحديث بيانات حسابك بنجاح' : 'Account settings updated',
        'success'
      );
      if (onClose && !forcedReset) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => {
        if (!forcedReset && onClose) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="animate-dropdown-pop bg-white border border-slate-200 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 bg-[#071E35] text-white flex items-center justify-between gap-3 border-b border-[#B68A35]/40">
          <div className="flex items-center gap-2.5">
            {forcedReset ? (
              <ShieldAlert className="w-5 h-5 text-[#E8C983]" />
            ) : (
              <UserCheck className="w-5 h-5 text-[#E8C983]" />
            )}
            <div>
              <h3 className="text-sm font-extrabold">
                {forcedReset
                  ? isAr ? 'تحديث كلمة المرور الإلزامي' : 'Mandatory Password Update'
                  : isAr ? 'إعدادات حسابي' : 'My Account Settings'}
              </h3>
              <div className="text-[11px] text-slate-300">
                {acc.title} · {acc.branchName}
              </div>
            </div>
          </div>
          {!forcedReset && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4">
          {forcedReset && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 leading-relaxed font-semibold">
              {isAr
                ? 'طلب المدير العام تحديث كلمة المرور الخاصة بك قبل الدخول. اختر كلمة مرور خاصة بك الآن لفتح لوحة العمل.'
                : 'Super Admin requires you to set a private password before accessing your workspace.'}
            </div>
          )}

          {!forcedReset && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isAr ? 'الاسم الكامل' : 'Full Name'}
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isAr ? 'اسم المستخدم للدخول' : 'Login Username'}
                </label>
                <input
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <div className="text-xs font-extrabold text-[#0B2D4D] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#B68A35]" />
              {forcedReset
                ? isAr ? 'تعيين كلمة المرور الجديدة' : 'Set New Password'
                : isExternalSuperAdmin
                ? isAr ? 'تعيين / تحديث كلمة مرور الدخول المباشر' : 'Set Direct Login Password'
                : isAr ? 'تغيير كلمة المرور (اختياري)' : 'Change Password (Optional)'}
            </div>

            {!forcedReset && !isExternalSuperAdmin && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {isAr ? 'كلمة المرور الحالية' : 'Current Password'}
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {isAr ? 'كلمة المرور الجديدة' : 'New Password'}
                </label>
                <input
                  type="password"
                  required={forcedReset || isExternalSuperAdmin}
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
                </label>
                <input
                  type="password"
                  required={forcedReset || newPassword.length > 0}
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {error && <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</div>}

          <div className="flex items-center justify-end gap-2 pt-2">
            {!forcedReset && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            )}
            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-extrabold disabled:opacity-60"
            >
              {busy
                ? isAr ? 'جاري الحفظ...' : 'Saving...'
                : forcedReset
                ? isAr ? 'اعتماد كلمة المرور وفتح النظام' : 'Set Password & Continue'
                : isAr ? 'حفظ التغييرات' : 'Save Account'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
