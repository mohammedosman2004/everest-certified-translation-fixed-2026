import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  FileText,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { ClientItem, Lang, OrderItem, QuoteItem, TransactionItem } from '../../types';
import { formatMoney, stageLabel } from '../../utils/pricing';

export interface CommandNavTarget {
  id: string;
  ar: string;
  en: string;
  icon: React.ReactNode;
}

interface AdminCommandPaletteProps {
  lang: Lang;
  authToken: string | null;
  canUseAi: boolean;
  navItems: CommandNavTarget[];
  orders: OrderItem[];
  clients: ClientItem[];
  quotes: QuoteItem[];
  transactions: TransactionItem[];
  onNavigateSection: (sectionId: string) => void;
  onJumpOrder: (order: OrderItem) => void;
  onJumpClient: (client: ClientItem) => void;
  onClose: () => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminCommandPalette: React.FC<AdminCommandPaletteProps> = ({
  lang,
  authToken,
  canUseAi,
  navItems,
  orders,
  clients,
  quotes,
  transactions,
  onNavigateSection,
  onJumpOrder,
  onJumpClient,
  onClose,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiReply, setAiReply] = useState('');
  const [aiError, setAiError] = useState('');

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();

  const matchedNav = useMemo(() => {
    if (!q) return navItems.slice(0, 8);
    return navItems.filter(
      (n) => n.ar.toLowerCase().includes(q) || n.en.toLowerCase().includes(q) || n.id.toLowerCase().includes(q)
    );
  }, [navItems, q]);

  const matchedOrders = useMemo(() => {
    if (!q) return orders.slice(0, 4);
    return orders
      .filter(
        (o) =>
          o.trackingCode.toLowerCase().includes(q) ||
          (o.clientCode || '').toLowerCase().includes(q) ||
          o.clientName.toLowerCase().includes(q) ||
          o.title.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [orders, q]);

  const matchedClients = useMemo(() => {
    if (!q) return clients.slice(0, 4);
    return clients
      .filter(
        (c) =>
          c.clientCode.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [clients, q]);

  const runAiCommand = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || aiBusy || !canUseAi) return;
    setAiBusy(true);
    setAiError('');
    setAiReply('');
    try {
      const income = transactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
      const expense = transactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
      const activeOrders = orders.filter((o) => o.stage !== 'delivered');
      const unpaid = orders
        .map((o) => ({ code: o.trackingCode, client: o.clientName, due: Math.max(0, o.totalAmount - o.paidAmount) }))
        .filter((x) => x.due > 0)
        .slice(0, 10);

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: trimmed,
          lang,
          contextSummary: JSON.stringify({
            totalOrders: orders.length,
            activeOrdersCount: activeOrders.length,
            totalClients: clients.length,
            pendingQuotes: quotes.filter((x) => x.status === 'pending').length,
            totalIncomeEgp: income,
            totalExpenseEgp: expense,
            netEgp: income - expense,
            unpaid,
          }),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'AI service unavailable');
      }
      setAiReply(json.reply || '');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : isAr ? 'تعذر الاتصال بالمساعد الذكي' : 'AI request failed');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q) return;
    if (matchedOrders.length === 1 && matchedOrders[0].trackingCode.toLowerCase() === q) {
      onJumpOrder(matchedOrders[0]);
      onClose();
      return;
    }
    if (matchedClients.length === 1 && matchedClients[0].clientCode.toLowerCase() === q) {
      onJumpClient(matchedClients[0]);
      onClose();
      return;
    }
    if (matchedNav.length === 0 && matchedOrders.length === 0 && matchedClients.length === 0 && canUseAi) {
      runAiCommand(query);
      return;
    }
    if (matchedNav.length > 0) {
      onNavigateSection(matchedNav[0].id);
      onClose();
    } else if (matchedOrders.length > 0) {
      onJumpOrder(matchedOrders[0]);
      onClose();
    } else if (matchedClients.length > 0) {
      onJumpClient(matchedClients[0]);
      onClose();
    }
  };

  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-start justify-center pt-[10vh] px-4 pb-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-dropdown-pop bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
      >
        {/* Top Search & AI Command Input */}
        <form onSubmit={handleSubmit} className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-5 h-5 text-[#B68A35] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isAr
                ? 'ابحث عن قسم، كود طلب (EV-...)، عميل (CLI-...)، أو اكتب أمراً للمساعد الذكي...'
                : 'Search modules, order code (EV-...), client (CLI-...), or ask AI Copilot...'
            }
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {canUseAi && query.trim().length > 2 && (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => runAiCommand(query)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] disabled:opacity-50 shrink-0 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E8C983]" />
              {aiBusy ? (isAr ? 'تحليل...' : 'Asking...') : isAr ? 'اسأل AI' : 'Ask AI'}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </form>

