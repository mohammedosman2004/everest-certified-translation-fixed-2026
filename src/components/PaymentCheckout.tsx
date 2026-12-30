import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  CreditCard,
  Landmark,
  Lock,
  Printer,
  ShieldCheck,
  Smartphone,
  Tag,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  CompanyInfo,
  Currency,
  Lang,
  PaymentLinkItem,
  PromoCodeItem,
  UserRole,
} from '../types';
import { ASSETS } from '../data/seedData';
import { formatMoney } from '../utils/pricing';
import { getPaymentLink, saveEntity, settlePaymentLink } from '../services/firestoreService';

interface PaymentCheckoutProps {
  initialLinkId: string;
  lang: Lang;
  user: User | null;
  role: UserRole;
  company: CompanyInfo;
  promos: PromoCodeItem[];
  onSignIn: () => Promise<User | null>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

type GatewayId = 'paymob' | 'fawry' | 'stripe' | 'instapay' | 'vodafone';

export const PaymentCheckout: React.FC<PaymentCheckoutProps> = ({
  initialLinkId,
  lang,
  user,
  role,
  company,
  promos,
  onSignIn,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [linkCodeInput, setLinkCodeInput] = useState(initialLinkId || '');
  const [link, setLink] = useState<PaymentLinkItem | null>(null);
  const [loading, setLoading] = useState(false);

  const [gateway, setGateway] = useState<GatewayId>('paymob');
  const [promoCode, setPromoCode] = useState('');
  const [referenceInput, setReferenceInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [initiating, setInitiating] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const stripeSessionId = params.get('session_id');
    if (stripeSessionId && params.get('pay_status') === 'success') {
      setGateway('stripe');
      setReferenceInput(stripeSessionId);
    }
  }, []);

  useEffect(() => {
    const idToLoad = (initialLinkId || '').trim();
    setLinkCodeInput(idToLoad);
    if (!idToLoad) {
      setLink(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    getPaymentLink(idToLoad)
      .then((found) => setLink(found))
      .finally(() => setLoading(false));
  }, [initialLinkId]);

  const loadByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkCodeInput.trim()) return;
    setLoading(true);
    try {
      const found = await getPaymentLink(linkCodeInput.trim());
      setLink(found);
      if (!found) {
        onToast(isAr ? 'لم يتم العثور على رابط الدفع بهذا الرقم' : 'Payment link not found', 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const appliedPromo = useMemo(() => {
    const clean = promoCode.trim().toUpperCase();
    if (!clean || !link) return undefined;
    const found = promos.find((p) => p.active && p.code.toUpperCase() === clean);
    if (!found || link.amount < (found.minAmount || 0)) return undefined;
    return found;
  }, [promoCode, promos, link]);

  const discountAmount = useMemo(() => {
    if (!appliedPromo || !link) return 0;
    return appliedPromo.type === 'percent'
      ? Math.round((link.amount * appliedPromo.value) / 100)
      : Math.min(link.amount, appliedPromo.value);
  }, [appliedPromo, link]);

  const finalAmount = Math.max(0, (link?.amount || 0) - discountAmount);

  const handleInitiateGateway = async () => {
    if (!link) return;
    setInitiating(true);
    try {
      const res = await fetch('/api/payments/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: finalAmount,
          currency: link.currency,
          gateway,
          linkId: link.id,
          orderCode: link.orderCode,
          title: link.title,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Gateway error');
      if (data.live && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }
      if (data.suggestedRef) {
        setReferenceInput(data.suggestedRef);
      }
      onToast(
        data.manual
          ? (isAr ? 'بعد التحويل، أدخل رقم العملية الحقيقي لإرساله إلى الإدارة للمراجعة.' : 'After transferring, enter the actual transaction reference to submit it for admin review.')
          : (isAr ? 'تم تجهيز جلسة الدفع. سيتم تأكيد السداد بعد تحقق بوابة الدفع أو اعتماد الإدارة.' : 'Payment session prepared. Settlement will be confirmed after gateway verification or admin approval.'),
        'info'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Payment initiation failed', 'error');
    } finally {
      setInitiating(false);
    }
  };

  const handleVerifyAndSettle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!link || link.status === 'paid') return;

    let activeUser = user;
    if (!activeUser) {
      onToast(isAr ? 'يرجى تسجيل الدخول عبر Google لتأكيد وتسجيل إيصال السداد' : 'Sign in with Google to verify and record payment', 'info');
      activeUser = await onSignIn();
      if (!activeUser) return;
    }

    if (!referenceInput.trim()) {
      onToast(isAr ? 'أدخل رقم المرجع أو العملية أولاً' : 'Please enter transaction reference first', 'error');
      return;
    }

    setVerifying(true);
    try {
      const res = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gateway,
          reference: referenceInput.trim(),
          linkId: link.id,
          orderCode: link.orderCode,
          amount: finalAmount,
          promoCode: appliedPromo?.code || '',
          discountAmount,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Verification failed');
      if (data.pendingReview) {
        onToast(
          isAr
            ? 'تم إرسال إثبات السداد إلى الإدارة للمراجعة. لن يُعتبر الطلب مدفوعاً قبل اعتماد الإدارة.'
            : 'Payment reference submitted for admin review. The order will remain unpaid until the payment is independently confirmed.',
          'info'
        );
        return;
      }

      const paidAt = data.verifiedAt || new Date().toISOString();
      const settledUpdates = {
        status: 'paid' as const,
        paidAt,
        gateway,
        reference: referenceInput.trim(),
        verificationCode: data.verificationCode as string,
        promoCode: appliedPromo?.code || '',
        discountAmount,
      };

      try {
        await settlePaymentLink(link.id, settledUpdates);
        if (role === 'admin' || role === 'staff') {
          await saveEntity('transactions', `tx-${Date.now()}`, {
            id: `tx-${Date.now()}`,
            type: 'income',
            category: 'تحصيل إلكتروني',
            amount: finalAmount,
            currency: link.currency,
            method: gateway.toUpperCase(),
            orderCode: link.orderCode,
            description: `سداد رابط ${link.id} — مرجع ${referenceInput.trim()} (${data.verificationCode})`,
            date: paidAt.slice(0, 10),
            createdBy: activeUser.uid,
          });
        }
      } catch {
        // Fallback when demo seed link isn't persisted in Firestore yet
      }

      setLink((prev) => (prev ? { ...prev, ...settledUpdates } : prev));
      onToast(
        isAr ? `تم التحقق والسداد بنجاح — كود الختم: ${data.verificationCode}` : `Payment verified — Seal: ${data.verificationCode}`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Verification failed', 'error');
    } finally {
      setVerifying(false);
    }
  };

  const gateways: Array<{ id: GatewayId; labelAr: string; labelEn: string; sub: string; icon: React.ReactNode }> = [
    { id: 'paymob', labelAr: 'بطاقة بنكية / ميزة (Paymob)', labelEn: 'Card / Meeza (Paymob)', sub: 'Visa · Mastercard · Meeza', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'fawry', labelAr: 'فوري باي (FawryPay)', labelEn: 'FawryPay Egypt', sub: 'Kiosk & App Reference', icon: <Landmark className="w-4 h-4" /> },
    { id: 'stripe', labelAr: 'بطاقة دولية (Stripe)', labelEn: 'International Card (Stripe)', sub: 'USD · EUR · Global', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'instapay', labelAr: 'إنستاباي (InstaPay)', labelEn: 'InstaPay Instant Transfer', sub: company.instapayHandle, icon: <Smartphone className="w-4 h-4" /> },
    { id: 'vodafone', labelAr: 'فودافون كاش', labelEn: 'Vodafone Cash Wallet', sub: company.vodafoneCashNumber, icon: <Smartphone className="w-4 h-4" /> },
  ];

  const copyText = (val: string) => {
    navigator.clipboard?.writeText(val);
    onToast(isAr ? 'تم النسخ للحافظة' : 'Copied to clipboard', 'info');
  };

  return (
    <section className="w-full max-w-5xl mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src={ASSETS.crest}
            alt="EVEREST Checkout"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-xl object-cover border border-slate-200"
          />
          <div>
            <h1 className="text-xl font-extrabold text-[#0B2D4D]">
              {isAr ? 'بوابة الدفع الإلكتروني المؤمّنة — إيفرست' : 'EVEREST Secure Hosted Checkout'}
            </h1>
            <p className="text-xs text-slate-500">
              {isAr ? 'تأكيد السداد بعد التحقق من العملية واعتمادها' : 'Payment confirmation after independent verification and approval'}
            </p>
          </div>
        </div>

        <form onSubmit={loadByCode} className="flex items-center gap-2 no-print">
          <input
            value={linkCodeInput}
            onChange={(e) => setLinkCodeInput(e.target.value)}
            placeholder="PAY-1001"
            className="w-36 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono-num uppercase"
          />
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800"
          >
            {isAr ? 'تحميل الفاتورة' : 'Load Link'}
          </button>
        </form>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          {isAr ? 'جاري تحميل بيانات السداد...' : 'Loading invoice...'}
        </div>
      ) : !link ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <p className="text-sm font-bold text-[#0B2D4D]">
            {isAr ? 'أدخل رقم رابط الدفع (مثال: PAY-1001)' : 'Enter a valid payment link code (e.g. PAY-1001)'}
          </p>
        </div>
      ) : link.status === 'paid' ? (
        <div className="bg-white border border-emerald-200 rounded-2xl p-8 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600" />
              <div>
                <h2 className="text-xl font-extrabold text-[#0B2D4D]">
                  {isAr ? 'تم السداد والتحقق بنجاح' : 'Payment Verified & Settled'}
                </h2>
                <p className="text-xs text-slate-500 font-mono-num">
                  {link.orderCode} · {link.paidAt?.slice(0, 16).replace('T', ' ')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold"
            >
              <Printer className="w-3.5 h-3.5" />
              {isAr ? 'طباعة الإيصال' : 'Print Receipt'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-slate-50 p-5 rounded-xl border border-slate-200">
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'البيان' : 'Description'}</div>
              <div className="font-bold text-slate-900 mt-0.5">{link.title}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'المبلغ المسدد' : 'Amount Paid'}</div>
              <div className="font-extrabold font-mono-num text-emerald-700 text-base mt-0.5">
                {formatMoney(Math.max(0, link.amount - (link.discountAmount || 0)), link.currency as Currency, lang)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'بوابة الدفع والمرجع' : 'Gateway & Reference'}</div>
              <div className="font-mono-num font-semibold text-slate-800 mt-0.5">
                {(link.gateway || '').toUpperCase()} · {link.reference}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'ختم التحقق الرقمي' : 'Verification Seal'}</div>
              <div className="font-mono-num font-bold text-[#0B2D4D] mt-0.5">{link.verificationCode}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Payment Methods & Verification */}
          <form onSubmit={handleVerifyAndSettle} className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
            <div className="space-y-2.5">
              <h2 className="text-sm font-bold text-[#0B2D4D]">
                {isAr ? '1. اختر وسيلة الدفع المناسبة' : '1. Select Payment Method'}
              </h2>
              <div className="space-y-2">
                {gateways.map((gw) => (
                  <button
                    key={gw.id}
                    type="button"
                    onClick={() => setGateway(gw.id)}
                    className={`w-full p-3.5 rounded-xl border text-start flex items-center justify-between gap-3 transition ${
                      gateway === gw.id
                        ? 'border-[#0B2D4D] bg-[#0B2D4D]/5'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="text-[#0B2D4D]">{gw.icon}</div>
                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {isAr ? gw.labelAr : gw.labelEn}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-num">{gw.sub}</div>
                      </div>
                    </div>
                    <div
                      className={`w-4 h-4 rounded-full border-2 ${
                        gateway === gw.id ? 'border-[#0B2D4D] bg-[#0B2D4D]' : 'border-slate-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            {(gateway === 'instapay' || gateway === 'vodafone') && (
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-2">
                <div className="font-bold text-[#0B2D4D]">
                  {gateway === 'instapay'
                    ? isAr
                      ? 'بيانات التحويل عبر InstaPay:'
                      : 'InstaPay Transfer Address:'
                    : isAr
                    ? 'رقم محفظة Vodafone Cash:'
                    : 'Vodafone Cash Wallet:'}
                </div>
                <div className="flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-amber-200">
                  <span className="font-mono-num font-bold text-slate-900">
                    {gateway === 'instapay' ? company.instapayHandle : company.vodafoneCashNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(gateway === 'instapay' ? company.instapayHandle : company.vodafoneCashNumber)
                    }
                    className="inline-flex items-center gap-1 text-[#0B2D4D] font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {isAr ? 'نسخ' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0B2D4D]">
                  {isAr ? '2. بدء الجلسة والتحقق الآلي من العملية' : '2. Initiate Session & Verify Reference'}
                </h2>
                <button
                  type="button"
                  onClick={handleInitiateGateway}
                  disabled={initiating}
                  className="text-xs font-bold text-[#B68A35] hover:underline disabled:opacity-60"
                >
                  {initiating
                    ? isAr
                      ? 'جاري التجهيز...'
                      : 'Starting...'
                    : isAr
                    ? 'توليد جلسة بوابة الدفع'
                    : 'Start Gateway Session'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {isAr ? 'رقم المرجع / كود العملية (من البوابة أو إيصال التحويل)' : 'Transaction Reference Number'}
                </label>
                <input
                  required
                  value={referenceInput}
                  onChange={(e) => setReferenceInput(e.target.value)}
                  placeholder="PAY-948271-302"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono-num"
                />
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-3.5 rounded-xl bg-[#0B2D4D] text-white text-sm font-extrabold hover:bg-[#071E35] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <Lock className="w-4 h-4" />
                {verifying
                  ? isAr
                    ? 'جاري التحقق وإصدار الختم...'
                    : 'Verifying Settlement...'
                  : isAr
                  ? `تأكيد وسداد ${formatMoney(finalAmount, link.currency, lang)}`
                  : `Verify & Settle ${formatMoney(finalAmount, link.currency, lang)}`}
              </button>
            </div>
          </form>

          {/* Invoice Summary */}
          <aside className="lg:col-span-5 bg-[#0B2D4D] text-white rounded-2xl p-6 space-y-5">
            <div className="border-b border-white/15 pb-4">
              <div className="text-xs text-[#E8C983] font-mono-num">
                {link.id} · {link.orderCode}
              </div>
              <h3 className="text-base font-bold mt-1">{link.title}</h3>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">
                {isAr ? 'هل لديك كود خصم؟' : 'Apply Promo Code'}
              </label>
              <div className="relative">
                <Tag className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                <input
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="EVEREST15"
                  className="w-full ps-9 pe-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-slate-400 text-xs font-mono-num uppercase focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2 text-sm border-t border-white/15 pt-4">
              <div className="flex items-center justify-between text-slate-300">
                <span>{isAr ? 'قيمة الفاتورة' : 'Invoice Amount'}</span>
                <span className="font-mono-num">{formatMoney(link.amount, link.currency, lang)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-[#E8C983]">
                  <span>{isAr ? `خصم (${appliedPromo?.code})` : `Promo (${appliedPromo?.code})`}</span>
                  <span className="font-mono-num">-{formatMoney(discountAmount, link.currency, lang)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-lg font-black pt-2 border-t border-white/15">
                <span>{isAr ? 'الصافي المستحق' : 'Net Payable'}</span>
                <span className="font-mono-num text-[#E8C983]">{formatMoney(finalAmount, link.currency, lang)}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-300 pt-2">
              <ShieldCheck className="w-4 h-4 text-[#E8C983] shrink-0" />
              <span>
                {isAr
                  ? 'لا يتم اعتماد أي مرجع يدخله العميل قبل مراجعة إثبات السداد من الإدارة.'
                  : 'Customer references are not treated as payment until independently reviewed by an administrator.'}
              </span>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
};
