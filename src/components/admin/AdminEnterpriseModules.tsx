import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Award,
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  FolderOpen,
  HelpCircle,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Search,
  Shield,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ApprovalRequestItem,
  AttendanceRecord,
  AuditLogItem,
  BranchItem,
  ClientDocumentItem,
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
  RoleGrantItem,
  ServiceItem,
  StatItem,
  TestimonialItem,
  TransactionItem,
  TranslatorItem,
  UserRole,
} from '../../types';
import { exportRowsToCsv, formatMoney, stageLabel } from '../../utils/pricing';
import { ensureClientCode, generateNextCode, withFileAccessParams } from '../../utils/codes';
import { ASSETS } from '../../data/seedData';
import { PdfPreviewModal, type PreviewFilePayload } from '../PdfPreviewModal';

export type EnterpriseSection =
  | 'clients'
  | 'translators'
  | 'approvals'
  | 'payments'
  | 'promos'
  | 'finance'
  | 'inventory'
  | 'pricing'
  | 'cms'
  | 'attendance'
  | 'reports'
  | 'roles'
  | 'notifications';

interface EnterpriseModulesProps {
  section: EnterpriseSection;
  lang: Lang;
  role: UserRole;
  staffViewToken?: string | null;
  initialClientSearch?: string | null;
  onClearInitialClientSearch?: () => void;
  company: CompanyInfo;
  pricing: PricingConfig;
  services: ServiceItem[];
  branches: BranchItem[];
  stats?: StatItem[];
  projects?: ProjectItem[];
  faqs?: FaqItem[];
  translators: TranslatorItem[];
  testimonials: TestimonialItem[];
  promos: PromoCodeItem[];
  orders: OrderItem[];
  clients: ClientItem[];
  paymentLinks: PaymentLinkItem[];
  transactions: TransactionItem[];
  inventory: InventoryItem[];
  attendance: AttendanceRecord[];
  approvals: ApprovalRequestItem[];
  auditLogs: AuditLogItem[];
  notifications: NotificationItem[];
  admins: RoleGrantItem[];
  staff: RoleGrantItem[];
  onSaveClient: (client: ClientItem) => Promise<void>;
  onDeleteClient: (clientId: string) => Promise<void>;
  onUpdateOrder?: (order: OrderItem) => Promise<void>;
  onSaveTranslator: (tr: TranslatorItem) => Promise<void>;
  onResolveApproval: (app: ApprovalRequestItem, decision: 'approved' | 'rejected') => Promise<void>;
  onCreatePaymentLink: (link: PaymentLinkItem) => Promise<void>;
  onOpenCheckout: (linkId: string) => void;
  onSavePromo: (promo: PromoCodeItem) => Promise<void>;
  onAddTransaction: (tx: TransactionItem) => Promise<void>;
  onSaveInventory: (item: InventoryItem) => Promise<void>;
  onSavePricing: (nextPricing: PricingConfig) => Promise<void>;
  onSaveCompany: (nextCompany: CompanyInfo) => Promise<void>;
  onSaveStats?: (nextStats: StatItem[]) => Promise<void>;
  onSaveProjects?: (nextProjects: ProjectItem[]) => Promise<void>;
  onSaveFaqs?: (nextFaqs: FaqItem[]) => Promise<void>;
  onSaveBranches?: (nextBranches: BranchItem[]) => Promise<void>;
  onDeleteTestimonial: (id: string) => Promise<void>;
  onGrantRole: (kind: 'admins' | 'staff', grant: RoleGrantItem) => Promise<void>;
  onRevokeRole: (kind: 'admins' | 'staff', uid: string) => Promise<void>;
  onSendNotification: (notif: NotificationItem) => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminEnterpriseModules: React.FC<EnterpriseModulesProps> = ({
  section,
  lang,
  role,
  staffViewToken,
  initialClientSearch,
  onClearInitialClientSearch,
  company,
  pricing,
  branches,
  stats = [],
  projects = [],
  faqs = [],
  translators,
  testimonials,
  promos,
  orders,
  clients,
  paymentLinks,
  transactions,
  inventory,
  attendance,
  approvals,
  auditLogs,
  notifications,
  admins,
  staff,
  onSaveClient,
  onDeleteClient,
  onUpdateOrder,
  onSaveTranslator,
  onResolveApproval,
  onCreatePaymentLink,
  onOpenCheckout,
  onSavePromo,
  onAddTransaction,
  onSaveInventory,
  onSavePricing,
  onSaveCompany,
  onSaveStats,
  onSaveProjects,
  onSaveFaqs,
  onSaveBranches,
  onDeleteTestimonial,
  onGrantRole,
  onRevokeRole,
  onSendNotification,
  onToast,
}) => {
  const isAr = lang === 'ar';

  // Local forms — Clients CRM
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientNotes, setNewClientNotes] = useState('');
  const [newClientType, setNewClientType] = useState<'individual' | 'company'>('individual');
  const [newClientVip, setNewClientVip] = useState(false);
  const [clientSearch, setClientSearch] = useState('');
  const [clientFilter, setClientFilter] = useState<'all' | 'company' | 'individual' | 'vip'>('all');
  const [clientViewMode, setClientViewMode] = useState<'active' | 'archived'>('active');
  const [editingClient, setEditingClient] = useState<ClientItem | null>(null);
  const [dossierClientId, setDossierClientId] = useState<string | null>(null);
  const [dossierDocTitle, setDossierDocTitle] = useState('');
  const [dossierUploadVisible, setDossierUploadVisible] = useState(false);
  const [dossierUploading, setDossierUploading] = useState(false);
  const [bulkAccessBusy, setBulkAccessBusy] = useState(false);
  const [previewPdf, setPreviewPdf] = useState<PreviewFilePayload | null>(null);

