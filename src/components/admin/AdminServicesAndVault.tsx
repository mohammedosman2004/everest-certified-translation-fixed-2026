import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FileText,
  FileUp,
  FolderArchive,
  Lock,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import type {
  ClientDocumentItem,
  ClientItem,
  Lang,
  OrderItem,
  ServiceItem,
  UserRole,
} from '../../types';
import { ASSETS } from '../../data/seedData';
import { ensureClientCode, generateNextCode, withFileAccessParams } from '../../utils/codes';
import { formatMoney } from '../../utils/pricing';
import { PdfPreviewModal, type PreviewFilePayload } from '../PdfPreviewModal';

interface AdminServicesAndVaultProps {
  mode: 'services' | 'documents';
  lang: Lang;
  role: UserRole;
  staffViewToken?: string | null;
  services: ServiceItem[];
  clients: ClientItem[];
  orders: OrderItem[];
  onSaveService: (service: ServiceItem) => Promise<void>;
  onDeleteService: (serviceId: string) => Promise<void>;
  onSaveClient: (client: ClientItem) => Promise<void>;
  onUpdateOrder: (order: OrderItem) => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const CATEGORY_OPTIONS: Array<{ value: ServiceItem['category']; ar: string; en: string }> = [
  { value: 'certified', ar: 'ترجمة معتمدة وسفارات', en: 'Embassy Certified' },
  { value: 'legal', ar: 'قانونية وعقود', en: 'Legal & Contracts' },
  { value: 'medical', ar: 'طبية وإكلينيكية', en: 'Medical & Clinical' },
  { value: 'technical', ar: 'هندسية وتقنية', en: 'Technical & Engineering' },
  { value: 'financial', ar: 'مالية ومصرفية', en: 'Financial & Banking' },
  { value: 'interpreting', ar: 'ترجمة فورية ومؤتمرات', en: 'Interpreting & Conferences' },
];

const IMAGE_PRESETS: Array<{ labelAr: string; labelEn: string; url: string }> = [
  { labelAr: 'صورة السفارات والاعتماد', labelEn: 'Embassy & Accreditation', url: ASSETS.hero },
  { labelAr: 'صورة العقود القانونية', labelEn: 'Legal Contracts', url: ASSETS.legal },
  { labelAr: 'صورة التقارير الطبية', labelEn: 'Medical Reports', url: ASSETS.medical },
  { labelAr: 'صورة الترجمة التقنية', labelEn: 'Technical Localization', url: ASSETS.technical },
  { labelAr: 'شعار إيفرست الملكي', labelEn: 'EVEREST Luxury Crest', url: ASSETS.crest },
];

interface UnifiedVaultRow {
  id: string;
  docCode: string;
  title: string;
  fileName: string;
  fileUrl: string;
  category: 'source' | 'deliverable' | 'archive';
  clientName: string;
  clientCode: string;
  clientArchived?: boolean;
  refCode: string;
  date: string;
  clientVisible: boolean;
  clientId?: string;
  clientDocId?: string;
  orderId?: string;
  orderFileKind?: 'source' | 'deliverable';
}

export const AdminServicesAndVault: React.FC<AdminServicesAndVaultProps> = ({
  mode,
  lang,
  role,
  staffViewToken,
  services,
  clients,
  orders,
  onSaveService,
  onDeleteService,
  onSaveClient,
  onUpdateOrder,
  onToast,
}) => {
  const isAr = lang === 'ar';

  // ---------------- SERVICES MANAGER STATE ----------------
  const [srvSearch, setSrvSearch] = useState('');
  const [srvCategoryFilter, setSrvCategoryFilter] = useState<string>('all');
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [isNewService, setIsNewService] = useState(false);
  const [featuresArDraft, setFeaturesArDraft] = useState('');
  const [featuresEnDraft, setFeaturesEnDraft] = useState('');
  const [savingService, setSavingService] = useState(false);

  // ---------------- DOCUMENTS VAULT STATE ----------------
  const [docSearch, setDocSearch] = useState('');
  const [docFilter, setDocFilter] = useState<'all' | 'source' | 'deliverable' | 'archive'>('all');
  const [docVisibilityFilter, setDocVisibilityFilter] = useState<'all' | 'open' | 'locked'>('all');
  const [previewFile, setPreviewFile] = useState<PreviewFilePayload | null>(null);
  const [uploadClientId, setUploadClientId] = useState<string>(clients[0]?.id || '');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadCat, setUploadCat] = useState<ClientDocumentItem['category']>('source');
  const [uploadVisibleToClient, setUploadVisibleToClient] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [togglingRowId, setTogglingRowId] = useState<string | null>(null);

