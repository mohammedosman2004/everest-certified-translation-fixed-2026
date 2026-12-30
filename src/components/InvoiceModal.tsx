import React from 'react';
import { Printer, X, ShieldCheck } from 'lucide-react';
import type { CompanyInfo, Lang, OrderItem } from '../types';
import { ASSETS } from '../data/seedData';
import { formatMoney, langName, stageLabel } from '../utils/pricing';

interface InvoiceModalProps {
  order: OrderItem | null;
  company: CompanyInfo;
  lang: Lang;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, company, lang, onClose }) => {
  if (!order) return null;
  const remaining = Math.max(0, order.totalAmount - order.paidAmount);
  const isAr = lang === 'ar';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-6">
        <div className="no-print flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
          <h3 className="font-bold text-[#0B2D4D] text-sm">
            {isAr ? 'إيصال وفاتورة رسمية — إيفرست' : 'Official Receipt & Invoice — EVEREST'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B2D4D] text-white text-xs font-semibold hover:bg-[#071E35]"
            >
              <Printer className="w-3.5 h-3.5" />
              {isAr ? 'طباعة / حفظ PDF' : 'Print / Save PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:bg-slate-200"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-8 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-6">
            <div className="flex items-center gap-3.5">
              <img
                src={ASSETS.crest}
                alt="EVEREST Certified Translation Crest"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-xl object-cover border border-slate-200"
              />
              <div>
                <h2 className="text-lg font-extrabold text-[#0B2D4D]">
                  {isAr ? company.nameAr : company.nameEn}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isAr ? company.addressAr : company.addressEn}
                </p>
                <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                  {company.phone} · {company.email}
                </p>
              </div>
            </div>
            <div className="text-end">
              <div className="text-xs text-slate-500">{isAr ? 'رقم التتبع والفاتورة' : 'Invoice / Tracking'}</div>
              <div className="text-base font-bold font-mono-num text-[#0B2D4D] mt-0.5">{order.trackingCode}</div>
              <div className="text-xs text-slate-500 font-mono-num mt-1">
                {(order.createdAt || '').slice(0, 10)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 rounded-xl p-4 border border-slate-100 text-sm">
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'بيانات العميل' : 'Billed To'}</div>
              <div className="font-bold text-slate-900 mt-1">{order.clientName}</div>
              {order.clientPhone && <div className="text-xs text-slate-600 font-mono-num mt-0.5">{order.clientPhone}</div>}
              {order.clientEmail && <div className="text-xs text-slate-600 mt-0.5">{order.clientEmail}</div>}
            </div>
            <div>
              <div className="text-xs text-slate-500">{isAr ? 'تفاصيل المسار والاعتماد' : 'Order Summary'}</div>
              <div className="font-semibold text-slate-900 mt-1">{order.title}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                {langName(order.sourceLang, lang)} → {langName(order.targetLang, lang)} · {order.pages} {isAr ? 'صفحة' : 'pages'}
              </div>
              <div className="text-xs text-slate-600 mt-0.5">
                {isAr ? 'الحالة:' : 'Stage:'} {stageLabel(order.stage, lang)}
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs">
                <tr>
                  <th className="py-2.5 px-4 text-start font-semibold">{isAr ? 'البند' : 'Description'}</th>
                  <th className="py-2.5 px-4 text-end font-semibold">{isAr ? 'المبلغ' : 'Amount'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                <tr>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{order.title}</div>
                    <div className="text-xs text-slate-500">
                      {order.requiresStamp ? (isAr ? 'شامل الختم المعتمد للسفارات' : 'Includes Official Embassy Stamp') : ''}
                      {order.requiresNotary ? (isAr ? ' · توثيق شهر عقاري' : ' · Notary Attestation') : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-end font-mono-num font-semibold text-slate-900">
                    {formatMoney(order.totalAmount + (order.discountAmount || 0), order.currency, lang)}
                  </td>
                </tr>
                {(order.discountAmount || 0) > 0 && (
                  <tr>
                    <td className="py-2.5 px-4 text-emerald-700 text-xs font-medium">
                      {isAr ? `خصم ترويجي (${order.promoCode || 'تخفيض'})` : `Discount (${order.promoCode || 'Promo'})`}
                    </td>
                    <td className="py-2.5 px-4 text-end font-mono-num text-emerald-700 font-semibold">
                      - {formatMoney(order.discountAmount || 0, order.currency, lang)}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot className="bg-slate-50 border-t border-slate-200">
                <tr>
                  <td className="py-2.5 px-4 font-bold text-[#0B2D4D]">{isAr ? 'الإجمالي المستحق' : 'Total Due'}</td>
                  <td className="py-2.5 px-4 text-end font-mono-num font-bold text-[#0B2D4D]">
                    {formatMoney(order.totalAmount, order.currency, lang)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2 px-4 text-xs text-emerald-700 font-semibold">{isAr ? 'المدفوع' : 'Paid Amount'}</td>
                  <td className="py-2 px-4 text-end font-mono-num text-xs text-emerald-700 font-bold">
                    {formatMoney(order.paidAmount, order.currency, lang)}
                  </td>
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-xs font-bold text-slate-700">{isAr ? 'المتبقي للسداد' : 'Remaining Balance'}</td>
                  <td className="py-2.5 px-4 text-end font-mono-num text-sm font-bold text-amber-700">
                    {formatMoney(remaining, order.currency, lang)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
            <div className="inline-flex items-center gap-1.5 text-[#0B2D4D] font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#B68A35]" />
              {isAr ? `معتمد وفق معيار ${company.isoCert}` : `Certified under ${company.isoCert}`}
            </div>
            <div>{isAr ? 'إيصال إلكتروني معتمد بدون الحاجة لتوقيع يدوي' : 'Verified Official Digital Receipt'}</div>
          </div>
        </div>
      </div>
    </div>
  );
};