  const [linkOrderCode, setLinkOrderCode] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkAmount, setLinkAmount] = useState('');
  const [gatewayHealth, setGatewayHealth] = useState<{ paymob: boolean; stripe: boolean; fawry: boolean } | null>(null);

  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMin, setPromoMin] = useState('500');

  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txCat, setTxCat] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDesc, setTxDesc] = useState('');

  const [invName, setInvName] = useState('');
  const [invQty, setInvQty] = useState('50');
  const [invMin, setInvMin] = useState('20');

  const [draftPricing, setDraftPricing] = useState<PricingConfig>(pricing);
  const [draftCompany, setDraftCompany] = useState<CompanyInfo>(company);
  const [cmsSubTab, setCmsSubTab] = useState<'company' | 'stats' | 'projects' | 'faqs' | 'branches' | 'testimonials'>('company');
  const [draftStats, setDraftStats] = useState<StatItem[]>(stats);
  const [draftProjects, setDraftProjects] = useState<ProjectItem[]>(projects);
  const [draftFaqs, setDraftFaqs] = useState<FaqItem[]>(faqs);
  const [draftBranches, setDraftBranches] = useState<BranchItem[]>(branches);
  const [cmsSaving, setCmsSaving] = useState(false);

  const [grantUid, setGrantUid] = useState('');
  const [grantEmail, setGrantEmail] = useState('');
  const [grantName, setGrantName] = useState('');
  const [grantKind, setGrantKind] = useState<'staff' | 'admins'>('staff');

  const [notifTitle, setNotifTitle] = useState('');
  const [notifMsg, setNotifMsg] = useState('');

  useEffect(() => setDraftPricing(pricing), [pricing]);
  useEffect(() => setDraftCompany(company), [company]);
  useEffect(() => setDraftStats(stats), [stats]);
  useEffect(() => setDraftProjects(projects), [projects]);
  useEffect(() => setDraftFaqs(faqs), [faqs]);
  useEffect(() => setDraftBranches(branches), [branches]);

  useEffect(() => {
    if (section === 'clients' && initialClientSearch) {
      setClientSearch(initialClientSearch);
      setClientViewMode('active');
      onClearInitialClientSearch?.();
    }
  }, [section, initialClientSearch, onClearInitialClientSearch]);

  useEffect(() => {
    if (section === 'payments') {
      fetch('/api/health')
        .then((r) => r.json())
        .then((d) => d?.gateways && setGatewayHealth(d.gateways))
        .catch(() => {});
    }
  }, [section]);

  // 1. CLIENTS CRM & DEDICATED CLIENT ARCHIVE
  if (section === 'clients') {
    const normalizedClients = clients.map((c, idx) => ({
      ...c,
      clientCode: ensureClientCode(c.clientCode, idx),
    }));
    const nextClientCode = generateNextCode(
      'CLI',
      normalizedClients.map((c) => c.clientCode),
      4,
      true
    );

    const activeClients = normalizedClients.filter((c) => !c.archived);
    const archivedClients = normalizedClients.filter((c) => Boolean(c.archived));
    const currentPool = clientViewMode === 'archived' ? archivedClients : activeClients;

    const q = clientSearch.trim().toLowerCase();
    const filteredClients = currentPool.filter((c) => {
      const matchFilter =
        clientFilter === 'all' ||
        (clientFilter === 'vip' ? c.vip : c.type === clientFilter);
      const matchText =
        !q ||
        c.clientCode.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q);
      return matchFilter && matchText;
    });

    const corporateCount = activeClients.filter((c) => c.type === 'company').length;
    const totalLtv = normalizedClients.reduce((s, c) => s + (c.totalSpent || 0), 0);
    const dossierClient = dossierClientId
      ? normalizedClients.find((c) => c.id === dossierClientId) || null
      : null;

    const getClientOrders = (c: ClientItem) =>
      orders.filter(
        (o) =>
          (o.clientCode && o.clientCode.toLowerCase() === c.clientCode.toLowerCase()) ||
          o.clientName.trim().toLowerCase() === c.name.trim().toLowerCase() ||
          (c.phone && o.clientPhone && c.phone.replace(/\D/g, '') === o.clientPhone.replace(/\D/g, ''))
      );

    const handleDossierFileUpload = async (client: ClientItem, file: File) => {
      setDossierUploading(true);
      try {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('File read error'));
          reader.readAsDataURL(file);
        });
        const res = await fetch('/api/files/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: file.name, dataBase64 }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'Upload failed');

        const allDocCodes = normalizedClients.flatMap((cl) => (cl.documents || []).map((d) => d.docCode));
        const newDoc: ClientDocumentItem = {
          id: `doc-${Date.now()}`,
          docCode: generateNextCode('DOC', allDocCodes, 4, true),
          title: dossierDocTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
          fileName: json.fileName,
          fileUrl: json.url,
          category: 'source',
          uploadedAt: new Date().toISOString().slice(0, 10),
          clientVisible: dossierUploadVisible,
          clientAccessUpdatedAt: new Date().toISOString(),
        };
        await onSaveClient({
          ...client,
          documents: [newDoc, ...(client.documents || [])],
        });
        setDossierDocTitle('');
        setDossierUploadVisible(false);
        onToast(
          isAr
            ? `تم حفظ الملف ${newDoc.docCode} (${dossierUploadVisible ? 'مفتوح للعميل' : 'مغلق عن العميل افتراضياً'})`
            : `File archived as ${newDoc.docCode} (${dossierUploadVisible ? 'Open' : 'Locked'})`,
          'success'
        );
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Upload failed', 'error');
      } finally {
        setDossierUploading(false);
      }
    };

    const handleBulkClientFileAccess = async (client: ClientItem, openAll: boolean) => {
      setBulkAccessBusy(true);
      try {
        const now = new Date().toISOString();
        const docs = client.documents || [];
        if (docs.length > 0) {
          await onSaveClient({
            ...client,
            documents: docs.map((d) => ({ ...d, clientVisible: openAll, clientAccessUpdatedAt: now })),
          });
        }
        if (onUpdateOrder) {
          const linked = getClientOrders(client).filter((o) => o.sourceFileUrl || o.deliverableFileUrl);
          for (const ord of linked) {
            await onUpdateOrder({
              ...ord,
              ...(ord.sourceFileUrl ? { sourceVisibleToClient: openAll } : {}),
              ...(ord.deliverableFileUrl ? { deliverableVisibleToClient: openAll } : {}),
              updatedAt: now,
            });
          }
        }
        onToast(
          openAll
            ? isAr ? `تم فتح جميع ملفات ${client.name} للعميل` : `Opened all files for ${client.name}`
            : isAr ? `تم قفل جميع ملفات ${client.name} وإخفاؤها عن العميل` : `Locked all files for ${client.name}`,
          openAll ? 'success' : 'info'
        );
      } finally {
        setBulkAccessBusy(false);
      }
    };

    return (
      <div className="space-y-6">
        {/* CRM KPI Summary */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: isAr ? 'العملاء النشطون' : 'Active Clients', val: String(activeClients.length) },
            { label: isAr ? 'أرشيف العملاء المحفوظ' : 'Archived Clients', val: String(archivedClients.length) },
            { label: isAr ? 'شركات ومؤسسات B2B' : 'Corporate B2B', val: String(corporateCount) },
            { label: isAr ? 'إجمالي التعاملات' : 'Lifetime Value', val: formatMoney(totalLtv, 'EGP', lang) },
          ].map((stat, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs text-slate-500 font-semibold">{stat.label}</div>
              <div className="text-xl font-black font-mono-num text-[#0B2D4D] mt-1">{stat.val}</div>
            </div>
          ))}
        </div>

        {/* Add New Client Form */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newClientName.trim()) return;
            await onSaveClient({
              id: `cli-${Date.now()}`,
              clientCode: nextClientCode,
              name: newClientName.trim(),
              phone: newClientPhone.trim(),
              email: newClientEmail.trim(),
              type: newClientType,
              vip: newClientVip,
              archived: false,
              totalOrders: 0,
              totalSpent: 0,
              notes: newClientNotes.trim(),
              documents: [],
              createdAt: new Date().toISOString().slice(0, 10),
            });
            setNewClientName('');
            setNewClientPhone('');
            setNewClientEmail('');
            setNewClientNotes('');
            setNewClientVip(false);
          }}
          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-[#0B2D4D] flex items-center gap-2">
                <span>{isAr ? 'تسجيل عميل جديد في قاعدة البيانات' : 'Register New Client'}</span>
                <span className="font-mono-num text-xs font-bold text-[#B68A35]">· {nextClientCode}</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isAr
                  ? 'يتم توليد كود تسلسلي فريد تلقائياً لكل عميل جديد لربطه بكل طلباته وملفات الـ PDF والأرشيف.'
                  : 'Automatically assigns a unique sequential client code linking all orders, PDFs, and archive records.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  'everest-clients.csv',
                  ['ClientCode', 'Name', 'Phone', 'Email', 'Type', 'VIP', 'Status', 'Orders', 'Spent', 'DocsCount', 'Notes'],
                  normalizedClients.map((c) => [
                    c.clientCode,
                    c.name,
                    c.phone,
                    c.email,
                    c.type,
                    c.vip,
                    c.archived ? 'Archived' : 'Active',
                    c.totalOrders,
                    c.totalSpent,
                    (c.documents || []).length,
                    c.notes || '',
                  ])
                )
              }
              className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] inline-flex items-center gap-1 hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              {isAr ? 'تصدير Excel / CSV' : 'Export CSV'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'اسم العميل / المؤسسة *' : 'Client Name *'}</label>
              <input required value={newClientName} onChange={(e) => setNewClientName(e.target.value)} placeholder={isAr ? 'مثال: شركة الشرق للمقاولات' : 'Client or company name'} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'رقم الهاتف / واتساب' : 'Phone / WhatsApp'}</label>
              <input value={newClientPhone} onChange={(e) => setNewClientPhone(e.target.value)} placeholder="+20 10..." className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
              <input type="email" value={newClientEmail} onChange={(e) => setNewClientEmail(e.target.value)} placeholder="client@company.com" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'التصنيف' : 'Segment'}</label>
              <select value={newClientType} onChange={(e) => setNewClientType(e.target.value as 'individual' | 'company')} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                <option value="individual">{isAr ? 'عميل فردي' : 'Individual'}</option>
                <option value="company">{isAr ? 'شركة / مؤسسة B2B' : 'Company B2B'}</option>
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              value={newClientNotes}
              onChange={(e) => setNewClientNotes(e.target.value)}
              placeholder={isAr ? 'ملاحظات (نوع الملفات المعتادة، نسبة الخصم المتفق عليها، السفارة...)' : 'Notes (recurring files, agreed discount, embassy...)'}
              className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
            <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B2D4D] cursor-pointer">
              <input type="checkbox" checked={newClientVip} onChange={(e) => setNewClientVip(e.target.checked)} className="accent-[#B68A35]" />
              {isAr ? 'عميل VIP' : 'VIP Client'}
            </label>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#071E35]">
              <Plus className="w-3.5 h-3.5" />
              {isAr ? 'إضافة العميل بالكود' : 'Add Client'}
            </button>
          </div>
        </form>

        {/* Active vs Archive Switcher + Search & Segment Filter */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Active vs Archive Tabs */}
            <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setClientViewMode('active')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  clientViewMode === 'active' ? 'bg-[#0B2D4D] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span>{isAr ? 'العملاء النشطون' : 'Active Clients'}</span>
                <span className="font-mono-num text-[11px] opacity-80">({activeClients.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setClientViewMode('archived')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  clientViewMode === 'archived' ? 'bg-[#B68A35] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{isAr ? 'أرشيف العملاء' : 'Client Archive'}</span>
                <span className="font-mono-num text-[11px] opacity-80">({archivedClients.length})</span>
              </button>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                value={clientSearch}
                onChange={(e) => setClientSearch(e.target.value)}
                placeholder={isAr ? 'ابحث بكود العميل CLI أو الاسم أو الهاتف...' : 'Search by CLI code, name, phone...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 self-start">
            {(
              [
                { id: 'all', ar: 'الكل', en: 'All' },
                { id: 'company', ar: 'شركات B2B', en: 'Corporate' },
                { id: 'individual', ar: 'أفراد', en: 'Individuals' },
                { id: 'vip', ar: 'VIP', en: 'VIP' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setClientFilter(f.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold ${
                  clientFilter === f.id ? 'bg-[#0B2D4D] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {isAr ? f.ar : f.en}
              </button>
            ))}
          </div>
        </div>

        {/* Clients Directory Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-start">{isAr ? 'كود العميل' : 'Client Code'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'العميل والملاحظات' : 'Client & Notes'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'بيانات التواصل' : 'Contact'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'التصنيف والملفات' : 'Segment & PDFs'}</th>
                <th className="py-3 px-4 text-end">{isAr ? 'الطلبات / التعاملات' : 'Orders / Value'}</th>
                <th className="py-3 px-4 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredClients.map((c) => {
                const cleanPhone = (c.phone || '').replace(/\D/g, '');
                const linkedOrders = getClientOrders(c);
                const orderFilesCount = linkedOrders.reduce(
                  (cnt, o) => cnt + (o.sourceFileUrl ? 1 : 0) + (o.deliverableFileUrl ? 1 : 0),
                  0
                );
                const totalFilesCount = (c.documents || []).length + orderFilesCount;

                return (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(c.clientCode);
                          onToast(isAr ? `تم نسخ كود العميل ${c.clientCode}` : `Copied ${c.clientCode}`, 'info');
                        }}
                        className="inline-flex items-center gap-1 font-mono-num font-extrabold text-[#0B2D4D] hover:text-[#B68A35]"
                        title={isAr ? 'نسخ الكود' : 'Copy Code'}
                      >
                        <span>{c.clientCode}</span>
                        <Copy className="w-3 h-3 opacity-60" />
                      </button>
                      {c.archived && c.archivedAt && (
                        <div className="text-[10px] text-amber-700 font-mono-num mt-0.5">
                          {isAr ? 'أرشيف:' : 'Arch:'} {c.archivedAt}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span>{c.name}</span>
                        {c.vip && <span className="text-[11px] font-extrabold text-[#B68A35]">VIP ★</span>}
                      </div>
                      {c.notes && <div className="text-[11px] text-slate-500 mt-0.5">{c.notes}</div>}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono-num text-slate-700">{c.phone || '—'}</div>
                      {c.email && <div className="text-[11px] text-slate-500">{c.email}</div>}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-slate-700 font-semibold">
                        {c.type === 'company' ? (isAr ? 'شركات B2B' : 'Corporate') : isAr ? 'أفراد' : 'Individual'}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500">
                        {totalFilesCount} {isAr ? 'ملف PDF / مستند' : 'PDF / docs'}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-end font-mono-num">
                      <div className="font-bold text-[#0B2D4D]">{formatMoney(c.totalSpent, 'EGP', lang)}</div>
                      <div className="text-[11px] text-slate-500">{Math.max(c.totalOrders, linkedOrders.length)} {isAr ? 'طلب' : 'orders'}</div>
                    </td>
                    <td className="py-3.5 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDossierClientId(c.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B2D4D] text-white text-[11px] font-bold hover:bg-[#071E35]"
                          title={isAr ? 'فتح ملف العميل والـ PDF' : 'Open Client Dossier & PDFs'}
                        >
                          <FolderOpen className="w-3.5 h-3.5" />
                          {isAr ? 'الملف والـ PDF' : 'Dossier'}
                        </button>
                        {cleanPhone && (
                          <a
                            href={`https://wa.me/${cleanPhone}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingClient(c)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title={isAr ? 'تعديل' : 'Edit'}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveClient({
                              ...c,
                              archived: !c.archived,
                              archivedAt: !c.archived ? new Date().toISOString().slice(0, 10) : '',
                            })
                          }
                          className={`p-1.5 rounded-lg border transition ${
                            c.archived
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                          title={c.archived ? (isAr ? 'استعادة من الأرشيف' : 'Restore Client') : isAr ? 'نقل لأرشيف العملاء' : 'Archive Client'}
                        >
                          {c.archived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        {role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => onDeleteClient(c.id)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title={isAr ? 'حذف نهائي' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredClients.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-400">
                    {clientViewMode === 'archived'
                      ? isAr ? 'لا يوجد عملاء في الأرشيف مطابقون للبحث' : 'No archived clients match your search'
                      : isAr ? 'لا يوجد عملاء نشطون مطابقون للبحث' : 'No active clients match your search'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Client Dossier & PDF Archive Modal */}
        {dossierClient && (
          <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl my-6">
              <div className="px-6 py-4 bg-[#071E35] text-white flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs font-mono-num text-[#E8C983]">
                    <span>{dossierClient.clientCode}</span>
                    {dossierClient.archived && (
                      <span>· {isAr ? 'مؤرشف (بيانات محفوظة بالكامل)' : 'ARCHIVED RECORD'}</span>
                    )}
                  </div>
                  <h3 className="text-base font-extrabold mt-0.5">{dossierClient.name}</h3>
                  <div className="text-xs text-slate-300 font-mono-num mt-0.5">
                    {dossierClient.phone || '—'} {dossierClient.email ? `· ${dossierClient.email}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveClient({
                        ...dossierClient,
                        archived: !dossierClient.archived,
                        archivedAt: !dossierClient.archived ? new Date().toISOString().slice(0, 10) : '',
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
                  >
                    {dossierClient.archived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    {dossierClient.archived ? (isAr ? 'استعادة للنشط' : 'Restore') : isAr ? 'أرشفة العميل' : 'Archive'}
                  </button>
                  <button type="button" onClick={() => setDossierClientId(null)} className="p-1.5 text-slate-300 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-6 max-h-[78vh] overflow-y-auto text-xs">
                {/* Upload New PDF into Client Dossier */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block font-bold text-slate-700 mb-1">
                        {isAr ? 'إرفاق PDF أو مستند جديد لملف العميل' : 'Attach New PDF / File to Client Dossier'}
                      </label>
                      <input
                        value={dossierDocTitle}
                        onChange={(e) => setDossierDocTitle(e.target.value)}
                        placeholder={isAr ? 'عنوان الملف (مثال: جواز سفر، عقد، كشف درجات PDF)' : 'Document title (e.g. Passport, Contract PDF)'}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white font-bold cursor-pointer shrink-0">
                      <FileUp className="w-4 h-4" />
                      {dossierUploading ? (isAr ? 'جاري الرفع...' : 'Uploading...') : isAr ? 'رفع PDF للملف' : 'Upload PDF'}
                      <input
                        type="file"
                        className="hidden"
                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                        disabled={dossierUploading}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleDossierFileUpload(dossierClient, f);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B2D4D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dossierUploadVisible}
                      onChange={(e) => setDossierUploadVisible(e.target.checked)}
                      className="accent-emerald-700"
                    />
                    {isAr
                      ? 'فتح الملف للعميل فوراً عند الرفع (اتركه غير محدد ليبقى مغلقاً عن العميل)'
                      : 'Open to client immediately upon upload (default is locked)'}
                  </label>
                </div>

                {/* Client Documents + Order PDFs + Client Visibility Control Bar */}
                {(() => {
                  const dossierOrders = getClientOrders(dossierClient);
                  const dossierDocs = dossierClient.documents || [];
                  const orderFileCount = dossierOrders.reduce(
                    (acc, o) => acc + (o.sourceFileUrl ? 1 : 0) + (o.deliverableFileUrl ? 1 : 0),
                    0
                  );
                  const totalFiles = dossierDocs.length + orderFileCount;
                  const openDocsCount = dossierDocs.filter((d) => d.clientVisible === true).length;
                  const openOrderFilesCount = dossierOrders.reduce(
                    (acc, o) =>
                      acc +
                      (o.sourceFileUrl && o.sourceVisibleToClient === true ? 1 : 0) +
                      (o.deliverableFileUrl && o.deliverableVisibleToClient === true ? 1 : 0),
                    0
                  );
                  const openFiles = openDocsCount + openOrderFilesCount;

                  return (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-[#071E35]/5 border border-[#0B2D4D]/15">
                        <div>
                          <h4 className="text-sm font-extrabold text-[#0B2D4D]">
                            {isAr ? 'التحكم في صلاحية رؤية العميل لملفاته' : 'Client File Visibility Control'}
                          </h4>
                          <div className="text-[11px] text-slate-600 mt-0.5 font-semibold">
                            {isAr
                              ? `مفتوح للعميل حالياً: ${openFiles} من أصل ${totalFiles} ملف — لا يرى العميل سوى الملفات المفتوحة فقط.`
                              : `Currently open to client: ${openFiles} of ${totalFiles} files — locked files are hidden & blocked.`}
                          </div>
                        </div>
                        {totalFiles > 0 && (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={bulkAccessBusy}
                              onClick={() => handleBulkClientFileAccess(dossierClient, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white font-bold hover:bg-emerald-800 disabled:opacity-50"
                            >
                              <Unlock className="w-3.5 h-3.5" />
                              {isAr ? 'فتح الكل للعميل' : 'Open All'}
                            </button>
                            <button
                              type="button"
                              disabled={bulkAccessBusy}
                              onClick={() => handleBulkClientFileAccess(dossierClient, false)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white font-bold hover:bg-amber-700 disabled:opacity-50"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              {isAr ? 'قفل الكل عن العميل' : 'Lock All'}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                        {dossierDocs.map((doc) => {
                          const dlUrl = withFileAccessParams(doc.fileUrl, { download: true, staffViewToken });
                          const isOpen = doc.clientVisible === true;
                          return (
                            <div key={doc.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
                              <div className="min-w-0 flex items-center gap-2.5">
                                <FileText className="w-4 h-4 text-[#B68A35] shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">{doc.title}</div>
                                  <div className="text-[11px] font-mono-num text-slate-500 truncate">
                                    {doc.docCode} · {doc.fileName} · {doc.uploadedAt}
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextOpen = !isOpen;
                                    await onSaveClient({
                                      ...dossierClient,
                                      documents: dossierDocs.map((d) =>
                                        d.id === doc.id
                                          ? { ...d, clientVisible: nextOpen, clientAccessUpdatedAt: new Date().toISOString() }
                                          : d
                                      ),
                                    });
                                    onToast(
                                      nextOpen
                                        ? isAr ? `تم فتح الملف ${doc.docCode} للعميل` : `Opened ${doc.docCode} to client`
                                        : isAr ? `تم قفل الملف ${doc.docCode} عن العميل` : `Locked ${doc.docCode} from client`,
                                      nextOpen ? 'success' : 'info'
                                    );
                                  }}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold transition ${
                                    isOpen
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                      : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                  }`}
                                >
                                  {isOpen ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                  {isOpen ? (isAr ? 'مفتوح للعميل' : 'Open') : isAr ? 'مغلق عن العميل' : 'Locked'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewPdf({
                                      title: doc.title,
                                      fileName: doc.fileName,
                                      fileUrl: doc.fileUrl,
                                      docCode: doc.docCode,
                                      clientName: dossierClient.name,
                                      clientCode: dossierClient.clientCode,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B2D4D] text-white font-bold hover:bg-[#071E35]"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  {isAr ? 'معاينة' : 'Preview'}
                                </button>
                                <a
                                  href={dlUrl}
                                  download={doc.fileName}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold hover:bg-slate-50"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  {isAr ? 'تحميل' : 'Download'}
                                </a>
                                {role === 'admin' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onSaveClient({
                                        ...dossierClient,
                                        documents: dossierDocs.filter((d) => d.id !== doc.id),
                                      })
                                    }
                                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                    title={isAr ? 'حذف الملف' : 'Remove'}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}

                        {/* Linked Order PDFs with per-file Open/Lock toggle */}
                        {dossierOrders
                          .filter((o) => o.sourceFileUrl || o.deliverableFileUrl)
                          .map((o) => (
                            <React.Fragment key={`ord-files-${o.id}`}>
                              {o.sourceFileUrl && (
                                <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
                                  <div className="min-w-0 flex items-center gap-2.5">
                                    <FileText className="w-4 h-4 text-sky-700 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-900 truncate">
                                        {isAr ? 'ملف العميل للطلب:' : 'Order Source:'} {o.title}
                                      </div>
                                      <div className="text-[11px] font-mono-num text-slate-500 truncate">
                                        {o.trackingCode} · {o.sourceFileName || 'source.pdf'}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    {onUpdateOrder && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateOrder({
                                            ...o,
                                            sourceVisibleToClient: !(o.sourceVisibleToClient === true),
                                            updatedAt: new Date().toISOString(),
                                          })
                                        }
                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold transition ${
                                          o.sourceVisibleToClient === true
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                            : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                        }`}
                                      >
                                        {o.sourceVisibleToClient === true ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                        {o.sourceVisibleToClient === true
                                          ? isAr ? 'مفتوح للعميل' : 'Open'
                                          : isAr ? 'مغلق عن العميل' : 'Locked'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPdf({
                                          title: o.title,
                                          fileName: o.sourceFileName || `${o.trackingCode}.pdf`,
                                          fileUrl: o.sourceFileUrl!,
                                          docCode: o.trackingCode,
                                          clientName: dossierClient.name,
                                          clientCode: dossierClient.clientCode,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B2D4D] text-white font-bold"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      {isAr ? 'معاينة' : 'Preview'}
                                    </button>
                                    <a
                                      href={withFileAccessParams(o.sourceFileUrl, { download: true, staffViewToken })}
                                      download={o.sourceFileName}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold bg-white"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      {isAr ? 'تحميل' : 'Download'}
                                    </a>
                                  </div>
                                </div>
                              )}
                              {o.deliverableFileUrl && (
                                <div className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50/40">
                                  <div className="min-w-0 flex items-center gap-2.5">
                                    <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
                                    <div className="min-w-0">
                                      <div className="font-bold text-slate-900 truncate">
                                        {isAr ? 'النسخة النهائية المعتمدة:' : 'Certified Deliverable:'} {o.title}
                                      </div>
                                      <div className="text-[11px] font-mono-num text-slate-500 truncate">
                                        {o.trackingCode} · {o.deliverableFileName || 'certified.pdf'}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    {onUpdateOrder && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onUpdateOrder({
                                            ...o,
                                            deliverableVisibleToClient: !(o.deliverableVisibleToClient === true),
                                            updatedAt: new Date().toISOString(),
                                          })
                                        }
                                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold transition ${
                                          o.deliverableVisibleToClient === true
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                            : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                                        }`}
                                      >
                                        {o.deliverableVisibleToClient === true ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                        {o.deliverableVisibleToClient === true
                                          ? isAr ? 'مفتوح للعميل' : 'Open'
                                          : isAr ? 'مغلق عن العميل' : 'Locked'}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPdf({
                                          title: o.title,
                                          fileName: o.deliverableFileName || `${o.trackingCode}-certified.pdf`,
                                          fileUrl: o.deliverableFileUrl!,
                                          docCode: o.trackingCode,
                                          clientName: dossierClient.name,
                                          clientCode: dossierClient.clientCode,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      {isAr ? 'معاينة' : 'Preview'}
                                    </button>
                                    <a
                                      href={withFileAccessParams(o.deliverableFileUrl, { download: true, staffViewToken })}
                                      download={o.deliverableFileName}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold bg-white"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      {isAr ? 'تحميل' : 'Download'}
                                    </a>
                                  </div>
                                </div>
                              )}
                            </React.Fragment>
                          ))}

                        {totalFiles === 0 && (
                          <div className="p-6 text-center text-slate-400">
                            {isAr ? 'لا توجد ملفات PDF مرفقة لهذا العميل بعد' : 'No PDF files attached to this client yet'}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Linked Orders History */}
                <div className="space-y-2.5">
                  <h4 className="text-sm font-extrabold text-[#0B2D4D]">
                    {isAr ? 'سجل طلبات العميل التاريخية' : 'Client Order History'}
                  </h4>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
                    {getClientOrders(dossierClient).map((o) => (
                      <div key={o.id} className="p-3.5 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0">
                          <div className="font-mono-num text-[11px] font-bold text-[#0B2D4D]">
                            {o.trackingCode} · {stageLabel(o.stage, lang)} · {o.dueDate}
                          </div>
                          <div className="font-bold text-slate-900 truncate mt-0.5">{o.title}</div>
                        </div>
                        <div className="text-end font-mono-num shrink-0">
                          <div className="font-extrabold text-[#0B2D4D]">{formatMoney(o.totalAmount, o.currency, lang)}</div>
                          <div className="text-[11px] text-emerald-700">{isAr ? 'مدفوع:' : 'Paid:'} {formatMoney(o.paidAmount, o.currency, lang)}</div>
                        </div>
                      </div>
                    ))}
                    {getClientOrders(dossierClient).length === 0 && (
                      <div className="p-5 text-center text-slate-400">
                        {isAr ? 'لا توجد طلبات مسجلة مرتبطة بهذا العميل حتى الآن' : 'No linked orders yet'}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Edit Client Modal */}
        {editingClient && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await onSaveClient(editingClient);
                setEditingClient(null);
              }}
              className="bg-white border border-slate-200 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl"
            >
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-mono-num font-bold text-[#B68A35]">{editingClient.clientCode}</div>
                  <h3 className="font-bold text-sm text-[#0B2D4D]">{isAr ? 'تعديل بيانات العميل' : 'Edit Client'}</h3>
                </div>
                <button type="button" onClick={() => setEditingClient(null)} className="text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isAr ? 'الاسم' : 'Name'}</label>
                  <input required value={editingClient.name} onChange={(e) => setEditingClient({ ...editingClient, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'الهاتف' : 'Phone'}</label>
                    <input value={editingClient.phone} onChange={(e) => setEditingClient({ ...editingClient, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                    <input value={editingClient.email} onChange={(e) => setEditingClient({ ...editingClient, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <select value={editingClient.type} onChange={(e) => setEditingClient({ ...editingClient, type: e.target.value as 'individual' | 'company' })} className="px-3 py-2 rounded-xl border border-slate-300 bg-white">
                    <option value="individual">{isAr ? 'أفراد' : 'Individual'}</option>
                    <option value="company">{isAr ? 'شركات B2B' : 'Company B2B'}</option>
                  </select>
                  <label className="inline-flex items-center gap-2 font-bold text-[#0B2D4D]">
                    <input type="checkbox" checked={editingClient.vip} onChange={(e) => setEditingClient({ ...editingClient, vip: e.target.checked })} className="accent-[#B68A35]" />
                    VIP
                  </label>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">{isAr ? 'ملاحظات' : 'Notes'}</label>
                  <textarea rows={2} value={editingClient.notes || ''} onChange={(e) => setEditingClient({ ...editingClient, notes: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setEditingClient(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600">{isAr ? 'إلغاء' : 'Cancel'}</button>
                  <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white font-bold">{isAr ? 'حفظ التعديل' : 'Save'}</button>
                </div>
              </div>
            </form>
          </div>
        )}

        <PdfPreviewModal
          file={previewPdf}
          lang={lang}
          staffViewToken={staffViewToken}
          onClose={() => setPreviewPdf(null)}
        />
      </div>
    );
  }

  // 2. TRANSLATORS & PAYROLL
  if (section === 'translators') {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {translators.map((tr) => {
          const due = Math.max(0, tr.totalEarned - tr.totalPaid);
          return (
            <div key={tr.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-[#0B2D4D]">{isAr ? tr.nameAr : tr.nameEn}</h3>
                  <p className="text-xs text-slate-500">{isAr ? tr.specialtyAr : tr.specialtyEn} · {tr.languages}</p>
                </div>
                {role === 'admin' && (
                  <button
                    type="button"
                    onClick={() => onSaveTranslator({ ...tr, available: !tr.available })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${tr.available ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                  >
                    {tr.available ? (isAr ? 'متاح' : 'Available') : isAr ? 'مشغول' : 'Busy'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs bg-slate-50 p-3 rounded-xl font-mono-num">
                <div>
                  <div className="text-slate-400">{isAr ? 'المكتسب' : 'Earned'}</div>
                  <div className="font-bold text-slate-800">{formatMoney(tr.totalEarned, 'EGP', lang)}</div>
                </div>
                <div>
                  <div className="text-slate-400">{isAr ? 'المدفوع' : 'Paid'}</div>
                  <div className="font-bold text-emerald-700">{formatMoney(tr.totalPaid, 'EGP', lang)}</div>
                </div>
                <div>
                  <div className="text-slate-400">{isAr ? 'المتبقي' : 'Payable'}</div>
                  <div className="font-bold text-amber-700">{formatMoney(due, 'EGP', lang)}</div>
                </div>
              </div>
              {role === 'admin' && due > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await onSaveTranslator({ ...tr, totalPaid: tr.totalEarned });
                    await onAddTransaction({
                      id: `tx-${Date.now()}`,
                      type: 'expense',
                      category: 'مستحقات مترجمين',
                      amount: due,
                      currency: 'EGP',
                      method: 'Bank Transfer',
                      description: `تسوية أتعاب المترجم ${tr.nameAr}`,
                      date: new Date().toISOString().slice(0, 10),
                    });
                  }}
                  className="w-full py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                >
                  {isAr ? `تسوية المستحق (${formatMoney(due, 'EGP', lang)})` : `Settle Payout (${formatMoney(due, 'EGP', lang)})`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // 3. MAKER-CHECKER APPROVALS
  if (section === 'approvals') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 font-bold text-sm text-[#0B2D4D]">
          {isAr ? 'مركز اعتمادات الإدارة (Maker-Checker)' : 'Maker-Checker Approval Center'}
        </div>
        <div className="divide-y divide-slate-100">
          {approvals.map((app) => (
            <div key={app.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono-num text-slate-500">
                  {app.actionType} · {app.requesterName} · {app.createdAt?.slice(0, 10)}
                </div>
                <div className="text-sm font-bold text-slate-900">{app.summary}</div>
                <div className="text-xs font-semibold text-slate-500">{isAr ? 'الحالة:' : 'Status:'} {app.status}</div>
              </div>
              {role === 'admin' && app.status === 'pending' && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onResolveApproval(app, 'approved')}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isAr ? 'اعتماد وتنفيذ' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onResolveApproval(app, 'rejected')}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-red-200 text-red-700 text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" />
                    {isAr ? 'رفض' : 'Reject'}
                  </button>
                </div>
              )}
            </div>
          ))}
          {approvals.length === 0 && (
            <div className="py-12 text-center text-xs text-slate-400">
              {isAr ? 'لا توجد طلبات اعتماد معلقة' : 'No pending approval requests'}
            </div>
          )}
        </div>
      </div>
    );
  }

  // 4. PAYMENT LINKS & SERVER GATEWAY STATUS
  if (section === 'payments') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { name: 'Paymob Egypt', active: gatewayHealth?.paymob },
            { name: 'Stripe Global', active: gatewayHealth?.stripe },
            { name: 'FawryPay Egypt', active: gatewayHealth?.fawry },
          ].map((gw) => (
            <div key={gw.name} className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[#0B2D4D]">{gw.name}</div>
                <div className="text-xs text-slate-500">
                  {gw.active ? (isAr ? 'مفعل عبر متغيرات الخادم' : 'Configured via server env') : isAr ? 'وضع التحقق التفاعلي' : 'Interactive verification mode'}
                </div>
              </div>
              <span className={`text-xs font-bold ${gw.active ? 'text-emerald-700' : 'text-amber-700'}`}>
                {gw.active ? 'LIVE' : 'READY'}
              </span>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!linkOrderCode.trim() || !linkAmount) return;
            const id = `PAY-${Date.now().toString().slice(-6)}`;
            await onCreatePaymentLink({
              id,
              orderCode: linkOrderCode.trim().toUpperCase(),
              title: linkTitle.trim() || `سداد طلب ${linkOrderCode.trim()}`,
              amount: Number(linkAmount) || 0,
              currency: 'EGP',
              status: 'pending',
              createdAt: new Date().toISOString(),
            });
            setLinkOrderCode('');
            setLinkTitle('');
            setLinkAmount('');
          }}
          className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-end gap-3"
        >
          <div className="w-40">
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'كود الطلب' : 'Order Code'}</label>
            <input required value={linkOrderCode} onChange={(e) => setLinkOrderCode(e.target.value)} placeholder="EV-2026-1001" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
          </div>
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'البيان' : 'Title'}</label>
            <input value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} placeholder={isAr ? 'سداد رسوم الترجمة والختم' : 'Translation balance'} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          </div>
          <div className="w-32">
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'المبلغ (ج.م)' : 'Amount (EGP)'}</label>
            <input required type="number" min={1} value={linkAmount} onChange={(e) => setLinkAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
          </div>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold inline-flex items-center gap-1.5">
            <Plus className="w-3.5 h-3.5" />
            {isAr ? 'إنشاء رابط دفع' : 'Create Link'}
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {paymentLinks.map((l) => {
            const shareUrl = `${window.location.origin}/?pay=${encodeURIComponent(l.id)}`;
            return (
              <div key={l.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-mono-num font-bold text-[#0B2D4D]">
                    {l.id} · {l.orderCode} · {l.status.toUpperCase()}
                  </div>
                  <div className="text-slate-700 font-semibold mt-0.5">{l.title}</div>
                  {l.verificationCode && (
                    <div className="font-mono-num text-emerald-700 mt-0.5">{l.verificationCode} · {l.reference}</div>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num font-extrabold text-sm text-[#0B2D4D]">
                    {formatMoney(l.amount, l.currency, lang)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(shareUrl);
                      onToast(isAr ? 'تم نسخ رابط الدفع' : 'Checkout link copied', 'info');
                    }}
                    className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    title="Copy URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCheckout(l.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#B68A35] text-white font-bold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {isAr ? 'فتح الصفحة' : 'Open'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 5. PROMOS MANAGER
  if (section === 'promos') {
    return (
      <div className="space-y-6">
        {role === 'admin' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!promoCode.trim()) return;
              const clean = promoCode.trim().toUpperCase();
              await onSavePromo({
                id: `promo-${clean.toLowerCase()}`,
                code: clean,
                type: promoType,
                value: Number(promoValue) || 10,
                minAmount: Number(promoMin) || 0,
                active: true,
                uses: 0,
                labelAr: promoType === 'percent' ? `خصم ${promoValue}%` : `خصم ${promoValue} ج.م`,
                labelEn: promoType === 'percent' ? `${promoValue}% Discount` : `${promoValue} EGP Credit`,
              });
              setPromoCode('');
            }}
            className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-end gap-3"
          >
            <div className="w-40">
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'الكود' : 'Code'}</label>
              <input required value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="SUMMER20" className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num uppercase" />
            </div>
            <select value={promoType} onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              <option value="percent">{isAr ? 'نسبة مئوية %' : 'Percent %'}</option>
              <option value="fixed">{isAr ? 'مبلغ ثابت (ج.م)' : 'Fixed EGP'}</option>
            </select>
            <div className="w-24">
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'القيمة' : 'Value'}</label>
              <input type="number" min={1} value={promoValue} onChange={(e) => setPromoValue(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            </div>
            <div className="w-28">
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'الحد الأدنى' : 'Min EGP'}</label>
              <input type="number" min={0} value={promoMin} onChange={(e) => setPromoMin(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold">
              {isAr ? 'حفظ الكود' : 'Save Code'}
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {promos.map((p) => (
            <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center justify-between">
              <div>
                <div className="text-base font-black font-mono-num text-[#0B2D4D]">{p.code}</div>
                <div className="text-xs text-slate-500 mt-0.5">{isAr ? p.labelAr : p.labelEn}</div>
                <div className="text-[11px] font-mono-num text-slate-400 mt-1">Min: {p.minAmount} EGP</div>
              </div>
              {role === 'admin' && (
                <button
                  type="button"
                  onClick={() => onSavePromo({ ...p, active: !p.active })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold ${p.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                >
                  {p.active ? (isAr ? 'مفعّل' : 'Active') : isAr ? 'متوقف' : 'Paused'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  // 6. FINANCE & TREASURY LEDGER
  if (section === 'finance') {
    const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-xs text-slate-500">{isAr ? 'إجمالي المقبوضات' : 'Total Income'}</div>
            <div className="text-xl font-black font-mono-num text-emerald-700 mt-1">{formatMoney(income, 'EGP', lang)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-xs text-slate-500">{isAr ? 'إجمالي المصروفات' : 'Total Expenses'}</div>
            <div className="text-xl font-black font-mono-num text-red-700 mt-1">{formatMoney(expense, 'EGP', lang)}</div>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="text-xs text-slate-500">{isAr ? 'صافي الخزينة' : 'Net Balance'}</div>
            <div className="text-xl font-black font-mono-num text-[#0B2D4D] mt-1">{formatMoney(income - expense, 'EGP', lang)}</div>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!txAmount || !txDesc.trim()) return;
            await onAddTransaction({
              id: `tx-${Date.now()}`,
              type: txType,
              category: txCat.trim() || (txType === 'income' ? 'تحصيل مباشر' : 'مصروفات تشغيل'),
              amount: Number(txAmount) || 0,
              currency: 'EGP',
              method: 'Cash',
              description: txDesc.trim(),
              date: new Date().toISOString().slice(0, 10),
            });
            setTxAmount('');
            setTxDesc('');
          }}
          className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-end gap-3"
        >
          <select value={txType} onChange={(e) => setTxType(e.target.value as 'income' | 'expense')} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
            <option value="income">{isAr ? 'إيراد +' : 'Income +'}</option>
            <option value="expense">{isAr ? 'مصروف -' : 'Expense -'}</option>
          </select>
          <input value={txCat} onChange={(e) => setTxCat(e.target.value)} placeholder={isAr ? 'البند (إيجار / ورق / تحصيل)' : 'Category'} className="w-40 px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          <input required type="number" min={1} value={txAmount} onChange={(e) => setTxAmount(e.target.value)} placeholder={isAr ? 'المبلغ' : 'Amount'} className="w-28 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
          <input required value={txDesc} onChange={(e) => setTxDesc(e.target.value)} placeholder={isAr ? 'الوصف التفصيلي' : 'Description'} className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold">{isAr ? 'قيد بالخزينة' : 'Post Entry'}</button>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'everest-treasury.csv',
                ['Date', 'Type', 'Category', 'Amount', 'Method', 'Description'],
                transactions.map((t) => [t.date, t.type, t.category, t.amount, t.method, t.description])
              )
            }
            className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D]"
          >
            CSV
          </button>
        </form>

        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'البند' : 'Category'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الوصف' : 'Description'}</th>
                <th className="py-3 px-4 text-end">{isAr ? 'المبلغ' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((t) => (
                <tr key={t.id}>
                  <td className="py-3 px-4 font-mono-num text-slate-500">{t.date}</td>
                  <td className="py-3 px-4 font-semibold text-slate-800">{t.category}</td>
                  <td className="py-3 px-4 text-slate-600">{t.description}</td>
                  <td className={`py-3 px-4 text-end font-mono-num font-bold ${t.type === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>
                    {t.type === 'income' ? '+' : '-'}{formatMoney(t.amount, t.currency, lang)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 7. INVENTORY & BRANCHES
  if (section === 'inventory') {
    return (
      <div className="space-y-6">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!invName.trim()) return;
            await onSaveInventory({
              id: `inv-${Date.now()}`,
              nameAr: invName.trim(),
              nameEn: invName.trim(),
              branchId: branches[0]?.id || 'br-mohandessin',
              quantity: Number(invQty) || 0,
              minStock: Number(invMin) || 10,
              unit: isAr ? 'وحدة' : 'unit',
              updatedAt: new Date().toISOString().slice(0, 10),
            });
            setInvName('');
          }}
          className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-end gap-3"
        >
          <input required value={invName} onChange={(e) => setInvName(e.target.value)} placeholder={isAr ? 'اسم الصنف (ورق مائي، أختام، حافظات)' : 'Item Name'} className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-slate-300 text-xs" />
          <input type="number" value={invQty} onChange={(e) => setInvQty(e.target.value)} placeholder="Qty" className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
          <input type="number" value={invMin} onChange={(e) => setInvMin(e.target.value)} placeholder="Min" className="w-24 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold">{isAr ? 'إضافة للمخزون' : 'Add Stock'}</button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {inventory.map((item) => {
            const low = item.quantity <= item.minStock;
            return (
              <div key={item.id} className={`bg-white border rounded-2xl p-5 space-y-3 ${low ? 'border-amber-400' : 'border-slate-200'}`}>
                <div className="text-sm font-bold text-[#0B2D4D]">{isAr ? item.nameAr : item.nameEn}</div>
                <div className="flex items-center justify-between text-xs font-mono-num">
                  <span className={low ? 'text-amber-700 font-bold' : 'text-slate-600'}>
                    {item.quantity} {item.unit} {low ? (isAr ? '· مخزون منخفض' : '· Low Stock') : ''}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button type="button" onClick={() => onSaveInventory({ ...item, quantity: Math.max(0, item.quantity - 10) })} className="px-2 py-1 rounded bg-slate-100 font-bold">-10</button>
                    <button type="button" onClick={() => onSaveInventory({ ...item, quantity: item.quantity + 50 })} className="px-2 py-1 rounded bg-[#0B2D4D] text-white font-bold">+50</button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 8. DYNAMIC PRICING CONFIG + VOLUME DISCOUNT TIERS
  if (section === 'pricing') {
    const tiers = draftPricing.volumeTiers || [];
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6 max-w-4xl">
        <div>
          <h3 className="text-base font-extrabold text-[#0B2D4D]">{isAr ? 'إعدادات التسعير الديناميكي وشرائح الخصم (متزامنة مع الحاسبة)' : 'Dynamic Pricing & Volume Tiers'}</h3>
          <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'أي تعديل يُحفظ هنا ينعكس فوراً على حاسبة الأسعار في الموقع ونقطة البيع.' : 'Changes sync immediately to the live public calculator and POS desk.'}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {Object.entries(draftPricing.baseRates).map(([k, v]) => (
            <div key={k}>
              <label className="block text-xs font-bold text-slate-600 mb-1 uppercase">{k} (EGP)</label>
              <input
                type="number"
                value={v}
                onChange={(e) =>
                  setDraftPricing((prev) => ({
                    ...prev,
                    baseRates: { ...prev.baseRates, [k]: Number(e.target.value) || 0 },
                  }))
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num"
              />
            </div>
          ))}
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'رسوم الختم المعتمد' : 'Stamp Fee (EGP)'}</label>
            <input type="number" value={draftPricing.stampFee} onChange={(e) => setDraftPricing((p) => ({ ...p, stampFee: Number(e.target.value) || 0 }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'رسوم التوثيق' : 'Notary Fee (EGP)'}</label>
            <input type="number" value={draftPricing.notaryFee} onChange={(e) => setDraftPricing((p) => ({ ...p, notaryFee: Number(e.target.value) || 0 }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'كلمات الصفحة القياسية' : 'Words / Page'}</label>
            <input type="number" min={100} value={draftPricing.wordsPerPage || 250} onChange={(e) => setDraftPricing((p) => ({ ...p, wordsPerPage: Math.max(100, Number(e.target.value) || 250) }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num" />
          </div>
        </div>

        {/* Editable Volume Discount Tiers */}
        <div className="pt-5 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'شرائح خصم الكميات (عدد الصفحات)' : 'Volume Discount Tiers'}
              </h4>
              <p className="text-[11px] text-slate-500">
                {isAr ? 'خصومات تلقائية للعملاء عند تجاوز عدد صفحات محدد في الحاسبة.' : 'Automatic calculator discounts when page count reaches threshold.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setDraftPricing((p) => ({
                  ...p,
                  volumeTiers: [
                    ...(p.volumeTiers || []),
                    { minPages: 25, discountPercent: 10, labelAr: 'خصم الكميات (25+ صفحة)', labelEn: 'Volume Discount (25+ pages)' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {isAr ? 'إضافة شريحة' : 'Add Tier'}
            </button>
          </div>

          <div className="space-y-2.5">
            {tiers.map((tier, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{isAr ? 'من صفحة' : 'Min Pages'}</label>
                  <input
                    type="number"
                    min={1}
                    value={tier.minPages}
                    onChange={(e) =>
                      setDraftPricing((p) => ({
                        ...p,
                        volumeTiers: (p.volumeTiers || []).map((t, i) =>
                          i === idx ? { ...t, minPages: Math.max(1, Number(e.target.value) || 1) } : t
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{isAr ? 'الخصم %' : 'Discount %'}</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={tier.discountPercent}
                    onChange={(e) =>
                      setDraftPricing((p) => ({
                        ...p,
                        volumeTiers: (p.volumeTiers || []).map((t, i) =>
                          i === idx ? { ...t, discountPercent: Math.min(60, Math.max(0, Number(e.target.value) || 0)) } : t
                        ),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{isAr ? 'التسمية بالعربية' : 'Arabic Label'}</label>
                  <input
                    value={tier.labelAr}
                    onChange={(e) =>
                      setDraftPricing((p) => ({
                        ...p,
                        volumeTiers: (p.volumeTiers || []).map((t, i) => (i === idx ? { ...t, labelAr: e.target.value } : t)),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">{isAr ? 'التسمية بالإنجليزية' : 'English Label'}</label>
                  <input
                    value={tier.labelEn}
                    onChange={(e) =>
                      setDraftPricing((p) => ({
                        ...p,
                        volumeTiers: (p.volumeTiers || []).map((t, i) => (i === idx ? { ...t, labelEn: e.target.value } : t)),
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                  />
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftPricing((p) => ({
                        ...p,
                        volumeTiers: (p.volumeTiers || []).filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                    title={isAr ? 'حذف الشريحة' : 'Remove Tier'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {tiers.length === 0 && (
              <div className="text-xs text-slate-400 text-center py-4 border border-dashed border-slate-200 rounded-xl">
                {isAr ? 'لا توجد شرائح خصم مضافة حالياً' : 'No volume tiers configured'}
              </div>
            )}
          </div>
        </div>

        {role === 'admin' && (
          <button
            type="button"
            onClick={() => onSavePricing(draftPricing)}
            className="px-6 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
          >
            {isAr ? 'حفظ ومزامنة الأسعار والشرائح الآن' : 'Save & Sync Live Pricing'}
          </button>
        )}
      </div>
    );
  }

  // 9. EXPANDED LIVE WEBSITE CMS (6 SUB-TABS)
  if (section === 'cms') {
    const cmsTabs = [
      { id: 'company', ar: 'بيانات الشركة', en: 'Company', icon: <Building2 className="w-3.5 h-3.5" /> },
      { id: 'stats', ar: `الإحصائيات (${draftStats.length})`, en: `Stats (${draftStats.length})`, icon: <BarChart3 className="w-3.5 h-3.5" /> },
      { id: 'projects', ar: `أعمالنا (${draftProjects.length})`, en: `Projects (${draftProjects.length})`, icon: <Briefcase className="w-3.5 h-3.5" /> },
      { id: 'faqs', ar: `الأسئلة الشائعة (${draftFaqs.length})`, en: `FAQs (${draftFaqs.length})`, icon: <HelpCircle className="w-3.5 h-3.5" /> },
      { id: 'branches', ar: `الفروع (${draftBranches.length})`, en: `Branches (${draftBranches.length})`, icon: <Building2 className="w-3.5 h-3.5" /> },
      { id: 'testimonials', ar: `التقييمات (${testimonials.length})`, en: `Reviews (${testimonials.length})`, icon: <Star className="w-3.5 h-3.5" /> },
    ] as const;

    const saveCmsPayload = async (fn?: () => Promise<void>) => {
      if (!fn) return;
      setCmsSaving(true);
      try {
        await fn();
      } finally {
        setCmsSaving(false);
      }
    };

    return (
      <div className="space-y-6 max-w-5xl">
        {/* 6 Sub-Tabs Bar */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white border border-slate-200 rounded-2xl p-2">
          {cmsTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCmsSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                cmsSubTab === t.id
                  ? 'bg-[#0B2D4D] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B2D4D]'
              }`}
            >
              <span className={cmsSubTab === t.id ? 'text-[#E8C983]' : 'text-[#B68A35]'}>{t.icon}</span>
              <span>{isAr ? t.ar : t.en}</span>
            </button>
          ))}
        </div>

        {/* Sub-Tab 1: Company Profile */}
        {cmsSubTab === 'company' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#0B2D4D]">{isAr ? 'بيانات المؤسسة والهوية والدفع المباشر' : 'Company Profile & Contact CMS'}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'اسم المكتب بالعربية' : 'Arabic Name'}</label>
                <input value={draftCompany.nameAr} onChange={(e) => setDraftCompany((c) => ({ ...c, nameAr: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'اسم المكتب بالإنجليزية' : 'English Name'}</label>
                <input value={draftCompany.nameEn} onChange={(e) => setDraftCompany((c) => ({ ...c, nameEn: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'الشعار التسويقي (عربي)' : 'Tagline (AR)'}</label>
                <input value={draftCompany.taglineAr} onChange={(e) => setDraftCompany((c) => ({ ...c, taglineAr: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'الشعار التسويقي (إنجليزي)' : 'Tagline (EN)'}</label>
                <input value={draftCompany.taglineEn} onChange={(e) => setDraftCompany((c) => ({ ...c, taglineEn: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'الهاتف الرسمي' : 'Phone'}</label>
                <input value={draftCompany.phone} onChange={(e) => setDraftCompany((c) => ({ ...c, phone: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'واتساب الرسمي' : 'WhatsApp'}</label>
                <input value={draftCompany.whatsapp} onChange={(e) => setDraftCompany((c) => ({ ...c, whatsapp: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                <input value={draftCompany.email} onChange={(e) => setDraftCompany((c) => ({ ...c, email: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">InstaPay Handle</label>
                <input value={draftCompany.instapayHandle} onChange={(e) => setDraftCompany((c) => ({ ...c, instapayHandle: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Vodafone Cash</label>
                <input value={draftCompany.vodafoneCashNumber} onChange={(e) => setDraftCompany((c) => ({ ...c, vodafoneCashNumber: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'شهادة الاعتماد ISO' : 'ISO Certification'}</label>
                <input value={draftCompany.isoCert} onChange={(e) => setDraftCompany((c) => ({ ...c, isoCert: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-600 mb-1">{isAr ? 'العنوان الرئيسي (عربي)' : 'Main Address (AR)'}</label>
                <input value={draftCompany.addressAr} onChange={(e) => setDraftCompany((c) => ({ ...c, addressAr: e.target.value }))} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
              </div>
            </div>
            {role === 'admin' && (
              <button type="button" disabled={cmsSaving} onClick={() => saveCmsPayload(() => onSaveCompany(draftCompany))} className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60">
                {cmsSaving ? (isAr ? 'جاري النشر...' : 'Publishing...') : isAr ? 'حفظ ونشر بيانات الشركة' : 'Publish Company CMS'}
              </button>
            )}
          </div>
        )}

        {/* Sub-Tab 2: Live Site Stats */}
        {cmsSubTab === 'stats' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0B2D4D]">{isAr ? 'إحصائيات الإنجازات في الصفحة الرئيسية' : 'Homepage Hero Stats CMS'}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'عدّل الأرقام والعناوين التي تظهر في شريط الإنجازات بالموقع العام.' : 'Edit counters shown in the public site KPI strip.'}</p>
              </div>
              <button
                type="button"
                onClick={() => setDraftStats((prev) => [...prev, { value: '100+', labelAr: 'إنجاز جديد', labelEn: 'New Metric' }])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAr ? 'إضافة إحصائية' : 'Add Stat'}
              </button>
            </div>
            <div className="space-y-3">
              {draftStats.map((st, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-slate-600 mb-1">{isAr ? 'الرقم / القيمة' : 'Value'}</label>
                    <input
                      value={st.value}
                      onChange={(e) => setDraftStats((p) => p.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono-num font-bold"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-slate-600 mb-1">{isAr ? 'الوصف (عربي)' : 'Label (AR)'}</label>
                    <input
                      value={st.labelAr}
                      onChange={(e) => setDraftStats((p) => p.map((x, i) => (i === idx ? { ...x, labelAr: e.target.value } : x)))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-slate-600 mb-1">{isAr ? 'الوصف (إنجليزي)' : 'Label (EN)'}</label>
                    <input
                      value={st.labelEn}
                      onChange={(e) => setDraftStats((p) => p.map((x, i) => (i === idx ? { ...x, labelEn: e.target.value } : x)))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button type="button" onClick={() => setDraftStats((p) => p.filter((_, i) => i !== idx))} className="p-2 rounded-lg text-red-600 hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {role === 'admin' && onSaveStats && (
              <button type="button" disabled={cmsSaving} onClick={() => saveCmsPayload(() => onSaveStats(draftStats))} className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60">
                {cmsSaving ? (isAr ? 'جاري النشر...' : 'Publishing...') : isAr ? 'حفظ ونشر الإحصائيات' : 'Publish Live Stats'}
              </button>
            )}
          </div>
        )}

        {/* Sub-Tab 3: Portfolio / Previous Projects */}
        {cmsSubTab === 'projects' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0B2D4D]">{isAr ? 'إدارة سابقة الأعمال والمشاريع' : 'Portfolio & Case Studies CMS'}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'تُعرض مباشرة في قسم «أعمالنا السابقة» بالموقع العام.' : 'Published live to the public Projects showcase.'}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraftProjects((prev) => [
                    {
                      id: `prj-${Date.now()}`,
                      titleAr: 'مشروع ترجمة معتمدة جديد',
                      titleEn: 'New Certified Translation Project',
                      clientAr: 'جهة / شركة عميلة',
                      clientEn: 'Enterprise Client',
                      category: 'legal',
                      volumeAr: '500 صفحة',
                      volumeEn: '500 pages',
                      summaryAr: 'ملخص نطاق المشروع والتسليم المعتمد.',
                      summaryEn: 'Project scope and certified delivery summary.',
                      year: String(new Date().getFullYear()),
                    },
                    ...prev,
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAr ? 'إضافة مشروع' : 'Add Project'}
              </button>
            </div>
            <div className="space-y-4">
              {draftProjects.map((prj, idx) => (
                <div key={prj.id || idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#0B2D4D] font-mono-num">#{idx + 1} · {prj.year}</span>
                    <button type="button" onClick={() => setDraftProjects((p) => p.filter((_, i) => i !== idx))} className="inline-flex items-center gap-1 text-red-600 font-bold hover:underline">
                      <Trash2 className="w-3.5 h-3.5" />
                      {isAr ? 'حذف' : 'Remove'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input value={prj.titleAr} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, titleAr: e.target.value } : x)))} placeholder={isAr ? 'عنوان المشروع (عربي)' : 'Title (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold" />
                    <input value={prj.titleEn} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, titleEn: e.target.value } : x)))} placeholder={isAr ? 'عنوان المشروع (إنجليزي)' : 'Title (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <input value={prj.clientAr} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, clientAr: e.target.value } : x)))} placeholder={isAr ? 'العميل (عربي)' : 'Client (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <input value={prj.clientEn} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, clientEn: e.target.value } : x)))} placeholder={isAr ? 'العميل (إنجليزي)' : 'Client (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <input value={prj.volumeAr} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, volumeAr: e.target.value } : x)))} placeholder={isAr ? 'حجم العمل (عربي)' : 'Volume (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <div className="grid grid-cols-2 gap-2">
                      <input value={prj.category} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, category: e.target.value } : x)))} placeholder="Category" className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                      <input value={prj.year} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, year: e.target.value } : x)))} placeholder="Year" className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono-num" />
                    </div>
                    <textarea rows={2} value={prj.summaryAr} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, summaryAr: e.target.value } : x)))} placeholder={isAr ? 'الوصف المختصر (عربي)' : 'Summary (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <textarea rows={2} value={prj.summaryEn} onChange={(e) => setDraftProjects((p) => p.map((x, i) => (i === idx ? { ...x, summaryEn: e.target.value } : x)))} placeholder={isAr ? 'الوصف المختصر (إنجليزي)' : 'Summary (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                  </div>
                </div>
              ))}
            </div>
            {role === 'admin' && onSaveProjects && (
              <button type="button" disabled={cmsSaving} onClick={() => saveCmsPayload(() => onSaveProjects(draftProjects))} className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60">
                {cmsSaving ? (isAr ? 'جاري النشر...' : 'Publishing...') : isAr ? 'حفظ ونشر سابقة الأعمال' : 'Publish Live Projects'}
              </button>
            )}
          </div>
        )}

        {/* Sub-Tab 4: FAQs */}
        {cmsSubTab === 'faqs' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0B2D4D]">{isAr ? 'إدارة الأسئلة الشائعة (FAQs)' : 'Frequently Asked Questions CMS'}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'أضف أو عدّل الأسئلة والأجوبة المعتمدة للعملاء.' : 'Manage bilingual customer Q&A published on the website.'}</p>
              </div>
              <button
                type="button"
                onClick={() => setDraftFaqs((prev) => [...prev, { qAr: 'سؤال جديد؟', qEn: 'New question?', aAr: 'الإجابة المعتمدة هنا.', aEn: 'Official answer here.' }])}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAr ? 'إضافة سؤال' : 'Add FAQ'}
              </button>
            </div>
            <div className="space-y-3">
              {draftFaqs.map((faq, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0B2D4D] font-mono-num">FAQ #{idx + 1}</span>
                    <button type="button" onClick={() => setDraftFaqs((p) => p.filter((_, i) => i !== idx))} className="text-red-600 font-bold hover:underline inline-flex items-center gap-1">
                      <Trash2 className="w-3.5 h-3.5" />
                      {isAr ? 'حذف' : 'Remove'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input value={faq.qAr} onChange={(e) => setDraftFaqs((p) => p.map((x, i) => (i === idx ? { ...x, qAr: e.target.value } : x)))} placeholder={isAr ? 'السؤال بالعربية' : 'Question (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold" />
                    <input value={faq.qEn} onChange={(e) => setDraftFaqs((p) => p.map((x, i) => (i === idx ? { ...x, qEn: e.target.value } : x)))} placeholder={isAr ? 'السؤال بالإنجليزية' : 'Question (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <textarea rows={2} value={faq.aAr} onChange={(e) => setDraftFaqs((p) => p.map((x, i) => (i === idx ? { ...x, aAr: e.target.value } : x)))} placeholder={isAr ? 'الإجابة بالعربية' : 'Answer (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <textarea rows={2} value={faq.aEn} onChange={(e) => setDraftFaqs((p) => p.map((x, i) => (i === idx ? { ...x, aEn: e.target.value } : x)))} placeholder={isAr ? 'الإجابة بالإنجليزية' : 'Answer (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                  </div>
                </div>
              ))}
            </div>
            {role === 'admin' && onSaveFaqs && (
              <button type="button" disabled={cmsSaving} onClick={() => saveCmsPayload(() => onSaveFaqs(draftFaqs))} className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60">
                {cmsSaving ? (isAr ? 'جاري النشر...' : 'Publishing...') : isAr ? 'حفظ ونشر الأسئلة الشائعة' : 'Publish Live FAQs'}
              </button>
            )}
          </div>
        )}

        {/* Sub-Tab 5: Branches */}
        {cmsSubTab === 'branches' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0B2D4D]">{isAr ? 'إدارة فروع الشركة وعناوينها' : 'Office Branches CMS'}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{isAr ? 'تحديث بيانات الفروع ينعكس في الموقع العام ونقطة البيع وسجل البصمة.' : 'Syncs across public website, POS branch selector, and attendance.'}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDraftBranches((prev) => [
                    ...prev,
                    {
                      id: `br-${Date.now()}`,
                      nameAr: 'فرع جديد — إيفرست',
                      nameEn: 'New Branch — EVEREST',
                      addressAr: 'العنوان التفصيلي بالعربية',
                      addressEn: 'Detailed address in English',
                      phone: company.phone,
                      hoursAr: 'السبت - الخميس: 9:30 ص - 7:30 م',
                      hoursEn: 'Sat - Thu: 9:30 AM - 7:30 PM',
                      manager: 'إدارة الفرع',
                      active: true,
                      lat: 30.0561,
                      lng: 31.2001,
                      radiusMeters: 200,
                    },
                  ])
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAr ? 'إضافة فرع' : 'Add Branch'}
              </button>
            </div>
            <div className="space-y-4">
              {draftBranches.map((br, idx) => (
                <div key={br.id || idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 font-bold text-[#0B2D4D]">
                      <input type="checkbox" checked={br.active} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, active: e.target.checked } : x)))} className="accent-[#0B2D4D]" />
                      {br.nameAr || `Branch #${idx + 1}`}
                    </label>
                    {draftBranches.length > 1 && (
                      <button type="button" onClick={() => setDraftBranches((p) => p.filter((_, i) => i !== idx))} className="text-red-600 font-bold hover:underline inline-flex items-center gap-1">
                        <Trash2 className="w-3.5 h-3.5" />
                        {isAr ? 'حذف' : 'Remove'}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input value={br.nameAr} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, nameAr: e.target.value } : x)))} placeholder={isAr ? 'اسم الفرع (عربي)' : 'Branch Name (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold" />
                    <input value={br.nameEn} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, nameEn: e.target.value } : x)))} placeholder={isAr ? 'اسم الفرع (إنجليزي)' : 'Branch Name (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <input value={br.addressAr} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, addressAr: e.target.value } : x)))} placeholder={isAr ? 'العنوان (عربي)' : 'Address (AR)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <input value={br.addressEn} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, addressEn: e.target.value } : x)))} placeholder={isAr ? 'العنوان (إنجليزي)' : 'Address (EN)'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                    <input value={br.phone} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, phone: e.target.value } : x)))} placeholder={isAr ? 'هاتف الفرع' : 'Phone'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono-num" />
                    <input value={br.hoursAr} onChange={(e) => setDraftBranches((p) => p.map((x, i) => (i === idx ? { ...x, hoursAr: e.target.value } : x)))} placeholder={isAr ? 'مواعيد العمل' : 'Working Hours'} className="px-3 py-2 rounded-lg border border-slate-300 bg-white" />
                  </div>
                </div>
              ))}
            </div>
            {role === 'admin' && onSaveBranches && (
              <button type="button" disabled={cmsSaving} onClick={() => saveCmsPayload(() => onSaveBranches(draftBranches))} className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60">
                {cmsSaving ? (isAr ? 'جاري النشر...' : 'Publishing...') : isAr ? 'حفظ ونشر الفروع' : 'Publish Branches'}
              </button>
            )}
          </div>
        )}

        {/* Sub-Tab 6: Testimonials */}
        {cmsSubTab === 'testimonials' && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
            <h3 className="text-sm font-bold text-[#0B2D4D]">{isAr ? 'إدارة تقييمات العملاء المنشورة' : 'Published Testimonials Moderation'}</h3>
            <div className="divide-y divide-slate-100">
              {testimonials.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-slate-900">{t.name} ({t.rating}★)</div>
                    <div className="text-slate-600">{t.comment}</div>
                  </div>
                  {role === 'admin' && (
                    <button type="button" onClick={() => onDeleteTestimonial(t.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              {testimonials.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">
                  {isAr ? 'لا توجد تقييمات منشورة بعد' : 'No published reviews yet'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // 10. ATTENDANCE TABLE
  if (section === 'attendance') {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <span className="font-bold text-sm text-[#0B2D4D]">{isAr ? 'سجل حضور وانصراف الفريق' : 'Staff Attendance Log'}</span>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                'everest-attendance.csv',
                ['Staff', 'Branch', 'Date', 'CheckIn', 'CheckOut', 'Status'],
                attendance.map((a) => [a.staffName, a.branchName, a.date, a.checkIn, a.checkOut, a.status])
              )
            }
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-[#0B2D4D]"
          >
            CSV
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 text-start">{isAr ? 'الموظف' : 'Staff'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الحضور' : 'In'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الانصراف' : 'Out'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendance.map((a) => (
                <tr key={a.id}>
                  <td className="py-3 px-4 font-bold">{a.staffName}</td>
                  <td className="py-3 px-4 text-slate-600">{a.branchName}</td>
                  <td className="py-3 px-4 font-mono-num">{a.date}</td>
                  <td className="py-3 px-4 font-mono-num text-emerald-700 font-bold">{a.checkIn}</td>
                  <td className="py-3 px-4 font-mono-num">{a.checkOut || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // 11. REPORTS, BACKUP & PERFORMANCE CERTIFICATE
  if (section === 'reports') {
    const delivered = orders.filter((o) => o.stage === 'delivered').length;
    const totalRev = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    return (
      <div className="space-y-6">
        <div className="no-print flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              const payload = JSON.stringify({ exportedAt: new Date().toISOString(), orders, clients, transactions, promos }, null, 2);
              const blob = new Blob([payload], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `everest-backup-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold"
          >
            <Download className="w-4 h-4" />
            {isAr ? 'تنزيل نسخة احتياطية JSON' : 'Download JSON Backup'}
          </button>
          <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B2D4D]">
            <Printer className="w-4 h-4" />
            {isAr ? 'طباعة شهادة الأداء التنفيذي' : 'Print Executive Certificate'}
          </button>
        </div>

        <div className="bg-white border-2 border-[#B68A35]/40 rounded-2xl p-8 text-center space-y-5 max-w-2xl">
          <img src={ASSETS.crest} alt="EVEREST Crest" referrerPolicy="no-referrer" className="w-16 h-16 rounded-xl mx-auto border border-slate-200" />
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B68A35]">
            <Award className="w-4 h-4" />
            {company.isoCert}
          </div>
          <h3 className="text-xl font-black text-[#0B2D4D]">
            {isAr ? 'شهادة الأداء التنفيذي — إيفرست للترجمة المعتمدة' : 'Executive Operations Certificate — EVEREST'}
          </h3>
          <div className="grid grid-cols-3 gap-4 py-4 border-y border-slate-200 font-mono-num">
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'إجمالي الطلبات' : 'Orders'}</div>
              <div className="text-xl font-black text-[#0B2D4D]">{orders.length}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'تم تسليمها' : 'Delivered'}</div>
              <div className="text-xl font-black text-emerald-700">{delivered}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'الإيرادات' : 'Revenue'}</div>
              <div className="text-xl font-black text-[#B68A35]">{formatMoney(totalRev, 'EGP', lang)}</div>
            </div>
          </div>
          <p className="text-xs text-slate-500">{isAr ? company.addressAr : company.addressEn}</p>
        </div>
      </div>
    );
  }

  // 12. ROLES & AUDIT LOG
  if (section === 'roles') {
    return (
      <div className="space-y-6">
        {role === 'admin' && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!grantUid.trim() || !grantEmail.trim()) return;
              await onGrantRole(grantKind, {
                uid: grantUid.trim(),
                email: grantEmail.trim(),
                name: grantName.trim() || grantEmail.trim(),
                grantedAt: new Date().toISOString(),
              });
              setGrantUid('');
              setGrantEmail('');
              setGrantName('');
            }}
            className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-end gap-3"
          >
            <input required value={grantUid} onChange={(e) => setGrantUid(e.target.value)} placeholder="Firebase User UID" className="w-56 px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            <input required type="email" value={grantEmail} onChange={(e) => setGrantEmail(e.target.value)} placeholder="Email" className="w-52 px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <input value={grantName} onChange={(e) => setGrantName(e.target.value)} placeholder={isAr ? 'الاسم' : 'Name'} className="w-40 px-3 py-2 rounded-xl border border-slate-300 text-xs" />
            <select value={grantKind} onChange={(e) => setGrantKind(e.target.value as 'staff' | 'admins')} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
              <option value="staff">{isAr ? 'موظف تشغيل (Staff)' : 'Staff'}</option>
              <option value="admins">{isAr ? 'مدير عام (Super Admin)' : 'Super Admin'}</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold inline-flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              {isAr ? 'منح الصلاحية' : 'Grant Role'}
            </button>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#0B2D4D]">{isAr ? 'الصلاحيات المسجلة' : 'Assigned Staff & Admins'}</h3>
            {[...admins.map((a) => ({ ...a, kind: 'admins' as const })), ...staff.map((s) => ({ ...s, kind: 'staff' as const }))].map((r) => (
              <div key={`${r.kind}-${r.uid}`} className="flex items-center justify-between text-xs py-2 border-b border-slate-100">
                <div>
                  <div className="font-bold">{r.name} · {r.kind.toUpperCase()}</div>
                  <div className="text-slate-500 font-mono-num">{r.email}</div>
                </div>
                {role === 'admin' && (
                  <button type="button" onClick={() => onRevokeRole(r.kind, r.uid)} className="text-red-600 font-bold">
                    {isAr ? 'سحب' : 'Revoke'}
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2 max-h-96 overflow-y-auto">
            <h3 className="text-sm font-bold text-[#0B2D4D]">{isAr ? 'سجل التدقيق المحمي (Audit Trail)' : 'Immutable Audit Log'}</h3>
            {auditLogs.slice(0, 30).map((log) => (
              <div key={log.id} className="py-2 border-b border-slate-100 text-xs">
                <div className="font-bold text-slate-800">{log.action} · {log.entity}</div>
                <div className="text-slate-500">{log.actorName} — {log.details}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 13. NOTIFICATIONS CENTER
  return (
    <div className="space-y-6 max-w-3xl">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!notifTitle.trim() || !notifMsg.trim()) return;
          await onSendNotification({
            id: `ntf-${Date.now()}`,
            targetUid: 'ALL',
            title: notifTitle.trim(),
            message: notifMsg.trim(),
            kind: 'announcement',
            isRead: false,
            createdAt: new Date().toISOString(),
          });
          setNotifTitle('');
          setNotifMsg('');
        }}
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
      >
        <h3 className="text-sm font-bold text-[#0B2D4D] flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#B68A35]" />
          {isAr ? 'إرسال إشعار فوري للفريق والعملاء' : 'Broadcast Operational Notification'}
        </h3>
        <input required value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} placeholder={isAr ? 'عنوان الإشعار' : 'Title'} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs" />
        <textarea required rows={2} value={notifMsg} onChange={(e) => setNotifMsg(e.target.value)} placeholder={isAr ? 'نص الإشعار...' : 'Message...'} className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-xs" />
        <button type="submit" className="px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold">{isAr ? 'إرسال الآن' : 'Send Notification'}</button>
      </form>

      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {notifications.map((n) => (
          <div key={n.id} className="p-4 text-xs space-y-1">
            <div className="font-bold text-[#0B2D4D]">{n.title}</div>
            <div className="text-slate-600">{n.message}</div>
            <div className="text-[11px] font-mono-num text-slate-400">{n.createdAt?.slice(0, 16).replace('T', ' ')}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
