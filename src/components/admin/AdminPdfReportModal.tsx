import React from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AttendanceRecord,
  ClientItem,
  CompanyInfo,
  Lang,
  OrderItem,
  StaffReportItem,
  TransactionItem,
} from '../../types';
import { ASSETS } from '../../data/seedData';
import { formatDistanceLabel } from '../../utils/geo';

export type PdfReportKind =
  | 'orders'
  | 'finance'
  | 'clients'
  | 'attendance'
  | 'staff_reports'
  | 'single_staff_report'
  | 'ai_chat'
  | 'executive_cert';

export interface AiChatTranscriptMessage {
  role: 'user' | 'assistant';
  text: string;
}

export interface AdminPdfReportPayload {
  kind: PdfReportKind;
  titleAr: string;
  titleEn: string;
  subtitleAr?: string;
  subtitleEn?: string;
  generatedBy: string;
  orders?: OrderItem[];
  clients?: ClientItem[];
  transactions?: TransactionItem[];
  attendance?: AttendanceRecord[];
  staffReports?: StaffReportItem[];
  singleStaffReport?: StaffReportItem;
  chatMessages?: AiChatTranscriptMessage[];
}

interface AdminPdfReportModalProps {
  lang: Lang;
  company: CompanyInfo;
  payload: AdminPdfReportPayload;
  onClose: () => void;
}