        {/* Scrollable Results & Inline AI Response */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Inline AI Response Card */}
          {(aiBusy || aiReply || aiError) && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B2D4D]">
                  <Sparkles className="w-4 h-4 text-[#B68A35]" />
                  {isAr ? 'إجابة المساعد التشغيلي الذكي' : 'EVEREST AI Copilot Response'}
                </div>
                {aiReply && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(aiReply).catch(() => {});
                        onToast(isAr ? 'تم نسخ رد المساعد الذكي' : 'AI reply copied', 'success');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-[#0B2D4D]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {isAr ? 'نسخ' : 'Copy'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateSection('ai');
                        onClose();
                      }}
                      className="text-xs font-bold text-[#B68A35] hover:underline"
                    >
                      {isAr ? 'فتح المحادثة الكاملة' : 'Open Full Chat'}
                    </button>
                  </div>
                )}
              </div>
              {aiBusy && (
                <div className="text-xs text-slate-500 font-semibold">
                  {isAr ? 'جاري تحليل بيانات المكتب الحية...' : 'Analyzing live office data...'}
                </div>
              )}
              {aiError && <div className="text-xs font-bold text-red-700">{aiError}</div>}
              {aiReply && (
                <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">{aiReply}</div>
              )}
            </div>
          )}

          {/* Matched Sections */}
          {matchedNav.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 px-2">
                {isAr ? 'الأقسام والوحدات' : 'Admin Sections'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {matchedNav.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigateSection(item.id);
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 hover:border-[#0B2D4D] hover:bg-slate-50 text-xs font-bold text-slate-800 transition text-start"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <span className="text-[#B68A35] shrink-0">{item.icon}</span>
                      <span className="truncate">{isAr ? item.ar : item.en}</span>
                    </span>
                    <ArrowIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Orders */}
          {matchedOrders.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 px-2">
                {isAr ? 'الطلبات والملفات' : 'Orders & Dossiers'}
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {matchedOrders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      onJumpOrder(o);
                      onClose();
                    }}
                    className="w-full px-3.5 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 text-start transition"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <FileText className="w-4 h-4 text-[#0B2D4D] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#0B2D4D] truncate">{o.title}</div>
                        <div className="text-[11px] text-slate-500 font-mono-num truncate">
                          {o.trackingCode} · {o.clientName} · {stageLabel(o.stage, lang)}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono-num font-bold text-slate-700 shrink-0">
                      {formatMoney(o.totalAmount, o.currency, lang)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Matched Clients */}
          {matchedClients.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 px-2">
                {isAr ? 'العملاء المسجلون' : 'Coded Clients'}
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {matchedClients.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onJumpClient(c);
                      onClose();
                    }}
                    className="w-full px-3.5 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between gap-3 text-start transition"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <Users className="w-4 h-4 text-[#B68A35] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{c.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono-num truncate">
                          {c.clientCode} · {c.phone || '—'}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono-num text-slate-500 shrink-0">
                      {c.totalOrders} {isAr ? 'طلبات' : 'orders'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {q && matchedNav.length === 0 && matchedOrders.length === 0 && matchedClients.length === 0 && !aiReply && !aiBusy && (
            <div className="py-8 text-center space-y-3">
              <div className="text-xs text-slate-500">
                {isAr ? `لا توجد نتائج مباشرة لـ "${query}"` : `No direct match for "${query}"`}
              </div>
              {canUseAi && (
                <button
                  type="button"
                  onClick={() => runAiCommand(query)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#E8C983]" />
                  {isAr ? 'إرسال السؤال للمساعد الذكي AI' : 'Ask EVEREST AI Copilot'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Footer Shortcut Hint */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>{isAr ? 'اضغط Enter للفتح المباشر أو استدعاء المساعد الذكي' : 'Press Enter to open top result or query AI'}</span>
          <span className="font-mono-num">ESC {isAr ? 'للإغلاق' : 'to close'}</span>
        </div>
      </div>
    </div>
  );
};
