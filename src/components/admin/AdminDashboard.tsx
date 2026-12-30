import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Bell,
  Boxes,
  Briefcase,
  Calculator,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Command,
  CreditCard,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FolderArchive,
  FolderUp,
  Globe,
  Kanban,
  KeyRound,
  LayoutDashboard,
  LocateFixed,
  LogIn,
  LogOut,
  Menu,
  PanelLeft,
  PanelTop,
  PlusCircle,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Tag,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  ApprovalRequestItem,
  AttendanceGeofenceConfig,
  AttendanceRecord,
  BranchItem,
  ClientItem,
  CompanyInfo,
  FaqItem,
  InventoryItem,
  Lang,
  NotificationItem,
  OrderItem,
  PaymentLinkItem,
  PricingConfig,
  ProjectItem,
  PromoCodeItem,
  QuoteItem,
  RoleGrantItem,
  ServiceItem,
  StaffPermissionKey,
  StaffReportItem,
  StaffSession,
  StatItem,
  TestimonialItem,
  TransactionItem,
  TranslatorItem,
  UserRole,
} from '../../types';
import {
  ASSETS,
  DEFAULT_COMPANY,
  DEFAULT_PRICING,
  DEFAULT_PROMOS,
  DEFAULT_SERVICES,
  DEFAULT_TRANSLATORS,
  SEED_CLIENTS,
  SEED_INVENTORY,
  SEED_ORDERS,
  SEED_PAYMENT_LINKS,
  SEED_QUOTES,
  SEED_TRANSACTIONS,
} from '../../data/seedData';
import {
  createOrderWithTracking,
  createPaymentLink,
  deleteOrderWithTracking,
  loadAdminOperationalData,
  recordAuditLog,
  removeEntity,
  saveEntity,
  savePublicConfig,
  seedInitialEnterpriseDatabase,
  updateOrderWithTracking,
  type AdminDataBundle,
} from '../../services/firestoreService';
import { ensureClientCode, generateNextCode } from '../../utils/codes';
import { AdminAiCopilot } from './AdminAiCopilot';
import { AdminAttendanceAndReports } from './AdminAttendanceAndReports';
import { AdminCommandPalette } from './AdminCommandPalette';
import { AdminMyAccountModal } from './AdminMyAccountModal';
import { AdminOperationsPanels } from './AdminOperationsPanels';
import { AdminEnterpriseModules, type EnterpriseSection } from './AdminEnterpriseModules';
import { AdminServicesAndVault } from './AdminServicesAndVault';
import { AdminStaffPermissionsPanel } from './AdminStaffPermissionsPanel';
import { AdminMobileAppAPK } from './AdminMobileAppAPK';
import { AdminClientBulkImport } from './AdminClientBulkImport';

type AdminTab = 'dashboard' | 'pos' | 'workflow' | 'quotes' | 'ai' | 'services' | 'documents' | 'client_import' | 'mobile_app' | EnterpriseSection;

