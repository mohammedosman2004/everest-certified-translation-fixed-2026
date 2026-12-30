import type { Currency, Lang, OrderStage, PricingConfig, PromoCodeItem } from '../types';

export interface QuoteCalcInput {
  serviceKey: string;
  targetLang: string;
  mode: 'pages' | 'words';
  count: number;
  urgency: 'standard' | 'express' | 'urgent';
  requiresStamp: boolean;
  requiresNotary: boolean;
  currency: Currency;
  promoCode?: string;
}

export interface QuoteCalcResult {
  pages: number;
  words: number;
  subtotalEgp: number;
  volumeDiscountEgp: number;
  volumeDiscountPercent: number;
  promoDiscountEgp: number;
  appliedPromo?: PromoCodeItem;
  addonsEgp: number;
  totalEgp: number;
  convertedTotal: number;
  currency: Currency;
  estimatedHours: number;
}

export function calculateQuote(
  input: QuoteCalcInput,
  pricing: PricingConfig,
  promos: PromoCodeItem[]
): QuoteCalcResult {
  const wordsPerPage = Math.max(100, pricing.wordsPerPage || 250);
  const safeCount = Math.max(1, Number.isFinite(input.count) ? input.count : 1);
  const pages = input.mode === 'pages' ? safeCount : Math.max(1, Math.ceil(safeCount / wordsPerPage));
  const words = input.mode === 'words' ? safeCount : pages * wordsPerPage;

  const baseRate = pricing.baseRates[input.serviceKey] ?? 220;
  const langMult = pricing.langMultipliers[input.targetLang] ?? 1.0;
  const urgMult = pricing.urgencyMultipliers[input.urgency] ?? 1.0;

  const subtotalEgp = Math.round(pages * baseRate * langMult * urgMult);

  // Automatic volume tier discount
  const matchingTier = [...pricing.volumeTiers]
    .sort((a, b) => b.minPages - a.minPages)
    .find((t) => pages >= t.minPages);
  const volumeDiscountPercent = matchingTier ? matchingTier.discountPercent : 0;
  const volumeDiscountEgp = Math.round((subtotalEgp * volumeDiscountPercent) / 100);

  const addonsEgp =
    (input.requiresStamp ? pricing.stampFee : 0) +
    (input.requiresNotary ? pricing.notaryFee : 0);

  const prePromoEgp = Math.max(0, subtotalEgp - volumeDiscountEgp + addonsEgp);

  let promoDiscountEgp = 0;
  let appliedPromo: PromoCodeItem | undefined;
  const cleanCode = (input.promoCode || '').trim().toUpperCase();
  if (cleanCode) {
    const found = promos.find((p) => p.active && p.code.toUpperCase() === cleanCode);
    if (found && prePromoEgp >= (found.minAmount || 0)) {
      appliedPromo = found;
      promoDiscountEgp =
        found.type === 'percent'
          ? Math.round((prePromoEgp * found.value) / 100)
          : Math.min(prePromoEgp, found.value);
    }
  }

  const totalEgp = Math.max(0, prePromoEgp - promoDiscountEgp);
  const rate = pricing.currencyRates[input.currency] || 1;
  const convertedTotal = input.currency === 'EGP' ? totalEgp : Number((totalEgp / rate).toFixed(2));

  const baseHours = Math.max(4, Math.ceil(pages * 2.5));
  const estimatedHours =
    input.urgency === 'urgent'
      ? Math.max(3, Math.ceil(baseHours * 0.4))
      : input.urgency === 'express'
      ? Math.max(6, Math.ceil(baseHours * 0.65))
      : Math.max(12, baseHours);

  return {
    pages,
    words,
    subtotalEgp,
    volumeDiscountEgp,
    volumeDiscountPercent,
    promoDiscountEgp,
    appliedPromo,
    addonsEgp,
    totalEgp,
    convertedTotal,
    currency: input.currency,
    estimatedHours,
  };
}

export function formatMoney(amount: number, currency: Currency = 'EGP', lang: Lang = 'ar'): string {
  const num = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(lang === 'ar' ? 'en-US' : 'en-US', {
    maximumFractionDigits: currency === 'EGP' ? 0 : 2,
  }).format(num);
  const symbols: Record<Currency, { ar: string; en: string }> = {
    EGP: { ar: 'ج.م', en: 'EGP' },
    USD: { ar: '$', en: 'USD' },
    SAR: { ar: 'ر.س', en: 'SAR' },
    EUR: { ar: '€', en: 'EUR' },
  };
  return lang === 'ar' ? `${formatted} ${symbols[currency].ar}` : `${symbols[currency].en} ${formatted}`;
}

export const ORDER_STAGES: Array<{
  key: OrderStage;
  progress: number;
  labelAr: string;
  labelEn: string;
}> = [
  { key: 'new', progress: 15, labelAr: 'استلام ومراجعة', labelEn: 'Intake & Review' },
  { key: 'translating', progress: 40, labelAr: 'قيد الترجمة', labelEn: 'In Translation' },
  { key: 'review', progress: 65, labelAr: 'التدقيق اللغوي', labelEn: 'Linguistic QA' },
  { key: 'stamping', progress: 82, labelAr: 'الختم والاعتماد', labelEn: 'Sealing & Stamp' },
  { key: 'ready', progress: 95, labelAr: 'جاهز للاستلام', labelEn: 'Ready for Pickup' },
  { key: 'delivered', progress: 100, labelAr: 'تم التسليم', labelEn: 'Delivered' },
];

export function stageLabel(stage: OrderStage, lang: Lang): string {
  const found = ORDER_STAGES.find((s) => s.key === stage);
  return found ? (lang === 'ar' ? found.labelAr : found.labelEn) : stage;
}

export function stageProgress(stage: OrderStage): number {
  return ORDER_STAGES.find((s) => s.key === stage)?.progress ?? 15;
}

export const LANGUAGE_OPTIONS = [
  { code: 'ar', ar: 'العربية', en: 'Arabic' },
  { code: 'en', ar: 'الإنجليزية', en: 'English' },
  { code: 'fr', ar: 'الفرنسية', en: 'French' },
  { code: 'de', ar: 'الألمانية', en: 'German' },
  { code: 'es', ar: 'الإسبانية', en: 'Spanish' },
  { code: 'it', ar: 'الإيطالية', en: 'Italian' },
  { code: 'tr', ar: 'التركية', en: 'Turkish' },
  { code: 'ru', ar: 'الروسية', en: 'Russian' },
  { code: 'zh', ar: 'الصينية', en: 'Chinese' },
];

export function langName(code: string, lang: Lang): string {
  const item = LANGUAGE_OPTIONS.find((l) => l.code === code);
  return item ? (lang === 'ar' ? item.ar : item.en) : code.toUpperCase();
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | undefined>>) {
  const escape = (val: string | number | boolean | undefined) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvBody = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
