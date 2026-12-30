import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Download,
  Eye,
  FileText,
  FileUp,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RefreshCw,
  Sparkles,
  Trash2,
  TrendingUp,
  Unlock,
  X,
} from 'lucide-react';
import type {
  BranchItem,
  ClientItem,
  CompanyInfo,
  Currency,
  Lang,
  OrderItem,
  OrderStage,
  PricingConfig,
  QuoteItem,
  ServiceItem,
  TransactionItem,
  TranslatorItem,
  UserRole,
} from '../../types';
import {
  calculateQuote,
  exportRowsToCsv,
  formatMoney,
  langName,
  LANGUAGE_OPTIONS,
  ORDER_STAGES,
  stageLabel,
  stageProgress,
} from '../../utils/pricing';
import { ensureClientCode, generateNextCode, withFileAccessParams } from '../../utils/codes';
import { InvoiceModal } from '../InvoiceModal';
import { PdfPreviewModal, type PreviewFilePayload } from '../PdfPreviewModal';

interface OperationsPanelsProps {
  section: 'dashboard' | 'pos' | 'workflow' | 'quotes';
  lang: Lang;
  role: UserRole;
  authToken?: string | null;
  canUseAi?: boolean;
  staffViewToken?: string | null;
  initialOrderId?: string | null;
  onClearInitialOrder?: () => void;
  uid: string;
  userName: string;
  company: CompanyInfo;
  pricing: PricingConfig;
  services: ServiceItem[];
  branches: BranchItem[];
  translators: TranslatorItem[];
  orders: OrderItem[];
  quotes: QuoteItem[];
  clients: ClientItem[];
  transactions: TransactionItem[];
  onSeedDatabase: () => Promise<void>;
  onCreateOrder: (order: OrderItem, initialPayment?: number, paymentMethod?: string) => Promise<void>;
  onUpdateOrder: (order: OrderItem, paymentDelta?: number, paymentMethod?: string) => Promise<void>;
  onDeleteOrderOrRequestApproval: (order: OrderItem) => Promise<void>;
  onConvertQuote: (quote: QuoteItem) => Promise<void>;
  onIssuePaymentLink?: (order: OrderItem) => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminOperationsPanels: React.FC<OperationsPanelsProps> = ({
  section,
  lang,
  role,
  authToken,
  canUseAi = true,
  staffViewToken,
  initialOrderId,
  onClearInitialOrder,
  uid,
  company,
  pricing,
  services,
  branches,
  translators,
  orders,
  quotes,
  clients,
  transactions,
  onSeedDatabase,
  onCreateOrder,
  onUpdateOrder,
  onDeleteOrderOrRequestApproval,
  onConvertQuote,
  onIssuePaymentLink,
  onToast,
}) => {
  const isAr = lang === 'ar';

  // Dashboard seed, financial chart & AI executive brief state
  const [seeding, setSeeding] = useState(false);
  const [hoveredBucketIdx, setHoveredBucketIdx] = useState<number | null>(null);
  const [aiBrief, setAiBrief] = useState('');
  const [aiBriefBusy, setAiBriefBusy] = useState(false);
  const [aiBriefError, setAiBriefError] = useState('');

  // POS Intake state
  const [posClientCode, setPosClientCode] = useState('');
  const [posClientName, setPosClientName] = useState('');
  const [posClientPhone, setPosClientPhone] = useState('');
  const [posTitle, setPosTitle] = useState('');
  const [posService, setPosService] = useState('certified');
  const [posSourceLang, setPosSourceLang] = useState('ar');
  const [posTargetLang, setPosTargetLang] = useState('en');
  const [posPages, setPosPages] = useState(3);
  const [posUrgency, setPosUrgency] = useState<'standard' | 'express' | 'urgent'>('standard');
  const [posStamp, setPosStamp] = useState(true);
  const [posNotary, setPosNotary] = useState(false);
  const [posManualPrice, setPosManualPrice] = useState<string>('');
  const [posPaidNow, setPosPaidNow] = useState<string>('0');
  const [posPayMethod, setPosPayMethod] = useState('Cash POS');
  const [posBranchId, setPosBranchId] = useState(branches[0]?.id || 'br-mohandessin');
  const [posSourceFileUrl, setPosSourceFileUrl] = useState('');
  const [posSourceFileName, setPosSourceFileName] = useState('');
  const [posUploadingFile, setPosUploadingFile] = useState(false);
  const [posSaving, setPosSaving] = useState(false);

  // Workflow Board state
  const [wfView, setWfView] = useState<'kanban' | 'table'>('kanban');
  const [wfSearch, setWfSearch] = useState('');
  const [wfStageFilter, setWfStageFilter] = useState<'all' | OrderStage>('all');
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderItem | null>(null);
  const [previewPdf, setPreviewPdf] = useState<PreviewFilePayload | null>(null);
  const [collectDelta, setCollectDelta] = useState('');
  const [collectMethod, setCollectMethod] = useState('InstaPay');
  const [deliverableUploading, setDeliverableUploading] = useState(false);
  const [sourceUploading, setSourceUploading] = useState(false);
  const [issuingPayLink, setIssuingPayLink] = useState(false);

  // Deep-jump to an order from Ctrl+K or Quick Jump bar
  useEffect(() => {
    if (section === 'workflow' && initialOrderId) {
      const target = orders.find((o) => o.id === initialOrderId || o.trackingCode === initialOrderId);
      if (target) {
        setSelectedOrder(target);
        setCollectDelta('');
      }
      onClearInitialOrder?.();
    }
  }, [section, initialOrderId, orders, onClearInitialOrder]);

  const posAutoCalc = useMemo(
    () =>
      calculateQuote(
        {
          serviceKey: posService,
          targetLang: posTargetLang,
          mode: 'pages',
          count: posPages,
          urgency: posUrgency,
          requiresStamp: posStamp,
          requiresNotary: posNotary,
          currency: 'EGP',
        },
        pricing,
        []
      ),
    [posService, posTargetLang, posPages, posUrgency, posStamp, posNotary, pricing]
  );

  const posFinalTotal = posManualPrice.trim() ? Math.max(0, Number(posManualPrice) || 0) : posAutoCalc.totalEgp;

  const kpis = useMemo(() => {
    const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const receivables = orders.reduce((s, o) => s + Math.max(0, o.totalAmount - o.paidAmount), 0);
    const activeCount = orders.filter((o) => o.stage !== 'delivered').length;
    return { income, expense, net: income - expense, receivables, activeCount };
  }, [orders, transactions]);

  const financialSeries = useMemo(() => {
    const map = new Map<string, { label: string; income: number; expense: number }>();
    const sorted = [...transactions].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    for (const tx of sorted) {
      const key = (tx.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const bucket = map.get(key) || { label: key.slice(5), income: 0, expense: 0 };
      if (tx.type === 'income') bucket.income += Number(tx.amount) || 0;
      else bucket.expense += Number(tx.amount) || 0;
      map.set(key, bucket);
    }
    const items = Array.from(map.entries())
      .map(([date, v]) => ({ date, label: v.label, income: v.income, expense: v.expense, net: v.income - v.expense }))
      .slice(-8);
    return items;
  }, [transactions]);

  const handleGenerateAiBrief = async () => {
    if (aiBriefBusy || !canUseAi) return;
    setAiBriefBusy(true);
    setAiBriefError('');
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const unpaidTop = orders
        .map((o) => ({ code: o.trackingCode, client: o.clientName, due: Math.max(0, o.totalAmount - o.paidAmount), stage: o.stage }))
        .filter((x) => x.due > 0)
        .slice(0, 8);
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          lang,
          message: isAr
            ? 'قدّم موجزاً تنفيذياً مركّزاً من 4 نقاط لإدارة إيفرست اليوم: الوضع المالي وصافي الخزينة، أولوية تحصيل المستحقات، اختناقات مراحل التشغيل، وتوصية فورية لزيادة الإنتاجية.'
            : 'Provide a sharp 4-bullet executive briefing for EVEREST management today: cashflow & net margin, receivables priority, workflow bottlenecks, and one immediate operational action.',
          contextSummary: JSON.stringify({
            totalOrders: orders.length,
            activeOrders: kpis.activeCount,
            deliveredOrders: orders.filter((o) => o.stage === 'delivered').length,
            totalClients: clients.length,
            pendingQuotes: quotes.filter((q) => q.status === 'pending').length,
            incomeEgp: kpis.income,
            expenseEgp: kpis.expense,
            netEgp: kpis.net,
            receivablesEgp: kpis.receivables,
            unpaidTop,
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'AI brief unavailable');
      setAiBrief(json.reply || '');
    } catch (err) {
      setAiBriefError(err instanceof Error ? err.message : isAr ? 'تعذر توليد التحليل الذكي' : 'Could not generate AI brief');
    } finally {
      setAiBriefBusy(false);
    }
  };

  const filteredOrders = useMemo(() => {
    const q = wfSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (wfStageFilter !== 'all' && o.stage !== wfStageFilter) return false;
      if (!q) return true;
      return (
        o.trackingCode.toLowerCase().includes(q) ||
        (o.clientCode || '').toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        o.title.toLowerCase().includes(q)
      );
    });
  }, [orders, wfSearch, wfStageFilter]);