  const nextServiceCode = useMemo(
    () => generateNextCode('SRV', services.map((s) => s.serviceCode), 3, false),
    [services]
  );

  const openCreateService = () => {
    const newItem: ServiceItem = {
      id: `srv-${Date.now()}`,
      serviceCode: nextServiceCode,
      key: `custom_${Date.now().toString().slice(-4)}`,
      category: 'certified',
      titleAr: '',
      titleEn: '',
      descAr: '',
      descEn: '',
      price: 250,
      unitAr: 'للصفحة المعتمدة',
      unitEn: 'per certified page',
      deliveryAr: 'خلال 24 ساعة',
      deliveryEn: 'Within 24 hours',
      image: ASSETS.hero,
      featuresAr: ['ختم إيفرست المعتمد وتوقيع رسمي', 'مراجعة لغوية مزدوجة ISO 17100'],
      featuresEn: ['Official EVEREST seal and signature', 'Dual-linguist ISO 17100 review'],
      featured: false,
      active: true,
    };
    setEditingService(newItem);
    setFeaturesArDraft((newItem.featuresAr || []).join('\n'));
    setFeaturesEnDraft((newItem.featuresEn || []).join('\n'));
    setIsNewService(true);
  };

  const openEditService = (srv: ServiceItem, index: number) => {
    setEditingService({
      ...srv,
      serviceCode: srv.serviceCode || `SRV-${String(index + 1).padStart(3, '0')}`,
      active: srv.active !== false,
    });
    setFeaturesArDraft((srv.featuresAr || []).join('\n'));
    setFeaturesEnDraft((srv.featuresEn || []).join('\n'));
    setIsNewService(false);
  };