export const AdminPdfReportModal: React.FC<AdminPdfReportModalProps> = ({
  lang,
  company,
  payload,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const nowStr = new Date().toLocaleString(isAr ? 'ar-EG' : 'en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  const docRef = `EV-PDF-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;

  const orders = payload.orders || [];
  const clients = payload.clients || [];
  const transactions = payload.transactions || [];
  const attendance = payload.attendance || [];
  const staffReports = payload.staffReports || [];
  const singleReport = payload.singleStaffReport;
  const chatMessages = payload.chatMessages || [];

  const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const netBalance = totalIncome - totalExpense;
  const totalOrdersRevenue = orders.reduce((s, o) => s + o.totalAmount, 0);
  const totalOrdersPaid = orders.reduce((s, o) => s + o.paidAmount, 0);
  const offSiteCount = attendance.filter((a) => a.offSiteAlert || a.status === 'off_site').length;
  const verifiedCount = attendance.filter((a) => a.locationVerified === true).length;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 print:static print:inset-auto print:bg-white print:p-0 print:overflow-visible"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Action Bar (hidden when printing) */}
      <div className="no-print max-w-[210mm] mx-auto mb-4 bg-[#071E35] text-white rounded-2xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-xl border border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={ASSETS.crest}
            alt="EVEREST"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full object-cover ring-1 ring-[#E8C983]"
          />
          <div className="min-w-0">
            <div className="text-sm font-extrabold truncate">
              {isAr ? payload.titleAr : payload.titleEn}
            </div>
            <div className="text-[11px] text-[#E8C983]">
              {isAr ? 'جاهز للحفظ بصيغة PDF أو الطباعة الرسمية A4' : 'Ready to Save as PDF or Print A4'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B68A35] hover:bg-[#9E7529] text-white text-xs font-extrabold transition shadow-sm"
          >
            <Printer className="w-4 h-4" />
            {isAr ? 'حفظ / طباعة PDF' : 'Save / Print PDF'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Printable A4 Sheet */}
      <div className="print-pdf-sheet bg-white max-w-[210mm] mx-auto rounded-2xl shadow-2xl border border-slate-200 overflow-hidden print:shadow-none print:border-0 print:rounded-none">
        {/* Official EVEREST Branded Letterhead */}
        <div className="bg-[#0B2D4D] text-white px-6 sm:px-8 py-6 border-b-4 border-[#B68A35]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src={ASSETS.crest}
                alt="EVEREST Crest"
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover ring-2 ring-[#E8C983] bg-white"
              />
              <div>
                <div className="text-lg font-extrabold tracking-tight">
                  {isAr ? company.nameAr : company.nameEn}
                </div>
                <div className="text-xs text-[#E8C983] font-semibold mt-0.5">
                  {isAr ? company.taglineAr : company.taglineEn}
                </div>
                <div className="text-[11px] text-slate-300 mt-1 font-mono-num">
                  {company.isoCert}
                </div>
              </div>
            </div>
            <div className="text-end text-xs space-y-1">
              <div className="inline-block px-3 py-1 rounded-lg bg-white/10 border border-[#E8C983]/40 font-mono-num font-bold text-[#E8C983]">
                {docRef}
              </div>
              <div className="text-slate-200">{nowStr}</div>
              <div className="text-slate-300">
                {isAr ? `صدر بواسطة: ${payload.generatedBy}` : `Issued by: ${payload.generatedBy}`}
              </div>
            </div>
          </div>
        </div>

        {/* Report Title Strip */}
        <div className="px-6 sm:px-8 py-5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#0B2D4D]">
              {isAr ? payload.titleAr : payload.titleEn}
            </h2>
            {(payload.subtitleAr || payload.subtitleEn) && (
              <p className="text-xs text-slate-600 mt-1">
                {isAr ? payload.subtitleAr : payload.subtitleEn}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
            <ShieldCheck className="w-4 h-4" />
            {isAr ? 'وثيقة رسمية معتمدة من النظام' : 'Verified Official System Report'}
          </div>
        </div>

        {/* Dynamic Report Body */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-800">
          {/* 1. ORDERS REPORT */}
          {payload.kind === 'orders' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SummaryStat label={isAr ? 'إجمالي الطلبات' : 'Total Orders'} value={String(orders.length)} />
                <SummaryStat
                  label={isAr ? 'قيد التنفيذ' : 'Active'}
                  value={String(orders.filter((o) => o.stage !== 'delivered').length)}
                />
                <SummaryStat
                  label={isAr ? 'إجمالي القيمة' : 'Total Value'}
                  value={`${totalOrdersRevenue.toLocaleString()} EGP`}
                />
                <SummaryStat
                  label={isAr ? 'المحصّل' : 'Collected'}
                  value={`${totalOrdersPaid.toLocaleString()} EGP`}
                  accent="emerald"
                />
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الكود' : 'Code'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'العميل' : 'Client'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الموضوع' : 'Title'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المرحلة' : 'Stage'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الإجمالي' : 'Total'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المتبقي' : 'Due'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'التسليم' : 'Due Date'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {orders.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2 px-3 font-mono-num font-bold text-[#0B2D4D]">{o.trackingCode}</td>
                        <td className="py-2 px-3 font-semibold">{o.clientName}</td>
                        <td className="py-2 px-3">{o.title}</td>
                        <td className="py-2 px-3 uppercase font-semibold">{o.stage}</td>
                        <td className="py-2 px-3 font-mono-num">{o.totalAmount.toLocaleString()} {o.currency}</td>
                        <td className="py-2 px-3 font-mono-num font-bold text-amber-700">
                          {Math.max(0, o.totalAmount - o.paidAmount).toLocaleString()}
                        </td>
                        <td className="py-2 px-3 font-mono-num">{o.dueDate}</td>
                      </tr>
                    ))}
                    {orders.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-400">
                          {isAr ? 'لا توجد طلبات مسجلة' : 'No orders recorded'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* 2. FINANCE REPORT */}
          {payload.kind === 'finance' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <SummaryStat label={isAr ? 'إجمالي الإيرادات' : 'Total Income'} value={`${totalIncome.toLocaleString()} EGP`} accent="emerald" />
                <SummaryStat label={isAr ? 'إجمالي المصروفات' : 'Total Expenses'} value={`${totalExpense.toLocaleString()} EGP`} accent="red" />
                <SummaryStat label={isAr ? 'صافي رصيد الخزينة' : 'Net Treasury Balance'} value={`${netBalance.toLocaleString()} EGP`} />
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'النوع' : 'Type'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'البند' : 'Category'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'البيان' : 'Description'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الوسيلة' : 'Method'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المبلغ' : 'Amount'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-2 px-3 font-mono-num">{tx.date}</td>
                        <td className={`py-2 px-3 font-bold ${tx.type === 'income' ? 'text-emerald-700' : 'text-red-700'}`}>
                          {tx.type === 'income' ? (isAr ? 'إيراد' : 'Income') : (isAr ? 'مصروف' : 'Expense')}
                        </td>
                        <td className="py-2 px-3">{tx.category}</td>
                        <td className="py-2 px-3">{tx.description}</td>
                        <td className="py-2 px-3">{tx.method}</td>
                        <td className="py-2 px-3 font-mono-num font-bold">
                          {tx.type === 'income' ? '+' : '-'}{tx.amount.toLocaleString()} {tx.currency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* 3. CLIENTS & ARCHIVE REPORT */}
          {payload.kind === 'clients' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SummaryStat label={isAr ? 'إجمالي العملاء' : 'Total Clients'} value={String(clients.length)} />
                <SummaryStat label={isAr ? 'العملاء النشطون' : 'Active'} value={String(clients.filter((c) => !c.archived).length)} accent="emerald" />
                <SummaryStat label={isAr ? 'المؤرشفون' : 'Archived'} value={String(clients.filter((c) => c.archived).length)} />
                <SummaryStat label={isAr ? 'عملاء VIP' : 'VIP Accounts'} value={String(clients.filter((c) => c.vip).length)} />
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الكود' : 'Code'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الاسم' : 'Name'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الهاتف' : 'Phone'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'النوع' : 'Type'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الطلبات' : 'Orders'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'إجمالي التعامل' : 'Total Spent'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {clients.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 px-3 font-mono-num font-bold text-[#0B2D4D]">{c.clientCode}</td>
                        <td className="py-2 px-3 font-semibold">{c.name}</td>
                        <td className="py-2 px-3 font-mono-num">{c.phone || '—'}</td>
                        <td className="py-2 px-3">{c.type === 'company' ? (isAr ? 'شركة' : 'Company') : (isAr ? 'فرد' : 'Individual')}</td>
                        <td className="py-2 px-3 font-mono-num">{c.totalOrders}</td>
                        <td className="py-2 px-3 font-mono-num font-bold">{c.totalSpent.toLocaleString()} EGP</td>
                        <td className="py-2 px-3">
                          {c.archived ? (isAr ? 'أرشيف' : 'Archived') : c.vip ? 'VIP' : (isAr ? 'نشط' : 'Active')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* 4. GPS ATTENDANCE & OFF-SITE ALERTS REPORT */}
          {payload.kind === 'attendance' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SummaryStat label={isAr ? 'إجمالي البصمات' : 'Total Punches'} value={String(attendance.length)} />
                <SummaryStat label={isAr ? 'داخل مقر المكتب' : 'Verified On-Site'} value={String(verifiedCount)} accent="emerald" />
                <SummaryStat label={isAr ? 'خارج الموقع (تنبيه)' : 'Off-Site Alerts'} value={String(offSiteCount)} accent="red" />
                <SummaryStat
                  label={isAr ? 'حالات التأخير' : 'Late Arrivals'}
                  value={String(attendance.filter((a) => a.isLate || a.status === 'late').length)}
                />
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الموظف' : 'Employee'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'الحضور / الانصراف' : 'In / Out'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'المسافة عن المقر' : 'Distance'}</th>
                      <th className="py-2.5 px-3 text-start">{isAr ? 'حالة التحقق GPS' : 'GPS Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendance.map((a) => {
                      const isOffSite = Boolean(a.offSiteAlert || a.status === 'off_site');
                      return (
                        <tr key={a.id} className={isOffSite ? 'bg-red-50/70' : ''}>
                          <td className="py-2 px-3 font-bold text-[#0B2D4D]">{a.staffName}</td>
                          <td className="py-2 px-3">{a.branchName}</td>
                          <td className="py-2 px-3 font-mono-num">{a.date}</td>
                          <td className="py-2 px-3 font-mono-num">
                            {a.checkIn} {a.checkOut ? `→ ${a.checkOut}` : ''}
                          </td>
                          <td className="py-2 px-3 font-mono-num">
                            {formatDistanceLabel(a.distanceMeters, isAr)}
                            {typeof a.checkInLat === 'number' && typeof a.checkInLng === 'number' && (
                              <div className="text-[10px] text-slate-500">
                                {a.checkInLat.toFixed(4)}, {a.checkInLng.toFixed(4)}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 font-bold">
                            {isOffSite ? (
                              <span className="text-red-700">
                                {isAr ? '⚠ خارج مقر المكتب (غير متواجد)' : '⚠ Off-Site Alert'}
                              </span>
                            ) : a.isLate || a.status === 'late' ? (
                              <span className="text-amber-700">
                                {isAr ? 'داخل المكتب · متأخر' : 'On-Site · Late'}
                              </span>
                            ) : (
                              <span className="text-emerald-700">
                                {isAr ? '✓ مؤكد داخل المقر' : '✓ Verified On-Site'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {/* 5. CONSOLIDATED STAFF DAILY REPORTS */}
          {payload.kind === 'staff_reports' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <SummaryStat label={isAr ? 'عدد التقارير' : 'Total Reports'} value={String(staffReports.length)} />
                <SummaryStat
                  label={isAr ? 'معتمدة' : 'Approved'}
                  value={String(staffReports.filter((r) => r.status === 'approved').length)}
                  accent="emerald"
                />
                <SummaryStat
                  label={isAr ? 'إجمالي الطلبات المنجزة' : 'Orders Handled'}
                  value={String(staffReports.reduce((s, r) => s + (r.ordersHandled || 0), 0))}
                />
                <SummaryStat
                  label={isAr ? 'قيد المراجعة' : 'Pending Review'}
                  value={String(staffReports.filter((r) => r.status === 'submitted').length)}
                />
              </div>
              {staffReports.map((rpt) => (
                <div key={rpt.id} className="border border-slate-200 rounded-xl p-4 space-y-2 break-inside-avoid">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <span className="font-mono-num text-xs font-extrabold text-[#B68A35] me-2">
                        {rpt.reportCode}
                      </span>
                      <span className="font-extrabold text-sm text-[#0B2D4D]">{rpt.staffName}</span>
                      <span className="text-xs text-slate-500 ms-2">({rpt.branchName})</span>
                    </div>
                    <div className="text-xs font-mono-num text-slate-500">{rpt.date}</div>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{rpt.title}</div>
                  <div className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                    {rpt.completedTasks}
                  </div>
                  {rpt.clientUpdates && (
                    <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-2.5">
                      <span className="font-bold text-[#0B2D4D]">{isAr ? 'تحديثات العملاء: ' : 'Client Updates: '}</span>
                      {rpt.clientUpdates}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                    <span>{isAr ? `حالة الحضور: ${rpt.shiftStatus || '—'}` : `Attendance: ${rpt.shiftStatus || '—'}`}</span>
                    <span>{isAr ? `الطلبات المنجزة: ${rpt.ordersHandled || 0}` : `Orders: ${rpt.ordersHandled || 0}`}</span>
                  </div>
                  {rpt.adminReply && (
                    <div className="text-xs bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 text-emerald-900">
                      <span className="font-bold">{isAr ? 'توجيه واعتماد الإدارة: ' : 'Management Reply: '}</span>
                      {rpt.adminReply}
                    </div>
                  )}
                </div>
              ))}
              {staffReports.length === 0 && (
                <div className="py-10 text-center text-sm text-slate-400">
                  {isAr ? 'لا توجد تقارير موظفين مسجلة بعد.' : 'No staff reports submitted yet.'}
                </div>
              )}
            </div>
          )}

          {/* 6. SINGLE STAFF REPORT OFFICIAL DOSSIER */}
          {payload.kind === 'single_staff_report' && singleReport && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                <div>
                  <div className="text-slate-500">{isAr ? 'اسم الموظف والصفة' : 'Employee & Role'}</div>
                  <div className="text-sm font-extrabold text-[#0B2D4D] mt-0.5">
                    {singleReport.staffName} — {singleReport.staffTitle || (isAr ? 'موظف تشغيل' : 'Staff')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{isAr ? 'رقم التقرير والتاريخ' : 'Report Code & Date'}</div>
                  <div className="text-sm font-mono-num font-extrabold text-[#B68A35] mt-0.5">
                    {singleReport.reportCode} · {singleReport.date}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">{isAr ? 'الفرع' : 'Branch'}</div>
                  <div className="font-bold text-slate-800 mt-0.5">{singleReport.branchName}</div>
                </div>
                <div>
                  <div className="text-slate-500">{isAr ? 'حالة البصمة الجغرافية GPS' : 'GPS Attendance Status'}</div>
                  <div className={`font-bold mt-0.5 flex items-center gap-1 ${singleReport.locationVerified === false ? 'text-red-700' : 'text-emerald-700'}`}>
                    {singleReport.locationVerified === false ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {singleReport.shiftStatus || (isAr ? 'مسجل بالنظام' : 'Logged')}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#B68A35] uppercase">
                  {isAr ? 'عنوان التقرير اليومي' : 'Report Title'}
                </div>
                <div className="text-base font-extrabold text-[#0B2D4D]">{singleReport.title}</div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                <div className="text-xs font-extrabold text-[#0B2D4D]">
                  {isAr ? 'ملخص المهام والأعمال المنجزة' : 'Completed Tasks & Activities'}
                </div>
                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {singleReport.completedTasks}
                </div>
                <div className="pt-2 text-xs font-bold text-[#0B2D4D]">
                  {isAr
                    ? `عدد الطلبات / الملفات التي تم التعامل معها: ${singleReport.ordersHandled || 0}`
                    : `Orders / Files Handled: ${singleReport.ordersHandled || 0}`}
                </div>
              </div>

              {singleReport.clientUpdates && (
                <div className="border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-[#0B2D4D]">
                    {isAr ? 'متابعات العملاء والملاحظات التجارية' : 'Client Follow-Ups & Updates'}
                  </div>
                  <div className="text-sm text-slate-700 whitespace-pre-wrap">{singleReport.clientUpdates}</div>
                </div>
              )}

              {singleReport.issuesOrNotes && (
                <div className="border border-amber-200 bg-amber-50/50 rounded-xl p-4 space-y-1.5">
                  <div className="text-xs font-extrabold text-amber-900">
                    {isAr ? 'تحديات أو ملاحظات للإدارة' : 'Issues / Management Notes'}
                  </div>
                  <div className="text-sm text-slate-700 whitespace-pre-wrap">{singleReport.issuesOrNotes}</div>
                </div>
              )}

              <div className="border-t-2 border-dashed border-slate-200 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div className="bg-slate-50 rounded-xl p-4 border border-slate-200">
                  <div className="text-xs font-extrabold text-[#0B2D4D] mb-1">
                    {isAr ? 'اعتماد وتوجيه المدير العام' : 'Super Admin Review & Approval'}
                  </div>
                  <div className="text-xs text-slate-700">
                    {singleReport.adminReply || (isAr ? 'قيد المراجعة والاعتماد' : 'Pending review')}
                  </div>
                  {singleReport.reviewedBy && (
                    <div className="text-[11px] text-emerald-700 font-bold mt-2">
                      {isAr ? `تمت المراجعة بواسطة: ${singleReport.reviewedBy}` : `Reviewed by: ${singleReport.reviewedBy}`}
                    </div>
                  )}
                </div>
                <div className="flex flex-col justify-between p-4 border border-slate-200 rounded-xl text-center">
                  <div className="text-xs font-bold text-slate-500">
                    {isAr ? 'ختم وتوقيع الإدارة العليا — إيفرست' : 'EVEREST Executive Stamp & Signature'}
                  </div>
                  <div className="mt-8 border-t border-slate-300 pt-2 text-xs font-extrabold text-[#0B2D4D]">
                    {company.nameAr}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 7. AI CHAT TRANSCRIPT & ANALYSIS PDF */}
          {payload.kind === 'ai_chat' && (
            <div className="space-y-4">
              {orders.length > 0 && (
                <div className="grid grid-cols-3 gap-3">
                  <SummaryStat label={isAr ? 'الطلبات الحية' : 'Live Orders'} value={String(orders.length)} />
                  <SummaryStat label={isAr ? 'إجمالي الإيرادات' : 'Income'} value={`${totalIncome.toLocaleString()} EGP`} accent="emerald" />
                  <SummaryStat label={isAr ? 'صافي الخزينة' : 'Net Balance'} value={`${netBalance.toLocaleString()} EGP`} />
                </div>
              )}
              <div className="space-y-3">
                {chatMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`rounded-xl p-4 border break-inside-avoid ${
                      msg.role === 'user'
                        ? 'bg-[#0B2D4D]/5 border-[#0B2D4D]/20'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold uppercase tracking-wide mb-1.5 text-[#B68A35]">
                      {msg.role === 'user'
                        ? isAr ? `استفسار الإدارة (${payload.generatedBy})` : `Management Query (${payload.generatedBy})`
                        : isAr ? 'تحليل وتوصية المساعد الذكي — إيفرست' : 'EVEREST AI Copilot Analysis'}
                    </div>
                    <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {msg.text}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. EXECUTIVE PERFORMANCE CERTIFICATE */}
          {payload.kind === 'executive_cert' && (
            <div className="border-4 border-double border-[#B68A35] rounded-2xl p-8 text-center space-y-6 bg-[#FFFDF8]">
              <Award className="w-12 h-12 text-[#B68A35] mx-auto" />
              <div className="space-y-1">
                <div className="text-xs font-extrabold uppercase tracking-widest text-[#B68A35]">
                  {isAr ? 'شهادة أداء وتشغيل معتمدة' : 'OFFICIAL EXECUTIVE PERFORMANCE CERTIFICATE'}
                </div>
                <h3 className="text-2xl font-extrabold text-[#0B2D4D]">
                  {isAr ? company.nameAr : company.nameEn}
                </h3>
                <p className="text-xs text-slate-600">{company.isoCert}</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <SummaryStat label={isAr ? 'الطلبات المسجلة' : 'Orders'} value={String(orders.length)} />
                <SummaryStat label={isAr ? 'العملاء المسجلون' : 'Clients'} value={String(clients.length)} />
                <SummaryStat label={isAr ? 'الإيرادات' : 'Income'} value={`${totalIncome.toLocaleString()} EGP`} accent="emerald" />
                <SummaryStat label={isAr ? 'تقارير الفريق' : 'Staff Reports'} value={String(staffReports.length)} />
              </div>
              <p className="text-xs text-slate-600 max-w-lg mx-auto leading-relaxed">
                {isAr
                  ? 'تُصدر هذه الشهادة من نظام التشغيل المؤسسي لشركة إيفرست للترجمة المعتمدة تأكيداً لمؤشرات الأداء والانضباط التشغيلي وجودة خدمة العملاء.'
                  : 'Issued by EVEREST Certified Translation Enterprise OS verifying operational KPIs, governance discipline, and certified quality standards.'}
              </p>
              <div className="pt-6 flex items-center justify-around text-xs font-bold text-[#0B2D4D]">
                <div>
                  <div className="border-t border-slate-400 pt-2 px-6">{isAr ? 'المدير العام' : 'General Manager'}</div>
                </div>
                <div>
                  <div className="border-t border-slate-400 pt-2 px-6">{isAr ? 'ختم الاعتماد الرسمي' : 'Official Seal'}</div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Official Document Footer */}
        <div className="px-6 sm:px-8 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div>{isAr ? company.addressAr : company.addressEn}</div>
          <div className="font-mono-num">
            {company.phone} · {company.email}
          </div>
        </div>
      </div>
    </div>
  );
};

const SummaryStat: React.FC<{ label: string; value: string; accent?: 'emerald' | 'red' }> = ({
  label,
  value,
  accent,
}) => (
  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
    <div className="text-[11px] text-slate-500 font-semibold">{label}</div>
    <div
      className={`text-base font-extrabold font-mono-num mt-1 ${
        accent === 'emerald'
          ? 'text-emerald-700'
          : accent === 'red'
          ? 'text-red-700'
          : 'text-[#0B2D4D]'
      }`}
    >
      {value}
    </div>
  </div>
);
