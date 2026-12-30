import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  KeyRound,
  Plus,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type {
  AuditLogItem,
  BranchItem,
  Lang,
  StaffAccountPublic,
  StaffPermissionKey,
  StaffPermissions,
} from '../../types';

export const PERMISSION_DEFINITIONS: Array<{
  key: StaffPermissionKey;
  ar: string;
  en: string;
  group: 'ops' | 'finance' | 'admin' | 'sensitive';
}> = [
  { key: 'dashboard', ar: 'لوحة القيادة والإحصائيات', en: 'Executive Dashboard', group: 'ops' },
  { key: 'pos', ar: 'نقطة الاستلام المباشر POS', en: 'In-Office POS Intake', group: 'ops' },
  { key: 'workflow', ar: 'إدارة لوحة الطلبات والمراحل', en: 'Workflow Board & Orders', group: 'ops' },
  { key: 'quotes', ar: 'عروض الأسعار وتحويلها', en: 'Quotes Queue', group: 'ops' },
  { key: 'clients', ar: 'العملاء وأرشيفهم CRM', en: 'Clients & Archive CRM', group: 'ops' },
  { key: 'documents', ar: 'مركز المستندات والـ PDF', en: 'PDF & Documents Vault', group: 'ops' },
  { key: 'services', ar: 'إدارة الخدمات والكتالوج', en: 'Services Catalog Manager', group: 'admin' },
  { key: 'translators', ar: 'المترجمون والرواتب', en: 'Translators & Payroll', group: 'ops' },
  { key: 'ai', ar: 'المساعد التشغيلي الذكي AI', en: 'Staff AI Copilot', group: 'ops' },
  { key: 'payments', ar: 'إنشاء روابط الدفع الإلكتروني', en: 'Payment Links Hub', group: 'finance' },
  { key: 'promos', ar: 'إدارة أكواد الخصم', en: 'Promo Codes', group: 'finance' },
  { key: 'finance', ar: 'الخزينة والمصروفات والمالية', en: 'Treasury & Ledger', group: 'finance' },
  { key: 'reports', ar: 'التقارير والشهادة والنسخ الاحتياطي', en: 'Reports & Backups', group: 'finance' },
  { key: 'inventory', ar: 'المخزون والأختام', en: 'Branches & Inventory', group: 'admin' },
  { key: 'attendance', ar: 'سجل حضور وانصراف الفريق', en: 'Attendance Logs', group: 'admin' },
  { key: 'pricing', ar: 'تعديل الأسعار الديناميكية', en: 'Dynamic Pricing Config', group: 'admin' },
  { key: 'cms', ar: 'تعديل محتوى الموقع CMS', en: 'Website CMS', group: 'admin' },
  { key: 'notifications', ar: 'إرسال الإشعارات', en: 'Broadcast Notifications', group: 'admin' },
  { key: 'approvals', ar: 'متابعة طلبات الاعتماد', en: 'Approvals Queue', group: 'sensitive' },
  { key: 'canApprove', ar: 'اعتماد وتنفيذ طلبات الموظفين', en: 'Approve Maker-Checker', group: 'sensitive' },
  { key: 'canDelete', ar: 'الحذف المباشر للطلبات والسجلات', en: 'Direct Delete Permission', group: 'sensitive' },
];

export function emptyPermissions(): StaffPermissions {
  const out = {} as StaffPermissions;
  for (const def of PERMISSION_DEFINITIONS) out[def.key] = false;
  return out;
}

