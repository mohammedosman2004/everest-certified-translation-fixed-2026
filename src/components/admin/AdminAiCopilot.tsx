import React, { useState } from 'react';
import { ClipboardCheck, Printer, Send, Sparkles } from 'lucide-react';
import type { CompanyInfo, Lang, OrderItem, QuoteItem, TransactionItem } from '../../types';
import { AdminPdfReportModal } from './AdminPdfReportModal';

interface AdminAiCopilotProps {
  lang: Lang;
  authToken?: string | null;
  company: CompanyInfo;
  actorName: string;
  orders: OrderItem[];
  quotes: QuoteItem[];
  transactions: TransactionItem[];
  onSubmitAsReport?: (title: string, summary: string) => Promise<void>;
}

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

export const AdminAiCopilot: React.FC<AdminAiCopilotProps> = ({
  lang,
  authToken,
  company,
  actorName,
  orders,
  quotes,
  transactions,
  onSubmitAsReport,
}) => {
  const isAr = lang === 'ar';
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text: isAr
        ? 'مرحباً بك في المساعد التشغيلي الذكي لإيفرست. أستطيع تحليل الطلبات الجارية، تلخيص المستحقات المتأخرة، وصياغة ردود احترافية للعملاء استناداً إلى بيانات المكتب الحية. يمكنك أيضاً تصدير المحادثة بالكامل كـ PDF رسمي أو إرسالها كتقرير يومي للإدارة.'
        : 'Welcome to EVEREST Operations Copilot. I can analyze active dossiers, summarize pending receivables, and draft client responses grounded in your live office data. You can also export this entire chat as an official PDF report or submit it as a daily report.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPdf, setShowPdf] = useState(false);
  const [submittingReport, setSubmittingReport] = useState(false);

  const buildSnapshot = () => {
    const activeOrders = orders.filter((o) => o.stage !== 'delivered');
    const unpaid = orders
      .map((o) => ({ code: o.trackingCode, client: o.clientName, due: Math.max(0, o.totalAmount - o.paidAmount), stage: o.stage }))
      .filter((x) => x.due > 0)
      .slice(0, 12);
    const totalIncome = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const totalExpense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    const pendingQuotes = quotes.filter((q) => q.status === 'pending').length;

    return JSON.stringify({
      totalOrders: orders.length,
      activeOrdersCount: activeOrders.length,
      pendingQuotesCount: pendingQuotes,
      totalIncomeEgp: totalIncome,
      totalExpenseEgp: totalExpense,
      netProfitEgp: totalIncome - totalExpense,
      unpaidSamples: unpaid,
    });
  };

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;
    setMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    setLoading(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: trimmed,
          lang,
          contextSummary: buildSnapshot(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'AI service unavailable');
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: isAr
            ? `تعذر الاتصال بمحرك الذكاء الاصطناعي حالياً: ${err instanceof Error ? err.message : ''}`
            : `AI service error: ${err instanceof Error ? err.message : 'Unavailable'}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendChatAsReport = async () => {
    if (!onSubmitAsReport || submittingReport) return;
    setSubmittingReport(true);
    try {
      const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant')?.text || '';
      const compiledSummary = messages
        .slice(-6)
        .map((m) => `${m.role === 'user' ? (isAr ? 'سؤال: ' : 'Q: ') : (isAr ? 'تحليل AI: ' : 'AI: ')}${m.text}`)
        .join('\n\n')
        .slice(0, 2900);
      await onSubmitAsReport(
        isAr
          ? `تقرير تحليلي من المساعد الذكي — ${new Date().toISOString().slice(0, 10)}`
          : `AI Copilot Executive Summary — ${new Date().toISOString().slice(0, 10)}`,
        compiledSummary || latestAssistant
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  const quickPrompts = isAr
    ? [
        'لخّص الوضع المالي الحالي والمستحقات غير المحصلة في نقاط عملية.',
        'اكتب رسالة واتساب راقية لتذكير عميل بسداد المتبقي واستلام وثيقته المختومة.',
        'ما أبرز أولويات التشغيل اليوم بناءً على الطلبات النشطة وعروض الأسعار المعلقة؟',
        'جهّز لي مسودة تقرير عمل يومي مختصر لرفعه إلى المدير العام.',
      ]
    : [
        'Summarize current financial performance and outstanding receivables in bullet points.',
        'Draft a polite bilingual WhatsApp follow-up reminding a client to settle the remaining balance.',
        'What are today’s top operational priorities based on active orders and pending quotes?',
        'Draft a concise daily activity report to submit to the General Manager.',
      ];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col h-[calc(100vh-14.5rem)] min-h-[560px] shadow-xs">
      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-[#B68A35]" />
          <div>
            <h2 className="text-base font-extrabold text-[#0B2D4D]">
              {isAr ? 'المساعد التشغيلي الذكي للفريق — إيفرست' : 'EVEREST Staff AI Copilot'}
            </h2>
            <p className="text-xs text-slate-500">
              {isAr ? 'متصل ببيانات الطلبات والخزينة وعروض الأسعار الحية مع تصدير PDF فوري' : 'Grounded in live orders, treasury & quotes with 1-click PDF export'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSubmitAsReport && (
            <button
              type="button"
              disabled={submittingReport || messages.length < 2}
              onClick={handleSendChatAsReport}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50 disabled:opacity-50 transition"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-[#B68A35]" />
              {submittingReport
                ? isAr ? 'جاري الإرسال...' : 'Sending...'
                : isAr ? 'إرسال كتقرير يومي' : 'Submit as Report'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPdf(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-extrabold transition"
          >
            <Printer className="w-3.5 h-3.5 text-[#E8C983]" />
            {isAr ? 'تصدير المحادثة PDF' : 'Export Chat PDF'}
          </button>
        </div>
      </div>

      <div className="px-5 sm:px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2">
        {quickPrompts.map((qp, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => sendPrompt(qp)}
            disabled={loading}
            className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-[#0B2D4D] hover:border-[#0B2D4D] transition text-start"
          >
            {qp}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'bg-[#0B2D4D] text-white'
                  : 'bg-slate-100 text-slate-800 border border-slate-200'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 font-semibold">
            {isAr ? 'جاري تحليل البيانات وصياغة الإجابة...' : 'Analyzing live office data...'}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt(input);
        }}
        className="p-4 border-t border-slate-200 bg-white flex items-center gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isAr ? 'اطرح سؤالاً عن الطلبات أو صياغة رد للعميل أو تقرير يومي...' : 'Ask about orders, finances, or client messaging...'}
          className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#0B2D4D] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-sm font-bold hover:bg-[#071E35] disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
          {isAr ? 'إرسال' : 'Send'}
        </button>
      </form>

      {showPdf && (
        <AdminPdfReportModal
          lang={lang}
          company={company}
          payload={{
            kind: 'ai_chat',
            titleAr: 'تقرير محادثة وتحليل المساعد الذكي — إيفرست',
            titleEn: 'EVEREST AI Copilot Analysis & Transcript Report',
            subtitleAr: `أعدّه: ${actorName} · عدد الرسائل: ${messages.length}`,
            subtitleEn: `Prepared by: ${actorName} · Messages: ${messages.length}`,
            generatedBy: actorName,
            orders,
            transactions,
            chatMessages: messages,
          }}
          onClose={() => setShowPdf(false)}
        />
      )}
    </div>
  );
};
