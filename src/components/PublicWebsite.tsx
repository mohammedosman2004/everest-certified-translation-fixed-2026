import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  FileCheck2,
  FileUp,
  Globe2,
  MapPin,
  MessageCircle,
  Phone,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Star,
  Tag,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppView,
  BranchItem,
  CompanyInfo,
  Currency,
  FaqItem,
  Lang,
  OrderItem,
  OrderTrackingItem,
  PricingConfig,
  ProjectItem,
  PromoCodeItem,
  ServiceItem,
  StatItem,
  TestimonialItem,
  TranslatorItem,
} from '../types';
import { ASSETS } from '../data/seedData';
import { generateSecureTrackingCode } from '../utils/codes';
import {
  calculateQuote,
  formatMoney,
  langName,
  LANGUAGE_OPTIONS,
  ORDER_STAGES,
  stageLabel,
} from '../utils/pricing';
import {
  createOrderWithTracking,
  createPaymentLink,
  createQuote,
  createTestimonial,
  lookupTrackingCode,
} from '../services/firestoreService';
import { EverestCinematic3D } from './EverestCinematic3D';

interface PublicWebsiteProps {
  lang: Lang;
  user: User | null;
  company: CompanyInfo;
  pricing: PricingConfig;
  stats: StatItem[];
  faqs: FaqItem[];
  services: ServiceItem[];
  translators: TranslatorItem[];
  projects: ProjectItem[];
  branches: BranchItem[];
  testimonials: TestimonialItem[];
  promos: PromoCodeItem[];
  onSignIn: () => Promise<User | null>;
  onNavigate: (view: AppView, sectionId?: string) => void;
  onOpenCheckout: (linkId: string) => void;
  onTestimonialAdded: (item: TestimonialItem) => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const PublicWebsite: React.FC<PublicWebsiteProps> = ({
  lang,
  user,
  company,
  pricing,
  stats,
  faqs,
  services,
  translators,
  projects,
  branches,
  testimonials,
  promos,
  onSignIn,
  onNavigate,
  onOpenCheckout,
  onTestimonialAdded,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  // Live Order Tracker state
  const [trackInput, setTrackInput] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackedOrder, setTrackedOrder] = useState<OrderTrackingItem | null>(null);
  const [trackNotFound, setTrackNotFound] = useState(false);

  // Smart Calculator state
  const [serviceKey, setServiceKey] = useState('certified');
  const [sourceLang, setSourceLang] = useState('ar');
  const [targetLang, setTargetLang] = useState('en');
  const [calcMode, setCalcMode] = useState<'pages' | 'words'>('pages');
  const [count, setCount] = useState(5);
  const [urgency, setUrgency] = useState<'standard' | 'express' | 'urgent'>('standard');
  const [requiresStamp, setRequiresStamp] = useState(true);
  const [requiresNotary, setRequiresNotary] = useState(false);
  const [currency, setCurrency] = useState<Currency>('EGP');
  const [promoInput, setPromoInput] = useState('');

  // Order / Quote Submission Modal state
  const [submitModal, setSubmitModal] = useState<'order' | 'quote' | null>(null);
  const [clientName, setClientName] = useState(user?.displayName || '');
  const [clientPhone, setClientPhone] = useState('');
  const [docTitle, setDocTitle] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Services filter & modal
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceCategory, setServiceCategory] = useState<string>('all');
  const [detailService, setDetailService] = useState<ServiceItem | null>(null);

