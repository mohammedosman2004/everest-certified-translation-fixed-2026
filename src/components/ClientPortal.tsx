import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  CreditCard,
  Download,
  Eye,
  FileText,
  FolderLock,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Printer,
  RefreshCw,
  ShieldCheck,
  Unlock,
  Upload,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppView,
  ClientDocumentItem,
  CompanyInfo,
  Lang,
  OrderItem,
  UserRole,
} from '../types';
import {
  createPaymentLink,
  fetchMyOrders,
  updateOrderClientAttachment,
} from '../services/firestoreService';
import { formatMoney, langName, ORDER_STAGES, stageLabel } from '../utils/pricing';
import { InvoiceModal } from './InvoiceModal';
import { PdfPreviewModal, type PreviewFilePayload } from './PdfPreviewModal';

type PortalOrderItem = OrderItem & {
  hasLockedSource?: boolean;
  hasLockedDeliverable?: boolean;
};

interface CodeSession {
  clientCode: string;
  phone: string;
  name: string;
  archived?: boolean;
}

const CODE_SESSION_KEY = 'everest_client_portal_code_session_v1';

interface ClientPortalProps {
  user: User | null;
  role: UserRole;
  lang: Lang;
  company: CompanyInfo;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onOpenCheckout: (linkId: string) => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const ClientPortal: React.FC<ClientPortalProps> = ({
  user,
  role,
  lang,
  company,
  onSignIn,
  onSignOut,
  onNavigate,
  onOpenCheckout,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [orders, setOrders] = useState<PortalOrderItem[]>([]);
  const [documents, setDocuments] = useState<ClientDocumentItem[]>([]);
  const [lockedDocsCount, setLockedDocsCount] = useState(0);
  const [clientProfile, setClientProfile] = useState<{ clientCode: string; name: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderItem | null>(null);
  const [previewPdf, setPreviewPdf] = useState<PreviewFilePayload | null>(null);

  // Client Code + Phone verification login state
  const [codeSession, setCodeSession] = useState<CodeSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(CODE_SESSION_KEY);
      return raw ? (JSON.parse(raw) as CodeSession) : null;
    } catch {
      return null;
    }
  });
  const [codeInput, setCodeInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState('');

  const loadPortalData = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!user && !codeSession) {
        setOrders([]);
        setDocuments([]);
        setLockedDocsCount(0);
        setClientProfile(null);
        return;
      }

      setLoading(true);
      try {
        let serverOrders: PortalOrderItem[] = [];
        let serverDocs: ClientDocumentItem[] = [];
        let serverLocked = 0;

        const accessBody = codeSession
          ? { clientCode: codeSession.clientCode, phone: codeSession.phone }
          : user?.email
          ? { email: user.email }
          : null;

        if (accessBody) {
          const res = await fetch('/api/client-portal/access', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(accessBody),
          });
          const json = await res.json();
          if (res.ok && json.ok) {
            serverOrders = Array.isArray(json.orders) ? (json.orders as PortalOrderItem[]) : [];
            serverDocs = Array.isArray(json.documents) ? (json.documents as ClientDocumentItem[]) : [];
            serverLocked = Number(json.lockedDocumentsCount || 0);
            if (json.client?.name) {
              setClientProfile({
                clientCode: String(json.client.clientCode || ''),
                name: String(json.client.name || ''),
              });
            }
          } else if (codeSession) {
            sessionStorage.removeItem(CODE_SESSION_KEY);
            setCodeSession(null);
          }
        }

        let fbOrders: PortalOrderItem[] = [];
        if (user) {
          try {
            fbOrders = (await fetchMyOrders(user.uid)) as PortalOrderItem[];
          } catch {
            // Firestore optional fallback
          }
        }