export function presetPermissions(preset: 'pos' | 'coordinator' | 'accountant' | 'manager'): StaffPermissions {
  const p = emptyPermissions();
  p.dashboard = true;
  p.notifications = true;
  if (preset === 'pos') {
    p.pos = true;
    p.workflow = true;
    p.clients = true;
    p.documents = true;
    p.payments = true;
    p.attendance = true;
    p.approvals = true;
  } else if (preset === 'coordinator') {
    p.workflow = true;
    p.quotes = true;
    p.clients = true;
    p.documents = true;
    p.translators = true;
    p.ai = true;
    p.approvals = true;
  } else if (preset === 'accountant') {
    p.finance = true;
    p.payments = true;
    p.promos = true;
    p.reports = true;
    p.translators = true;
  } else if (preset === 'manager') {
    for (const def of PERMISSION_DEFINITIONS) p[def.key] = true;
    p.canDelete = false;
  }
  return p;
}

interface AdminStaffPermissionsPanelProps {
  lang: Lang;
  token: string | null;
  branches: BranchItem[];
  auditLogs: AuditLogItem[];
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminStaffPermissionsPanel: React.FC<AdminStaffPermissionsPanelProps> = ({
  lang,
  token,
  branches,
  auditLogs,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [accounts, setAccounts] = useState<StaffAccountPublic[]>([]);
  const [loading, setLoading] = useState(false);

  // Add employee form
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [title, setTitle] = useState('');
  const [branchName, setBranchName] = useState(branches[0]?.nameAr || 'الفرع الرئيسي — المهندسين');
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(true);
  const [perms, setPerms] = useState<StaffPermissions>(() => presetPermissions('pos'));
  const [creating, setCreating] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<StaffAccountPublic | null>(null);
  const [editPerms, setEditPerms] = useState<StaffPermissions>(() => emptyPermissions());
  const [editTitle, setEditTitle] = useState('');
  const [editBranch, setEditBranch] = useState('');
  const [editNewPassword, setEditNewPassword] = useState('');
  const [editMustChangePassword, setEditMustChangePassword] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const loadAccounts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch('/api/staff-auth/accounts', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAccounts(data.accounts || []);
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) {
      onToast(isAr ? 'يرجى تسجيل الدخول بحساب المدير العام لإضافة الموظفين' : 'Sign in as Super Admin to manage staff', 'error');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/staff-auth/accounts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          username: username.trim(),
          password,
          title: title.trim() || (isAr ? 'موظف تشغيل' : 'Operations Staff'),
          branchName,
          isSuperAdmin,
          mustChangePassword,
          permissions: perms,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed to add employee');
      setAccounts((prev) => [...prev, data.account]);
      setFullName('');
      setUsername('');
      setPassword('');
      setTitle('');
      setIsSuperAdmin(false);
      setMustChangePassword(true);
      setPerms(presetPermissions('pos'));
      onToast(
        isAr ? `تم إنشاء حساب الموظف "${data.account.fullName}" وصلاحياته بنجاح` : `Staff account "${data.account.fullName}" created`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (acc: StaffAccountPublic) => {
    if (!token || acc.id === 'admin-root') return;
    const res = await fetch(`/api/staff-auth/accounts/${encodeURIComponent(acc.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active: !acc.active }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data.account : a)));
      onToast(
        data.account.active
          ? isAr ? 'تم تفعيل حساب الموظف' : 'Account activated'
          : isAr ? 'تم إيقاف حساب الموظف مؤقتاً' : 'Account suspended',
        'info'
      );
    }
  };

  const handleForceResetToggle = async (acc: StaffAccountPublic) => {
    if (!token || acc.id === 'admin-root') return;
    const nextVal = !acc.mustChangePassword;
    const res = await fetch(`/api/staff-auth/accounts/${encodeURIComponent(acc.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mustChangePassword: nextVal }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAccounts((prev) => prev.map((a) => (a.id === acc.id ? data.account : a)));
      onToast(
        nextVal
          ? isAr ? `سيتم إلزام "${acc.fullName}" بتغيير كلمة المرور عند الدخول القادم` : `"${acc.fullName}" will be required to change password next login`
          : isAr ? `تم إلغاء إلزام تغيير كلمة المرور لحساب "${acc.fullName}"` : `Password reset requirement cleared for "${acc.fullName}"`,
        'info'
      );
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !editing) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/staff-auth/accounts/${encodeURIComponent(editing.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: editTitle.trim(),
          branchName: editBranch,
          permissions: editPerms,
          mustChangePassword: editMustChangePassword,
          ...(editNewPassword.trim() ? { newPassword: editNewPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Update failed');
      setAccounts((prev) => prev.map((a) => (a.id === editing.id ? data.account : a)));
      setEditing(null);
      setEditNewPassword('');
      onToast(isAr ? 'تم تحديث صلاحيات الموظف بنجاح' : 'Staff permissions updated', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (acc: StaffAccountPublic) => {
    if (!token || acc.id === 'admin-root') return;
    const res = await fetch(`/api/staff-auth/accounts/${encodeURIComponent(acc.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setAccounts((prev) => prev.filter((a) => a.id !== acc.id));
      onToast(isAr ? 'تم حذف حساب الموظف' : 'Staff account removed', 'info');
    } else {
      onToast(data.error || 'Delete failed', 'error');
    }
  };

  if (!token) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <Shield className="w-8 h-8 text-[#0B2D4D] mx-auto" />
        <h3 className="text-sm font-bold text-[#0B2D4D]">
          {isAr ? 'إدارة الموظفين والصلاحيات التفصيلية' : 'Staff Accounts & Granular Permissions'}
        </h3>
        <p className="text-xs text-slate-500">
          {isAr
            ? 'سجّل الخروج ثم ادخل بحساب المدير العام (اسم المستخدم وكلمة المرور) لإضافة الموظفين وتخصيص صلاحياتهم.'
            : 'Sign in with Super Admin username & password to manage staff accounts and granular permissions.'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Add New Employee + Granular Permissions */}
      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-extrabold text-[#0B2D4D]">
              {isAr ? 'إضافة موظف جديد وتخصيص صلاحياته' : 'Add Employee & Configure Permissions'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'أنشئ حساب دخول مستقل لكل موظف وحدد الأقسام والإجراءات المسموح له بها بدقة.'
                : 'Create individual credentials for each employee with role presets or fine-grained checkboxes.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'pos', ar: 'استقبال POS', en: 'POS Desk' },
                { id: 'coordinator', ar: 'منسق طلبات', en: 'Coordinator' },
                { id: 'accountant', ar: 'محاسب خزينة', en: 'Accountant' },
                { id: 'manager', ar: 'مدير فرع', en: 'Branch Mgr' },
              ] as const
            ).map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => {
                  setIsSuperAdmin(false);
                  setPerms(presetPermissions(pr.id));
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:border-[#0B2D4D] text-[11px] font-bold text-[#0B2D4D]"
              >
                {isAr ? pr.ar : pr.en}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'اسم الموظف الكامل *' : 'Full Name *'}</label>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={isAr ? 'مثال: أحمد محمود' : 'Ahmed Mahmoud'} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'اسم المستخدم للدخول *' : 'Login Username *'}</label>
            <input required value={username} onChange={(e) => setUsername(e.target.value)} placeholder={isAr ? 'مثال: أحمد محمود أو ahmed' : 'ahmed'} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'كلمة المرور (6+ أحرف) *' : 'Password (6+ chars) *'}</label>
            <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'المسمى الوظيفي' : 'Job Title'}</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isAr ? 'مسؤول استقبال وترجمة' : 'Desk Officer'} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'الفرع' : 'Branch'}</label>
            <select value={branchName} onChange={(e) => setBranchName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              {branches.map((b) => (
                <option key={b.id} value={isAr ? b.nameAr : b.nameEn}>
                  {isAr ? b.nameAr : b.nameEn}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Security & Role Toggles */}
        <div className="flex flex-wrap items-center gap-6">
          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B2D4D] cursor-pointer">
            <input
              type="checkbox"
              checked={isSuperAdmin}
              onChange={(e) => setIsSuperAdmin(e.target.checked)}
              className="w-4 h-4 accent-[#B68A35]"
            />
            {isAr ? 'منح صلاحية مدير عام كاملة (كافة الأقسام وإدارة الموظفين)' : 'Grant Full Super Admin Access'}
          </label>
          <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-800 cursor-pointer">
            <input
              type="checkbox"
              checked={mustChangePassword}
              onChange={(e) => setMustChangePassword(e.target.checked)}
              className="w-4 h-4 accent-[#0B2D4D]"
            />
            {isAr ? 'إلزام الموظف بتغيير كلمة المرور عند أول دخول' : 'Require password change on next login'}
          </label>
        </div>

        {/* Granular Permission Matrix */}
        {!isSuperAdmin && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 p-4 rounded-xl bg-slate-50 border border-slate-200">
            {PERMISSION_DEFINITIONS.map((def) => (
              <label
                key={def.key}
                className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition ${
                  perms[def.key]
                    ? 'bg-white border-[#0B2D4D] text-[#0B2D4D] font-bold'
                    : 'bg-white/60 border-slate-200 text-slate-600'
                }`}
              >
                <input
                  type="checkbox"
                  checked={perms[def.key]}
                  onChange={(e) => setPerms((prev) => ({ ...prev, [def.key]: e.target.checked }))}
                  className="accent-[#0B2D4D]"
                />
                <span className="truncate">{isAr ? def.ar : def.en}</span>
              </label>
            ))}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            {creating ? (isAr ? 'جاري الإنشاء...' : 'Creating...') : isAr ? 'حفظ وإضافة الموظف' : 'Create Staff Account'}
          </button>
        </div>
      </form>

      {/* Registered Employees Directory */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0B2D4D]">
            {isAr ? `قائمة الموظفين وحسابات الإدارة (${accounts.length})` : `Staff & Admin Accounts (${accounts.length})`}
          </h3>
          {loading && <span className="text-xs text-slate-400">{isAr ? 'جاري التحديث...' : 'Loading...'}</span>}
        </div>
        <div className="divide-y divide-slate-100">
          {accounts.map((acc) => {
            const enabledCount = PERMISSION_DEFINITIONS.filter((d) => acc.permissions[d.key]).length;
            return (
              <div key={acc.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-[#0B2D4D]">{acc.fullName}</span>
                    <span className="text-xs text-slate-400">·</span>
                    <span className="text-xs font-mono-num text-slate-600">{acc.username}</span>
                    {acc.isSuperAdmin && (
                      <span className="text-[11px] font-bold text-[#B68A35]">
                        · {isAr ? 'مدير عام' : 'Super Admin'}
                      </span>
                    )}
                    {!acc.active && (
                      <span className="text-[11px] font-bold text-red-600">
                        · {isAr ? 'موقوف' : 'Suspended'}
                      </span>
                    )}
                    {acc.mustChangePassword && (
                      <span className="text-[11px] font-bold text-amber-700">
                        · {isAr ? 'ملزم بتغيير الرمز' : 'Password Reset Required'}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    {acc.title} · {acc.branchName} ·{' '}
                    <span className="font-mono-num font-semibold text-slate-700">
                      {acc.isSuperAdmin
                        ? isAr ? 'كافة الصلاحيات' : 'All Permissions'
                        : `${enabledCount}/${PERMISSION_DEFINITIONS.length} ${isAr ? 'صلاحية' : 'permissions'}`}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(acc);
                      setEditPerms({ ...emptyPermissions(), ...acc.permissions });
                      setEditTitle(acc.title);
                      setEditBranch(acc.branchName);
                      setEditNewPassword('');
                      setEditMustChangePassword(Boolean(acc.mustChangePassword));
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    {isAr ? 'تعديل الصلاحيات / كلمة المرور' : 'Permissions / Password'}
                  </button>
                  {acc.id !== 'admin-root' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleForceResetToggle(acc)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                          acc.mustChangePassword
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        {acc.mustChangePassword
                          ? isAr ? 'إلغاء الإلزام' : 'Clear Reset'
                          : isAr ? 'إلزام بتغيير الرمز' : 'Force Reset'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(acc)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        {acc.active ? <UserX className="w-3.5 h-3.5 text-amber-700" /> : <UserCheck className="w-3.5 h-3.5 text-emerald-700" />}
                        {acc.active ? (isAr ? 'إيقاف' : 'Suspend') : isAr ? 'تفعيل' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(acc)}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        title={isAr ? 'حذف' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Audit Log */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 max-h-80 overflow-y-auto">
        <h3 className="text-sm font-bold text-[#0B2D4D]">{isAr ? 'سجل التدقيق المحمي (Audit Trail)' : 'Immutable Audit Log'}</h3>
        {auditLogs.slice(0, 25).map((log) => (
          <div key={log.id} className="py-2 border-b border-slate-100 text-xs flex items-center justify-between gap-3">
            <div>
              <span className="font-bold text-slate-800">{log.action} · {log.entity}</span>
              <span className="text-slate-500"> — {log.actorName}: {log.details}</span>
            </div>
            <span className="font-mono-num text-[11px] text-slate-400 shrink-0">{log.createdAt?.slice(0, 16).replace('T', ' ')}</span>
          </div>
        ))}
        {auditLogs.length === 0 && (
          <p className="text-xs text-slate-400 py-4 text-center">{isAr ? 'لا توجد حركات مسجلة بعد' : 'No audit entries yet'}</p>
        )}
      </div>

      {/* Edit Staff Permissions & Reset Password Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form onSubmit={handleSaveEdit} className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full overflow-hidden shadow-2xl my-6">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-[#0B2D4D] text-sm">
                  {isAr ? `تعديل حساب وصلاحيات: ${editing.fullName}` : `Edit Permissions: ${editing.fullName}`}
                </h3>
                <div className="text-xs font-mono-num text-slate-500">{editing.username}</div>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'المسمى الوظيفي' : 'Title'}</label>
                  <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'الفرع' : 'Branch'}</label>
                  <select value={editBranch} onChange={(e) => setEditBranch(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                    {branches.map((b) => (
                      <option key={b.id} value={isAr ? b.nameAr : b.nameEn}>{isAr ? b.nameAr : b.nameEn}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                    <KeyRound className="w-3.5 h-3.5" />
                    {isAr ? 'تغيير كلمة المرور (اختياري)' : 'New Password (Optional)'}
                  </label>
                  <input type="password" minLength={6} value={editNewPassword} onChange={(e) => setEditNewPassword(e.target.value)} placeholder="••••••••" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
                </div>
              </div>

              {editing.id !== 'admin-root' && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editMustChangePassword}
                    onChange={(e) => setEditMustChangePassword(e.target.checked)}
                    className="w-4 h-4 accent-[#0B2D4D]"
                  />
                  {isAr ? 'إلزام الموظف بتغيير كلمة المرور عند الدخول القادم' : 'Require password change on next login'}
                </label>
              )}

              {!editing.isSuperAdmin && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-4 rounded-xl bg-slate-50 border border-slate-200 max-h-64 overflow-y-auto">
                  {PERMISSION_DEFINITIONS.map((def) => (
                    <label
                      key={def.key}
                      className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                        editPerms[def.key] ? 'bg-white border-[#0B2D4D] text-[#0B2D4D] font-bold' : 'bg-white/60 border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(editPerms[def.key])}
                        onChange={(e) => setEditPerms((prev) => ({ ...prev, [def.key]: e.target.checked }))}
                        className="accent-[#0B2D4D]"
                      />
                      <span className="truncate">{isAr ? def.ar : def.en}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600">
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button type="submit" disabled={savingEdit} className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60">
                  <Check className="w-4 h-4" />
                  {savingEdit ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ التغييرات' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