  // FAQ accordion & Review modal
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewName, setReviewName] = useState(user?.displayName || '');
  const [reviewRole, setReviewRole] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSaving, setReviewSaving] = useState(false);

  const quote = useMemo(
    () =>
      calculateQuote(
        {
          serviceKey,
          targetLang,
          mode: calcMode,
          count,
          urgency,
          requiresStamp,
          requiresNotary,
          currency,
          promoCode: promoInput,
        },
        pricing,
        promos
      ),
    [serviceKey, targetLang, calcMode, count, urgency, requiresStamp, requiresNotary, currency, promoInput, pricing, promos]
  );

  const filteredServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return services.filter((s) => {
      if (s.active === false) return false;
      const catOk = serviceCategory === 'all' || s.category === serviceCategory;
      const textOk =
        !q ||
        s.titleAr.toLowerCase().includes(q) ||
        s.titleEn.toLowerCase().includes(q) ||
        s.descAr.toLowerCase().includes(q) ||
        s.descEn.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [services, serviceSearch, serviceCategory]);

  const handleTrackSearch = async (codeOverride?: string) => {
    const code = (codeOverride ?? trackInput).trim().toUpperCase();
    if (!code) return;
    setTrackInput(code);
    setTrackingLoading(true);
    setTrackNotFound(false);
    try {
      const res = await lookupTrackingCode(code);
      if (res) {
        setTrackedOrder(res);
      } else {
        setTrackedOrder(null);
        setTrackNotFound(true);
      }
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleStartTrackedPayment = async (tracked: OrderTrackingItem) => {
    if (tracked.remainingAmount <= 0) return;
    const linkId = `PAY-${tracked.trackingCode.replace(/[^A-Z0-9]/gi, '')}`;
    try {
      if (user) {
        await createPaymentLink({
          id: linkId,
          orderCode: tracked.trackingCode,
          title: tracked.title,
          amount: tracked.remainingAmount,
          currency: tracked.currency,
          status: 'pending',
          createdAt: new Date().toISOString(),
        });
      }
      onOpenCheckout(linkId);
    } catch {
      onOpenCheckout(linkId);
    }
  };

  const openSubmitDialog = async (mode: 'order' | 'quote') => {
    let activeUser = user;
    if (!activeUser) {
      onToast(
        isAr ? 'يرجى تسجيل الدخول عبر Google لحفظ طلبك ومتابعته في بوابة العملاء' : 'Sign in with Google to save and track your request',
        'info'
      );
      activeUser = await onSignIn();
      if (!activeUser) return;
    }
    setClientName((prev) => prev || activeUser?.displayName || '');
    const activeSrv = services.find((s) => s.key === serviceKey);
    setDocTitle(
      (prev) =>
        prev ||
        (activeSrv ? (isAr ? activeSrv.titleAr : activeSrv.titleEn) : isAr ? 'طلب ترجمة معتمدة' : 'Certified Translation Order')
    );
    setSubmitModal(mode);
  };

  const handleConfirmSubmission = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!clientName.trim()) {
      onToast(isAr ? 'يرجى إدخال اسم العميل' : 'Please enter your full name', 'error');
      return;
    }

    setSubmitting(true);
    try {
      let sourceFileUrl = '';
      let sourceFileName = '';
      if (selectedFile && submitModal === 'order') {
        const dataBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('File read error'));
          reader.readAsDataURL(selectedFile);
        });
        const upRes = await fetch('/api/files/upload', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${await user.getIdToken()}`,
          },
          body: JSON.stringify({ fileName: selectedFile.name, dataBase64 }),
        });
        const upJson = await upRes.json();
        if (!upRes.ok || !upJson.ok) throw new Error(upJson.error || 'Upload failed');
        sourceFileUrl = upJson.url;
        sourceFileName = upJson.fileName;
      }

      const now = new Date();
      const due = new Date(now.getTime() + quote.estimatedHours * 3600 * 1000).toISOString().slice(0, 10);

      if (submitModal === 'order') {
        const trackingCode = generateSecureTrackingCode(now);
        const newOrder: OrderItem = {
          id: `ord-${Date.now()}`,
          trackingCode,
          ownerUid: user.uid,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          clientEmail: user.email || '',
          title: docTitle.trim() || (isAr ? 'طلب ترجمة معتمدة' : 'Certified Translation'),
          serviceType: serviceKey,
          sourceLang,
          targetLang,
          pages: quote.pages,
          words: quote.words,
          urgency,
          requiresStamp,
          requiresNotary,
          stage: 'new',
          progress: 15,
          totalAmount: quote.convertedTotal,
          paidAmount: 0,
          currency: quote.currency,
          promoCode: quote.appliedPromo?.code || '',
          discountAmount:
            currency === 'EGP'
              ? quote.volumeDiscountEgp + quote.promoDiscountEgp
              : Number(((quote.volumeDiscountEgp + quote.promoDiscountEgp) / (pricing.currencyRates[currency] || 1)).toFixed(2)),
          source: 'website',
          dueDate: due,
          notes: orderNotes.trim(),
          sourceFileUrl,
          sourceFileName,
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        };
        await createOrderWithTracking(newOrder);
        setSubmitModal(null);
        setSelectedFile(null);
        setOrderNotes('');
        onToast(
          isAr ? `تم تسجيل الطلب بنجاح — كود التتبع: ${trackingCode}` : `Order placed — Tracking code: ${trackingCode}`,
          'success'
        );
        onNavigate('portal');
      } else {
        await createQuote({
          id: `qt-${Date.now()}`,
          ownerUid: user.uid,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          clientEmail: user.email || '',
          serviceType: serviceKey,
          sourceLang,
          targetLang,
          pages: quote.pages,
          words: quote.words,
          urgency,
          requiresStamp,
          estimatedTotal: quote.convertedTotal,
          currency: quote.currency,
          notes: orderNotes.trim(),
          status: 'pending',
          createdAt: now.toISOString(),
        });
        setSubmitModal(null);
        setOrderNotes('');
        onToast(
          isAr ? 'تم إرسال طلب عرض السعر الرسمي وسيتم التواصل معك قريباً' : 'Formal quote request received by our desk',
          'success'
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Submission error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappQuoteUrl = useMemo(() => {
    const activeSrv = services.find((s) => s.key === serviceKey);
    const srvName = activeSrv ? (isAr ? activeSrv.titleAr : activeSrv.titleEn) : serviceKey;
    const msg = isAr
      ? `مرحباً مكتب إيفرست للترجمة المعتمدة، أرغب في تأكيد عرض السعر:\nالخدمة: ${srvName}\nاللغة: ${langName(sourceLang, 'ar')} إلى ${langName(targetLang, 'ar')}\nالكمية: ${quote.pages} صفحة (${quote.words} كلمة)\nالختم المعتمد: ${requiresStamp ? 'نعم' : 'لا'}\nالإجمالي التقديري: ${formatMoney(quote.convertedTotal, currency, 'ar')}`
      : `Hello EVEREST Certified Translation, I would like to confirm this quote:\nService: ${srvName}\nPair: ${langName(sourceLang, 'en')} -> ${langName(targetLang, 'en')}\nVolume: ${quote.pages} pages (${quote.words} words)\nOfficial Stamp: ${requiresStamp ? 'Yes' : 'No'}\nEstimated Total: ${formatMoney(quote.convertedTotal, currency, 'en')}`;
    return `https://wa.me/${company.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
  }, [services, serviceKey, isAr, sourceLang, targetLang, quote, requiresStamp, currency, company.whatsapp]);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    let activeUser = user;
    if (!activeUser) {
      activeUser = await onSignIn();
      if (!activeUser) return;
    }
    if (!reviewName.trim() || !reviewComment.trim()) return;
    setReviewSaving(true);
    try {
      const item: TestimonialItem = {
        id: `rev-${Date.now()}`,
        ownerUid: activeUser.uid,
        name: reviewName.trim(),
        role: reviewRole.trim() || (isAr ? 'عميل موثق' : 'Verified Client'),
        rating: reviewRating,
        comment: reviewComment.trim(),
        createdAt: new Date().toISOString().slice(0, 10),
      };
      await createTestimonial(item);
      onTestimonialAdded(item);
      setReviewOpen(false);
      setReviewComment('');
      onToast(isAr ? 'شكراً لتقييمك! تم نشر رأيك بنجاح.' : 'Thank you! Your review is now live.', 'success');
    } catch {
      onToast(isAr ? 'تعذر حفظ التقييم' : 'Could not publish review', 'error');
    } finally {
      setReviewSaving(false);
    }
  };

  const categoryTabs = [
    { key: 'all', ar: 'جميع الخدمات', en: 'All Services' },
    { key: 'certified', ar: 'السفارات والهجرة', en: 'Embassy' },
    { key: 'legal', ar: 'القانونية', en: 'Legal' },
    { key: 'medical', ar: 'الطبية', en: 'Medical' },
    { key: 'technical', ar: 'التقنية', en: 'Technical' },
    { key: 'financial', ar: 'المالية', en: 'Financial' },
    { key: 'interpreting', ar: 'الفورية', en: 'Interpreting' },
  ];

  return (
    <div className="bg-[#F8FAFC] everest-crest-pattern">
      {/* ============================================================
          HERO SECTION — Cinematic 3D Corporate Stage + Live Tracker
      ============================================================ */}
      <section className="everest-reveal relative bg-[#051426] text-white border-b border-[#C89B3C]/25 overflow-hidden">
        {/* Live 3D Three.js Cinematic Everest Sculpture & Orbital Rings */}
        <EverestCinematic3D className="absolute inset-0 w-full h-full z-0" />

        {/* Subtle Brand-Infused Radial Vignette Scrim (Guarantees WCAG AA Contrast) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[1] bg-gradient-to-b from-[#051426]/65 via-[#051426]/55 to-[#051426]/92"
        />

        <div className="relative z-10 w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <div className="everest-reveal flex items-center gap-3 text-xs font-bold tracking-wide text-[#E8C983]">
                <span>{company.isoCert}</span>
                <span aria-hidden="true">·</span>
                <span>{isAr ? 'القاهرة · الجيزة · الإسكندرية' : 'Cairo · Giza · Alexandria'}</span>
                <span aria-hidden="true">·</span>
                <span>{isAr ? 'معتمد لدى 42 سفارة دولية' : '42 Accredited Embassies'}</span>
              </div>

              <h1 className="everest-reveal text-3xl sm:text-5xl font-black text-white leading-[1.16] tracking-tight text-balance">
                {isAr
                  ? 'ترجمة معتمدة للسفارات والعقود الدولية بمعايير عالمية'
                  : 'Embassy-Accredited & Legal Translation Built for Global Precision'}
              </h1>

              <p className="everest-reveal text-base text-slate-200 leading-relaxed max-w-xl">
                {isAr
                  ? 'نجمع بين نخبة المترجمين المحلفين ومنظومة تتبع وتسعير وأرشفة رقمية فورية لتسليم وثائقك الرسمية، العقود القانونية، والتقارير الطبية بختم إيفرست المعتمد دولياً.'
                  : 'Combining sworn specialist linguists with real-time quoting, dual-stage QA, and official brass-sealed certification accepted across global embassies and courts.'}
              </p>

              <div className="everest-reveal flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('home', 'calculator-section')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C89B3C] text-[#051426] text-sm font-extrabold hover:bg-[#DDB559] transition whitespace-nowrap"
                >
                  {isAr ? 'احسب السعر فوراً' : 'Instant Quote Calculator'}
                  <DirArrow className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('portal')}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-white/25 bg-[#0A223E]/90 text-white text-sm font-bold hover:bg-[#103258] transition whitespace-nowrap"
                >
                  {isAr ? 'بوابة العملاء' : 'Client Portal'}
                </button>
              </div>

              {/* Live Order Tracker Box (Solid/RGBA Surface — No backdrop-blur over WebGL) */}
              <div className="everest-reveal pt-5 border-t border-white/15 space-y-2.5">
                <label htmlFor="everest-track-input" className="block text-xs font-bold text-[#E8C983]">
                  {isAr ? 'تتبع حالة طلبك لحظياً برقم التتبع' : 'Track Your Order Live by Code'}
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleTrackSearch();
                  }}
                  className="flex items-stretch gap-2 max-w-lg"
                >
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                    <input
                      id="everest-track-input"
                      type="text"
                      value={trackInput}
                      onChange={(e) => setTrackInput(e.target.value)}
                      placeholder={isAr ? 'مثال: EV-2026-1001' : 'e.g. EV-2026-1001'}
                      className="w-full ps-10 pe-3 py-2.5 rounded-xl border border-white/20 text-sm font-mono-num bg-[#0A223E] text-white placeholder:text-slate-400 focus:border-[#E8C983] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={trackingLoading}
                    className="px-5 py-2.5 rounded-xl bg-[#C89B3C] text-[#051426] text-sm font-extrabold hover:bg-[#DDB559] transition whitespace-nowrap disabled:opacity-60"
                  >
                    {trackingLoading ? (isAr ? 'جاري البحث...' : 'Checking...') : isAr ? 'تتبع الآن' : 'Track'}
                  </button>
                </form>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                  <span>{isAr ? 'أكواد تجريبية:' : 'Try sample codes:'}</span>
                  {['EV-2026-1001', 'EV-2026-1002', 'EV-2026-1003'].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => handleTrackSearch(sample)}
                      className="font-mono-num text-[#E8C983] underline underline-offset-4 hover:text-white"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Hero Executive Brand & Embassy Showcase Card */}
            <div className="lg:col-span-5 flex flex-col justify-center">
              <div className="everest-reveal everest-motion-card relative rounded-2xl overflow-hidden border border-[#C89B3C]/35 bg-[#071D36] shadow-2xl h-full min-h-[340px] flex flex-col">
                <div className="relative flex-1 min-h-[220px] overflow-hidden">
                  <img
                    src={ASSETS.hero}
                    alt={isAr ? 'مكتب إيفرست للترجمة المعتمدة بالقاهرة' : 'EVEREST Certified Translation Embassy Desk in Cairo'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#071D36] via-[#071D36]/30 to-transparent" />
                  <div className="absolute top-4 end-4">
                    <img
                      src={ASSETS.crest}
                      alt="EVEREST Corporate Crest"
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-full object-cover ring-2 ring-[#E8C983] shadow-xl bg-[#051426]"
                    />
                  </div>
                </div>
                <div className="p-5 bg-[#071D36] border-t border-white/10 space-y-2">
                  <div className="text-xs text-[#E8C983] font-bold">
                    {isAr ? 'اعتماد فوري ومراجعة مزدوجة ISO 17100' : 'Dual-Linguist QA & Official Brass Seal'}
                  </div>
                  <div className="text-base font-extrabold text-white">
                    {isAr ? 'تسليم عاجل خلال 4 ساعات لوثائق السفارات' : 'Express 4-Hour Turnaround for Embassy Files'}
                  </div>
                  <div className="text-xs text-slate-300 flex items-center gap-2 pt-1">
                    <span>{isAr ? 'أرشيف رقمي مؤمّن' : 'Encrypted PDF Vault'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{isAr ? 'كود تتبع فوري' : 'Live Code Tracking'}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Tracking Result Panel */}
          {(trackedOrder || trackNotFound) && (
            <div className="everest-reveal everest-motion-card mt-10 bg-white text-slate-900 border border-slate-200 rounded-2xl p-6 shadow-xl">
              {trackNotFound ? (
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-semibold text-slate-700">
                    {isAr
                      ? 'لم يتم العثور على طلب مطابق لهذا الكود. تأكد من كتابة الرقم بشكل صحيح مثل EV-2026-1001.'
                      : 'No order matched that tracking code. Verify the format (e.g. EV-2026-1001).'}
                  </p>
                  <button type="button" onClick={() => setTrackNotFound(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                trackedOrder && (
                  <div className="space-y-5">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-mono-num text-slate-500">
                          {trackedOrder.trackingCode} · {langName(trackedOrder.sourceLang, lang)} → {langName(trackedOrder.targetLang, lang)}
                        </div>
                        <h3 className="text-lg font-extrabold text-[#0B2D4D] mt-0.5">{trackedOrder.title}</h3>
                        <div className="text-xs text-slate-500 mt-1">
                          {isAr ? 'المترجم المسؤول:' : 'Assigned Linguist:'} {trackedOrder.translatorName || (isAr ? 'قيد التعيين' : 'Assigning')} ·{' '}
                          {isAr ? 'التسليم المستهدف:' : 'Due:'} <span className="font-mono-num">{trackedOrder.dueDate || '—'}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="text-end">
                          <div className="text-xs text-slate-500">{isAr ? 'المتبقي للسداد' : 'Remaining Balance'}</div>
                          <div className="text-base font-extrabold font-mono-num text-[#0B2D4D]">
                            {formatMoney(trackedOrder.remainingAmount, trackedOrder.currency, lang)}
                          </div>
                        </div>
                        {trackedOrder.remainingAmount > 0 && (
                          <button
                            type="button"
                            onClick={() => handleStartTrackedPayment(trackedOrder)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            {isAr ? 'سداد أونلاين' : 'Pay Online'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setTrackedOrder(null)}
                          className="p-2 text-slate-400 hover:text-slate-700"
                          aria-label="Close tracker"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                      {ORDER_STAGES.map((st, idx) => {
                        const activeIdx = ORDER_STAGES.findIndex((x) => x.key === trackedOrder.stage);
                        const done = idx <= activeIdx;
                        return (
                          <div key={st.key} className="space-y-1.5">
                            <div className={`h-2 rounded-full ${done ? 'bg-[#0B2D4D]' : 'bg-slate-200'}`} />
                            <div className={`text-xs ${done ? 'font-bold text-[#0B2D4D]' : 'text-slate-400'}`}>
                              {isAr ? st.labelAr : st.labelEn}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </section>

      {/* ============================================================
          STATS STRIP — Quiet Institutional Figures
      ============================================================ */}
      <section className="everest-reveal bg-[#0B2D4D] text-white">
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-10">
          <div className="everest-reveal-stagger grid grid-cols-2 lg:grid-cols-4 gap-8 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-white/15">
            {stats.map((st, idx) => (
              <div key={idx} className="everest-reveal pt-4 sm:pt-0 sm:px-6 first:pt-0 first:px-0">
                <div className="text-3xl sm:text-4xl font-black font-mono-num text-[#E8C983]">{st.value}</div>
                <div className="text-sm text-slate-200 mt-1.5 font-medium">
                  {isAr ? st.labelAr : st.labelEn}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ============================================================
          4-STEP WORKFLOW
      ============================================================ */}
      <section className="everest-reveal w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-16">
        <div className="everest-reveal max-w-2xl mb-10">
          <div className="text-xs font-bold text-[#B68A35]">
            {isAr ? 'منهجية الاعتماد المؤسسي' : 'ISO 17100 Workflow'}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2D4D] mt-1">
            {isAr ? 'أربع خطوات واضحة من استلام الملف حتى الختم النهائي' : 'Four Disciplined Stages from Intake to Certified Delivery'}
          </h2>
        </div>

        <div className="everest-reveal-stagger grid grid-cols-1 md:grid-cols-4 gap-6">
          {[
            {
              num: '01',
              titleAr: 'التسعير ورفع المستندات',
              titleEn: 'Instant Quote & Upload',
              descAr: 'احسب التكلفة الدقيقة فوراً وارفع ملفاتك بأمان تام مع اختيار سرعة التنفيذ والختم.',
              descEn: 'Price your dossier transparently, attach documents securely, and select turnaround speed.',
            },
            {
              num: '02',
              titleAr: 'الترجمة التخصصية',
              titleEn: 'Domain-Matched Translation',
              descAr: 'يُسند الملف إلى مترجم متخصص في المجال القانوني أو الطبي أو الهندسي وفق زوج اللغة.',
              descEn: 'Assigned to a vetted subject-matter linguist in law, medicine, finance, or engineering.',
            },
            {
              num: '03',
              titleAr: 'المراجعة المزدوجة والتنسيق',
              titleEn: 'Dual QA & Formatting',
              descAr: 'تدقيق مستقل للأسماء والتواريخ والأرقام مع مطابقة كاملة لتنسيق الوثيقة الأصلية.',
              descEn: 'Independent second-linguist audit verifying names, figures, and mirror layout fidelity.',
            },
            {
              num: '04',
              titleAr: 'الختم المعتمد والتسليم',
              titleEn: 'Sealing & Delivery',
              descAr: 'اعتماد الوثيقة بختم إيفرست الرسمي وتوفّر نسخة رقمية عالية الدقة مع التوصيل أو الاستلام.',
              descEn: 'Stamped with the EVEREST brass seal and delivered digitally and in hard copy.',
            },
          ].map((step) => (
            <div key={step.num} className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <div className="text-2xl font-black font-mono-num text-[#B68A35]">{step.num}</div>
              <h3 className="text-base font-bold text-[#0B2D4D]">
                {isAr ? step.titleAr : step.titleEn}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isAr ? step.descAr : step.descEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ============================================================
          SMART LIVE QUOTE CALCULATOR
      ============================================================ */}
      <section id="calculator-section" className="everest-reveal bg-white border-y border-slate-200 py-16">
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10">
          <div className="everest-reveal flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <div className="text-xs font-bold text-[#B68A35]">
                {isAr ? 'تسعير شفاف وخصومات كمية تلقائية' : 'Transparent Pricing & Automatic Volume Tiers'}
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2D4D] mt-1">
                {isAr ? 'حاسبة أسعار الترجمة المعتمدة الفورية' : 'Smart Live Translation Quote Calculator'}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
              {(['EGP', 'USD', 'SAR', 'EUR'] as Currency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold font-mono-num transition ${
                    currency === cur ? 'bg-white text-[#0B2D4D] shadow-xs' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Controls */}
            <div className="everest-reveal everest-motion-card lg:col-span-7 bg-[#F8FAFC] border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'نوع الخدمة والتخصص' : 'Service Category'}
                  </label>
                  <select
                    value={serviceKey}
                    onChange={(e) => setServiceKey(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 focus:border-[#0B2D4D] focus:outline-none"
                  >
                    {services.map((s) => (
                      <option key={s.key} value={s.key}>
                        {isAr ? s.titleAr : s.titleEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'سرعة التسليم المطلوبة' : 'Delivery Turnaround'}
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 bg-white p-1 rounded-xl border border-slate-300">
                    {(
                      [
                        { id: 'standard', ar: 'عادي', en: 'Standard' },
                        { id: 'express', ar: 'سريع', en: 'Express' },
                        { id: 'urgent', ar: 'عاجل VIP', en: 'Urgent' },
                      ] as const
                    ).map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setUrgency(u.id)}
                        className={`py-1.5 rounded-lg text-xs font-bold transition ${
                          urgency === u.id ? 'bg-[#0B2D4D] text-white' : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {isAr ? u.ar : u.en}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'اللغة المصدر' : 'Source Language'}
                  </label>
                  <select
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800"
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {isAr ? l.ar : l.en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isAr ? 'اللغة الهدف' : 'Target Language'}
                  </label>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800"
                  >
                    {LANGUAGE_OPTIONS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {isAr ? l.ar : l.en}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Pages / Words Toggle + Slider */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-300">
                    <button
                      type="button"
                      onClick={() => {
                        setCalcMode('pages');
                        setCount(Math.max(1, quote.pages));
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        calcMode === 'pages' ? 'bg-[#0B2D4D] text-white' : 'text-slate-600'
                      }`}
                    >
                      {isAr ? 'بالصفحات' : 'By Pages'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCalcMode('words');
                        setCount(Math.max(250, quote.words));
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold ${
                        calcMode === 'words' ? 'bg-[#0B2D4D] text-white' : 'text-slate-600'
                      }`}
                    >
                      {isAr ? 'بالكلمات' : 'By Words'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={calcMode === 'pages' ? 500 : 125000}
                      value={count}
                      onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                      className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono-num font-bold text-center text-[#0B2D4D]"
                    />
                    <span className="text-xs text-slate-500">
                      {calcMode === 'pages' ? (isAr ? 'صفحة' : 'pages') : isAr ? 'كلمة' : 'words'}
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={calcMode === 'pages' ? 1 : 250}
                  max={calcMode === 'pages' ? 100 : 25000}
                  step={calcMode === 'pages' ? 1 : 250}
                  value={Math.min(count, calcMode === 'pages' ? 100 : 25000)}
                  onChange={(e) => setCount(Number(e.target.value))}
                  className="w-full accent-[#0B2D4D]"
                />
                <div className="flex items-center justify-between text-xs text-slate-500 font-mono-num">
                  <span>
                    {quote.pages} {isAr ? 'صفحة' : 'pages'} ≈ {quote.words.toLocaleString()} {isAr ? 'كلمة' : 'words'}
                  </span>
                  <span>
                    {isAr ? 'خصم تلقائي عند 10 / 25 / 50 صفحة' : 'Auto discount at 10 / 25 / 50 pages'}
                  </span>
                </div>
              </div>

              {/* Add-ons & Promo Code */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={requiresStamp}
                      onChange={(e) => setRequiresStamp(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D4D]"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      {isAr ? 'الختم المعتمد للسفارات' : 'Official Embassy Stamp'}
                    </span>
                  </div>
                  <span className="text-xs font-mono-num text-slate-500">+{pricing.stampFee} EGP</span>
                </label>

                <label className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200 cursor-pointer">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={requiresNotary}
                      onChange={(e) => setRequiresNotary(e.target.checked)}
                      className="w-4 h-4 accent-[#0B2D4D]"
                    />
                    <span className="text-xs font-bold text-slate-800">
                      {isAr ? 'تجهيز توثيق خارجي' : 'Notary Prep Add-on'}
                    </span>
                  </div>
                  <span className="text-xs font-mono-num text-slate-500">+{pricing.notaryFee} EGP</span>
                </label>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isAr ? 'كود الخصم (مثال: EVEREST15 أو VIP20 أو PRO150)' : 'Promo Code (e.g. EVEREST15, VIP20, PRO150)'}
                </label>
                <div className="relative">
                  <Tag className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder="EVEREST15"
                    className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-mono-num uppercase focus:border-[#0B2D4D] focus:outline-none"
                  />
                </div>
                {quote.appliedPromo && (
                  <p className="text-xs text-emerald-700 font-semibold mt-1.5">
                    ✓ {isAr ? quote.appliedPromo.labelAr : quote.appliedPromo.labelEn}
                  </p>
                )}
              </div>
            </div>

            {/* Right Executive Price Summary */}
            <div className="everest-reveal everest-motion-card lg:col-span-5 bg-[#0B2D4D] text-white rounded-2xl p-7 sm:p-8 space-y-6">
              <div className="flex items-center justify-between border-b border-white/15 pb-5">
                <div>
                  <div className="text-xs text-[#E8C983] font-semibold">
                    {isAr ? 'التكلفة الإجمالية التقديرية' : 'Estimated Total'}
                  </div>
                  <div className="text-4xl font-black font-mono-num mt-1">
                    {formatMoney(quote.convertedTotal, currency, lang)}
                  </div>
                </div>
                <div className="text-end text-xs text-slate-300">
                  <div>{isAr ? 'مدة التسليم' : 'Est. Delivery'}</div>
                  <div className="text-base font-bold font-mono-num text-white mt-0.5">
                    {quote.estimatedHours} {isAr ? 'ساعة' : 'hrs'}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between text-slate-300">
                  <span>
                    {isAr ? `الترجمة (${quote.pages} صفحة)` : `Translation (${quote.pages} pages)`}
                  </span>
                  <span className="font-mono-num text-white">{formatMoney(quote.subtotalEgp, 'EGP', lang)}</span>
                </div>
                {quote.addonsEgp > 0 && (
                  <div className="flex items-center justify-between text-slate-300">
                    <span>{isAr ? 'الختم والتوثيق' : 'Stamp & Attestation'}</span>
                    <span className="font-mono-num text-white">+{formatMoney(quote.addonsEgp, 'EGP', lang)}</span>
                  </div>
                )}
                {quote.volumeDiscountEgp > 0 && (
                  <div className="flex items-center justify-between text-emerald-300">
                    <span>
                      {isAr ? `خصم الكمية (${quote.volumeDiscountPercent}%)` : `Volume Discount (${quote.volumeDiscountPercent}%)`}
                    </span>
                    <span className="font-mono-num">-{formatMoney(quote.volumeDiscountEgp, 'EGP', lang)}</span>
                  </div>
                )}
                {quote.promoDiscountEgp > 0 && (
                  <div className="flex items-center justify-between text-[#E8C983]">
                    <span>{isAr ? `كود الخصم (${quote.appliedPromo?.code})` : `Promo (${quote.appliedPromo?.code})`}</span>
                    <span className="font-mono-num">-{formatMoney(quote.promoDiscountEgp, 'EGP', lang)}</span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => openSubmitDialog('order')}
                  className="w-full py-3.5 px-5 rounded-xl bg-[#B68A35] text-white text-sm font-extrabold hover:bg-[#9C7429] transition flex items-center justify-center gap-2"
                >
                  <FileCheck2 className="w-4 h-4" />
                  {isAr ? 'إنشاء طلب فوري ورفع المستند' : 'Create Order & Upload File'}
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => openSubmitDialog('quote')}
                    className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isAr ? 'طلب عرض سعر رسمي' : 'Formal Quote'}
                  </button>
                  <a
                    href={whatsappQuoteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-xl bg-emerald-600/90 hover:bg-emerald-600 text-white text-xs font-bold transition flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {isAr ? 'إرسال عبر واتساب' : 'Send WhatsApp'}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SERVICES CATALOG
      ============================================================ */}
      <section id="services-section" className="everest-reveal w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-16 space-y-8">
        <div className="everest-reveal flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#B68A35]">
              {isAr ? 'خدمات معتمدة دولياً' : 'Accredited Practice Areas'}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2D4D] mt-1">
              {isAr ? 'دليل خدمات الترجمة والاعتماد' : 'Certified Translation & Language Services'}
            </h2>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3.5" />
            <input
              type="text"
              value={serviceSearch}
              onChange={(e) => setServiceSearch(e.target.value)}
              placeholder={isAr ? 'ابحث في الخدمات...' : 'Search services...'}
              className="w-full ps-10 pe-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:border-[#0B2D4D] focus:outline-none"
            />
          </div>
        </div>

        {/* Segmented Category Filter */}
        <div className="everest-reveal flex items-center gap-2 overflow-x-auto pb-1">
          {categoryTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setServiceCategory(tab.key)}
              className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                serviceCategory === tab.key
                  ? 'bg-[#0B2D4D] text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
              }`}
            >
              {isAr ? tab.ar : tab.en}
            </button>
          ))}
        </div>

        <div className="everest-reveal-stagger grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredServices.map((srv) => (
            <article
              key={srv.id}
              className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:border-[#0B2D4D]/40 transition"
            >
              {srv.image ? (
                <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                  <img
                    src={srv.image}
                    alt={isAr ? srv.titleAr : srv.titleEn}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div className="aspect-[16/10] bg-[#0B2D4D] p-6 flex flex-col justify-between text-white">
                  <div className="flex items-center justify-between text-[#E8C983]">
                    {srv.category === 'financial' ? <Scale className="w-6 h-6" /> : <Globe2 className="w-6 h-6" />}
                    <span className="text-xs font-mono-num opacity-80">{company.isoCert}</span>
                  </div>
                  <div className="text-lg font-extrabold leading-snug">
                    {isAr ? srv.titleAr : srv.titleEn}
                  </div>
                </div>
              )}

              <div className="p-6 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500 font-medium">
                    {isAr ? srv.deliveryAr : srv.deliveryEn} ·{' '}
                    <span className="font-mono-num font-bold text-[#0B2D4D]">
                      {formatMoney(srv.price, 'EGP', lang)} / {isAr ? srv.unitAr : srv.unitEn}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#0B2D4D]">
                    {isAr ? srv.titleAr : srv.titleEn}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                    {isAr ? srv.descAr : srv.descEn}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setDetailService(srv)}
                    className="text-xs font-bold text-[#0B2D4D] hover:text-[#B68A35] transition"
                  >
                    {isAr ? 'التفاصيل والمواصفات' : 'View Specifications'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServiceKey(srv.key);
                      onNavigate('home', 'calculator-section');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#B68A35] hover:text-[#0B2D4D] transition"
                  >
                    {isAr ? 'احسب السعر' : 'Price Now'}
                    <DirArrow className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ============================================================
          CERTIFIED LINGUISTS & CASE STUDIES
      ============================================================ */}
      {(translators.length > 0 || projects.length > 0) && (
        <section id="team-section" className="everest-reveal bg-white border-y border-slate-200 py-16">
          <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 space-y-14">
            {translators.length > 0 && (
              <div className="space-y-8">
                <div className="everest-reveal">
                  <div className="text-xs font-bold text-[#B68A35]">
                    {isAr ? 'فريق الاعتماد اللغوي' : 'Sworn & Specialist Linguists'}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2D4D] mt-1">
                    {isAr ? 'نخبة المترجمين والمدققين المعتمدين' : 'Our Senior Translators & Reviewers'}
                  </h2>
                </div>

                <div className="everest-reveal-stagger grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {translators.map((tr) => (
                    <div key={tr.id} className="everest-reveal everest-motion-card bg-[#F8FAFC] border border-slate-200 rounded-2xl p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-11 h-11 rounded-xl bg-[#0B2D4D] text-[#E8C983] flex items-center justify-center font-black text-base">
                          {(isAr ? tr.nameAr : tr.nameEn).slice(0, 2)}
                        </div>
                        <div className="text-xs font-mono-num font-bold text-slate-700 flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 text-[#B68A35] fill-[#B68A35]" />
                          {tr.rating.toFixed(1)}
                        </div>
                      </div>
                      <div>
                        <h3 className="font-bold text-[#0B2D4D] text-base">{isAr ? tr.nameAr : tr.nameEn}</h3>
                        <p className="text-xs text-slate-600 mt-0.5">{isAr ? tr.specialtyAr : tr.specialtyEn}</p>
                      </div>
                      <div className="pt-2 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between font-mono-num">
                        <span>{tr.languages}</span>
                        <span>{tr.experience}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Case Studies */}
            {projects.length > 0 && (
              <div className="space-y-6">
                <div className="everest-reveal">
                  <div className="text-xs font-bold text-[#B68A35]">
                    {isAr ? 'سابقة الأعمال المؤسسية' : 'Enterprise Case Studies'}
                  </div>
                  <h2 className="text-2xl font-extrabold text-[#0B2D4D] mt-1">
                    {isAr ? 'مشاريع كبرى أنجزتها إيفرست' : 'Selected Institutional Deliveries'}
                  </h2>
                </div>

                <div className="everest-reveal-stagger grid grid-cols-1 md:grid-cols-3 gap-6">
                  {projects.map((prj) => (
                    <article key={prj.id} className="everest-reveal everest-motion-card border border-slate-200 rounded-2xl p-6 space-y-3 bg-white">
                      <div className="text-xs text-slate-500 font-mono-num">
                        {prj.year} · {isAr ? prj.volumeAr : prj.volumeEn}
                      </div>
                      <h3 className="text-base font-bold text-[#0B2D4D] leading-snug">
                        {isAr ? prj.titleAr : prj.titleEn}
                      </h3>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {isAr ? prj.summaryAr : prj.summaryEn}
                      </p>
                      <div className="pt-2 text-xs font-semibold text-slate-500">
                        {isAr ? prj.clientAr : prj.clientEn}
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ============================================================
          CLIENT TESTIMONIALS
      ============================================================ */}
      <section className="everest-reveal w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 py-16 space-y-8">
        <div className="everest-reveal flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-bold text-[#B68A35]">
              {isAr ? 'تقييمات موثقة' : 'Verified Feedback'}
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0B2D4D] mt-1">
              {isAr ? 'ماذا يقول عملاؤنا من الأفراد والشركات' : 'Trusted by Embassies, Law Firms & Clients'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setReviewName(user?.displayName || '');
              setReviewOpen(true);
            }}
            className="self-start sm:self-auto px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
          >
            {isAr ? 'أضف تقييمك' : 'Write a Review'}
          </button>
        </div>

        {testimonials.length === 0 ? (
          <div className="everest-reveal bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-sm text-slate-500">
            {isAr
              ? 'لا توجد تقييمات مسجلة بعد — كن أول من يشارك تقييمه بعد تجربة خدمات إيفرست.'
              : 'No client reviews published yet — be the first to share your experience with EVEREST.'}
          </div>
        ) : (
          <div className="everest-reveal-stagger grid grid-cols-1 md:grid-cols-3 gap-6">
            {testimonials.slice(0, 6).map((rev) => (
              <blockquote key={rev.id} className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-0.5 text-[#B68A35]">
                    {Array.from({ length: Math.min(5, Math.max(1, Math.round(rev.rating))) }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-[#B68A35]" />
                    ))}
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed">“{rev.comment}”</p>
                </div>
                <footer className="pt-3 border-t border-slate-100">
                  <div className="text-sm font-bold text-[#0B2D4D]">{rev.name}</div>
                  <div className="text-xs text-slate-500">{rev.role}</div>
                </footer>
              </blockquote>
            ))}
          </div>
        )}
      </section>

      {/* ============================================================
          BRANCHES & FAQ
      ============================================================ */}
      <section id="branches-section" className="everest-reveal bg-white border-t border-slate-200 py-16">
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-10 grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-6 space-y-6">
            <div className="everest-reveal">
              <div className="text-xs font-bold text-[#B68A35]">
                {isAr ? 'شبكة فروعنا' : 'Our Offices'}
              </div>
              <h2 className="text-2xl font-extrabold text-[#0B2D4D] mt-1">
                {isAr ? 'فروع إيفرست المعتمدة' : 'EVEREST Branch Locations'}
              </h2>
            </div>
            <div className="everest-reveal-stagger space-y-4">
              {branches.map((br) => (
                <div key={br.id} className="everest-reveal everest-motion-card border border-slate-200 rounded-2xl p-5 space-y-2 bg-[#F8FAFC]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-[#0B2D4D] flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#B68A35]" />
                      {isAr ? br.nameAr : br.nameEn}
                    </h3>
                  </div>
                  <p className="text-sm text-slate-600 flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    <span>{isAr ? br.addressAr : br.addressEn}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500 pt-1">
                    <span className="inline-flex items-center gap-1.5 font-mono-num">
                      <Phone className="w-3.5 h-3.5" />
                      {br.phone}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {isAr ? br.hoursAr : br.hoursEn}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <div className="everest-reveal">
              <div className="text-xs font-bold text-[#B68A35]">
                {isAr ? 'الأسئلة المتكررة' : 'Frequently Asked Questions'}
              </div>
              <h2 className="text-2xl font-extrabold text-[#0B2D4D] mt-1">
                {isAr ? 'إجابات سريعة حول الاعتماد والتسليم' : 'Accreditation, Pricing & Confidentiality'}
              </h2>
            </div>
            <div className="everest-reveal everest-motion-card divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              {faqs.map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className="everest-reveal">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-start hover:bg-slate-50 transition"
                    >
                      <span className="text-sm font-bold text-[#0B2D4D]">
                        {isAr ? faq.qAr : faq.qEn}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="everest-faq-answer-enter px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                        {isAr ? faq.aAr : faq.aEn}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ============================================================
          SERVICE DETAIL MODAL
      ============================================================ */}
      {detailService && (
        <div className="everest-overlay-enter fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="animate-dropdown-pop bg-white rounded-2xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-[#0B2D4D]">
                {isAr ? detailService.titleAr : detailService.titleEn}
              </h3>
              <button type="button" onClick={() => setDetailService(null)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-slate-600 leading-relaxed">
                {isAr ? detailService.descAr : detailService.descEn}
              </p>
              <div className="space-y-2">
                {(isAr ? detailService.featuresAr : detailService.featuresEn)?.map((feat, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm text-slate-700">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <div>
                  <div className="text-xs text-slate-500">{isAr ? 'يبدأ من' : 'Starting at'}</div>
                  <div className="text-lg font-extrabold font-mono-num text-[#0B2D4D]">
                    {formatMoney(detailService.price, 'EGP', lang)}{' '}
                    <span className="text-xs font-normal text-slate-500">
                      / {isAr ? detailService.unitAr : detailService.unitEn}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setServiceKey(detailService.key);
                    setDetailService(null);
                    onNavigate('home', 'calculator-section');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                >
                  {isAr ? 'انتقل للحاسبة' : 'Open in Calculator'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          ORDER / QUOTE SUBMISSION MODAL
      ============================================================ */}
      {submitModal && (
        <div className="everest-overlay-enter fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleConfirmSubmission}
            className="animate-dropdown-pop bg-white rounded-2xl border border-slate-200 max-w-lg w-full overflow-hidden shadow-2xl my-6"
          >
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-[#0B2D4D]">
                {submitModal === 'order'
                  ? isAr
                    ? 'تأكيد إنشاء طلب ترجمة معتمدة'
                    : 'Confirm Certified Translation Order'
                  : isAr
                  ? 'إرسال طلب عرض سعر رسمي'
                  : 'Request Formal Quote'}
              </h3>
              <button type="button" onClick={() => setSubmitModal(null)} className="p-1.5 text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="p-3.5 rounded-xl bg-[#0B2D4D]/5 border border-[#0B2D4D]/10 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#0B2D4D]">
                  {quote.pages} {isAr ? 'صفحة' : 'pages'} · {langName(sourceLang, lang)} → {langName(targetLang, lang)}
                </span>
                <span className="font-mono-num font-black text-[#0B2D4D] text-sm">
                  {formatMoney(quote.convertedTotal, currency, lang)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isAr ? 'الاسم الكامل / الشركة *' : 'Full Name / Company *'}
                  </label>
                  <input
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isAr ? 'رقم الهاتف / واتساب' : 'Phone / WhatsApp'}
                  </label>
                  <input
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="+20 10..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono-num"
                  />
                </div>
              </div>

              {submitModal === 'order' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isAr ? 'عنوان الوثيقة أو الغرض (مثال: ملف شنغن)' : 'Document Title / Purpose'}
                  </label>
                  <input
                    required
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              )}

              {submitModal === 'order' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isAr ? 'إرفاق الملف للترجمة (اختياري — PDF / Word / صور حتى 5MB)' : 'Attach Document (Optional — PDF/DOCX/Images up to 5MB)'}
                  </label>
                  <label className="flex items-center justify-center gap-2 p-4 rounded-xl border border-dashed border-slate-300 hover:border-[#0B2D4D] bg-slate-50 cursor-pointer text-xs font-semibold text-slate-600">
                    <FileUp className="w-4 h-4 text-[#0B2D4D]" />
                    <span>{selectedFile ? selectedFile.name : isAr ? 'اختر ملفاً من جهازك' : 'Choose file from device'}</span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png,.webp"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isAr ? 'ملاحظات إضافية (أسماء جواز السفر، السفارة المستهدفة)' : 'Additional Notes (Passport spelling, target embassy)'}
                </label>
                <textarea
                  rows={2}
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmitModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60"
                >
                  {submitting
                    ? isAr
                      ? 'جاري الحفظ...'
                      : 'Submitting...'
                    : submitModal === 'order'
                    ? isAr
                      ? 'تأكيد وإصدار كود التتبع'
                      : 'Confirm & Generate Code'
                    : isAr
                    ? 'إرسال عرض السعر'
                    : 'Send Quote Request'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ============================================================
          ADD REVIEW MODAL
      ============================================================ */}
      {reviewOpen && (
        <div className="everest-overlay-enter fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleReviewSubmit}
            className="animate-dropdown-pop bg-white rounded-2xl border border-slate-200 max-w-md w-full overflow-hidden shadow-2xl"
          >
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-[#0B2D4D]">
                {isAr ? 'شاركنا تجربتك مع إيفرست' : 'Share Your Experience'}
              </h3>
              <button type="button" onClick={() => setReviewOpen(false)} className="p-1.5 text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'الاسم *' : 'Name *'}</label>
                <input
                  required
                  value={reviewName}
                  onChange={(e) => setReviewName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isAr ? 'الصفة أو نوع المعاملة' : 'Role / Service Used'}
                </label>
                <input
                  value={reviewRole}
                  onChange={(e) => setReviewRole(e.target.value)}
                  placeholder={isAr ? 'مثال: ترجمة ملف هجرة' : 'e.g. Embassy dossier'}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'التقييم' : 'Rating'}</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} type="button" onClick={() => setReviewRating(star)} className="p-1">
                      <Star
                        className={`w-5 h-5 ${
                          star <= reviewRating ? 'text-[#B68A35] fill-[#B68A35]' : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{isAr ? 'التعليق *' : 'Review *'}</label>
                <textarea
                  required
                  rows={3}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReviewOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={reviewSaving}
                  className="px-5 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-60"
                >
                  {reviewSaving ? (isAr ? 'جاري النشر...' : 'Publishing...') : isAr ? 'نشر التقييم' : 'Publish Review'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