  const handleSaveServiceForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;
    if (!editingService.titleAr.trim() || !editingService.titleEn.trim()) return;
    setSavingService(true);
    try {
      const cleanKey = (editingService.key || editingService.category)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_');
      const payload: ServiceItem = {
        ...editingService,
        key: cleanKey || `srv_${Date.now().toString().slice(-4)}`,
        titleAr: editingService.titleAr.trim(),
        titleEn: editingService.titleEn.trim(),
        descAr: editingService.descAr.trim(),
        descEn: editingService.descEn.trim(),
        price: Math.max(0, Number(editingService.price) || 0),
        featuresAr: featuresArDraft
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        featuresEn: featuresEnDraft
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean),
        active: editingService.active !== false,
      };
      await onSaveService(payload);
      setEditingService(null);
    } finally {
      setSavingService(false);
    }
  };

  // Build unified document vault rows
  const vaultRows = useMemo<UnifiedVaultRow[]>(() => {
    const rows: UnifiedVaultRow[] = [];
    const clientByName = new Map<string, ClientItem>();
    const clientByCode = new Map<string, ClientItem>();
    clients.forEach((c, idx) => {
      const code = ensureClientCode(c.clientCode, idx);
      clientByName.set(c.name.trim().toLowerCase(), { ...c, clientCode: code });
      clientByCode.set(code.toLowerCase(), { ...c, clientCode: code });
    });

    // 1. Order source & deliverable files
    orders.forEach((o) => {
      const matchedClient =
        (o.clientCode && clientByCode.get(o.clientCode.toLowerCase())) ||
        clientByName.get(o.clientName.trim().toLowerCase());
      const cCode = o.clientCode || matchedClient?.clientCode || '—';

      if (o.sourceFileUrl) {
        rows.push({
          id: `ord-src-${o.id}`,
          docCode: `SRC-${o.trackingCode}`,
          title: o.title,
          fileName: o.sourceFileName || `${o.trackingCode}-source.pdf`,
          fileUrl: o.sourceFileUrl,
          category: 'source',
          clientName: o.clientName,
          clientCode: cCode,
          clientArchived: matchedClient?.archived,
          refCode: o.trackingCode,
          date: (o.createdAt || '').slice(0, 10),
          clientVisible: o.sourceVisibleToClient === true,
          orderId: o.id,
          orderFileKind: 'source',
        });
      }
      if (o.deliverableFileUrl) {
        rows.push({
          id: `ord-del-${o.id}`,
          docCode: `DEL-${o.trackingCode}`,
          title: `${isAr ? 'النسخة المعتمدة:' : 'Certified:'} ${o.title}`,
          fileName: o.deliverableFileName || `${o.trackingCode}-certified.pdf`,
          fileUrl: o.deliverableFileUrl,
          category: 'deliverable',
          clientName: o.clientName,
          clientCode: cCode,
          clientArchived: matchedClient?.archived,
          refCode: o.trackingCode,
          date: (o.updatedAt || o.createdAt || '').slice(0, 10),
          clientVisible: o.deliverableVisibleToClient === true,
          orderId: o.id,
          orderFileKind: 'deliverable',
        });
      }
    });

    // 2. Client archive documents
    clients.forEach((c, idx) => {
      const cCode = ensureClientCode(c.clientCode, idx);
      (c.documents || []).forEach((d) => {
        rows.push({
          id: `cli-doc-${c.id}-${d.id}`,
          docCode: d.docCode,
          title: d.title,
          fileName: d.fileName,
          fileUrl: d.fileUrl,
          category: d.category === 'source' ? 'source' : d.category === 'deliverable' ? 'deliverable' : 'archive',
          clientName: c.name,
          clientCode: cCode,
          clientArchived: c.archived,
          refCode: cCode,
          date: (d.uploadedAt || '').slice(0, 10),
          clientVisible: d.clientVisible === true,
          clientId: c.id,
          clientDocId: d.id,
        });
      });
    });

    return rows.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [orders, clients, isAr]);

  const handleToggleRowVisibility = async (row: UnifiedVaultRow) => {
    const nextVisible = !row.clientVisible;
    setTogglingRowId(row.id);
    try {
      if (row.clientId && row.clientDocId) {
        const targetClient = clients.find((c) => c.id === row.clientId);
        if (!targetClient) return;
        const now = new Date().toISOString();
        await onSaveClient({
          ...targetClient,
          documents: (targetClient.documents || []).map((d) =>
            d.id === row.clientDocId ? { ...d, clientVisible: nextVisible, clientAccessUpdatedAt: now } : d
          ),
        });
      } else if (row.orderId && row.orderFileKind) {
        const targetOrder = orders.find((o) => o.id === row.orderId);
        if (!targetOrder) return;
        const updated: OrderItem =
          row.orderFileKind === 'source'
            ? { ...targetOrder, sourceVisibleToClient: nextVisible, updatedAt: new Date().toISOString() }
            : { ...targetOrder, deliverableVisibleToClient: nextVisible, updatedAt: new Date().toISOString() };
        await onUpdateOrder(updated);
      }
      onToast(
        nextVisible
          ? isAr ? `تم فتح الملف ${row.docCode} للعميل` : `Opened ${row.docCode} for client`
          : isAr ? `تم قفل الملف ${row.docCode} وإخفاؤه عن العميل` : `Locked ${row.docCode} from client`,
        nextVisible ? 'success' : 'info'
      );
    } catch {
      onToast(isAr ? 'تعذر تحديث صلاحية الملف' : 'Could not update file visibility', 'error');
    } finally {
      setTogglingRowId(null);
    }
  };

  const handleVaultUpload = async (file: File) => {
    const targetClient = clients.find((c) => c.id === uploadClientId) || clients[0];
    if (!targetClient) {
      onToast(isAr ? 'يرجى إضافة عميل أولاً قبل رفع المستندات' : 'Add a client first before uploading documents', 'error');
      return;
    }
    setUploadingDoc(true);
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

      const allDocCodes = clients.flatMap((c) => (c.documents || []).map((d) => d.docCode));
      const newDoc: ClientDocumentItem = {
        id: `doc-${Date.now()}`,
        docCode: generateNextCode('DOC', allDocCodes, 4, true),
        title: uploadTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        fileName: json.fileName,
        fileUrl: json.url,
        category: uploadCat || 'source',
        uploadedAt: new Date().toISOString().slice(0, 10),
        clientVisible: uploadVisibleToClient,
        clientAccessUpdatedAt: new Date().toISOString(),
      };

      await onSaveClient({
        ...targetClient,
        documents: [newDoc, ...(targetClient.documents || [])],
      });
      setUploadTitle('');
      setUploadVisibleToClient(false);
      onToast(
        isAr
          ? `تم أرشفة الملف ${newDoc.docCode} (${uploadVisibleToClient ? 'مفتوح للعميل' : 'مغلق عن العميل افتراضياً'})`
          : `Document ${newDoc.docCode} archived (${uploadVisibleToClient ? 'Visible' : 'Locked'})`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setUploadingDoc(false);
    }
  };

  // ============================================================
  // MODE A: SERVICES CATALOG MANAGER
  // ============================================================
  if (mode === 'services') {
    const q = srvSearch.trim().toLowerCase();
    const filtered = services.filter((s) => {
      const matchCat = srvCategoryFilter === 'all' || s.category === srvCategoryFilter;
      const matchQ =
        !q ||
        s.titleAr.toLowerCase().includes(q) ||
        s.titleEn.toLowerCase().includes(q) ||
        (s.serviceCode || '').toLowerCase().includes(q) ||
        s.key.toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    const activeCount = services.filter((s) => s.active !== false).length;
    const featuredCount = services.filter((s) => s.featured).length;
    const avgPrice = services.length
      ? Math.round(services.reduce((sum, s) => sum + (s.price || 0), 0) / services.length)
      : 0;

    return (
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: isAr ? 'إجمالي الخدمات' : 'Total Services', val: String(services.length) },
            { label: isAr ? 'الخدمات النشطة بالموقع' : 'Active on Website', val: String(activeCount) },
            { label: isAr ? 'الخدمات المميزة' : 'Featured Services', val: String(featuredCount) },
            { label: isAr ? 'متوسط السعر الأساسي' : 'Average Base Rate', val: formatMoney(avgPrice, 'EGP', lang) },
          ].map((stat, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-4">
              <div className="text-xs font-semibold text-slate-500">{stat.label}</div>
              <div className="text-xl font-black font-mono-num text-[#0B2D4D] mt-1">{stat.val}</div>
            </div>
          ))}
        </div>

        {/* Toolbar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                value={srvSearch}
                onChange={(e) => setSrvSearch(e.target.value)}
                placeholder={isAr ? 'ابحث باسم الخدمة أو الكود SRV...' : 'Search by name or SRV code...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <select
              value={srvCategoryFilter}
              onChange={(e) => setSrvCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">{isAr ? 'جميع التخصصات' : 'All Categories'}</option>
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {isAr ? c.ar : c.en}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={openCreateService}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] shrink-0"
          >
            <Plus className="w-4 h-4" />
            {isAr ? `إضافة خدمة جديدة (${nextServiceCode})` : `Add New Service (${nextServiceCode})`}
          </button>
        </div>

        {/* Services Directory Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-3.5 px-4 text-start">{isAr ? 'الكود' : 'Code'}</th>
                <th className="py-3.5 px-4 text-start">{isAr ? 'الخدمة والوصف' : 'Service Details'}</th>
                <th className="py-3.5 px-4 text-start">{isAr ? 'التصنيف والتسليم' : 'Category & SLA'}</th>
                <th className="py-3.5 px-4 text-end">{isAr ? 'السعر والوحدة' : 'Rate & Unit'}</th>
                <th className="py-3.5 px-4 text-center">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="py-3.5 px-4 text-end">{isAr ? 'إدارة' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((srv, idx) => {
                const code = srv.serviceCode || `SRV-${String(idx + 1).padStart(3, '0')}`;
                const catLabel = CATEGORY_OPTIONS.find((c) => c.value === srv.category);
                const isActive = srv.active !== false;
                return (
                  <tr key={srv.id} className={`hover:bg-slate-50/70 ${!isActive ? 'opacity-60' : ''}`}>
                    <td className="py-3.5 px-4 font-mono-num font-extrabold text-[#0B2D4D] whitespace-nowrap">
                      {code}
                      <div className="text-[10px] font-normal text-slate-400">{srv.key}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-sm">
                      <div className="flex items-center gap-3">
                        <img
                          src={srv.image || ASSETS.hero}
                          alt={srv.titleEn}
                          referrerPolicy="no-referrer"
                          className="w-12 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span className="truncate">{isAr ? srv.titleAr : srv.titleEn}</span>
                            {srv.featured && <Star className="w-3.5 h-3.5 text-[#B68A35] fill-[#B68A35] shrink-0" />}
                          </div>
                          <div className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                            {isAr ? srv.descAr : srv.descEn}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-700">
                        {catLabel ? (isAr ? catLabel.ar : catLabel.en) : srv.category}
                      </div>
                      <div className="text-[11px] text-slate-500">{isAr ? srv.deliveryAr : srv.deliveryEn}</div>
                    </td>
                    <td className="py-3.5 px-4 text-end font-mono-num whitespace-nowrap">
                      <div className="font-extrabold text-[#0B2D4D]">{formatMoney(srv.price, 'EGP', lang)}</div>
                      <div className="text-[11px] text-slate-500">{isAr ? srv.unitAr : srv.unitEn}</div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => onSaveService({ ...srv, serviceCode: code, active: !isActive })}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                          isActive ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                      >
                        {isActive ? (isAr ? 'مفعّلة' : 'Active') : isAr ? 'مخفية' : 'Hidden'}
                      </button>
                    </td>
                    <td className="py-3.5 px-4 text-end whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSaveService({ ...srv, serviceCode: code, featured: !srv.featured })}
                          className={`p-1.5 rounded-lg border transition ${
                            srv.featured
                              ? 'border-[#B68A35] bg-amber-50 text-[#B68A35]'
                              : 'border-slate-200 text-slate-400 hover:text-[#B68A35]'
                          }`}
                          title={isAr ? 'تمييز الخدمة' : 'Toggle Featured'}
                        >
                          <Star className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditService(srv, idx)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold hover:bg-slate-50"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {isAr ? 'تعديل' : 'Edit'}
                        </button>
                        {role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => onDeleteService(srv.id)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            title={isAr ? 'حذف الخدمة' : 'Delete Service'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                    {isAr ? 'لا توجد خدمات مطابقة للبحث' : 'No matching services found'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Create / Edit Service Modal */}
        {editingService && (
          <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4 overflow-y-auto">
            <form
              onSubmit={handleSaveServiceForm}
              className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl my-6"
            >
              <div className="px-6 py-4 bg-[#071E35] text-white flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-mono-num text-[#E8C983]">{editingService.serviceCode}</div>
                  <h3 className="font-extrabold text-sm">
                    {isNewService
                      ? isAr ? 'إضافة خدمة ترجمة جديدة للكتالوج' : 'Add New Translation Service'
                      : isAr ? 'تعديل تفاصيل الخدمة والتسعير' : 'Edit Service Details & Rate'}
                  </h3>
                </div>
                <button type="button" onClick={() => setEditingService(null)} className="text-slate-300 hover:text-white p-1">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs max-h-[78vh] overflow-y-auto">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'كود الخدمة التلقائي' : 'Service Code'}</label>
                    <input
                      value={editingService.serviceCode || ''}
                      onChange={(e) => setEditingService({ ...editingService, serviceCode: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-[#0B2D4D]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'التخصص' : 'Category'}</label>
                    <select
                      value={editingService.category}
                      onChange={(e) =>
                        setEditingService({ ...editingService, category: e.target.value as ServiceItem['category'] })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {isAr ? c.ar : c.en}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'السعر الأساسي (ج.م) *' : 'Base Rate (EGP) *'}</label>
                    <input
                      required
                      type="number"
                      min={0}
                      value={editingService.price}
                      onChange={(e) => setEditingService({ ...editingService, price: Number(e.target.value) || 0 })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'اسم الخدمة (بالعربية) *' : 'Title (Arabic) *'}</label>
                    <input
                      required
                      value={editingService.titleAr}
                      onChange={(e) => setEditingService({ ...editingService, titleAr: e.target.value })}
                      placeholder={isAr ? 'مثال: ترجمة الوثائق الجامعية والمنح' : 'Arabic title'}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'اسم الخدمة (بالإنجليزية) *' : 'Title (English) *'}</label>
                    <input
                      required
                      value={editingService.titleEn}
                      onChange={(e) => setEditingService({ ...editingService, titleEn: e.target.value })}
                      placeholder="Academic & Scholarship Translation"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'الوصف المختصر (عربي)' : 'Description (Arabic)'}</label>
                    <textarea
                      rows={3}
                      value={editingService.descAr}
                      onChange={(e) => setEditingService({ ...editingService, descAr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'الوصف المختصر (إنجليزي)' : 'Description (English)'}</label>
                    <textarea
                      rows={3}
                      value={editingService.descEn}
                      onChange={(e) => setEditingService({ ...editingService, descEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'وحدة السعر (عربي)' : 'Unit (AR)'}</label>
                    <input
                      value={editingService.unitAr}
                      onChange={(e) => setEditingService({ ...editingService, unitAr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'وحدة السعر (إنجليزي)' : 'Unit (EN)'}</label>
                    <input
                      value={editingService.unitEn}
                      onChange={(e) => setEditingService({ ...editingService, unitEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'مدة التسليم (عربي)' : 'SLA (AR)'}</label>
                    <input
                      value={editingService.deliveryAr}
                      onChange={(e) => setEditingService({ ...editingService, deliveryAr: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'مدة التسليم (إنجليزي)' : 'SLA (EN)'}</label>
                    <input
                      value={editingService.deliveryEn}
                      onChange={(e) => setEditingService({ ...editingService, deliveryEn: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isAr ? 'المزايا بالعربية (ميزة في كل سطر)' : 'Arabic Features (one per line)'}
                    </label>
                    <textarea
                      rows={3}
                      value={featuresArDraft}
                      onChange={(e) => setFeaturesArDraft(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {isAr ? 'المزايا بالإنجليزية (ميزة في كل سطر)' : 'English Features (one per line)'}
                    </label>
                    <textarea
                      rows={3}
                      value={featuresEnDraft}
                      onChange={(e) => setFeaturesEnDraft(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">{isAr ? 'صورة الخدمة' : 'Service Cover Image'}</label>
                    <select
                      value={editingService.image || ASSETS.hero}
                      onChange={(e) => setEditingService({ ...editingService, image: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      {IMAGE_PRESETS.map((img) => (
                        <option key={img.url} value={img.url}>
                          {isAr ? img.labelAr : img.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-5 pb-2">
                    <label className="inline-flex items-center gap-2 font-bold text-[#0B2D4D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingService.active !== false}
                        onChange={(e) => setEditingService({ ...editingService, active: e.target.checked })}
                        className="accent-emerald-700"
                      />
                      {isAr ? 'ظاهرة على الموقع' : 'Active on Site'}
                    </label>
                    <label className="inline-flex items-center gap-2 font-bold text-[#0B2D4D] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(editingService.featured)}
                        onChange={(e) => setEditingService({ ...editingService, featured: e.target.checked })}
                        className="accent-[#B68A35]"
                      />
                      {isAr ? 'خدمة مميزة ★' : 'Featured ★'}
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setEditingService(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600"
                  >
                    {isAr ? 'إلغاء' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingService}
                    className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B2D4D] text-white font-bold hover:bg-[#071E35] disabled:opacity-60"
                  >
                    <Check className="w-4 h-4" />
                    {savingService ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ ومزامنة الخدمة' : 'Save & Sync Service'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // MODE B: UNIFIED PDF & DOCUMENTS VAULT
  // ============================================================
  const q = docSearch.trim().toLowerCase();
  const filteredDocs = vaultRows.filter((row) => {
    const matchCat = docFilter === 'all' || row.category === docFilter;
    const matchVis =
      docVisibilityFilter === 'all' ||
      (docVisibilityFilter === 'open' ? row.clientVisible : !row.clientVisible);
    const matchText =
      !q ||
      row.docCode.toLowerCase().includes(q) ||
      row.clientCode.toLowerCase().includes(q) ||
      row.refCode.toLowerCase().includes(q) ||
      row.clientName.toLowerCase().includes(q) ||
      row.fileName.toLowerCase().includes(q) ||
      row.title.toLowerCase().includes(q);
    return matchCat && matchVis && matchText;
  });

  const openForClientsCount = vaultRows.filter((r) => r.clientVisible).length;
  const lockedForClientsCount = vaultRows.length - openForClientsCount;
  const delivCount = vaultRows.filter((r) => r.category === 'deliverable').length;

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: isAr ? 'إجمالي المستندات والـ PDF' : 'Total PDFs & Docs', val: String(vaultRows.length) },
          { label: isAr ? 'مفتوح حالياً للعملاء' : 'Open to Clients', val: String(openForClientsCount) },
          { label: isAr ? 'مغلق ومحفوظ بالإدارة فقط' : 'Locked (Admin Only)', val: String(lockedForClientsCount) },
          { label: isAr ? 'النسخ النهائية المعتمدة' : 'Certified Deliverables', val: String(delivCount) },
        ].map((stat, idx) => (
          <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-4">
            <div className="text-xs font-semibold text-slate-500">{stat.label}</div>
            <div className="text-xl font-black font-mono-num text-[#0B2D4D] mt-1">{stat.val}</div>
          </div>
        ))}
      </div>

      {/* Direct Upload PDF to Client Archive */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B2D4D] flex items-center gap-2">
              <FolderArchive className="w-4 h-4 text-[#B68A35]" />
              {isAr ? 'رفع وأرشفة ملف PDF أو مستند لعميل' : 'Upload & Archive PDF / Client Document'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'كل ملف يُرفع يكون مغلقاً عن العميل افتراضياً — يمكنك فتحه للعميل أو إغلاقه في أي لحظة من الجدول أدناه.'
                : 'Uploaded files are locked from client view by default — open or lock access anytime from the vault table below.'}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'العميل (بالكود والاسم)' : 'Client'}</label>
            <select
              value={uploadClientId || clients[0]?.id || ''}
              onChange={(e) => setUploadClientId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
            >
              {clients.map((c, idx) => (
                <option key={c.id} value={c.id}>
                  {ensureClientCode(c.clientCode, idx)} — {c.name} {c.archived ? (isAr ? '(مؤرشف)' : '(Archived)') : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'عنوان المستند' : 'Document Title'}</label>
            <input
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
              placeholder={isAr ? 'مثال: عقد توريد أو شهادة تخرج PDF' : 'e.g. Contract or Certificate PDF'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'تصنيف الملف' : 'Category'}</label>
            <select
              value={uploadCat}
              onChange={(e) => setUploadCat(e.target.value as ClientDocumentItem['category'])}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
            >
              <option value="source">{isAr ? 'ملف وارد من العميل (PDF)' : 'Client Incoming PDF'}</option>
              <option value="deliverable">{isAr ? 'نسخة ترجمة نهائية معتمدة' : 'Certified Deliverable'}</option>
              <option value="contract">{isAr ? 'عقد / اتفاقية أرشيف' : 'Contract / Agreement'}</option>
              <option value="id_doc">{isAr ? 'وثيقة هوية / سجل تجاري' : 'ID / Commercial Register'}</option>
            </select>
          </div>
          <div>
            <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-bold cursor-pointer transition">
              <FileUp className="w-4 h-4" />
              {uploadingDoc ? (isAr ? 'جاري الرفع...' : 'Uploading...') : isAr ? 'اختيار ورفع PDF / مستند' : 'Upload PDF / File'}
              <input
                type="file"
                className="hidden"
                accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                disabled={uploadingDoc}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleVaultUpload(f);
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B2D4D] cursor-pointer">
          <input
            type="checkbox"
            checked={uploadVisibleToClient}
            onChange={(e) => setUploadVisibleToClient(e.target.checked)}
            className="accent-emerald-700"
          />
          {isAr
            ? 'إتاحة الملف للعميل فور الرفع (اتركه غير محدد ليبقى مغلقاً في أرشيف الإدارة فقط)'
            : 'Open file to client immediately upon upload (leave unchecked to keep locked)'}
        </label>
      </div>

      {/* Search, Visibility & Category Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative w-full xl:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            value={docSearch}
            onChange={(e) => setDocSearch(e.target.value)}
            placeholder={isAr ? 'ابحث بكود الملف أو كود العميل CLI أو الطلب EV...' : 'Search doc code, CLI code, order, filename...'}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
            {(
              [
                { id: 'all', ar: 'كل الصلاحيات', en: 'All Access' },
                { id: 'open', ar: 'مفتوح للعميل', en: 'Open' },
                { id: 'locked', ar: 'مغلق عن العميل', en: 'Locked' },
              ] as const
            ).map((vf) => (
              <button
                key={vf.id}
                type="button"
                onClick={() => setDocVisibilityFilter(vf.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                  docVisibilityFilter === vf.id
                    ? vf.id === 'open'
                      ? 'bg-emerald-700 text-white'
                      : vf.id === 'locked'
                      ? 'bg-amber-600 text-white'
                      : 'bg-[#0B2D4D] text-white'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {isAr ? vf.ar : vf.en}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
            {(
              [
                { id: 'all', ar: 'الكل', en: 'All' },
                { id: 'source', ar: 'ملفات العملاء الواردة', en: 'Incoming PDFs' },
                { id: 'deliverable', ar: 'النسخ النهائية', en: 'Deliverables' },
                { id: 'archive', ar: 'أرشيف العقود', en: 'Archive Docs' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDocFilter(f.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                  docFilter === f.id ? 'bg-[#0B2D4D] text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {isAr ? f.ar : f.en}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Unified Documents Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
            <tr>
              <th className="py-3.5 px-4 text-start">{isAr ? 'كود المستند' : 'Doc Code'}</th>
              <th className="py-3.5 px-4 text-start">{isAr ? 'العميل والكود' : 'Client & Code'}</th>
              <th className="py-3.5 px-4 text-start">{isAr ? 'المستند واسم الملف' : 'Document & Filename'}</th>
              <th className="py-3.5 px-4 text-start">{isAr ? 'النوع والتاريخ' : 'Type & Date'}</th>
              <th className="py-3.5 px-4 text-center">{isAr ? 'صلاحية العميل' : 'Client Access'}</th>
              <th className="py-3.5 px-4 text-end">{isAr ? 'معاينة وتحميل' : 'Preview & Download'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredDocs.map((row) => {
              const dlUrl = withFileAccessParams(row.fileUrl, { download: true, staffViewToken });
              return (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-3.5 px-4 font-mono-num font-extrabold text-[#0B2D4D] whitespace-nowrap">
                    {row.docCode}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{row.clientName}</span>
                      {row.clientArchived && (
                        <span className="text-[10px] font-bold text-amber-700">
                          · {isAr ? 'مؤرشف' : 'Archived'}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono-num text-[#B68A35] font-bold">{row.clientCode}</div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#0B2D4D] shrink-0" />
                      <span className="truncate max-w-xs">{row.title}</span>
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-500 mt-0.5 truncate max-w-xs">
                      {row.fileName}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div
                      className={`text-[11px] font-bold ${
                        row.category === 'source'
                          ? 'text-sky-700'
                          : row.category === 'deliverable'
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {row.category === 'source'
                        ? isAr ? 'ملف وارد من العميل' : 'Client Source PDF'
                        : row.category === 'deliverable'
                        ? isAr ? 'نسخة معتمدة' : 'Certified Output'
                        : isAr ? 'مستند أرشيف' : 'Archive Document'}
                    </div>
                    <div className="text-[11px] font-mono-num text-slate-400">{row.date || '—'}</div>
                  </td>
                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    <button
                      type="button"
                      disabled={togglingRowId === row.id}
                      onClick={() => handleToggleRowVisibility(row)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold border transition disabled:opacity-50 ${
                        row.clientVisible
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                      }`}
                      title={
                        row.clientVisible
                          ? isAr ? 'اضغط لقفل الملف وإخفائه عن العميل' : 'Click to lock file from client'
                          : isAr ? 'اضغط لفتح الملف وإتاحته للعميل' : 'Click to open file for client'
                      }
                    >
                      {row.clientVisible ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {row.clientVisible
                        ? isAr ? 'مفتوح للعميل' : 'Open to Client'
                        : isAr ? 'مغلق عن العميل' : 'Locked'}
                    </button>
                  </td>
                  <td className="py-3.5 px-4 text-end whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewFile({
                            title: row.title,
                            fileName: row.fileName,
                            fileUrl: row.fileUrl,
                            docCode: row.docCode,
                            clientName: row.clientName,
                            clientCode: row.clientCode,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B2D4D] text-white font-bold hover:bg-[#071E35] transition"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isAr ? 'معاينة PDF' : 'Preview'}
                      </button>
                      <a
                        href={dlUrl}
                        download={row.fileName}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold hover:bg-slate-50 transition"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {isAr ? 'تحميل' : 'Download'}
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredDocs.length === 0 && (
              <tr>
                <td colSpan={6} className="py-12 text-center text-xs text-slate-400">
                  {isAr ? 'لا توجد ملفات مطابقة للبحث حالياً' : 'No documents match your search'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PdfPreviewModal
        file={previewFile}
        lang={lang}
        staffViewToken={staffViewToken}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
};