        // Merge server orders (authoritative visibility flags) with Firestore orders
        const byCode = new Map<string, PortalOrderItem>();
        fbOrders.forEach((o) => {
          const srcOpen = o.sourceVisibleToClient === true;
          const delOpen = o.deliverableVisibleToClient === true;
          byCode.set(o.trackingCode || o.id, {
            ...o,
            sourceFileUrl: srcOpen ? o.sourceFileUrl : undefined,
            sourceFileName: srcOpen ? o.sourceFileName : undefined,
            hasLockedSource: Boolean(o.sourceFileUrl) && !srcOpen,
            deliverableFileUrl: delOpen ? o.deliverableFileUrl : undefined,
            deliverableFileName: delOpen ? o.deliverableFileName : undefined,
            hasLockedDeliverable: Boolean(o.deliverableFileUrl) && !delOpen,
          });
        });
        serverOrders.forEach((o) => {
          byCode.set(o.trackingCode || o.id, o);
        });

        setOrders(Array.from(byCode.values()));
        setDocuments(serverDocs);
        setLockedDocsCount(serverLocked);
      } catch {
        if (!opts?.silent) {
          onToast(isAr ? 'تعذر تحميل بيانات بوابة العميل حالياً' : 'Unable to load portal data right now', 'error');
        }
      } finally {
        setLoading(false);
      }
    },
    [user, codeSession, isAr, onToast]
  );

  useEffect(() => {
    loadPortalData({ silent: true });
  }, [loadPortalData]);

  const handleCodeLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError('');
    const cleanCode = codeInput.trim().toUpperCase();
    const cleanPhone = phoneInput.trim();
    if (!cleanCode || cleanPhone.replace(/\D/g, '').length < 4) {
      setCodeError(
        isAr
          ? 'يرجى إدخال كود العميل (مثال: CLI-2026-0001) وآخر 4 أرقام على الأقل من رقم الهاتف المسجل.'
          : 'Enter your Client Code (e.g. CLI-2026-0001) and at least the last 4 digits of your phone.'
      );
      return;
    }
    setCodeBusy(true);
    try {
      const res = await fetch('/api/client-portal/access', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientCode: cleanCode, phone: cleanPhone }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || (isAr ? 'بيانات التحقق غير مطابقة' : 'Verification failed'));
      }
      const nextSession: CodeSession = {
        clientCode: json.client.clientCode,
        phone: cleanPhone,
        name: json.client.name,
        archived: json.client.archived,
      };
      sessionStorage.setItem(CODE_SESSION_KEY, JSON.stringify(nextSession));
      setCodeSession(nextSession);
      setClientProfile({ clientCode: json.client.clientCode, name: json.client.name });
      setOrders(Array.isArray(json.orders) ? (json.orders as PortalOrderItem[]) : []);
      setDocuments(Array.isArray(json.documents) ? (json.documents as ClientDocumentItem[]) : []);
      setLockedDocsCount(Number(json.lockedDocumentsCount || 0));
      setCodeInput('');
      setPhoneInput('');
      onToast(isAr ? `مرحباً، ${json.client.name}` : `Welcome, ${json.client.name}`, 'success');
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Access error');
    } finally {
      setCodeBusy(false);
    }
  };

  const handleSignOutAll = async () => {
    if (codeSession) {
      sessionStorage.removeItem(CODE_SESSION_KEY);
      setCodeSession(null);
      setOrders([]);
      setDocuments([]);
      setLockedDocsCount(0);
      setClientProfile(null);
    }
    if (user) {
      await onSignOut();
    }
  };

  const handleFileUpload = async (order: OrderItem, file: File) => {
    if (!user) {
      onToast(
        isAr ? 'يرجى تسجيل الدخول عبر Google لرفع الملفات بأمان' : 'Sign in with Google to upload files securely',
        'error'
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onToast(isAr ? 'الحد الأقصى لحجم الملف 5 ميجابايت' : 'Maximum file size is 5 MB', 'error');
      return;
    }
    setUploadingId(order.id);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Read error'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await user.getIdToken()}`,
        },
        body: JSON.stringify({ fileName: file.name, dataBase64 }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Upload failed');

      await updateOrderClientAttachment(order.id, data.url, data.fileName);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, hasLockedSource: true } : o
        )
      );
      onToast(
        isAr ? 'تم رفع المستند وإرساله لمكتب إيفرست للمراجعة' : 'Document uploaded and sent to EVEREST office',
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload error', 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const getClientFileUrl = async (fileUrl: string, download = false): Promise<string> => {
    if (!user) throw new Error(isAr ? 'سجل الدخول بحساب العميل لفتح الملف.' : 'Sign in with your client account to open this file.');
    const fileId = fileUrl.split('?')[0].split('/').pop() || '';
    const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/access-token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: await user.getIdToken() }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok || !data.accessToken) {
      throw new Error(data.error || 'File access could not be verified.');
    }
    const url = new URL(fileUrl, window.location.origin);
    url.searchParams.set('accessToken', data.accessToken);
    if (download) url.searchParams.set('download', '1');
    return `${url.pathname}${url.search}`;
  };

  const openClientFile = async (payload: PreviewFilePayload) => {
    try {
      const fileUrl = await getClientFileUrl(payload.fileUrl);
      setPreviewPdf({ ...payload, fileUrl });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'File access failed', 'error');
    }
  };

  const downloadClientFile = async (fileUrl: string, fileName: string) => {
    try {
      const downloadUrl = await getClientFileUrl(fileUrl, true);
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'File download failed', 'error');
    }
  };

  const handlePayNow = async (order: OrderItem) => {
    const remaining = Math.max(0, order.totalAmount - order.paidAmount);
    if (remaining <= 0) return;
    const linkId = `PAY-${order.trackingCode.replace(/[^A-Z0-9]/gi, '')}-${Date.now().toString().slice(-4)}`;
    try {
      await createPaymentLink({
        id: linkId,
        orderId: order.id,
        orderCode: order.trackingCode,
        title: order.title,
        amount: remaining,
        currency: order.currency,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      onOpenCheckout(linkId);
    } catch {
      onToast(isAr ? 'تعذر إنشاء رابط الدفع' : 'Could not initiate checkout link', 'error');
    }
  };

  // ============================================================
  // UNAUTHENTICATED GATE (Client Code + Phone OR Google Sign-In)
  // ============================================================
  if (!user && !codeSession) {
    return (
      <section className="w-full max-w-4xl mx-auto px-3 sm:px-6 py-10 sm:py-16">
        <div className="everest-reveal-stagger grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Option 1: Client Code + Phone Verification */}
          <form
            onSubmit={handleCodeLogin}
            className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-8 space-y-5 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#0B2D4D] text-[#E8C983] flex items-center justify-center shrink-0">
                <KeyRound className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold text-[#0B2D4D]">
                  {isAr ? 'الدخول بكود العميل' : 'Access with Client Code'}
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isAr
                    ? 'ادخل بكودك الشخصي المسجل لدى إيفرست لعرض الملفات المفتوحة لك فقط'
                    : 'Enter your EVEREST client code to view documents opened for you'}
                </p>
              </div>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isAr ? 'كود العميل *' : 'Client Code *'}
                </label>
                <input
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="CLI-2026-0001"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono-num font-bold text-sm uppercase focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {isAr ? 'رقم الهاتف المسجل (أو آخر 4 أرقام للتحقق) *' : 'Registered Phone (or last 4 digits) *'}
                </label>
                <input
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="010... / 9900"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono-num text-sm focus:border-[#0B2D4D] focus:outline-none"
                />
              </div>
              {codeError && <p className="text-xs font-bold text-red-600">{codeError}</p>}
              <button
                type="submit"
                disabled={codeBusy}
                className="w-full py-3 rounded-xl bg-[#0B2D4D] text-white text-sm font-extrabold hover:bg-[#071E35] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <FolderLock className="w-4 h-4" />
                {codeBusy
                  ? isAr ? 'جاري التحقق...' : 'Verifying...'
                  : isAr ? 'فتح بوابة ملفاتي وطلباتي' : 'Open My Files & Orders'}
              </button>
            </div>
          </form>

          {/* Option 2: Google Account Sign-In */}
          <div className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-8 flex flex-col justify-between space-y-6 shadow-xs">
            <div className="space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#0B2D4D]/5 text-[#0B2D4D] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-extrabold text-[#0B2D4D]">
                  {isAr ? 'الدخول بحساب Google الموثق' : 'Verified Google Account Portal'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {isAr
                    ? 'سجّل الدخول بحساب Google لمتابعة طلبات الترجمة المعتمدة لحظياً، عرض وتنزيل المستندات التي تتيحها الإدارة لحسابك، وطباعة الفواتير الرسمية.'
                    : 'Sign in with Google to track certified translation orders, access documents unlocked by EVEREST management, and print official receipts.'}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                <Lock className="w-4 h-4 text-[#B68A35] shrink-0 mt-0.5" />
                <span>
                  {isAr
                    ? 'حماية كاملة لخصوصية مستنداتك: لا تظهر الملفات إلا بعد مراجعتها وفتح صلاحية الاطلاع عليها من إدارة إيفرست.'
                    : 'Strict document privacy: files stay confidential in EVEREST archive and appear only when opened by management.'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-xl border-2 border-[#0B2D4D] text-[#0B2D4D] text-sm font-extrabold hover:bg-[#0B2D4D] hover:text-white transition"
            >
              <LogIn className="w-4 h-4" />
              {isAr ? 'تسجيل الدخول عبر Google' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const displayName = clientProfile?.name || codeSession?.name || user?.displayName || (isAr ? 'عميل إيفرست' : 'EVEREST Client');
  const displaySub = [
    clientProfile?.clientCode || codeSession?.clientCode,
    user?.email,
    `${orders.length} ${isAr ? 'طلبات' : 'orders'}`,
    `${documents.length} ${isAr ? 'ملفات متاحة' : 'available docs'}`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-6 sm:py-10 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="everest-reveal flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0B2D4D]">
            {isAr ? `مرحباً، ${displayName}` : `Welcome, ${displayName}`}
          </h1>
          <p className="text-sm text-slate-500 mt-1 font-mono-num">{displaySub}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => loadPortalData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isAr ? 'تحديث الملفات والصلاحيات' : 'Refresh Access'}
          </button>
          {(role === 'admin' || role === 'staff') && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#B68A35] text-white text-xs font-bold hover:bg-[#9C7429] transition"
            >
              <LayoutDashboard className="w-4 h-4" />
              {isAr ? 'فتح نظام الإدارة' : 'Open Admin OS'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('home', 'calculator-section')}
            className="px-4 py-2 rounded-lg bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] transition"
          >
            {isAr ? 'طلب ترجمة جديد' : 'New Order'}
          </button>
          <button
            type="button"
            onClick={handleSignOutAll}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isAr ? 'خروج' : 'Sign Out'}
          </button>
        </div>
      </div>

      {/* Admin-Unlocked Documents Vault Section */}
      <div className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 bg-[#071E35] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Unlock className="w-4 h-4 text-[#E8C983]" />
            <div>
              <h2 className="text-sm font-extrabold">
                {isAr ? 'ملفاتي ومستنداتي المتاحة من إيفرست' : 'My Unlocked EVEREST Documents'}
              </h2>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {isAr
                  ? 'تظهر هنا فقط الملفات التي فتحت الإدارة صلاحية الاطلاع عليها وتنزيلها لحسابك.'
                  : 'Only documents explicitly opened by EVEREST management appear here for preview & download.'}
              </p>
            </div>
          </div>
          {lockedDocsCount > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E8C983]">
              <Lock className="w-3.5 h-3.5" />
              {isAr
                ? `${lockedDocsCount} ملفات أخرى محفوظة بأرشيف الإدارة`
                : `${lockedDocsCount} additional file(s) archived internally`}
            </span>
          )}
        </div>

        <div className="everest-reveal-stagger divide-y divide-slate-100">
          {documents.map((doc) => {
            return (
              <div
                key={doc.id}
                className="everest-reveal p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0B2D4D] truncate">{doc.title}</div>
                    <div className="text-xs font-mono-num text-slate-500 truncate">
                      {doc.docCode} · {doc.fileName} {doc.uploadedAt ? `· ${doc.uploadedAt}` : ''}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void openClientFile({
                        title: doc.title,
                        fileName: doc.fileName,
                        fileUrl: doc.fileUrl,
                        docCode: doc.docCode,
                        clientName: displayName,
                        clientCode: clientProfile?.clientCode || codeSession?.clientCode,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    {isAr ? 'معاينة PDF' : 'Preview'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadClientFile(doc.fileUrl, doc.fileName)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-[#0B2D4D] text-xs font-bold hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {isAr ? 'تحميل' : 'Download'}
                  </button>
                </div>
              </div>
            );
          })}
          {documents.length === 0 && (
            <div className="everest-reveal p-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <Lock className="w-5 h-5 text-slate-400" />
              <span>
                {lockedDocsCount > 0
                  ? isAr
                    ? `لديك ${lockedDocsCount} ملفات محفوظة في أرشيف إيفرست حالياً — ستظهر هنا فور فتح صلاحية الاطلاع عليها من الإدارة.`
                    : `You have ${lockedDocsCount} file(s) securely archived — they will appear here once opened by EVEREST management.`
                  : isAr
                  ? 'لا توجد مستندات مفتوحة لحسابك في الوقت الحالي.'
                  : 'No documents are currently opened for your account.'}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Orders List */}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">
          {isAr ? 'جاري تحميل طلباتك...' : 'Loading your orders...'}
        </div>
      ) : orders.length === 0 ? (
        <div className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-lg font-bold text-[#0B2D4D]">
            {isAr ? 'لا توجد طلبات مسجلة بحسابك حتى الآن' : 'No orders found under your account yet'}
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            {isAr
              ? 'استخدم حاسبة التسعير الفورية لإنشاء طلبك الأول ومتابعته من هنا مباشرة.'
              : 'Use the instant quote calculator to place your first certified translation order.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('home', 'calculator-section')}
            className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-sm font-bold hover:bg-[#071E35]"
          >
            {isAr ? 'احسب السعر وابدأ طلبك' : 'Calculate & Start Order'}
          </button>
        </div>
      ) : (
        <div className="everest-reveal-stagger space-y-5">
          {orders.map((order) => {
            const remaining = Math.max(0, order.totalAmount - order.paidAmount);
            const currentStageIdx = ORDER_STAGES.findIndex((s) => s.key === order.stage);
            const canViewDeliverable = Boolean(order.deliverableFileUrl) && order.deliverableVisibleToClient === true;
            const canViewSource = Boolean(order.sourceFileUrl) && order.sourceVisibleToClient === true;
            const deliverableLocked = Boolean(order.hasLockedDeliverable) || (Boolean(order.deliverableFileUrl) && !canViewDeliverable);
            const sourceLocked = Boolean(order.hasLockedSource) || (Boolean(order.sourceFileUrl) && !canViewSource);

            return (
              <article
                key={order.id}
                className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-xs font-mono-num text-slate-500">
                      {order.trackingCode} · {langName(order.sourceLang, lang)} → {langName(order.targetLang, lang)} · {order.pages}{' '}
                      {isAr ? 'صفحة' : 'pages'}
                    </div>
                    <h2 className="text-lg font-bold text-[#0B2D4D]">{order.title}</h2>
                    <div className="text-xs text-slate-500 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5" />
                      {isAr ? 'موعد التسليم المتوقع:' : 'Target Delivery:'}{' '}
                      <span className="font-mono-num font-semibold text-slate-700">{order.dueDate || '—'}</span>
                      {order.translatorName && (
                        <>
                          <span>·</span>
                          <span>{order.translatorName}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="text-start md:text-end">
                    <div className="text-xs text-slate-500">{isAr ? 'إجمالي الطلب' : 'Order Total'}</div>
                    <div className="text-lg font-extrabold font-mono-num text-[#0B2D4D]">
                      {formatMoney(order.totalAmount, order.currency, lang)}
                    </div>
                    <div className="text-xs font-mono-num mt-0.5">
                      {remaining > 0 ? (
                        <span className="text-amber-700 font-semibold">
                          {isAr ? 'المتبقي:' : 'Due:'} {formatMoney(remaining, order.currency, lang)}
                        </span>
                      ) : (
                        <span className="text-emerald-700 font-semibold">
                          {isAr ? 'مسدد بالكامل' : 'Paid in Full'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 6-Stage Progress Rail */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#0B2D4D]">
                    <span>{stageLabel(order.stage, lang)}</span>
                    <span className="font-mono-num">{order.progress}%</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {ORDER_STAGES.map((st, idx) => (
                      <div key={st.key} className="space-y-1">
                        <div
                          className={`h-1.5 rounded-full ${
                            idx <= currentStageIdx ? 'bg-[#0B2D4D]' : 'bg-slate-200'
                          }`}
                        />
                        <div className="text-[11px] text-slate-500 truncate hidden sm:block">
                          {isAr ? st.labelAr : st.labelEn}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions Row — Strictly enforcing Admin Open/Lock visibility */}
                <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(order)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    {isAr ? 'الفاتورة الرسمية' : 'Official Invoice'}
                  </button>

                  {remaining > 0 && (
                    <button
                      type="button"
                      onClick={() => handlePayNow(order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B68A35] text-white text-xs font-bold hover:bg-[#9C7429]"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {isAr ? 'سداد أونلاين الآن' : 'Pay Online Now'}
                    </button>
                  )}

                  {user && order.stage !== 'delivered' && (
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#0B2D4D] hover:bg-slate-50 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingId === order.id
                        ? isAr ? 'جاري الرفع...' : 'Uploading...'
                        : isAr ? 'إرسال مستند للمكتب' : 'Send File to Office'}
                      <input
                        type="file"
                        className="hidden"
                        accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.webp"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleFileUpload(order, f);
                        }}
                      />
                    </label>
                  )}

                  {canViewSource && order.sourceFileUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        void openClientFile({
                          title: `${isAr ? 'ملف المصدر:' : 'Source:'} ${order.title}`,
                          fileName: order.sourceFileName || `${order.trackingCode}-source.pdf`,
                          fileUrl: order.sourceFileUrl!,
                          docCode: order.trackingCode,
                          clientName: order.clientName,
                          clientCode: order.clientCode,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0B2D4D]/30 text-[#0B2D4D] text-xs font-bold hover:bg-slate-50"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {isAr ? 'معاينة ملف المصدر' : 'Preview Source'}
                    </button>
                  )}

                  {canViewDeliverable && order.deliverableFileUrl ? (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          void openClientFile({
                            title: `${isAr ? 'النسخة المعتمدة:' : 'Certified:'} ${order.title}`,
                            fileName: order.deliverableFileName || `${order.trackingCode}-certified.pdf`,
                            fileUrl: order.deliverableFileUrl!,
                            docCode: order.trackingCode,
                            clientName: order.clientName,
                            clientCode: order.clientCode,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {isAr ? 'معاينة النسخة المترجمة' : 'Preview Translation'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void downloadClientFile(
                          order.deliverableFileUrl!,
                          order.deliverableFileName || `${order.trackingCode}.pdf`
                        )}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {isAr ? 'تنزيل النسخة المترجمة' : 'Download Translation'}
                      </button>
                    </>
                  ) : deliverableLocked ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                      <Lock className="w-3.5 h-3.5" />
                      {isAr
                        ? 'النسخة المترجمة محفوظة — مغلقة لحين الإتاحة من الإدارة'
                        : 'Translation ready — locked until opened by management'}
                    </span>
                  ) : null}

                  {sourceLocked && !canViewDeliverable && !deliverableLocked && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                      <Lock className="w-3 h-3" />
                      {isAr ? 'ملفات الطلب محفوظة في أرشيف الإدارة' : 'Order files stored in internal archive'}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <InvoiceModal
        order={invoiceOrder}
        company={company}
        lang={lang}
        onClose={() => setInvoiceOrder(null)}
      />
      <PdfPreviewModal
        file={previewPdf}
        lang={lang}
        onClose={() => setPreviewPdf(null)}
      />
    </section>
  );
};