interface AdminDashboardProps {
  lang: Lang;
  user: User | null;
  role: UserRole;
  staffSession: StaffSession | null;
  company: CompanyInfo;
  pricing: PricingConfig;
  services: ServiceItem[];
  branches: BranchItem[];
  stats: StatItem[];
  projects: ProjectItem[];
  faqs: FaqItem[];
  translators: TranslatorItem[];
  testimonials: TestimonialItem[];
  promos: PromoCodeItem[];
  onSignInGoogle: () => Promise<User | null>;
  onStaffSessionChange: (session: StaffSession | null) => void;
  onOpenCheckout: (linkId: string) => void;
  onRefreshPublicCatalog: () => Promise<void>;
  onUpdateLocalCatalog: (
    patch: Partial<{
      pricing: PricingConfig;
      company: CompanyInfo;
      promos: PromoCodeItem[];
      translators: TranslatorItem[];
      services: ServiceItem[];
      stats: StatItem[];
      projects: ProjectItem[];
      faqs: FaqItem[];
      branches: BranchItem[];
    }>
  ) => void;
  onExitAdmin: () => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  user,
  role,
  staffSession,
  company,
  pricing,
  services,
  branches,
  stats,
  projects,
  faqs,
  translators,
  testimonials,
  promos,
  onSignInGoogle,
  onStaffSessionChange,
  onOpenCheckout,
  onRefreshPublicCatalog,
  onUpdateLocalCatalog,
  onExitAdmin,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [navLayout, setNavLayout] = useState<'taskbar' | 'sidebar'>(() => {
    try {
      return localStorage.getItem('everest_admin_nav_layout') === 'sidebar' ? 'sidebar' : 'taskbar';
    } catch {
      return 'taskbar';
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('everest_admin_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [sideFilterQuery, setSideFilterQuery] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [myAccountOpen, setMyAccountOpen] = useState(false);
  const [quickJumpQuery, setQuickJumpQuery] = useState('');
  const [jumpOrderId, setJumpOrderId] = useState<string | null>(null);
  const [jumpClientQuery, setJumpClientQuery] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const taskbarRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);

  // Username/Password Login + First-Run Claim State
  const [authStatusLoading, setAuthStatusLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [envConfigured, setEnvConfigured] = useState(false);
  const [usernameInput, setUsernameInput] = useState('admin');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [fileViewToken, setFileViewToken] = useState<string | null>(null);

  const [staffReports, setStaffReports] = useState<StaffReportItem[]>([]);
  const [attendanceConfig, setAttendanceConfig] = useState<AttendanceGeofenceConfig>(() => ({
    shiftStartTime: '09:30',
    defaultRadiusMeters: 200,
    requireGps: true,
    branches: branches.map((b) => ({
      branchId: b.id,
      branchNameAr: b.nameAr,
      branchNameEn: b.nameEn,
      lat: b.lat ?? 30.0561,
      lng: b.lng ?? 31.2001,
      radiusMeters: b.radiusMeters ?? 200,
    })),
  }));

  const [data, setData] = useState<AdminDataBundle>({
    orders: [],
    quotes: [],
    clients: [],
    paymentLinks: [],
    transactions: [],
    inventory: [],
    attendance: [],
    approvals: [],
    auditLogs: [],
    notifications: [],
    admins: [],
    staff: [],
  });

  // Close taskbar dropdown on outside click or Escape key + Ctrl+K / Cmd+K Command Palette shortcut
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (taskbarRef.current && !taskbarRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
        setOpenDropdown(null);
        return;
      }
      if (e.key === 'Escape') {
        setOpenDropdown(null);
        setSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggleNavLayout = () => {
    setNavLayout((prev) => {
      const next = prev === 'taskbar' ? 'sidebar' : 'taskbar';
      try {
        localStorage.setItem('everest_admin_nav_layout', next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
    setOpenDropdown(null);
  };

  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('everest_admin_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Check first-run status when unauthenticated
  useEffect(() => {
    if (staffSession) {
      setAuthStatusLoading(false);
      return;
    }
    fetch('/api/staff-auth/status')
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) {
          setNeedsSetup(Boolean(d.needsSetup));
          setEnvConfigured(Boolean(d.envConfigured));
          if (d.defaultUsername) setUsernameInput(d.defaultUsername);
        }
      })
      .catch(() => {})
      .finally(() => setAuthStatusLoading(false));
  }, [staffSession]);

  const isFirebaseStaffOrAdmin = Boolean(user && (role === 'admin' || role === 'staff'));
  const isAuthorized = Boolean(staffSession) || isFirebaseStaffOrAdmin;
  const isSuperAdmin = Boolean(staffSession?.account.isSuperAdmin) || (role === 'admin' && !staffSession);
  const effectiveRole: UserRole = isSuperAdmin ? 'admin' : isAuthorized ? 'staff' : 'guest';
  const actorId = staffSession?.account.id || user?.uid || 'admin';
  const actorName = staffSession?.account.fullName || user?.displayName || user?.email || 'Admin';

  const hasPerm = useCallback(
    (perm: StaffPermissionKey): boolean => {
      if (isSuperAdmin) return true;
      if (staffSession) {
        const p = staffSession.account.permissions;
        if (typeof p[perm] === 'boolean') return p[perm];
        if (perm === 'services') return Boolean(p.pricing || p.cms);
        if (perm === 'documents') return Boolean(p.clients || p.workflow);
        return false;
      }
      if (role === 'staff') {
        return perm !== 'canDelete' && perm !== 'canApprove' && perm !== 'pricing' && perm !== 'cms' && perm !== 'services';
      }
      return false;
    },
    [isSuperAdmin, staffSession, role]
  );

  // Server Ops helper (Bearer-authenticated)
  const serverSaveEntity = useCallback(
    async (col: string, item: Record<string, unknown> | unknown[]) => {
      if (!staffSession) return;
      const res = await fetch(`/api/ops/entity/${encodeURIComponent(col)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffSession.token}`,
        },
        body: JSON.stringify({ item }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Operation failed');
      }
    },
    [staffSession]
  );

  const serverDeleteEntity = useCallback(
    async (col: string, id: string) => {
      if (!staffSession) return;
      const res = await fetch(`/api/ops/entity/${encodeURIComponent(col)}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${staffSession.token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Delete failed');
      }
    },
    [staffSession]
  );

  const refreshData = useCallback(async () => {
    if (!isAuthorized) return;
    setLoading(true);
    try {
      if (staffSession) {
        const res = await fetch('/api/ops/bundle', {
          headers: { Authorization: `Bearer ${staffSession.token}` },
        });
        const json = await res.json();
        if (res.ok && json.ok && json.bundle) {
          const b = json.bundle;
          if (typeof json.fileViewToken === 'string') {
            setFileViewToken(json.fileViewToken);
          }
          setData({
            orders: b.orders || [],
            quotes: b.quotes || [],
            clients: b.clients || [],
            paymentLinks: b.paymentLinks || [],
            transactions: b.transactions || [],
            inventory: b.inventory || [],
            attendance: b.attendance || [],
            approvals: b.approvals || [],
            auditLogs: b.auditLogs || [],
            notifications: b.notifications || [],
            admins: [],
            staff: [],
          });
          if (Array.isArray(b.staffReports)) {
            setStaffReports(b.staffReports);
          }
          if (b.attendanceConfig && Array.isArray(b.attendanceConfig.branches)) {
            setAttendanceConfig(b.attendanceConfig);
          }
          if (
            b.pricing ||
            b.company ||
            (b.promoCodes && b.promoCodes.length) ||
            (b.translators && b.translators.length) ||
            (b.services && b.services.length) ||
            (b.stats && b.stats.length) ||
            (b.projects && b.projects.length) ||
            (b.faqs && b.faqs.length) ||
            (b.branches && b.branches.length)
          ) {
            onUpdateLocalCatalog({
              ...(b.pricing ? { pricing: b.pricing } : {}),
              ...(b.company ? { company: b.company } : {}),
              ...(b.promoCodes?.length ? { promos: b.promoCodes } : {}),
              ...(b.translators?.length ? { translators: b.translators } : {}),
              ...(b.services?.length ? { services: b.services } : {}),
              ...(b.stats?.length ? { stats: b.stats } : {}),
              ...(b.projects?.length ? { projects: b.projects } : {}),
              ...(b.faqs?.length ? { faqs: b.faqs } : {}),
              ...(b.branches?.length ? { branches: b.branches } : {}),
            });
          }
          return;
        }
      }
      if (user && (role === 'admin' || role === 'staff')) {
        const bundle = await loadAdminOperationalData(role, user.uid);
        setData(bundle);
      }
    } catch {
      onToast(isAr ? 'تعذر تحديث بيانات لوحة الإدارة' : 'Could not load operational data', 'error');
    } finally {
      setLoading(false);
    }
  }, [isAuthorized, staffSession, user, role, isAr, onToast, onUpdateLocalCatalog]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const audit = useCallback(
    async (action: string, entity: string, details: string) => {
      const log = {
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        actorUid: actorId,
        actorName,
        action,
        entity,
        details,
        createdAt: new Date().toISOString(),
      };
      if (staffSession) {
        await serverSaveEntity('auditLogs', log as unknown as Record<string, unknown>).catch(() => {});
      }
      if (isFirebaseStaffOrAdmin) {
        await recordAuditLog(log);
      }
      setData((prev) => ({ ...prev, auditLogs: [log, ...prev.auditLogs] }));
    },
    [actorId, actorName, staffSession, serverSaveEntity, isFirebaseStaffOrAdmin]
  );

  const handleUpdateOrder = useCallback(
    async (order: OrderItem, paymentDelta?: number, method?: string) => {
      if (staffSession) await serverSaveEntity('orders', order as unknown as Record<string, unknown>);
      if (isFirebaseStaffOrAdmin) await updateOrderWithTracking(order);
      setData((prev) => ({ ...prev, orders: prev.orders.map((o) => (o.id === order.id ? order : o)) }));
      if (paymentDelta && paymentDelta > 0) {
        const tx: TransactionItem = {
          id: `tx-${Date.now()}`,
          type: 'income',
          category: 'تحصيل دفعة طلب',
          amount: paymentDelta,
          currency: order.currency,
          method: method || 'InstaPay',
          orderCode: order.trackingCode,
          description: `تحصيل طلب ${order.trackingCode} — ${order.clientName}`,
          date: new Date().toISOString().slice(0, 10),
          createdBy: actorId,
        };
        if (staffSession) await serverSaveEntity('transactions', tx as unknown as Record<string, unknown>);
        if (isFirebaseStaffOrAdmin) await saveEntity('transactions', tx.id, tx as unknown as Record<string, unknown>);
        setData((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
      }
      await audit('UPDATE', 'order', `${order.trackingCode} -> ${order.stage}`);
      onToast(isAr ? 'تم تحديث الطلب بنجاح' : 'Order updated', 'success');
    },
    [staffSession, serverSaveEntity, isFirebaseStaffOrAdmin, actorId, audit, onToast, isAr]
  );

  const handleIssueOrderPaymentLink = useCallback(
    async (order: OrderItem) => {
      const due = Math.max(1, order.totalAmount - order.paidAmount);
      const link: PaymentLinkItem = {
        id: `PAY-${Math.floor(100000 + Math.random() * 899999)}`,
        orderId: order.id,
        orderCode: order.trackingCode,
        title: `${order.title} (${order.clientName})`,
        amount: due,
        currency: order.currency,
        status: 'pending',
        createdAt: new Date().toISOString().slice(0, 10),
      };
      if (staffSession) await serverSaveEntity('paymentLinks', link as unknown as Record<string, unknown>);
      if (isFirebaseStaffOrAdmin) await createPaymentLink(link);
      setData((prev) => ({ ...prev, paymentLinks: [link, ...prev.paymentLinks] }));
      const checkoutUrl = `${window.location.origin}/?pay=${encodeURIComponent(link.id)}`;
      navigator.clipboard?.writeText(checkoutUrl).catch(() => {});
      await audit('CREATE', 'payment_link', `${link.id} for ${order.trackingCode} (${due} ${order.currency})`);
      onToast(
        isAr
          ? `تم إصدار ونسخ رابط الدفع (${link.id}) بمبلغ ${due} ${order.currency}`
          : `Payment link ${link.id} issued & copied (${due} ${order.currency})`,
        'success'
      );
    },
    [staffSession, serverSaveEntity, isFirebaseStaffOrAdmin, audit, onToast, isAr]
  );

  const handleQuickJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickJumpQuery.trim().toLowerCase();
    if (!q) {
      setCmdOpen(true);
      return;
    }
    const orderMatch = data.orders.find(
      (o) =>
        o.trackingCode.toLowerCase() === q ||
        o.trackingCode.toLowerCase().includes(q) ||
        o.title.toLowerCase().includes(q)
    );
    if (orderMatch && hasPerm('workflow')) {
      setTab('workflow');
      setJumpOrderId(orderMatch.id);
      setQuickJumpQuery('');
      return;
    }
    const clientMatch = data.clients.find(
      (c) =>
        c.clientCode.toLowerCase() === q ||
        c.clientCode.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
    if (clientMatch && hasPerm('clients')) {
      setTab('clients');
      setJumpClientQuery(clientMatch.clientCode);
      setQuickJumpQuery('');
      return;
    }
    setCmdOpen(true);
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (passwordInput.length < 6) {
      setAuthError(isAr ? 'كلمة المرور يجب أن تكون 6 أحرف/أرقام على الأقل.' : 'Password must be at least 6 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError(isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/staff-auth/bootstrap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Setup failed');
      setNeedsSetup(false);
      setPasswordInput('');
      setConfirmPasswordInput('');
      onStaffSessionChange({ token: json.token, account: json.account });
      onToast(isAr ? `أهلاً بك يا ${json.account.fullName} — تم تفعيل حساب المدير العام` : `Welcome ${json.account.fullName}`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Setup error');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res = await fetch('/api/staff-auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: usernameInput.trim(), password: passwordInput }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Login failed');
      setPasswordInput('');
      onStaffSessionChange({ token: json.token, account: json.account });
      onToast(isAr ? `مرحباً، ${json.account.fullName}` : `Welcome, ${json.account.fullName}`, 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const navGroups = useMemo(() => {
    const groups: Array<{
      id: string;
      ar: string;
      en: string;
      items: Array<{ id: AdminTab; ar: string; en: string; icon: React.ReactNode; perm?: StaffPermissionKey; superOnly?: boolean; badge?: number }>;
    }> = [
      {
        id: 'ops',
        ar: 'القيادة والتشغيل اليومي',
        en: 'Command & Operations',
        items: [
          { id: 'dashboard', ar: 'لوحة القيادة', en: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, perm: 'dashboard' },
          { id: 'pos', ar: 'استلام مباشر POS', en: 'POS Intake', icon: <PlusCircle className="w-4 h-4" />, perm: 'pos' },
          { id: 'workflow', ar: 'لوحة الطلبات', en: 'Workflow Board', icon: <Kanban className="w-4 h-4" />, perm: 'workflow', badge: data.orders.filter((o) => o.stage !== 'delivered').length },
          { id: 'quotes', ar: 'عروض الأسعار', en: 'Quotes Queue', icon: <FileSpreadsheet className="w-4 h-4" />, perm: 'quotes', badge: data.quotes.filter((q) => q.status === 'pending').length },
          { id: 'ai', ar: 'المساعد الذكي AI', en: 'Staff AI Copilot', icon: <Sparkles className="w-4 h-4" />, perm: 'ai' },
        ],
      },
      {
        id: 'crm',
        ar: 'العملاء والأرشيف والملفات',
        en: 'Clients, Archive & PDFs',
        items: [
          { id: 'clients', ar: 'العملاء وأرشيفهم', en: 'Clients & Archive', icon: <Users className="w-4 h-4" />, perm: 'clients', badge: data.clients.length },
          {
            id: 'client_import',
            ar: 'استيراد العملاء والشيتات',
            en: 'Import Clients & Sheets',
            icon: <FolderUp className="w-4 h-4" />,
            perm: 'clients',
          },
          {
            id: 'documents',
            ar: 'مركز المستندات والـ PDF',
            en: 'PDF & Docs Vault',
            icon: <FolderArchive className="w-4 h-4" />,
            perm: 'documents',
            badge:
              data.orders.reduce((s, o) => s + (o.sourceFileUrl ? 1 : 0) + (o.deliverableFileUrl ? 1 : 0), 0) +
              data.clients.reduce((s, c) => s + (c.documents?.length || 0), 0),
          },
        ],
      },
      {
        id: 'catalog',
        ar: 'الخدمات والتسعير والموقع',
        en: 'Services & Catalog',
        items: [
          { id: 'services', ar: 'إدارة الخدمات', en: 'Services Catalog', icon: <Briefcase className="w-4 h-4" />, perm: 'services', badge: services.length },
          { id: 'pricing', ar: 'التسعير الديناميكي', en: 'Pricing Matrix', icon: <Calculator className="w-4 h-4" />, perm: 'pricing' },
          { id: 'promos', ar: 'أكواد الخصم', en: 'Promo Codes', icon: <Tag className="w-4 h-4" />, perm: 'promos' },
          { id: 'cms', ar: 'محتوى الموقع CMS', en: 'Website CMS', icon: <Globe className="w-4 h-4" />, perm: 'cms' },
          { id: 'mobile_app', ar: 'تطبيق الأندرويد APK', en: 'Android APK App', icon: <Smartphone className="w-4 h-4" />, perm: 'cms' },
        ],
      },
      {
        id: 'finance',
        ar: 'المالية والحضور GPS',
        en: 'Finance & GPS',
        items: [
          { id: 'finance', ar: 'الخزينة والمالية', en: 'Treasury Ledger', icon: <Wallet className="w-4 h-4" />, perm: 'finance' },
          { id: 'payments', ar: 'روابط الدفع', en: 'Payment Links', icon: <CreditCard className="w-4 h-4" />, perm: 'payments' },
          { id: 'translators', ar: 'المترجمون والرواتب', en: 'Translators', icon: <UserCheck className="w-4 h-4" />, perm: 'translators' },
          { id: 'inventory', ar: 'المخزون والأختام', en: 'Inventory', icon: <Boxes className="w-4 h-4" />, perm: 'inventory' },
          {
            id: 'attendance',
            ar: 'البصمة واللوكيشن GPS',
            en: 'GPS Attendance',
            icon: <LocateFixed className="w-4 h-4" />,
            perm: 'attendance',
            badge: data.attendance.filter((a) => a.offSiteAlert || a.status === 'off_site').length,
          },
        ],
      },
      {
        id: 'admin',
        ar: 'التقارير والإدارة',
        en: 'Reports & Admin',
        items: [
          {
            id: 'reports',
            ar: 'تقارير PDF والموظفين',
            en: 'PDF & Staff Reports',
            icon: <Award className="w-4 h-4" />,
            perm: 'reports',
            badge: staffReports.filter((r) => r.status === 'submitted').length,
          },
          { id: 'approvals', ar: 'اعتمادات الإدارة', en: 'Approvals', icon: <CheckSquare className="w-4 h-4" />, perm: 'approvals', badge: data.approvals.filter((a) => a.status === 'pending').length },
          { id: 'roles', ar: 'الموظفون والصلاحيات', en: 'Staff & Permissions', icon: <Shield className="w-4 h-4" />, superOnly: true },
          { id: 'notifications', ar: 'مركز الإشعارات', en: 'Notifications', icon: <Bell className="w-4 h-4" />, perm: 'notifications' },
        ],
      },
    ];

    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => {
          if (item.superOnly) return isSuperAdmin;
          if (item.perm) return hasPerm(item.perm);
          return true;
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [data.orders, data.quotes, data.approvals, data.clients, data.attendance, staffReports, services.length, isSuperAdmin, hasPerm]);

  const navItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  const quickTaskbarTabs = useMemo(() => {
    const coreIds: AdminTab[] = [
      'dashboard',
      'workflow',
      'clients',
      'documents',
      'attendance',
      'reports',
      'ai',
      'services',
      'finance',
      'roles',
    ];
    const picked = coreIds
      .map((id) => navItems.find((n) => n.id === id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const activeItem = navItems.find((n) => n.id === tab);
    if (activeItem && !picked.some((p) => p.id === activeItem.id)) {
      picked.push(activeItem);
    }
    return picked;
  }, [navItems, tab]);

  // Keep active tab within permitted tabs
  useEffect(() => {
    if (isAuthorized && navItems.length > 0 && !navItems.some((n) => n.id === tab)) {
      setTab(navItems[0].id);
    }
  }, [isAuthorized, navItems, tab]);

  const filteredSideGroups = useMemo(() => {
    const q = sideFilterQuery.trim().toLowerCase();
    if (!q) return navGroups;
    return navGroups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.ar.toLowerCase().includes(q) ||
            item.en.toLowerCase().includes(q) ||
            item.id.toLowerCase().includes(q)
        ),
      }))
      .filter((g) => g.items.length > 0);
  }, [navGroups, sideFilterQuery]);

  // ============================================================
  // AUTH GATE — First-Run Setup OR Username/Password Staff Login
  // ============================================================
  if (!isAuthorized) {
    return (
      <section className="everest-crest-pattern min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-16">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-8 shadow-lg space-y-6">
          <div className="text-center space-y-2.5">
            <img
              src={ASSETS.crest}
              alt="EVEREST Admin"
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full mx-auto object-cover ring-2 ring-[#B68A35]/60 shadow-md"
            />
            <h1 className="text-xl font-extrabold text-[#0B2D4D]">
              {needsSetup
                ? isAr ? 'تفعيل حساب المدير العام — إيفرست' : 'First-Run Super Admin Setup'
                : isAr ? 'دخول الإدارة والموظفين — إيفرست' : 'EVEREST Staff & Admin Login'}
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              {needsSetup
                ? isAr
                  ? 'قم بتعيين كلمة المرور الخاصة بحساب المدير العام الآن لحفظها مشفّرة على الخادم وفتح لوحة الإدارة وإدارة الموظفين.'
                  : 'Set your Super Admin password once to store a salted hash on the server and unlock Admin OS.'
                : isAr
                ? 'سجّل الدخول باسم المستخدم وكلمة المرور (المدير العام أو أي موظف مضاف بصلاحياته).'
                : 'Sign in with your Super Admin or Staff username and password.'}
            </p>
          </div>

          {user && !isFirebaseStaffOrAdmin && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-900 space-y-1.5">
              <div className="font-extrabold">
                {isAr
                  ? `أنت مسجل حالياً بحساب Google: ${user.email || ''}`
                  : `Currently signed in with Google: ${user.email || ''}`}
              </div>
              <p className="text-[11px] leading-relaxed text-amber-800">
                {isAr
                  ? 'هذا الحساب ليس له صلاحية إدارة. سجّل الدخول باسم المستخدم وكلمة المرور بالأسفل، أو اضغط على زر Google لاختيار حساب المدير العام المعتمد.'
                  : 'This Google account does not have Admin privileges. Sign in below with username/password or switch to the Super Admin Google account.'}
              </p>
            </div>
          )}

          {authStatusLoading ? (
            <div className="py-6 text-center text-xs text-slate-400">
              {isAr ? 'جاري التحقق من حالة النظام...' : 'Checking authentication status...'}
            </div>
          ) : needsSetup ? (
            <form onSubmit={handleBootstrapSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'اسم المدير العام (اليوزر)' : 'Admin Username'}</label>
                <input
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'كلمة المرور المطلوبة' : 'Choose Password'}</label>
                <div className="relative">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full ps-3.5 pe-10 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num focus:border-[#0B2D4D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 end-2.5 flex items-center text-slate-400 hover:text-[#0B2D4D]"
                    aria-label={showPassword ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : (isAr ? 'إظهار كلمة المرور' : 'Show password')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}</label>
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  minLength={6}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              {authError && <p className="text-xs font-bold text-red-600 bg-red-50 border border-red-200 rounded-xl p-2.5">{authError}</p>}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 rounded-xl bg-[#0B2D4D] text-white text-sm font-extrabold hover:bg-[#071E35] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                {authBusy ? (isAr ? 'جاري التفعيل...' : 'Activating...') : isAr ? 'تفعيل الحساب والدخول للإدارة' : 'Activate & Enter Admin OS'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'اسم المستخدم' : 'Username'}</label>
                <input
                  required
                  autoComplete="username"
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="admin"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'كلمة المرور' : 'Password'}</label>
                <div className="relative">
                  <input
                    required
                    autoComplete="current-password"
                    type={showPassword ? 'text' : 'password'}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full ps-3.5 pe-10 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num focus:border-[#0B2D4D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 end-2.5 flex items-center text-slate-400 hover:text-[#0B2D4D]"
                    aria-label={showPassword ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : (isAr ? 'إظهار كلمة المرور' : 'Show password')}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              {authError && (
                <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 space-y-1">
                  <p>{authError}</p>
                  {envConfigured && (
                    <p className="text-[11px] font-medium text-red-600/90">
                      {isAr
                        ? 'تلميح: إذا نسيت كلمة المرور المسجلة، يمكنك الدخول مباشرة بزر Google بالأسفل ثم تعيين كلمة مرور جديدة من "حسابي".'
                        : 'Tip: You can also sign in with your Super Admin Google account below and set a new password from My Account.'}
                    </p>
                  )}
                </div>
              )}
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3 rounded-xl bg-[#0B2D4D] text-white text-sm font-extrabold hover:bg-[#071E35] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {authBusy ? (isAr ? 'جاري الدخول...' : 'Signing in...') : isAr ? 'تسجيل الدخول للوحة الإدارة' : 'Sign In to Admin OS'}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <button
              type="button"
              disabled={googleBusy}
              onClick={async () => {
                setGoogleBusy(true);
                setAuthError('');
                try {
                  await onSignInGoogle();
                } finally {
                  setGoogleBusy(false);
                }
              }}
              className="w-full py-2.5 px-4 rounded-xl border border-[#B68A35]/50 bg-[#FFFDF7] hover:bg-[#FDF6E4] text-[#0B2D4D] text-xs font-extrabold transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Shield className="w-4 h-4 text-[#B68A35]" />
              {googleBusy
                ? isAr ? 'جاري التحقق من حساب Google...' : 'Signing in with Google...'
                : user && !isFirebaseStaffOrAdmin
                ? isAr ? 'تبديل إلى حساب المدير العام بـ Google' : 'Switch to Super Admin Google Account'
                : isAr ? 'الدخول السريع بحساب Google (المدير العام)' : 'Quick Sign-In with Google (Super Admin)'}
            </button>
            <div className="text-center">
              <button type="button" onClick={onExitAdmin} className="text-xs font-semibold text-slate-500 hover:text-slate-800">
                {isAr ? 'العودة للموقع الرئيسي' : 'Back to Main Site'}
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const activeNav = navItems.find((n) => n.id === tab);

  const mustForcePasswordReset = Boolean(staffSession?.account.mustChangePassword);
  const CollapseIcon = isAr ? (sidebarCollapsed ? ChevronLeft : ChevronRight) : sidebarCollapsed ? ChevronRight : ChevronLeft;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#F8FAFC] flex flex-col w-full">
      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#071E35] everest-crest-pattern-dark text-slate-200 flex flex-col h-full overflow-y-auto p-3 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between p-2 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <img src={ASSETS.crest} alt="EVEREST" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover ring-1 ring-[#E8C983]/60" />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{actorName}</div>
                  <div className="text-[10px] text-[#E8C983] font-semibold">
                    {isSuperAdmin ? (isAr ? 'المدير العام' : 'Super Admin') : staffSession?.account.title || (isAr ? 'موظف تشغيل' : 'Staff')}
                  </div>
                </div>
              </div>
              <button type="button" onClick={() => setSidebarOpen(false)} className="text-slate-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            {navGroups.map((group) => (
              <div key={group.id} className="space-y-1">
                <div className="px-3 text-[10px] font-extrabold uppercase text-[#E8C983]/80">
                  {isAr ? group.ar : group.en}
                </div>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                      tab === item.id ? 'bg-[#0B2D4D] text-white border border-[#E8C983]/40' : 'text-slate-300 hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      {item.icon}
                      <span>{isAr ? item.ar : item.en}</span>
                    </span>
                    {typeof item.badge === 'number' && item.badge > 0 && (
                      <span className="font-mono-num text-[11px] font-bold text-[#E8C983]">{item.badge}</span>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="flex-1 bg-slate-950/50 backdrop-blur-[1px]" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      {/* Full-Width Sticky Executive Header Bar (Taskbar OR Sidebar Mode) */}
      <div
        ref={taskbarRef}
        className="no-print sticky top-16 z-30 bg-[#071E35] everest-crest-pattern-dark text-white border-b border-[#B68A35]/30 shadow-md"
      >
        {/* Row 1: Identity + Category Menus (in Taskbar mode) OR Quick Jump + Command Palette + Layout Switch + My Account */}
        <div className="w-full px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              aria-label="Menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <img
              src={ASSETS.crest}
              alt="EVEREST"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover ring-2 ring-[#E8C983]/60 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white truncate flex items-center gap-2">
                <span>{actorName}</span>
                <span className="hidden xl:inline text-[11px] font-semibold text-[#E8C983]">
                  · {isSuperAdmin ? (isAr ? 'المدير العام' : 'Super Admin') : staffSession?.account.title || (isAr ? 'موظف' : 'Staff')}
                </span>
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {activeNav ? (isAr ? activeNav.ar : activeNav.en) : ''}
                {staffSession?.account.branchName ? ` — ${staffSession.account.branchName}` : ''}
              </div>
            </div>
          </div>

          {/* Center: Taskbar Category Dropdowns (when navLayout === 'taskbar') OR Quick Tracking Jump (when navLayout === 'sidebar') */}
          {navLayout === 'taskbar' ? (
            <nav className="hidden lg:flex items-center gap-1">
              {navGroups.map((group) => {
                const groupHasActive = group.items.some((i) => i.id === tab);
                const isOpen = openDropdown === group.id;
                const groupBadge = group.items.reduce((s, i) => s + (i.badge || 0), 0);
                return (
                  <div key={group.id} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(isOpen ? null : group.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-bold transition ${
                        isOpen || groupHasActive
                          ? 'bg-[#0B2D4D] text-[#E8C983] border border-[#E8C983]/40 shadow-xs'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white border border-transparent'
                      }`}
                    >
                      <span>{isAr ? group.ar : group.en}</span>
                      {groupBadge > 0 && (
                        <span className="font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md bg-[#B68A35]/30 text-[#E8C983]">
                          {groupBadge}
                        </span>
                      )}
                      <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
                    </button>

                    {isOpen && (
                      <div className="animate-dropdown-pop absolute top-full mt-2 start-0 w-64 bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 p-2 z-50">
                        <div className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-100 mb-1">
                          {isAr ? group.ar : group.en}
                        </div>
                        <div className="space-y-0.5">
                          {group.items.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setTab(item.id);
                                setOpenDropdown(null);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-bold transition ${
                                tab === item.id
                                  ? 'bg-[#0B2D4D] text-white'
                                  : 'text-slate-700 hover:bg-slate-100 hover:text-[#0B2D4D]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 truncate">
                                <span className={tab === item.id ? 'text-[#E8C983]' : 'text-[#B68A35]'}>{item.icon}</span>
                                <span className="truncate">{isAr ? item.ar : item.en}</span>
                              </span>
                              {typeof item.badge === 'number' && item.badge > 0 && (
                                <span
                                  className={`font-mono-num text-[11px] font-extrabold px-1.5 py-0.5 rounded-md ${
                                    tab === item.id ? 'bg-white/15 text-[#E8C983]' : 'bg-slate-200 text-[#0B2D4D]'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          ) : (
            <form onSubmit={handleQuickJumpSubmit} className="hidden md:flex items-center flex-1 max-w-md mx-2">
              <div className="relative w-full">
                <Search className="w-3.5 h-3.5 text-[#E8C983] absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  value={quickJumpQuery}
                  onChange={(e) => setQuickJumpQuery(e.target.value)}
                  placeholder={isAr ? 'قفز سريع بكود الطلب (EV-...) أو العميل (CLI-...) ثم Enter' : 'Quick jump by order (EV-...) or client (CLI-...) + Enter'}
                  className="w-full ps-9 pe-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-slate-300 focus:bg-white/15 focus:border-[#E8C983]/60 focus:outline-none"
                />
              </div>
            </form>
          )}

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Raycast-Style Ctrl+K Command & AI Trigger */}
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-[#0B2D4D] hover:bg-[#123E66] border border-[#E8C983]/40 text-xs font-bold text-[#E8C983] transition"
              title={isAr ? 'شريط الأوامر السريعة والذكاء الاصطناعي (Ctrl+K)' : 'Quick Command & AI Palette (Ctrl+K)'}
            >
              <Command className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{isAr ? 'أوامر سريعة' : 'Command'}</span>
              <span className="hidden sm:inline font-mono-num text-[10px] px-1 py-0.5 rounded bg-white/10 text-white">⌘K</span>
            </button>

            {/* Taskbar <-> Sidebar Layout Switcher (Desktop) */}
            <button
              type="button"
              onClick={toggleNavLayout}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
              title={navLayout === 'taskbar' ? (isAr ? 'التبديل إلى القائمة الجانبية' : 'Switch to Sidebar') : isAr ? 'التبديل إلى شريط التاسك بار' : 'Switch to Top Taskbar'}
            >
              {navLayout === 'taskbar' ? (
                <PanelLeft className="w-3.5 h-3.5 text-[#E8C983]" />
              ) : (
                <PanelTop className="w-3.5 h-3.5 text-[#E8C983]" />
              )}
              <span className="hidden 2xl:inline">
                {navLayout === 'taskbar' ? (isAr ? 'قائمة جانبية' : 'Sidebar') : isAr ? 'تاسك بار' : 'Taskbar'}
              </span>
            </button>

            {/* Self-Service My Account Button */}
            {staffSession && (
              <button
                type="button"
                onClick={() => setMyAccountOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
                title={isAr ? 'إعدادات حسابي وكلمة المرور' : 'My Account & Password'}
              >
                <UserCog className="w-3.5 h-3.5 text-[#E8C983]" />
                <span className="hidden md:inline">{isAr ? 'حسابي' : 'Account'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={refreshData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition"
              title={isAr ? 'مزامنة البيانات' : 'Sync Data'}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#E8C983] ${loading ? 'animate-spin' : ''}`} />
            </button>

            {staffSession && (
              <button
                type="button"
                onClick={() => {
                  setFileViewToken(null);
                  onStaffSessionChange(null);
                  onToast(isAr ? 'تم تسجيل الخروج من لوحة الإدارة' : 'Signed out of Admin OS', 'info');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 text-xs font-bold text-red-100 transition"
                title={isAr ? 'تسجيل الخروج' : 'Sign Out'}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isAr ? 'خروج' : 'Sign Out'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExitAdmin}
              className="px-3 py-2 rounded-xl bg-[#B68A35] hover:bg-[#9E7529] text-xs font-extrabold text-white transition"
            >
              {isAr ? 'الموقع العام' : 'Public Site'}
            </button>
          </div>
        </div>

        {/* Row 2 (Taskbar Mode): Quick-Switch Taskbar Tab Strip + Quick Jump Box */}
        {navLayout === 'taskbar' && (
          <div className="w-full bg-[#0B2D4D]/90 border-t border-white/10 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between gap-3 py-1.5">
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                {quickTaskbarTabs.map((item) => {
                  const isActive = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTab(item.id);
                        setOpenDropdown(null);
                      }}
                      className={`shrink-0 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 ${
                        isActive
                          ? 'bg-white text-[#0B2D4D] shadow-sm -translate-y-0.5 ring-1 ring-[#E8C983]'
                          : 'text-slate-200 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className={isActive ? 'text-[#B68A35]' : 'text-[#E8C983]/80'}>{item.icon}</span>
                      <span>{isAr ? item.ar : item.en}</span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${
                            isActive ? 'bg-[#0B2D4D] text-[#E8C983]' : 'bg-white/15 text-[#E8C983]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleQuickJumpSubmit} className="hidden xl:flex items-center shrink-0 w-56">
                <div className="relative w-full">
                  <Search className="w-3.5 h-3.5 text-[#E8C983]/80 absolute top-1/2 -translate-y-1/2 start-2.5" />
                  <input
                    value={quickJumpQuery}
                    onChange={(e) => setQuickJumpQuery(e.target.value)}
                    placeholder={isAr ? 'تتبع سريع EV / CLI...' : 'Jump EV / CLI...'}
                    className="w-full ps-8 pe-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-[11px] text-white placeholder:text-slate-300 focus:bg-white/15 focus:outline-none"
                  />
                </div>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* Main Layout Shell: Full-Width Workspace OR Collapsible Sidebar + Workspace */}
      <div className="flex flex-1 w-full">
        {navLayout === 'sidebar' && (
          <aside
            className={`no-print hidden lg:flex flex-col shrink-0 bg-[#071E35] text-slate-200 border-e border-[#B68A35]/20 transition-all duration-200 sticky top-[7.25rem] h-[calc(100vh-7.25rem)] ${
              sidebarCollapsed ? 'w-[70px]' : 'w-64'
            }`}
          >
            <div className="p-3 border-b border-white/10 flex items-center gap-2">
              {!sidebarCollapsed && (
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5" />
                  <input
                    value={sideFilterQuery}
                    onChange={(e) => setSideFilterQuery(e.target.value)}
                    placeholder={isAr ? 'تصفية الأقسام...' : 'Filter menu...'}
                    className="w-full ps-8 pe-2.5 py-1.5 rounded-lg bg-white/10 border border-white/10 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#E8C983]/50"
                  />
                </div>
              )}
              <button
                type="button"
                onClick={toggleSidebarCollapsed}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#E8C983] mx-auto"
                title={sidebarCollapsed ? (isAr ? 'توسيع القائمة' : 'Expand') : isAr ? 'تصغير القائمة' : 'Collapse'}
              >
                <CollapseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
              {filteredSideGroups.map((group) => (
                <div key={group.id} className="space-y-1">
                  {!sidebarCollapsed && (
                    <div className="px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-[#E8C983]/75">
                      {isAr ? group.ar : group.en}
                    </div>
                  )}
                  {group.items.map((item) => {
                    const isActive = tab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTab(item.id)}
                        title={isAr ? item.ar : item.en}
                        className={`w-full flex items-center ${
                          sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                        } py-2 rounded-xl text-xs font-bold transition ${
                          isActive
                            ? 'bg-white text-[#0B2D4D] shadow-xs'
                            : 'text-slate-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <span className={isActive ? 'text-[#B68A35]' : 'text-[#E8C983]/80'}>{item.icon}</span>
                          {!sidebarCollapsed && <span className="truncate">{isAr ? item.ar : item.en}</span>}
                        </span>
                        {!sidebarCollapsed && typeof item.badge === 'number' && item.badge > 0 && (
                          <span
                            className={`font-mono-num text-[10px] font-extrabold px-1.5 py-0.5 rounded-md ${
                              isActive ? 'bg-[#0B2D4D] text-[#E8C983]' : 'bg-white/15 text-[#E8C983]'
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
            </div>
          </aside>
        )}

        {/* 100% Full-Width Animated Workspace */}
        <main key={tab} className="w-full min-w-0 px-4 sm:px-6 lg:px-8 py-6 flex-1 animate-tab-enter">
        {tab === 'ai' ? (
          <AdminAiCopilot
            lang={lang}
            authToken={staffSession?.token || null}
            company={company}
            actorName={actorName}
            orders={data.orders}
            quotes={data.quotes}
            transactions={data.transactions}
            onSubmitAsReport={async (title, summary) => {
              if (staffSession) {
                const res = await fetch('/api/staff-reports', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${staffSession.token}`,
                  },
                  body: JSON.stringify({
                    title,
                    completedTasks: summary,
                    ordersHandled: data.orders.filter((o) => o.stage !== 'delivered').length,
                    clientUpdates: '',
                    issuesOrNotes: isAr ? 'تم إنشاؤه من المساعد الذكي AI' : 'Generated from AI Copilot',
                  }),
                });
                const json = await res.json();
                if (res.ok && json.ok && json.report) {
                  setStaffReports((prev) => [json.report as StaffReportItem, ...prev]);
                  onToast(isAr ? 'تم إرسال ملخص المساعد الذكي كتقرير عمل رسمي' : 'AI summary submitted as staff report', 'success');
                  return;
                }
              }
              onToast(isAr ? 'تعذر إرسال التقرير حالياً' : 'Could not submit report', 'error');
            }}
          />
        ) : tab === 'attendance' || tab === 'reports' ? (
          <AdminAttendanceAndReports
            mode={tab}
            lang={lang}
            isSuperAdmin={isSuperAdmin}
            actorId={actorId}
            actorName={actorName}
            staffTitle={staffSession?.account.title || (isSuperAdmin ? 'المدير العام' : 'موظف تشغيل')}
            defaultBranchName={staffSession?.account.branchName || branches[0]?.nameAr || 'الفرع الرئيسي — المهندسين'}
            staffSession={staffSession}
            company={company}
            branches={branches}
            orders={data.orders}
            clients={data.clients}
            transactions={data.transactions}
            attendance={data.attendance}
            staffReports={staffReports}
            attendanceConfig={attendanceConfig}
            onAttendanceUpdated={(rec: AttendanceRecord) => {
              setData((prev) => {
                const exists = prev.attendance.some((a) => a.id === rec.id);
                return {
                  ...prev,
                  attendance: exists
                    ? prev.attendance.map((a) => (a.id === rec.id ? rec : a))
                    : [rec, ...prev.attendance],
                };
              });
            }}
            onAttendanceConfigSaved={(cfg: AttendanceGeofenceConfig) => setAttendanceConfig(cfg)}
            onReportCreated={(rpt: StaffReportItem) => setStaffReports((prev) => [rpt, ...prev])}
            onReportReviewed={(rpt: StaffReportItem) =>
              setStaffReports((prev) => prev.map((r) => (r.id === rpt.id ? rpt : r)))
            }
            onPersistAttendanceFallback={async (rec: AttendanceRecord) => {
              if (isFirebaseStaffOrAdmin) {
                await saveEntity('attendance', rec.id, rec as unknown as Record<string, unknown>);
              }
            }}
            onRestoreSuccess={async () => {
              await Promise.all([refreshData(), onRefreshPublicCatalog()]);
            }}
            onToast={onToast}
          />
        ) : tab === 'roles' ? (
          <AdminStaffPermissionsPanel
            lang={lang}
            token={staffSession?.token || null}
            branches={branches}
            auditLogs={data.auditLogs}
            onToast={onToast}
          />
        ) : tab === 'services' || tab === 'documents' ? (
            <AdminServicesAndVault
              mode={tab}
              lang={lang}
              role={effectiveRole}
              staffViewToken={fileViewToken}
              services={services}
              clients={data.clients}
              orders={data.orders}
              onSaveService={async (service: ServiceItem) => {
                if (staffSession) await serverSaveEntity('services', service as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('services', service.id, service as unknown as Record<string, unknown>);
                const exists = services.some((s) => s.id === service.id);
                const nextServices = exists
                  ? services.map((s) => (s.id === service.id ? service : s))
                  : [...services, service];
                const nextPricing: PricingConfig = {
                  ...pricing,
                  baseRates: { ...pricing.baseRates, [service.key]: service.price },
                };
                if (staffSession) await serverSaveEntity('pricing', nextPricing as unknown as Record<string, unknown>).catch(() => {});
                if (isFirebaseStaffOrAdmin) await savePublicConfig('pricing', nextPricing as unknown as Record<string, unknown>).catch(() => {});
                onUpdateLocalCatalog({ services: nextServices, pricing: nextPricing });
                await audit('SAVE', 'service', `${service.serviceCode || service.key} — ${service.titleAr}`);
                onToast(isAr ? 'تم حفظ الخدمة ومزامنتها مع الموقع والحاسبة' : 'Service saved & synced', 'success');
              }}
              onDeleteService={async (serviceId: string) => {
                if (staffSession) await serverDeleteEntity('services', serviceId);
                if (isFirebaseStaffOrAdmin) await removeEntity('services', serviceId);
                onUpdateLocalCatalog({ services: services.filter((s) => s.id !== serviceId) });
                await audit('DELETE', 'service', serviceId);
                onToast(isAr ? 'تم حذف الخدمة من الكتالوج' : 'Service removed', 'info');
              }}
              onSaveClient={async (client: ClientItem) => {
                if (staffSession) await serverSaveEntity('clients', client as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('clients', client.id, client as unknown as Record<string, unknown>);
                setData((prev) => {
                  const exists = prev.clients.some((c) => c.id === client.id);
                  return {
                    ...prev,
                    clients: exists ? prev.clients.map((c) => (c.id === client.id ? client : c)) : [client, ...prev.clients],
                  };
                });
              }}
              onUpdateOrder={handleUpdateOrder}
              onToast={onToast}
            />
          ) : tab === 'dashboard' || tab === 'pos' || tab === 'workflow' || tab === 'quotes' ? (
            <AdminOperationsPanels
              section={tab}
              lang={lang}
              role={effectiveRole}
              authToken={staffSession?.token || null}
              canUseAi={hasPerm('ai')}
              staffViewToken={fileViewToken}
              initialOrderId={jumpOrderId}
              onClearInitialOrder={() => setJumpOrderId(null)}
              uid={actorId}
              userName={actorName}
              company={company}
              pricing={pricing}
              services={services}
              branches={branches}
              translators={translators}
              orders={data.orders}
              quotes={data.quotes}
              clients={data.clients}
              transactions={data.transactions}
              onSeedDatabase={async () => {
                if (staffSession) {
                  await fetch('/api/ops/seed', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${staffSession.token}`,
                    },
                    body: JSON.stringify({
                      orders: SEED_ORDERS,
                      quotes: SEED_QUOTES,
                      clients: SEED_CLIENTS,
                      paymentLinks: SEED_PAYMENT_LINKS,
                      transactions: SEED_TRANSACTIONS,
                      inventory: SEED_INVENTORY,
                      promoCodes: DEFAULT_PROMOS,
                      translators: DEFAULT_TRANSLATORS,
                      services: DEFAULT_SERVICES,
                      pricing: DEFAULT_PRICING,
                      company: DEFAULT_COMPANY,
                    }),
                  });
                }
                if (isFirebaseStaffOrAdmin && user) {
                  await seedInitialEnterpriseDatabase(user.uid);
                }
                await audit('SEED', 'database', 'Initialized enterprise starter dataset');
                await Promise.all([refreshData(), onRefreshPublicCatalog()]);
                onToast(isAr ? 'تمت تهيئة بيانات إيفرست بنجاح' : 'Enterprise database seeded successfully', 'success');
              }}
              onCreateOrder={async (order, initialPaid, method) => {
                // Auto-sync client into CRM with sequential clientCode
                const existingIdx = data.clients.findIndex(
                  (c) =>
                    (order.clientCode && c.clientCode && c.clientCode.toLowerCase() === order.clientCode.toLowerCase()) ||
                    c.name.trim().toLowerCase() === order.clientName.trim().toLowerCase() ||
                    (order.clientPhone && c.phone && c.phone.replace(/\D/g, '') === order.clientPhone.replace(/\D/g, ''))
                );
                const existingClient = existingIdx >= 0 ? data.clients[existingIdx] : undefined;
                const resolvedClientCode = existingClient
                  ? ensureClientCode(existingClient.clientCode, existingIdx)
                  : order.clientCode ||
                    generateNextCode(
                      'CLI',
                      data.clients.map((c) => c.clientCode),
                      4,
                      true
                    );

                const finalOrder: OrderItem = { ...order, clientCode: resolvedClientCode };
                if (staffSession) await serverSaveEntity('orders', finalOrder as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await createOrderWithTracking(finalOrder);
                setData((prev) => ({ ...prev, orders: [finalOrder, ...prev.orders] }));

                const syncedClient: ClientItem = existingClient
                  ? {
                      ...existingClient,
                      clientCode: resolvedClientCode,
                      phone: existingClient.phone || order.clientPhone,
                      totalOrders: (existingClient.totalOrders || 0) + 1,
                      totalSpent: (existingClient.totalSpent || 0) + order.totalAmount,
                    }
                  : {
                      id: `cli-${Date.now()}`,
                      clientCode: resolvedClientCode,
                      name: order.clientName,
                      phone: order.clientPhone || '',
                      email: order.clientEmail || '',
                      type: 'individual',
                      vip: false,
                      archived: false,
                      totalOrders: 1,
                      totalSpent: order.totalAmount,
                      notes: `مسجل تلقائياً من طلب ${order.trackingCode}`,
                      documents: [],
                      createdAt: new Date().toISOString().slice(0, 10),
                    };
                if (staffSession) await serverSaveEntity('clients', syncedClient as unknown as Record<string, unknown>).catch(() => {});
                if (isFirebaseStaffOrAdmin) await saveEntity('clients', syncedClient.id, syncedClient as unknown as Record<string, unknown>).catch(() => {});
                setData((prev) => ({
                  ...prev,
                  clients: existingClient
                    ? prev.clients.map((c) => (c.id === syncedClient.id ? syncedClient : c))
                    : [syncedClient, ...prev.clients],
                }));

                if (initialPaid && initialPaid > 0) {
                  const tx: TransactionItem = {
                    id: `tx-${Date.now()}`,
                    type: 'income',
                    category: 'تحصيل طلب POS',
                    amount: initialPaid,
                    currency: order.currency,
                    method: method || 'Cash POS',
                    orderCode: order.trackingCode,
                    description: `دفعة طلب ${order.trackingCode} — ${order.clientName}`,
                    date: new Date().toISOString().slice(0, 10),
                    createdBy: actorId,
                  };
                  if (staffSession) await serverSaveEntity('transactions', tx as unknown as Record<string, unknown>);
                  if (isFirebaseStaffOrAdmin) await saveEntity('transactions', tx.id, tx as unknown as Record<string, unknown>);
                  setData((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
                }
                await audit('CREATE', 'order', `${order.trackingCode} (${order.clientName})`);
                onToast(isAr ? `تم تسجيل الطلب ${order.trackingCode} وتحديث سجل العميل` : `Order ${order.trackingCode} created & CRM synced`, 'success');
              }}
              onUpdateOrder={handleUpdateOrder}
              onDeleteOrderOrRequestApproval={async (order) => {
                if (hasPerm('canDelete')) {
                  if (staffSession) await serverDeleteEntity('orders', order.id);
                  if (isFirebaseStaffOrAdmin) await deleteOrderWithTracking(order.id, order.trackingCode);
                  setData((prev) => ({ ...prev, orders: prev.orders.filter((o) => o.id !== order.id) }));
                  await audit('DELETE', 'order', `Deleted ${order.trackingCode}`);
                  onToast(isAr ? 'تم حذف الطلب نهائياً' : 'Order deleted', 'info');
                } else {
                  const reqItem: ApprovalRequestItem = {
                    id: `apr-${Date.now()}`,
                    requesterUid: actorId,
                    requesterName: actorName,
                    actionType: 'DELETE_ORDER',
                    targetCollection: 'orders',
                    targetId: order.id,
                    summary: `طلب حذف الطلب ${order.trackingCode} (${order.clientName})`,
                    payload: { trackingCode: order.trackingCode },
                    status: 'pending',
                    createdAt: new Date().toISOString(),
                  };
                  if (staffSession) await serverSaveEntity('approvals', reqItem as unknown as Record<string, unknown>);
                  if (isFirebaseStaffOrAdmin) await saveEntity('approvals', reqItem.id, reqItem as unknown as Record<string, unknown>);
                  setData((prev) => ({ ...prev, approvals: [reqItem, ...prev.approvals] }));
                  onToast(isAr ? 'تم إرسال طلب الحذف لاعتماد المدير العام' : 'Delete request sent to Super Admin', 'info');
                }
              }}
              onConvertQuote={async (quote: QuoteItem) => {
                const now = new Date();
                const trackingCode = generateNextCode(
                  'EV',
                  data.orders.map((o) => o.trackingCode),
                  4,
                  true
                );
                const matchedClient = data.clients.find(
                  (c) =>
                    c.name.trim().toLowerCase() === quote.clientName.trim().toLowerCase() ||
                    (quote.clientPhone && c.phone && c.phone.replace(/\D/g, '') === quote.clientPhone.replace(/\D/g, ''))
                );
                const newOrder: OrderItem = {
                  id: `ord-${Date.now()}`,
                  trackingCode,
                  clientCode: matchedClient?.clientCode,
                  ownerUid: quote.ownerUid || actorId,
                  clientName: quote.clientName,
                  clientPhone: quote.clientPhone || '',
                  clientEmail: quote.clientEmail || '',
                  title: quote.notes || `${quote.serviceType} (${quote.pages} pages)`,
                  serviceType: quote.serviceType,
                  sourceLang: quote.sourceLang,
                  targetLang: quote.targetLang,
                  pages: quote.pages,
                  words: quote.words,
                  urgency: quote.urgency,
                  requiresStamp: quote.requiresStamp,
                  requiresNotary: false,
                  stage: 'new',
                  progress: 15,
                  totalAmount: quote.estimatedTotal,
                  paidAmount: 0,
                  currency: quote.currency,
                  source: 'quote',
                  dueDate: new Date(now.getTime() + 48 * 3600 * 1000).toISOString().slice(0, 10),
                  createdAt: now.toISOString(),
                  updatedAt: now.toISOString(),
                };
                const updatedQuote: QuoteItem = { ...quote, status: 'converted' };
                if (staffSession) {
                  await serverSaveEntity('orders', newOrder as unknown as Record<string, unknown>);
                  await serverSaveEntity('quotes', updatedQuote as unknown as Record<string, unknown>);
                }
                if (isFirebaseStaffOrAdmin) {
                  await createOrderWithTracking(newOrder);
                  await saveEntity('quotes', quote.id, updatedQuote as unknown as Record<string, unknown>);
                }
                setData((prev) => ({
                  ...prev,
                  orders: [newOrder, ...prev.orders],
                  quotes: prev.quotes.map((q) => (q.id === quote.id ? updatedQuote : q)),
                }));
                await audit('CONVERT_QUOTE', 'quote', `${quote.id} -> ${trackingCode}`);
                onToast(isAr ? `تم تحويل العرض إلى طلب فعلي: ${trackingCode}` : `Converted to order ${trackingCode}`, 'success');
              }}
              onIssuePaymentLink={handleIssueOrderPaymentLink}
              onToast={onToast}
            />
          ) : tab === 'client_import' ? (
            <AdminClientBulkImport
              lang={lang}
              authToken={staffSession?.token || null}
              staffViewToken={fileViewToken}
              clients={data.clients}
              onClientsSynced={(nextClients) => {
                setData((prev) => ({ ...prev, clients: nextClients }));
                if (isFirebaseStaffOrAdmin) {
                  nextClients.forEach((c) => {
                    saveEntity('clients', c.id, c as unknown as Record<string, unknown>).catch(() => {});
                  });
                }
              }}
              onJumpToClient={(clientCode) => {
                setJumpClientQuery(clientCode);
                setTab('clients');
              }}
              onToast={onToast}
            />
          ) : tab === 'mobile_app' ? (
            <AdminMobileAppAPK
              lang={lang}
              authToken={staffSession?.token || null}
              isSuperAdmin={isSuperAdmin}
              onToast={onToast}
            />
          ) : (
            <AdminEnterpriseModules
              section={tab}
              lang={lang}
              role={hasPerm('canApprove') || isSuperAdmin ? 'admin' : 'staff'}
              staffViewToken={fileViewToken}
              initialClientSearch={jumpClientQuery}
              onClearInitialClientSearch={() => setJumpClientQuery(null)}
              company={company}
              pricing={pricing}
              services={services}
              branches={branches}
              stats={stats}
              projects={projects}
              faqs={faqs}
              translators={translators}
              testimonials={testimonials}
              promos={promos}
              orders={data.orders}
              clients={data.clients}
              paymentLinks={data.paymentLinks}
              transactions={data.transactions}
              inventory={data.inventory}
              attendance={data.attendance}
              approvals={data.approvals}
              auditLogs={data.auditLogs}
              notifications={data.notifications}
              admins={data.admins}
              staff={data.staff}
              onUpdateOrder={handleUpdateOrder}
              onSaveClient={async (client: ClientItem) => {
                if (staffSession) await serverSaveEntity('clients', client as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('clients', client.id, client as unknown as Record<string, unknown>);
                setData((prev) => {
                  const exists = prev.clients.some((c) => c.id === client.id);
                  return {
                    ...prev,
                    clients: exists ? prev.clients.map((c) => (c.id === client.id ? client : c)) : [client, ...prev.clients],
                  };
                });
                onToast(isAr ? 'تم حفظ بيانات العميل' : 'Client saved', 'success');
              }}
              onDeleteClient={async (clientId: string) => {
                if (staffSession) await serverDeleteEntity('clients', clientId);
                if (isFirebaseStaffOrAdmin) await removeEntity('clients', clientId);
                setData((prev) => ({ ...prev, clients: prev.clients.filter((c) => c.id !== clientId) }));
                await audit('DELETE', 'client', clientId);
                onToast(isAr ? 'تم حذف العميل' : 'Client deleted', 'info');
              }}
              onSaveTranslator={async (tr: TranslatorItem) => {
                if (staffSession) await serverSaveEntity('translators', tr as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('translators', tr.id, tr as unknown as Record<string, unknown>);
                onUpdateLocalCatalog({
                  translators: translators.map((t) => (t.id === tr.id ? tr : t)),
                });
                onToast(isAr ? 'تم تحديث بيانات المترجم' : 'Translator updated', 'success');
              }}
              onResolveApproval={async (app: ApprovalRequestItem, decision: 'approved' | 'rejected') => {
                if (decision === 'approved' && app.actionType === 'PAYMENT_VERIFICATION' && app.targetId) {
                  if (!isSuperAdmin) throw new Error('Only the Super Admin may approve payment settlements.');
                  const payment = data.paymentLinks.find((item) => item.id === app.targetId);
                  const payload = (app.payload || {}) as Record<string, unknown>;
                  if (!payment || payment.status === 'paid') throw new Error('Payment link was not found or is already settled.');
                  const submittedAmount = Number(payload.amount || 0);
                  const submittedDiscount = Number(payload.discountAmount || 0);
                  if (!Number.isFinite(submittedAmount) || submittedAmount <= 0 || submittedDiscount < 0 ||
                      Math.abs(submittedAmount + submittedDiscount - payment.amount) > 0.01) {
                    throw new Error('Submitted payment amount does not match the payment link. Verify the payment and discount before approving.');
                  }
                  const gateway = String(payload.gateway || 'manual').slice(0, 40);
                  const reference = String(payload.reference || '').slice(0, 120);
                  const paidAt = new Date().toISOString();
                  const settled = {
                    ...payment,
                    status: 'paid' as const,
                    paidAt,
                    gateway,
                    reference,
                    verificationCode: `ADM-${Date.now().toString(36).toUpperCase()}`,
                    promoCode: String(payload.promoCode || ''),
                    discountAmount: submittedDiscount,
                  };
                  if (staffSession) await serverSaveEntity('paymentLinks', settled as unknown as Record<string, unknown>);
                  if (isFirebaseStaffOrAdmin) await saveEntity('paymentLinks', settled.id, settled as unknown as Record<string, unknown>);
                  const tx = {
                    id: `tx-pay-${Date.now()}`,
                    type: 'income' as const,
                    category: 'تحصيل إلكتروني',
                    amount: submittedAmount,
                    currency: payment.currency,
                    method: gateway.toUpperCase(),
                    orderCode: payment.orderCode,
                    description: `اعتماد إداري لسداد ${payment.id} — مرجع ${reference}`,
                    date: paidAt.slice(0, 10),
                    createdBy: actorId,
                  };
                  if (staffSession) await serverSaveEntity('transactions', tx as unknown as Record<string, unknown>);
                  if (isFirebaseStaffOrAdmin) await saveEntity('transactions', tx.id, tx as unknown as Record<string, unknown>);
                  setData((prev) => ({
                    ...prev,
                    paymentLinks: prev.paymentLinks.map((item) => item.id === settled.id ? settled : item),
                    transactions: [tx, ...prev.transactions],
                  }));
                }
                if (decision === 'approved' && app.actionType === 'DELETE_ORDER' && app.targetId) {
                  const trackingCode = String((app.payload as { trackingCode?: string })?.trackingCode || '');
                  if (staffSession) await serverDeleteEntity('orders', app.targetId);
                  if (isFirebaseStaffOrAdmin) await deleteOrderWithTracking(app.targetId, trackingCode);
                  setData((prev) => ({ ...prev, orders: prev.orders.filter((o) => o.id !== app.targetId) }));
                }
                const updated: ApprovalRequestItem = {
                  ...app,
                  status: decision,
                  reviewedBy: actorName,
                  reviewedAt: new Date().toISOString(),
                };
                if (staffSession) await serverSaveEntity('approvals', updated as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin && app.actionType !== 'PAYMENT_VERIFICATION') await saveEntity('approvals', app.id, updated as unknown as Record<string, unknown>);
                setData((prev) => ({ ...prev, approvals: prev.approvals.map((a) => (a.id === app.id ? updated : a)) }));
                await audit('APPROVAL', app.actionType, `${decision.toUpperCase()}: ${app.summary}`);
                onToast(isAr ? 'تم تنفيذ قرار الاعتماد' : `Approval ${decision}`, 'success');
              }}
              onCreatePaymentLink={async (link: PaymentLinkItem) => {
                if (staffSession) await serverSaveEntity('paymentLinks', link as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await createPaymentLink(link);
                setData((prev) => ({ ...prev, paymentLinks: [link, ...prev.paymentLinks] }));
                onToast(isAr ? `تم إنشاء رابط الدفع ${link.id}` : `Payment link ${link.id} created`, 'success');
              }}
              onOpenCheckout={onOpenCheckout}
              onSavePromo={async (promo: PromoCodeItem) => {
                if (staffSession) await serverSaveEntity('promoCodes', promo as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('promoCodes', promo.id, promo as unknown as Record<string, unknown>);
                const exists = promos.some((p) => p.id === promo.id);
                onUpdateLocalCatalog({
                  promos: exists ? promos.map((p) => (p.id === promo.id ? promo : p)) : [promo, ...promos],
                });
                onToast(isAr ? `تم حفظ كود الخصم ${promo.code}` : `Promo ${promo.code} saved`, 'success');
              }}
              onAddTransaction={async (tx: TransactionItem) => {
                const payload = { ...tx, createdBy: actorId };
                if (staffSession) await serverSaveEntity('transactions', payload as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('transactions', tx.id, payload as unknown as Record<string, unknown>);
                setData((prev) => ({ ...prev, transactions: [tx, ...prev.transactions] }));
                onToast(isAr ? 'تم تسجيل الحركة المالية بالخزينة' : 'Treasury entry posted', 'success');
              }}
              onSaveInventory={async (item: InventoryItem) => {
                if (staffSession) await serverSaveEntity('inventory', item as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('inventory', item.id, item as unknown as Record<string, unknown>);
                setData((prev) => {
                  const exists = prev.inventory.some((i) => i.id === item.id);
                  return {
                    ...prev,
                    inventory: exists ? prev.inventory.map((i) => (i.id === item.id ? item : i)) : [item, ...prev.inventory],
                  };
                });
                onToast(isAr ? 'تم تحديث المخزون' : 'Inventory updated', 'success');
              }}
              onSavePricing={async (nextPricing: PricingConfig) => {
                if (staffSession) await serverSaveEntity('pricing', nextPricing as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await savePublicConfig('pricing', nextPricing as unknown as Record<string, unknown>);
                onUpdateLocalCatalog({ pricing: nextPricing });
                await audit('UPDATE', 'pricing', 'Updated dynamic pricing rates');
                onToast(isAr ? 'تم تحديث ومزامنة الأسعار مع الموقع العام' : 'Live pricing synced', 'success');
              }}
              onSaveCompany={async (nextCompany: CompanyInfo) => {
                if (staffSession) await serverSaveEntity('company', nextCompany as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await savePublicConfig('company', nextCompany as unknown as Record<string, unknown>);
                onUpdateLocalCatalog({ company: nextCompany });
                await audit('UPDATE', 'cms', 'Updated company profile CMS');
                onToast(isAr ? 'تم نشر تحديثات بيانات الشركة' : 'Company CMS published', 'success');
              }}
              onSaveStats={async (nextStats: StatItem[]) => {
                if (staffSession) await serverSaveEntity('stats', nextStats as unknown[]);
                if (isFirebaseStaffOrAdmin) await savePublicConfig('stats', { items: nextStats });
                onUpdateLocalCatalog({ stats: nextStats });
                await audit('UPDATE', 'cms_stats', `Updated ${nextStats.length} homepage stats`);
                onToast(isAr ? 'تم نشر تحديثات الإحصائيات على الموقع' : 'Homepage stats published', 'success');
              }}
              onSaveProjects={async (nextProjects: ProjectItem[]) => {
                if (staffSession) await serverSaveEntity('projects', nextProjects as unknown[]);
                if (isFirebaseStaffOrAdmin) await savePublicConfig('projects', { items: nextProjects });
                onUpdateLocalCatalog({ projects: nextProjects });
                await audit('UPDATE', 'cms_projects', `Updated ${nextProjects.length} portfolio projects`);
                onToast(isAr ? 'تم نشر تحديثات سابقة الأعمال على الموقع' : 'Portfolio projects published', 'success');
              }}
              onSaveFaqs={async (nextFaqs: FaqItem[]) => {
                if (staffSession) await serverSaveEntity('faqs', nextFaqs as unknown[]);
                if (isFirebaseStaffOrAdmin) await savePublicConfig('faqs', { items: nextFaqs });
                onUpdateLocalCatalog({ faqs: nextFaqs });
                await audit('UPDATE', 'cms_faqs', `Updated ${nextFaqs.length} FAQ items`);
                onToast(isAr ? 'تم نشر تحديثات الأسئلة الشائعة على الموقع' : 'FAQs published live', 'success');
              }}
              onSaveBranches={async (nextBranches: BranchItem[]) => {
                if (staffSession) await serverSaveEntity('branches', nextBranches as unknown[]);
                if (isFirebaseStaffOrAdmin) await savePublicConfig('branches', { items: nextBranches });
                onUpdateLocalCatalog({ branches: nextBranches });
                await audit('UPDATE', 'cms_branches', `Updated ${nextBranches.length} office branches`);
                onToast(isAr ? 'تم نشر تحديثات الفروع بنجاح' : 'Office branches published', 'success');
              }}
              onDeleteTestimonial={async (id: string) => {
                if (isFirebaseStaffOrAdmin) await removeEntity('testimonials', id);
                await onRefreshPublicCatalog();
                onToast(isAr ? 'تم حذف التقييم' : 'Review deleted', 'info');
              }}
              onGrantRole={async (_kind: 'admins' | 'staff', _grant: RoleGrantItem) => {}}
              onRevokeRole={async (_kind: 'admins' | 'staff', _targetUid: string) => {}}
              onSendNotification={async (notif: NotificationItem) => {
                if (staffSession) await serverSaveEntity('notifications', notif as unknown as Record<string, unknown>);
                if (isFirebaseStaffOrAdmin) await saveEntity('notifications', notif.id, notif as unknown as Record<string, unknown>);
                setData((prev) => ({ ...prev, notifications: [notif, ...prev.notifications] }));
                onToast(isAr ? 'تم بث الإشعار بنجاح' : 'Notification sent', 'success');
              }}
              onToast={onToast}
            />
          )}
        </main>
      </div>

      {/* Raycast-Style Ctrl+K Command & AI Palette */}
      {cmdOpen && (
        <AdminCommandPalette
          lang={lang}
          authToken={staffSession?.token || null}
          canUseAi={hasPerm('ai')}
          navItems={navItems.map((n) => ({ id: n.id, ar: n.ar, en: n.en, icon: n.icon }))}
          orders={data.orders}
          clients={data.clients}
          quotes={data.quotes}
          transactions={data.transactions}
          onNavigateSection={(sectionId) => setTab(sectionId as AdminTab)}
          onJumpOrder={(order) => {
            if (hasPerm('workflow')) {
              setTab('workflow');
              setJumpOrderId(order.id);
            }
          }}
          onJumpClient={(client) => {
            if (hasPerm('clients')) {
              setTab('clients');
              setJumpClientQuery(client.clientCode);
            }
          }}
          onClose={() => setCmdOpen(false)}
          onToast={onToast}
        />
      )}

      {/* Self-Service My Account Modal OR Mandatory First-Login Password Update Gate */}
      {staffSession && (myAccountOpen || mustForcePasswordReset) && (
        <AdminMyAccountModal
          lang={lang}
          staffSession={staffSession}
          forcedReset={mustForcePasswordReset}
          onSessionUpdated={(nextSession) => {
            onStaffSessionChange(nextSession);
            if (!nextSession.account.mustChangePassword) {
              setMyAccountOpen(false);
            }
          }}
          onClose={() => setMyAccountOpen(false)}
          onToast={onToast}
        />
      )}
    </div>
  );
};