  const uploadFileToServer = async (file: File): Promise<{ url: string; fileName: string }> => {
    const dataBase64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Read error'));
      reader.readAsDataURL(file);
    });
    const res = await fetch('/api/files/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: file.name, dataBase64 }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');
    return { url: data.url, fileName: data.fileName };
  };

  const handlePosFileAttach = async (file: File) => {
    setPosUploadingFile(true);
    try {
      const uploaded = await uploadFileToServer(file);
      setPosSourceFileUrl(uploaded.url);
      setPosSourceFileName(uploaded.fileName);
      onToast(isAr ? 'تم إرفاق ملف العميل بنجاح' : 'Client file attached', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      setPosUploadingFile(false);
    }
  };

  const handlePosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posClientName.trim() || !posTitle.trim()) return;
    setPosSaving(true);
    try {
      const now = new Date();
      const trackingCode = generateNextCode(
        'EV',
        orders.map((o) => o.trackingCode),
        4,
        true
      );
      const paid = Math.min(posFinalTotal, Math.max(0, Number(posPaidNow) || 0));
      const due = new Date(now.getTime() + posAutoCalc.estimatedHours * 3600 * 1000).toISOString().slice(0, 10);
      const newOrder: OrderItem = {
        id: `ord-${Date.now()}`,
        trackingCode,
        clientCode: posClientCode || undefined,
        ownerUid: uid,
        clientName: posClientName.trim(),
        clientPhone: posClientPhone.trim(),
        clientEmail: '',
        title: posTitle.trim(),
        serviceType: posService,
        sourceLang: posSourceLang,
        targetLang: posTargetLang,
        pages: posPages,
        words: posPages * (pricing.wordsPerPage || 250),
        urgency: posUrgency,
        requiresStamp: posStamp,
        requiresNotary: posNotary,
        stage: 'new',
        progress: 15,
        totalAmount: posFinalTotal,
        paidAmount: paid,
        currency: 'EGP' as Currency,
        branchId: posBranchId,
        source: 'pos',
        sourceFileUrl: posSourceFileUrl || undefined,
        sourceFileName: posSourceFileName || undefined,
        sourceVisibleToClient: false,
        deliverableVisibleToClient: false,
        dueDate: due,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      };
      await onCreateOrder(newOrder, paid, posPayMethod);
      setPosClientCode('');
      setPosClientName('');
      setPosClientPhone('');
      setPosTitle('');
      setPosManualPrice('');
      setPosPaidNow('0');
      setPosSourceFileUrl('');
      setPosSourceFileName('');
      setInvoiceOrder(newOrder);
    } finally {
      setPosSaving(false);
    }
  };

  const handleOrderFileUpload = async (order: OrderItem, kind: 'source' | 'deliverable', file: File) => {
    if (kind === 'source') setSourceUploading(true);
    else setDeliverableUploading(true);
    try {
      const uploaded = await uploadFileToServer(file);
      const updated: OrderItem =
        kind === 'source'
          ? {
              ...order,
              sourceFileUrl: uploaded.url,
              sourceFileName: uploaded.fileName,
              sourceVisibleToClient: order.sourceVisibleToClient ?? false,
              updatedAt: new Date().toISOString(),
            }
          : {
              ...order,
              deliverableFileUrl: uploaded.url,
              deliverableFileName: uploaded.fileName,
              deliverableVisibleToClient: order.deliverableVisibleToClient ?? false,
              updatedAt: new Date().toISOString(),
            };
      await onUpdateOrder(updated);
      setSelectedOrder(updated);
      onToast(
        kind === 'source'
          ? isAr ? 'تم رفع ملف العميل الأصلي' : 'Client source PDF uploaded'
          : isAr ? 'تم رفع النسخة النهائية بنجاح' : 'Deliverable uploaded',
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed', 'error');
    } finally {
      if (kind === 'source') setSourceUploading(false);
      else setDeliverableUploading(false);
    }
  };

  const buildWhatsAppClientUrl = (order: OrderItem) => {
    const phone = (order.clientPhone || '').replace(/\D/g, '');
    const remaining = Math.max(0, order.totalAmount - order.paidAmount);
    const msg = isAr
      ? `مرحباً ${order.clientName}، تحديث من مكتب إيفرست للترجمة المعتمدة بخصوص طلبك (${order.trackingCode}):\nالحالة الحالية: ${stageLabel(order.stage, 'ar')}\nالمتبقي للسداد: ${formatMoney(remaining, order.currency, 'ar')}`
      : `Hello ${order.clientName}, EVEREST Certified Translation update for order ${order.trackingCode}:\nStage: ${stageLabel(order.stage, 'en')}\nRemaining balance: ${formatMoney(remaining, order.currency, 'en')}`;
    return `https://wa.me/${phone || company.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  };

  // ============================================================
  // 1. EXECUTIVE DASHBOARD
  // ============================================================
  if (section === 'dashboard') {
    const maxStageCount = Math.max(
      1,
      ...ORDER_STAGES.map((st) => orders.filter((o) => o.stage === st.key).length)
    );
    return (
      <div className="space-y-6">
        {role === 'admin' && orders.length === 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-[#0B2D4D]">
                {isAr ? 'قاعدة البيانات السحابية جاهزة للتهيئة' : 'Cloud Firestore Ready for Initial Seeding'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isAr
                  ? 'يمكنك تهيئة البيانات المؤسسية الأساسية (الخدمات، المترجمين، الطلبات النموذجية، الخزينة والمخزون) بضغطة واحدة.'
                  : 'Populate starter services, linguists, sample orders, treasury ledger, and inventory in one click.'}
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  await onSeedDatabase();
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] shrink-0 disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              {seeding ? (isAr ? 'جاري التهيئة...' : 'Seeding...') : isAr ? 'تهيئة بيانات إيفرست السحابية' : 'Initialize EVEREST Cloud Data'}
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: isAr ? 'الطلبات النشطة' : 'Active Dossiers', val: String(kpis.activeCount), sub: `${orders.length} ${isAr ? 'إجمالي' : 'total'}` },
            { label: isAr ? 'إجمالي الإيرادات' : 'Gross Revenue', val: formatMoney(kpis.income, 'EGP', lang), sub: isAr ? 'الخزينة والتحصيل' : 'Collected income' },
            { label: isAr ? 'صافي الربح' : 'Net Treasury', val: formatMoney(kpis.net, 'EGP', lang), sub: `${isAr ? 'المصروفات:' : 'Expenses:'} ${formatMoney(kpis.expense, 'EGP', lang)}` },
            { label: isAr ? 'مستحقات قيد التحصيل' : 'Receivables Due', val: formatMoney(kpis.receivables, 'EGP', lang), sub: `${quotes.filter((q) => q.status === 'pending').length} ${isAr ? 'عروض أسعار معلقة' : 'pending quotes'}` },
          ].map((k, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1">
              <div className="text-xs font-semibold text-slate-500">{k.label}</div>
              <div className="text-2xl font-black font-mono-num text-[#0B2D4D]">{k.val}</div>
              <div className="text-xs text-slate-400 font-mono-num">{k.sub}</div>
            </div>
          ))}
        </div>

        {/* Financial Performance SVG Chart + 1-Click AI Executive Brief */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          {/* Interactive SVG Income vs Expenses Chart */}
          <div className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#0B2D4D] flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#B68A35]" />
                  {isAr ? 'التدفق المالي اليومي (الإيرادات مقابل المصروفات)' : 'Financial Cashflow (Income vs. Expenses)'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {isAr ? 'مرر المؤشر على أي عمود لعرض تفاصيل الإيراد والمصروف وصافي الربح' : 'Hover any date bar for income, expense, and net breakdown'}
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#0B2D4D]">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#0B2D4D]" />
                  {isAr ? 'إيرادات' : 'Income'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-amber-700">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#B68A35]" />
                  {isAr ? 'مصروفات' : 'Expenses'}
                </span>
              </div>
            </div>

            {financialSeries.length > 0 ? (
              (() => {
                const maxVal = Math.max(
                  100,
                  ...financialSeries.flatMap((d) => [d.income, d.expense])
                );
                const svgW = 560;
                const svgH = 210;
                const padL = 42;
                const padR = 14;
                const padT = 16;
                const padB = 34;
                const plotW = svgW - padL - padR;
                const plotH = svgH - padT - padB;
                const slotW = plotW / Math.max(1, financialSeries.length);
                const barW = Math.min(22, Math.max(8, slotW * 0.28));
                const activeBucket =
                  hoveredBucketIdx !== null ? financialSeries[hoveredBucketIdx] : financialSeries[financialSeries.length - 1];

                return (
                  <div className="space-y-3">
                    <div className="w-full overflow-x-auto">
                      <svg
                        viewBox={`0 0 ${svgW} ${svgH}`}
                        className="w-full h-52 select-none"
                        role="img"
                        aria-label={isAr ? 'رسم بياني للتدفق المالي' : 'Financial Cashflow Chart'}
                      >
                        {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                          const y = padT + plotH * (1 - ratio);
                          const tickVal = Math.round(maxVal * ratio);
                          return (
                            <g key={idx}>
                              <line
                                x1={padL}
                                x2={svgW - padR}
                                y1={y}
                                y2={y}
                                stroke="#E2E8F0"
                                strokeDasharray={ratio === 0 ? undefined : '3 3'}
                              />
                              <text
                                x={padL - 6}
                                y={y + 3}
                                textAnchor="end"
                                className="fill-slate-400 text-[9px] font-mono-num"
                              >
                                {tickVal >= 1000 ? `${(tickVal / 1000).toFixed(1)}k` : tickVal}
                              </text>
                            </g>
                          );
                        })}

                        {financialSeries.map((pt, i) => {
                          const cx = padL + slotW * i + slotW / 2;
                          const incH = Math.max(2, (pt.income / maxVal) * plotH);
                          const expH = Math.max(2, (pt.expense / maxVal) * plotH);
                          const isHovered = hoveredBucketIdx === i;
                          return (
                            <g
                              key={pt.date}
                              onMouseEnter={() => setHoveredBucketIdx(i)}
                              onMouseLeave={() => setHoveredBucketIdx(null)}
                              className="cursor-pointer"
                            >
                              {isHovered && (
                                <rect
                                  x={padL + slotW * i + 2}
                                  y={padT}
                                  width={slotW - 4}
                                  height={plotH}
                                  rx={6}
                                  fill="#F1F5F9"
                                />
                              )}
                              <rect
                                x={cx - barW - 2}
                                y={padT + plotH - incH}
                                width={barW}
                                height={incH}
                                rx={4}
                                fill="#0B2D4D"
                                opacity={hoveredBucketIdx === null || isHovered ? 1 : 0.55}
                              />
                              <rect
                                x={cx + 2}
                                y={padT + plotH - expH}
                                width={barW}
                                height={expH}
                                rx={4}
                                fill="#B68A35"
                                opacity={hoveredBucketIdx === null || isHovered ? 1 : 0.55}
                              />
                              <text
                                x={cx}
                                y={svgH - 12}
                                textAnchor="middle"
                                className={`text-[10px] font-mono-num ${isHovered ? 'fill-[#0B2D4D] font-bold' : 'fill-slate-500'}`}
                              >
                                {pt.label}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>

                    {activeBucket && (
                      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono-num">
                        <span className="font-bold text-slate-700">{activeBucket.date}</span>
                        <div className="flex flex-wrap items-center gap-4">
                          <span className="text-emerald-700 font-bold">
                            {isAr ? 'إيراد:' : 'In:'} {formatMoney(activeBucket.income, 'EGP', lang)}
                          </span>
                          <span className="text-amber-800 font-bold">
                            {isAr ? 'مصروف:' : 'Out:'} {formatMoney(activeBucket.expense, 'EGP', lang)}
                          </span>
                          <span className="text-[#0B2D4D] font-extrabold">
                            {isAr ? 'الصافي:' : 'Net:'} {formatMoney(activeBucket.net, 'EGP', lang)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()
            ) : (
              <div className="h-52 flex items-center justify-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                {isAr ? 'ستظهر بيانات الرسم المالي تلقائياً بمجرد تسجيل حركات الخزينة' : 'Chart populates automatically once treasury transactions are logged'}
              </div>
            )}
          </div>

          {/* 1-Click AI Executive Brief Panel */}
          <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0B2D4D] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#B68A35]" />
                  {isAr ? 'التحليل التنفيذي الذكي (AI Brief)' : 'AI Executive Brief'}
                </h3>
                {aiBrief && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(aiBrief).catch(() => {});
                      onToast(isAr ? 'تم نسخ التحليل الذكي' : 'AI brief copied', 'success');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-[#0B2D4D]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {isAr ? 'نسخ' : 'Copy'}
                  </button>
                )}
              </div>

              {aiBrief ? (
                <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-xl p-4 max-h-56 overflow-y-auto">
                  {aiBrief}
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs text-slate-600 leading-relaxed">
                  <p className="font-bold text-[#0B2D4D]">
                    {isAr ? 'قراءة فورية لأداء إيفرست من البيانات الحية:' : 'Instant read on live EVEREST metrics:'}
                  </p>
                  <p>
                    {isAr
                      ? 'اضغط زر التحليل أدناه ليقوم المساعد الذكي بفحص صافي الخزينة، المتبقي لدى العملاء، والطلبات الجارية ويقترح عليك أهم الأولويات اليوم.'
                      : 'Click below to analyze live cashflow, pending client balances, and workflow queues into an actionable executive brief.'}
                  </p>
                </div>
              )}

              {aiBriefError && (
                <div className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5">
                  {aiBriefError}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={aiBriefBusy || !canUseAi}
              onClick={handleGenerateAiBrief}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-extrabold transition disabled:opacity-50"
            >
              {aiBriefBusy ? (
                <RefreshCw className="w-4 h-4 text-[#E8C983] animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-[#E8C983]" />
              )}
              {aiBriefBusy
                ? isAr ? 'جاري إعداد التحليل الذكي...' : 'Generating Executive Brief...'
                : aiBrief
                ? isAr ? 'تحديث التحليل التنفيذي' : 'Refresh AI Brief'
                : isAr ? 'توليد التحليل التنفيذي الذكي الآن' : 'Generate AI Executive Brief'}
            </button>
          </div>
        </div>

        {/* Stage Distribution & Urgent Orders */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#0B2D4D]">
              {isAr ? 'توزيع الطلبات حسب مراحل التشغيل' : 'Workflow Stage Distribution'}
            </h3>
            <div className="space-y-3">
              {ORDER_STAGES.map((st) => {
                const cnt = orders.filter((o) => o.stage === st.key).length;
                const pct = Math.round((cnt / maxStageCount) * 100);
                return (
                  <div key={st.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">{isAr ? st.labelAr : st.labelEn}</span>
                      <span className="font-mono-num font-bold text-[#0B2D4D]">{cnt}</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0B2D4D] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#0B2D4D]">
              {isAr ? 'أحدث الطلبات الجارية' : 'Priority Active Orders'}
            </h3>
            <div className="divide-y divide-slate-100">
              {orders
                .filter((o) => o.stage !== 'delivered')
                .slice(0, 5)
                .map((o) => (
                  <div key={o.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-mono-num text-slate-500">
                        {o.trackingCode} · {stageLabel(o.stage, lang)}
                      </div>
                      <div className="text-sm font-bold text-slate-900 truncate">{o.title}</div>
                      <div className="text-xs text-slate-500">{o.clientName}</div>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="text-xs font-mono-num font-bold text-[#0B2D4D]">
                        {formatMoney(o.totalAmount, o.currency, lang)}
                      </div>
                      <div className="text-[11px] font-mono-num text-amber-700">
                        {isAr ? 'متبقي:' : 'Due:'} {formatMoney(Math.max(0, o.totalAmount - o.paidAmount), o.currency, lang)}
                      </div>
                    </div>
                  </div>
                ))}
              {orders.filter((o) => o.stage !== 'delivered').length === 0 && (
                <p className="py-8 text-center text-xs text-slate-400">
                  {isAr ? 'لا توجد طلبات نشطة حالياً' : 'No active orders yet'}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // 2. POS IN-OFFICE DESK INTAKE
  // ============================================================
  if (section === 'pos') {
    return (
      <div className="max-w-4xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h2 className="text-lg font-extrabold text-[#0B2D4D]">
            {isAr ? 'نقطة الاستلام المباشر بالمكتب (POS)' : 'In-Office POS Desk Intake'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr ? 'تسجيل فوري للعميل مع تسعير تلقائي أو يدوي مرن وإصدار إيصال مطبوع' : 'Walk-in client order intake with auto/manual pricing and instant printable receipt'}
          </p>
        </div>

        <form onSubmit={handlePosSubmit} className="space-y-5">
          {/* Existing Client Quick Lookup */}
          {clients.length > 0 && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center gap-3">
              <label className="text-xs font-bold text-[#0B2D4D] shrink-0">
                {isAr ? 'عميل مسجل سابقاً (اختياري):' : 'Existing Client (Optional):'}
              </label>
              <select
                value={posClientCode}
                onChange={(e) => {
                  const code = e.target.value;
                  setPosClientCode(code);
                  const found = clients.find((c, idx) => ensureClientCode(c.clientCode, idx) === code);
                  if (found) {
                    setPosClientName(found.name);
                    setPosClientPhone(found.phone || '');
                  }
                }}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="">{isAr ? '— عميل جديد (سيتم توليد كود CLI تلقائياً) —' : '— New Client (Auto-generate CLI code) —'}</option>
                {clients.map((c, idx) => {
                  const code = ensureClientCode(c.clientCode, idx);
                  return (
                    <option key={c.id} value={code}>
                      {code} — {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {isAr ? 'اسم العميل / الشركة *' : 'Client Name *'}{' '}
                {posClientCode && <span className="font-mono-num text-[#B68A35]">({posClientCode})</span>}
              </label>
              <input required value={posClientName} onChange={(e) => setPosClientName(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'رقم الهاتف / واتساب' : 'Phone / WhatsApp'}</label>
              <input value={posClientPhone} onChange={(e) => setPosClientPhone(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'بيان المستند *' : 'Document Title *'}</label>
              <input required value={posTitle} onChange={(e) => setPosTitle(e.target.value)} placeholder={isAr ? 'مثال: شهادة تخرج + كشف درجات' : 'e.g. Graduation Certificate'} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'الفرع المستلم' : 'Receiving Branch'}</label>
              <select value={posBranchId} onChange={(e) => setPosBranchId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white">
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{isAr ? b.nameAr : b.nameEn}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'الخدمة' : 'Service'}</label>
              <select value={posService} onChange={(e) => setPosService(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                {services.map((s) => (
                  <option key={s.key} value={s.key}>{isAr ? s.titleAr : s.titleEn}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'من لغة' : 'From'}</label>
              <select value={posSourceLang} onChange={(e) => setPosSourceLang(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                {LANGUAGE_OPTIONS.map((l) => <option key={l.code} value={l.code}>{isAr ? l.ar : l.en}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'إلى لغة' : 'To'}</label>
              <select value={posTargetLang} onChange={(e) => setPosTargetLang(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
                {LANGUAGE_OPTIONS.map((l) => <option key={l.code} value={l.code}>{isAr ? l.ar : l.en}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'عدد الصفحات' : 'Pages'}</label>
              <input type="number" min={1} value={posPages} onChange={(e) => setPosPages(Math.max(1, Number(e.target.value) || 1))} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono-num" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <select value={posUrgency} onChange={(e) => setPosUrgency(e.target.value as 'standard' | 'express' | 'urgent')} className="px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold">
              <option value="standard">{isAr ? 'تسليم عادي' : 'Standard'}</option>
              <option value="express">{isAr ? 'تسليم سريع' : 'Express'}</option>
              <option value="urgent">{isAr ? 'تسليم عاجل VIP' : 'Urgent VIP'}</option>
            </select>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
              <input type="checkbox" checked={posStamp} onChange={(e) => setPosStamp(e.target.checked)} className="accent-[#0B2D4D]" />
              {isAr ? 'ختم معتمد' : 'Official Stamp'}
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
              <input type="checkbox" checked={posNotary} onChange={(e) => setPosNotary(e.target.checked)} className="accent-[#0B2D4D]" />
              {isAr ? 'توثيق شهر عقاري' : 'Notary Prep'}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {isAr ? `السعر اليدوي (التلقائي: ${posAutoCalc.totalEgp} ج.م)` : `Manual Override (Auto: ${posAutoCalc.totalEgp})`}
              </label>
              <input type="number" min={0} value={posManualPrice} onChange={(e) => setPosManualPrice(e.target.value)} placeholder={String(posAutoCalc.totalEgp)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'المدفوع حالياً (العربون)' : 'Paid Now'}</label>
              <input type="number" min={0} value={posPaidNow} onChange={(e) => setPosPaidNow(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono-num" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">{isAr ? 'طريقة التحصيل' : 'Payment Method'}</label>
              <select value={posPayMethod} onChange={(e) => setPosPayMethod(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm">
                <option value="Cash POS">{isAr ? 'نقدي (خزينة المكتب)' : 'Cash POS'}</option>
                <option value="InstaPay">InstaPay</option>
                <option value="Paymob Card">{isAr ? 'بطاقة بنكية' : 'Bank Card'}</option>
                <option value="Vodafone Cash">Vodafone Cash</option>
              </select>
            </div>
          </div>

          {/* Client PDF Attachment at POS */}
          <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#0B2D4D] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[#B68A35]" />
                {isAr ? 'ملف العميل المرسل (PDF / صور / مستندات)' : 'Client Source File (PDF / Images / Docs)'}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                {posSourceFileName
                  ? `${isAr ? 'تم إرفاق:' : 'Attached:'} ${posSourceFileName}`
                  : isAr ? 'اختياري — ارفع ملف PDF ليظهر فوراً للمراجعة والمعاينة داخل النظام' : 'Optional — attach client PDF for immediate preview & archiving'}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {posSourceFileUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewPdf({
                      title: posTitle || posSourceFileName,
                      fileName: posSourceFileName,
                      fileUrl: posSourceFileUrl,
                      clientName: posClientName,
                      clientCode: posClientCode,
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-[#0B2D4D]"
                >
                  <Eye className="w-3.5 h-3.5" />
                  {isAr ? 'معاينة' : 'Preview'}
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B2D4D] text-xs font-bold cursor-pointer">
                <FileUp className="w-3.5 h-3.5" />
                {posUploadingFile ? (isAr ? 'جاري الرفع...' : 'Uploading...') : posSourceFileName ? (isAr ? 'تغيير الملف' : 'Replace') : isAr ? 'إرفاق PDF' : 'Attach PDF'}
                <input
                  type="file"
                  className="hidden"
                  accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                  disabled={posUploadingFile}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handlePosFileAttach(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'الإجمالي النهائي للطلب' : 'Final Order Total'}</div>
              <div className="text-2xl font-black font-mono-num text-[#0B2D4D]">
                {formatMoney(posFinalTotal, 'EGP', lang)}
              </div>
            </div>
            <button type="submit" disabled={posSaving} className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#0B2D4D] text-white text-sm font-bold hover:bg-[#071E35] disabled:opacity-60">
              <Plus className="w-4 h-4" />
              {posSaving ? (isAr ? 'جاري التسجيل...' : 'Saving...') : isAr ? 'حفظ الطلب وإصدار الإيصال' : 'Save & Print Receipt'}
            </button>
          </div>
        </form>

        <InvoiceModal order={invoiceOrder} company={company} lang={lang} onClose={() => setInvoiceOrder(null)} />
        <PdfPreviewModal file={previewPdf} lang={lang} staffViewToken={staffViewToken} onClose={() => setPreviewPdf(null)} />
      </div>
    );
  }

  // ============================================================
  // 3. WORKFLOW BOARD (KANBAN + TABLE + ORDER COMMAND MODAL)
  // ============================================================
  if (section === 'workflow') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <input
              value={wfSearch}
              onChange={(e) => setWfSearch(e.target.value)}
              placeholder={isAr ? 'ابحث بكود التتبع أو العميل...' : 'Search tracking code or client...'}
              className="w-64 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs"
            />
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5">
              <button type="button" onClick={() => setWfView('kanban')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${wfView === 'kanban' ? 'bg-[#0B2D4D] text-white' : 'text-slate-600'}`}>
                {isAr ? 'لوحة المراحل' : 'Kanban'}
              </button>
              <button type="button" onClick={() => setWfView('table')} className={`px-3 py-1.5 rounded-lg text-xs font-bold ${wfView === 'table' ? 'bg-[#0B2D4D] text-white' : 'text-slate-600'}`}>
                {isAr ? 'جدول تفصيلي' : 'Table'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `everest-orders-${new Date().toISOString().slice(0, 10)}.csv`,
                ['TrackingCode', 'Client', 'Phone', 'Title', 'Stage', 'Pages', 'Total', 'Paid', 'DueDate'],
                filteredOrders.map((o) => [o.trackingCode, o.clientName, o.clientPhone, o.title, o.stage, o.pages, o.totalAmount, o.paidAmount, o.dueDate])
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            {isAr ? 'تصدير CSV' : 'Export CSV'}
          </button>
        </div>

        {/* Stage Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setWfStageFilter('all')}
            className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              wfStageFilter === 'all'
                ? 'bg-[#0B2D4D] text-white border-[#0B2D4D]'
                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
            }`}
          >
            {isAr ? 'جميع المراحل' : 'All Stages'} ({orders.length})
          </button>
          {ORDER_STAGES.map((st) => {
            const count = orders.filter((o) => o.stage === st.key).length;
            const active = wfStageFilter === st.key;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setWfStageFilter(st.key)}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                  active
                    ? 'bg-[#0B2D4D] text-white border-[#0B2D4D]'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                }`}
              >
                {isAr ? st.labelAr : st.labelEn} <span className="font-mono-num opacity-80">({count})</span>
              </button>
            );
          })}
        </div>

        {wfView === 'kanban' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
            {ORDER_STAGES.map((st) => {
              const colOrders = filteredOrders.filter((o) => o.stage === st.key);
              return (
                <div key={st.key} className="bg-slate-100/80 border border-slate-200 rounded-2xl p-3 space-y-2.5 min-h-[340px]">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-extrabold text-[#0B2D4D]">{isAr ? st.labelAr : st.labelEn}</span>
                    <span className="text-xs font-mono-num font-bold text-slate-500">{colOrders.length}</span>
                  </div>
                  {colOrders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setSelectedOrder(o);
                        setCollectDelta('');
                      }}
                      className="w-full text-start bg-white border border-slate-200 rounded-xl p-3 space-y-1.5 hover:border-[#0B2D4D] transition"
                    >
                      <div className="text-[11px] font-mono-num text-slate-500">{o.trackingCode}</div>
                      <div className="text-xs font-bold text-slate-900 line-clamp-2">{o.title}</div>
                      <div className="text-[11px] text-slate-500 truncate">{o.clientName}</div>
                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px] font-mono-num">
                        <span className="font-bold text-[#0B2D4D]">{formatMoney(o.totalAmount, o.currency, lang)}</span>
                        {o.totalAmount > o.paidAmount ? (
                          <span className="text-amber-700">-{formatMoney(o.totalAmount - o.paidAmount, o.currency, lang)}</span>
                        ) : (
                          <span className="text-emerald-700">✓</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 text-start">{isAr ? 'الكود' : 'Code'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'العميل والمستند' : 'Client & Title'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'المرحلة' : 'Stage'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'المترجم' : 'Translator'}</th>
                  <th className="py-3 px-4 text-end">{isAr ? 'الإجمالي / المدفوع' : 'Total / Paid'}</th>
                  <th className="py-3 px-4 text-end">{isAr ? 'إدارة' : 'Action'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono-num font-bold text-[#0B2D4D]">{o.trackingCode}</td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{o.title}</div>
                      <div className="text-slate-500">{o.clientName}</div>
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-700">{stageLabel(o.stage, lang)}</td>
                    <td className="py-3 px-4 text-slate-600">{o.translatorName || '—'}</td>
                    <td className="py-3 px-4 text-end font-mono-num">
                      <div className="font-bold text-[#0B2D4D]">{formatMoney(o.totalAmount, o.currency, lang)}</div>
                      <div className="text-emerald-700">{formatMoney(o.paidAmount, o.currency, lang)}</div>
                    </td>
                    <td className="py-3 px-4 text-end">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedOrder(o);
                          setCollectDelta('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#0B2D4D] text-white font-bold"
                      >
                        {isAr ? 'تحكم' : 'Manage'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Order Command Modal */}
        {selectedOrder && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full overflow-hidden shadow-2xl my-6">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono-num text-slate-500">
                    {selectedOrder.trackingCode}
                    {selectedOrder.clientCode ? ` · ${selectedOrder.clientCode}` : ''}
                  </div>
                  <h3 className="font-bold text-[#0B2D4D] text-sm">{selectedOrder.title}</h3>
                </div>
                <button type="button" onClick={() => setSelectedOrder(null)} className="p-1.5 text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-6 space-y-5 text-sm">
                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                  <div>
                    <span className="text-slate-500">{isAr ? 'العميل:' : 'Client:'}</span>{' '}
                    <span className="font-bold text-slate-900">{selectedOrder.clientName}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{isAr ? 'اللغات:' : 'Pair:'}</span>{' '}
                    <span className="font-bold text-slate-900">
                      {langName(selectedOrder.sourceLang, lang)} → {langName(selectedOrder.targetLang, lang)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{isAr ? 'الهاتف:' : 'Phone:'}</span>{' '}
                    <span className="font-mono-num font-semibold">{selectedOrder.clientPhone || '—'}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">{isAr ? 'المتبقي:' : 'Remaining:'}</span>{' '}
                    <span className="font-mono-num font-bold text-amber-700">
                      {formatMoney(Math.max(0, selectedOrder.totalAmount - selectedOrder.paidAmount), selectedOrder.currency, lang)}
                    </span>
                  </div>
                </div>

                {/* Stage & Translator */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'تحديث المرحلة' : 'Workflow Stage'}</label>
                    <select
                      value={selectedOrder.stage}
                      onChange={async (e) => {
                        const nextStage = e.target.value as OrderStage;
                        const updated: OrderItem = {
                          ...selectedOrder,
                          stage: nextStage,
                          progress: stageProgress(nextStage),
                          updatedAt: new Date().toISOString(),
                        };
                        await onUpdateOrder(updated);
                        setSelectedOrder(updated);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      {ORDER_STAGES.map((st) => (
                        <option key={st.key} value={st.key}>{isAr ? st.labelAr : st.labelEn}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'إسناد لمترجم' : 'Assign Translator'}</label>
                    <select
                      value={selectedOrder.translatorId || ''}
                      onChange={async (e) => {
                        const tr = translators.find((t) => t.id === e.target.value);
                        const updated: OrderItem = {
                          ...selectedOrder,
                          translatorId: tr?.id || '',
                          translatorName: tr ? (isAr ? tr.nameAr : tr.nameEn) : '',
                          updatedAt: new Date().toISOString(),
                        };
                        await onUpdateOrder(updated);
                        setSelectedOrder(updated);
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                    >
                      <option value="">{isAr ? '— اختر مترجماً —' : '— Select translator —'}</option>
                      {translators.map((t) => (
                        <option key={t.id} value={t.id}>{isAr ? t.nameAr : t.nameEn}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Collect Payment */}
                {selectedOrder.totalAmount > selectedOrder.paidAmount && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                    <div className="text-xs font-bold text-emerald-900">{isAr ? 'تحصيل دفعة جديدة للخزينة' : 'Record Payment Collection'}</div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={collectDelta}
                        onChange={(e) => setCollectDelta(e.target.value)}
                        placeholder={String(selectedOrder.totalAmount - selectedOrder.paidAmount)}
                        className="w-32 px-3 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs font-mono-num"
                      />
                      <select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs">
                        <option value="InstaPay">InstaPay</option>
                        <option value="Cash POS">Cash POS</option>
                        <option value="Paymob Card">Card</option>
                        <option value="Vodafone Cash">Vodafone Cash</option>
                      </select>
                      <button
                        type="button"
                        onClick={async () => {
                          const amt = Number(collectDelta || selectedOrder.totalAmount - selectedOrder.paidAmount);
                          if (!Number.isFinite(amt) || amt <= 0) return;
                          const nextPaid = Math.min(selectedOrder.totalAmount, selectedOrder.paidAmount + amt);
                          const updated: OrderItem = {
                            ...selectedOrder,
                            paidAmount: nextPaid,
                            updatedAt: new Date().toISOString(),
                          };
                          await onUpdateOrder(updated, amt, collectMethod);
                          setSelectedOrder(updated);
                          setCollectDelta('');
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                      >
                        {isAr ? 'تسجيل السداد' : 'Collect'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Client PDF & Deliverable Files Panel */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-[#0B2D4D] flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-[#B68A35]" />
                      {isAr ? 'ملفات الـ PDF وصلاحية رؤية العميل' : 'Order PDFs & Client Visibility'}
                    </div>
                    <span className="text-[11px] text-slate-500 font-semibold">
                      {isAr ? 'مغلق افتراضياً حتى تفتحه' : 'Locked until opened'}
                    </span>
                  </div>

                  {/* Client Source File */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800">{isAr ? 'ملف العميل الأصلي' : 'Client Source File'}</div>
                      <div className="text-[11px] font-mono-num text-slate-500 truncate max-w-[220px]">
                        {selectedOrder.sourceFileName || (isAr ? 'لم يتم رفع ملف بعد' : 'No file attached')}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedOrder.sourceFileUrl && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextOpen = !(selectedOrder.sourceVisibleToClient === true);
                              const updated: OrderItem = {
                                ...selectedOrder,
                                sourceVisibleToClient: nextOpen,
                                updatedAt: new Date().toISOString(),
                              };
                              await onUpdateOrder(updated);
                              setSelectedOrder(updated);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold transition ${
                              selectedOrder.sourceVisibleToClient === true
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                            }`}
                          >
                            {selectedOrder.sourceVisibleToClient === true ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            {selectedOrder.sourceVisibleToClient === true
                              ? isAr ? 'مفتوح للعميل' : 'Open'
                              : isAr ? 'مغلق عن العميل' : 'Locked'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPdf({
                                title: `${isAr ? 'ملف العميل:' : 'Client PDF:'} ${selectedOrder.title}`,
                                fileName: selectedOrder.sourceFileName || `${selectedOrder.trackingCode}-source.pdf`,
                                fileUrl: selectedOrder.sourceFileUrl!,
                                docCode: selectedOrder.trackingCode,
                                clientName: selectedOrder.clientName,
                                clientCode: selectedOrder.clientCode,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B2D4D] text-white font-bold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isAr ? 'معاينة' : 'Preview'}
                          </button>
                          <a
                            href={withFileAccessParams(selectedOrder.sourceFileUrl, { download: true, staffViewToken })}
                            download={selectedOrder.sourceFileName}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {isAr ? 'تحميل' : 'Download'}
                          </a>
                        </>
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 font-bold hover:bg-slate-50 cursor-pointer">
                        <FileUp className="w-3.5 h-3.5" />
                        {sourceUploading ? '...' : selectedOrder.sourceFileUrl ? (isAr ? 'استبدال' : 'Replace') : isAr ? 'رفع PDF' : 'Upload'}
                        <input
                          type="file"
                          className="hidden"
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleOrderFileUpload(selectedOrder, 'source', f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Certified Deliverable File */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-lg border border-slate-200">
                    <div className="min-w-0">
                      <div className="font-bold text-emerald-900">{isAr ? 'النسخة النهائية المعتمدة' : 'Certified Deliverable'}</div>
                      <div className="text-[11px] font-mono-num text-slate-500 truncate max-w-[220px]">
                        {selectedOrder.deliverableFileName || (isAr ? 'بانتظار رفع النسخة المترجمة' : 'Pending certified output')}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {selectedOrder.deliverableFileUrl && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const nextOpen = !(selectedOrder.deliverableVisibleToClient === true);
                              const updated: OrderItem = {
                                ...selectedOrder,
                                deliverableVisibleToClient: nextOpen,
                                updatedAt: new Date().toISOString(),
                              };
                              await onUpdateOrder(updated);
                              setSelectedOrder(updated);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-bold transition ${
                              selectedOrder.deliverableVisibleToClient === true
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                            }`}
                          >
                            {selectedOrder.deliverableVisibleToClient === true ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                            {selectedOrder.deliverableVisibleToClient === true
                              ? isAr ? 'مفتوح للعميل' : 'Open'
                              : isAr ? 'مغلق عن العميل' : 'Locked'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewPdf({
                                title: `${isAr ? 'النسخة النهائية:' : 'Certified:'} ${selectedOrder.title}`,
                                fileName: selectedOrder.deliverableFileName || `${selectedOrder.trackingCode}-certified.pdf`,
                                fileUrl: selectedOrder.deliverableFileUrl!,
                                docCode: selectedOrder.trackingCode,
                                clientName: selectedOrder.clientName,
                                clientCode: selectedOrder.clientCode,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white font-bold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isAr ? 'معاينة' : 'Preview'}
                          </button>
                          <a
                            href={withFileAccessParams(selectedOrder.deliverableFileUrl, { download: true, staffViewToken })}
                            download={selectedOrder.deliverableFileName}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold hover:bg-slate-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {isAr ? 'تحميل' : 'Download'}
                          </a>
                        </>
                      )}
                      <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0B2D4D] font-bold hover:bg-slate-50 cursor-pointer">
                        <FileUp className="w-3.5 h-3.5" />
                        {deliverableUploading ? '...' : selectedOrder.deliverableFileUrl ? (isAr ? 'تحديث' : 'Update') : isAr ? 'رفع النهائي' : 'Upload'}
                        <input
                          type="file"
                          className="hidden"
                          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleOrderFileUpload(selectedOrder, 'deliverable', f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <button type="button" onClick={() => setInvoiceOrder(selectedOrder)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50">
                    <Printer className="w-3.5 h-3.5" />
                    {isAr ? 'إيصال' : 'Invoice'}
                  </button>
                  {selectedOrder.totalAmount > selectedOrder.paidAmount && onIssuePaymentLink && (
                    <button
                      type="button"
                      disabled={issuingPayLink}
                      onClick={async () => {
                        setIssuingPayLink(true);
                        try {
                          await onIssuePaymentLink(selectedOrder);
                        } finally {
                          setIssuingPayLink(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-50"
                    >
                      <CreditCard className="w-3.5 h-3.5 text-[#E8C983]" />
                      {issuingPayLink
                        ? isAr ? 'جاري الإصدار...' : 'Issuing...'
                        : isAr ? 'إصدار ونسخ رابط دفع' : 'Issue & Copy Pay Link'}
                    </button>
                  )}
                  <a href={buildWhatsAppClientUrl(selectedOrder)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteOrderOrRequestApproval(selectedOrder);
                      setSelectedOrder(null);
                    }}
                    className="ms-auto inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {role === 'admin' ? (isAr ? 'حذف' : 'Delete') : isAr ? 'طلب حذف (اعتماد)' : 'Request Delete'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        <InvoiceModal order={invoiceOrder} company={company} lang={lang} onClose={() => setInvoiceOrder(null)} />
        <PdfPreviewModal file={previewPdf} lang={lang} staffViewToken={staffViewToken} onClose={() => setPreviewPdf(null)} />
      </div>
    );
  }

  // ============================================================
  // 4. QUOTES QUEUE
  // ============================================================
  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 font-bold text-sm text-[#0B2D4D]">
        {isAr ? 'قائمة طلبات عروض الأسعار الواردة' : 'Incoming Formal Quote Requests'}
      </div>
      <div className="divide-y divide-slate-100">
        {quotes.map((q) => (
          <div key={q.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-mono-num text-slate-500">
                {q.quoteCode || q.id} · {langName(q.sourceLang, lang)} → {langName(q.targetLang, lang)} · {q.pages} {isAr ? 'صفحة' : 'pages'}
              </div>
              <div className="text-sm font-bold text-[#0B2D4D]">{q.clientName}</div>
              <div className="text-xs text-slate-500 font-mono-num">
                {q.clientPhone} {q.clientEmail ? `· ${q.clientEmail}` : ''}
              </div>
              {q.notes && <div className="text-xs text-slate-600">{q.notes}</div>}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-end">
                <div className="text-sm font-extrabold font-mono-num text-[#0B2D4D]">
                  {formatMoney(q.estimatedTotal, q.currency, lang)}
                </div>
                <div className="text-[11px] text-slate-500">{q.status}</div>
              </div>
              {q.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => onConvertQuote(q)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {isAr ? 'تحويل لطلب فعلي' : 'Convert to Order'}
                </button>
              )}
            </div>
          </div>
        ))}
        {quotes.length === 0 && (
          <div className="py-12 text-center text-xs text-slate-400">
            {isAr ? 'لا توجد طلبات عروض أسعار حالياً' : 'No formal quote requests yet'}
          </div>
        )}
      </div>
    </div>
  );
};
