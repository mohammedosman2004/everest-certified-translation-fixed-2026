import type {
  BranchItem,
  ClientItem,
  CompanyInfo,
  FaqItem,
  InventoryItem,
  OrderItem,
  OrderTrackingItem,
  PaymentLinkItem,
  PricingConfig,
  ProjectItem,
  PromoCodeItem,
  QuoteItem,
  ServiceItem,
  StatItem,
  TestimonialItem,
  TransactionItem,
  TranslatorItem,
} from '../types';

export const ASSETS = {
  crest: '/src/assets/images/everest_luxury_crest_1798202274429.jpg',
  hero: '/src/assets/images/hero_everest_embassy_1798191079876.jpg',
  legal: '/src/assets/images/service_legal_contracts_1798191080446.jpg',
  medical: '/src/assets/images/service_medical_clinical_1798191083335.jpg',
  technical: '/src/assets/images/service_tech_localization_1798191083860.jpg',
};

export const DEFAULT_COMPANY: CompanyInfo = {
  nameAr: 'إيفرست للترجمة المعتمدة',
  nameEn: 'EVEREST Certified Translation',
  taglineAr: 'معتمد لدى السفارات والقنصليات والهيئات القضائية الدولية',
  taglineEn: 'Accredited by Embassies, Consulates & International Judicial Authorities',
  phone: '+20 100 842 9100',
  whatsapp: '201008429100',
  email: 'desk@everest-translation.com',
  addressAr: '14 شارع جامعة الدول العربية، المهندسين، الجيزة — القاهرة',
  addressEn: '14 Gameat Al Dewal Al Arabeya St., Mohandessin, Giza, Cairo',
  instapayHandle: 'everest.translation@instapay',
  vodafoneCashNumber: '01008429100',
  bankAccountInfo: 'CIB Egypt — EVEREST Language Services — IBAN EG820010012900000100049182734',
  isoCert: 'ISO 17100:2015',
};

export const DEFAULT_PRICING: PricingConfig = {
  baseRates: {
    certified: 220,
    legal: 280,
    medical: 310,
    technical: 260,
    financial: 290,
    interpreting: 1800,
  },
  urgencyMultipliers: {
    standard: 1.0,
    express: 1.35,
    urgent: 1.75,
  },
  langMultipliers: {
    en: 1.0,
    fr: 1.15,
    de: 1.25,
    es: 1.2,
    it: 1.2,
    tr: 1.25,
    ru: 1.35,
    zh: 1.45,
  },
  stampFee: 150,
  notaryFee: 450,
  wordsPerPage: 250,
  currencyRates: {
    EGP: 1,
    USD: 50,
    SAR: 13.3,
    EUR: 54,
  },
  volumeTiers: [
    { minPages: 10, discountPercent: 5, labelAr: 'خصم كمية 10+ صفحات (5%)', labelEn: '10+ pages volume tier (5%)' },
    { minPages: 25, discountPercent: 10, labelAr: 'خصم شركات 25+ صفحة (10%)', labelEn: '25+ pages corporate tier (10%)' },
    { minPages: 50, discountPercent: 15, labelAr: 'خصم مؤسسي 50+ صفحة (15%)', labelEn: '50+ pages enterprise tier (15%)' },
  ],
};

export const DEFAULT_STATS: StatItem[] = [
  { value: '48,500+', labelAr: 'وثيقة معتمدة للسفارات', labelEn: 'Embassy-Certified Documents' },
  { value: '42', labelAr: 'سفارة وقنصلية معتمدة', labelEn: 'Accredited Embassies' },
  { value: '18', labelAr: 'لغة عالمية متخصصة', labelEn: 'Global Language Pairs' },
  { value: '99.4%', labelAr: 'التزام بمواعيد التسليم', labelEn: 'On-Time Delivery Rate' },
];

export const DEFAULT_SERVICES: ServiceItem[] = [
  {
    id: 'srv-certified',
    serviceCode: 'SRV-001',
    key: 'certified',
    category: 'certified',
    titleAr: 'الترجمة المعتمدة للسفارات والهجرة',
    titleEn: 'Embassy & Immigration Certified Translation',
    descAr: 'ترجمة شهادات الميلاد، الزواج، المؤهلات، كشوف الحسابات، وملفات الشنغن والهجرة بختم إيفرست المعتمد وتوثيق خارجي جاهز.',
    descEn: 'Official certified translation for birth, marriage, academic transcripts, bank statements, and Schengen/immigration dossiers bearing the EVEREST accredited seal.',
    price: 220,
    unitAr: 'للصفحة المعتمدة',
    unitEn: 'per certified page',
    deliveryAr: 'خلال 4 - 24 ساعة',
    deliveryEn: '4 - 24 hours',
    image: ASSETS.hero,
    featuresAr: ['مقبولة لدى سفارات الاتحاد الأوروبي وأمريكا وكندا', 'ختم وتوقيع معتمد مع كود تحقق رقمي', 'مراجعة مزدوجة للأسماء والتواريخ'],
    featuresEn: ['Accepted by EU, US, UK & Canadian embassies', 'Accredited brass seal & digital verification code', 'Dual-linguist audit for names and dates'],
    featured: true,
    active: true,
  },
  {
    id: 'srv-legal',
    serviceCode: 'SRV-002',
    key: 'legal',
    category: 'legal',
    titleAr: 'الترجمة القانونية والعقود التجارية',
    titleEn: 'Legal & Corporate Contract Translation',
    descAr: 'صياغة وترجمة عقود تأسيس الشركات، الأحكام القضائية، التوكيلات، اتفاقيات التحكيم الدولي، ومذكرات التفاهم بدقة تشريعية كاملة.',
    descEn: 'Precision legal translation of articles of incorporation, court verdicts, powers of attorney, arbitration filings, and cross-border commercial agreements.',
    price: 280,
    unitAr: 'للصفحة القانونية',
    unitEn: 'per legal page',
    deliveryAr: '24 - 48 ساعة',
    deliveryEn: '24 - 48 hours',
    image: ASSETS.legal,
    featuresAr: ['إشراف مستشارين لغويين قانونيين', 'اتفاقية سرية كاملة NDA للملفات الحساسة', 'تنسيق مطابق للأصل القضائي'],
    featuresEn: ['Reviewed by senior legal linguists', 'Strict NDA confidentiality protocol', 'Mirror formatting for court submission'],
    featured: true,
    active: true,
  },
  {
    id: 'srv-medical',
    serviceCode: 'SRV-003',
    key: 'medical',
    category: 'medical',
    titleAr: 'الترجمة الطبية والتقارير الإكلينيكية',
    titleEn: 'Medical & Clinical Dossier Translation',
    descAr: 'ترجمة التقارير الطبية، نتائج التحاليل والأشعة، ملفات العلاج بالخارج، وبروتوكولات التجارب السريرية والنشرات الدوائية.',
    descEn: 'Specialized translation of hospital discharge summaries, diagnostic reports, overseas treatment dossiers, clinical protocols, and pharmaceutical leaflets.',
    price: 310,
    unitAr: 'للصفحة الطبية',
    unitEn: 'per medical page',
    deliveryAr: '24 ساعة',
    deliveryEn: '24 hours',
    image: ASSETS.medical,
    featuresAr: ['مترجمون من خلفيات طبية وصيدلانية', 'دقة تامة في المصطلحات الإكلينيكية والجرعات', 'مقبولة لدى المستشفيات الأوروبية والأمريكية'],
    featuresEn: ['Executed by physicians & pharmacists', 'Exact clinical terminology & dosage fidelity', 'Accepted by international medical boards'],
    featured: true,
    active: true,
  },
  {
    id: 'srv-technical',
    serviceCode: 'SRV-004',
    key: 'technical',
    category: 'technical',
    titleAr: 'الترجمة التقنية وتوطين البرمجيات',
    titleEn: 'Technical Manuals & Software Localization',
    descAr: 'ترجمة أدلة التشغيل الهندسية، مواصفات المشاريع الصناعية، توطين تطبيقات الويب والجوال، ومحتوى واجهات المستخدم.',
    descEn: 'Engineering manuals, industrial RFPs, web & mobile UI/UX localization, and technical documentation with unified terminology glossaries.',
    price: 260,
    unitAr: 'للصفحة / 250 كلمة',
    unitEn: 'per page / 250 words',
    deliveryAr: '24 - 72 ساعة',
    deliveryEn: '24 - 72 hours',
    image: ASSETS.technical,
    featuresAr: ['قواميس مصطلحات موحدة للمؤسسات', 'دعم ملفات JSON / XLIFF / CAD', 'اختبار لغوي لملفات الواجهات'],
    featuresEn: ['Enterprise terminology glossaries', 'Native support for JSON, XLIFF & CAD', 'Linguistic QA for live interfaces'],
    featured: false,
    active: true,
  },
  {
    id: 'srv-financial',
    serviceCode: 'SRV-005',
    key: 'financial',
    category: 'financial',
    titleAr: 'الترجمة المالية والميزانيات والتدقيق',
    titleEn: 'Financial Statements & Audit Translation',
    descAr: 'ترجمة القوائم المالية، تقارير المراجعة وفق معايير IFRS، دراسات الجدوى، وتقارير البنوك والضرائب بدقة رقمية مضمونة.',
    descEn: 'IFRS-compliant financial statements, external audit reports, feasibility studies, tax filings, and institutional banking dossiers.',
    price: 290,
    unitAr: 'للصفحة المالية',
    unitEn: 'per financial page',
    deliveryAr: '24 - 48 ساعة',
    deliveryEn: '24 - 48 hours',
    featuresAr: ['التزام بمعايير التقارير المالية الدولية IFRS', 'مطابقة تامة للجداول والأرقام الحسابية', 'تجهيز فوري لاجتماعات الجمعيات العمومية'],
    featuresEn: ['Aligned with IFRS accounting standards', '100% numeric & ledger reconciliation', 'Board-ready spreadsheet & PDF formatting'],
    featured: false,
    active: true,
  },
  {
    id: 'srv-interpreting',
    serviceCode: 'SRV-006',
    key: 'interpreting',
    category: 'interpreting',
    titleAr: 'الترجمة الفورية للمؤتمرات والاجتماعات',
    titleEn: 'Simultaneous & Consecutive Interpreting',
    descAr: 'توفير مترجمين فوريين معتمدين للمؤتمرات الدولية، جلسات التحكيم، واجتماعات مجالس الإدارة حضورياً وعن بُعد.',
    descEn: 'Accredited conference interpreters for international summits, arbitration hearings, diplomatic briefings, and hybrid board meetings.',
    price: 1800,
    unitAr: 'للساعة المعتمدة',
    unitEn: 'per session hour',
    deliveryAr: 'حجز مسبق',
    deliveryEn: 'Scheduled booking',
    featuresAr: ['خبرة في المؤتمرات الدبلوماسية والقانونية', 'دعم الترجمة عن بُعد عبر Zoom وTeams', 'تجهيز المصطلحات المسبق قبل الفعالية'],
    featuresEn: ['Diplomatic & legal conference veterans', 'Remote RSI support for Zoom & Teams', 'Pre-event briefing & glossary preparation'],
    featured: false,
    active: true,
  },
];

export const DEFAULT_TRANSLATORS: TranslatorItem[] = [];

export const DEFAULT_PROJECTS: ProjectItem[] = [];

export const DEFAULT_BRANCHES: BranchItem[] = [
  {
    id: 'br-mohandessin',
    nameAr: 'الفرع الرئيسي — المهندسين',
    nameEn: 'Headquarters — Mohandessin',
    addressAr: '14 شارع جامعة الدول العربية، الدور الرابع، المهندسين، الجيزة',
    addressEn: '14 Gameat Al Dewal St., 4th Floor, Mohandessin, Giza',
    phone: '+20 100 842 9100',
    hoursAr: 'السبت - الخميس: 9:00 ص – 9:00 م',
    hoursEn: 'Sat - Thu: 9:00 AM – 9:00 PM',
    manager: 'الإدارة العامة',
    active: true,
    lat: 30.0561,
    lng: 31.2001,
    radiusMeters: 200,
  },
];

export const DEFAULT_TESTIMONIALS: TestimonialItem[] = [];

export const DEFAULT_PROMOS: PromoCodeItem[] = [];

export const DEFAULT_FAQS: FaqItem[] = [
  {
    qAr: 'هل ترجمة إيفرست معتمدة لدى السفارات والقنصليات في مصر والخارج؟',
    qEn: 'Are EVEREST translations accepted by embassies and consulates?',
    aAr: 'نعم، تصدر جميع وثائقنا بختم إيفرست المعتمد وتوقيع المترجم المسؤول مع رقم تحقق فريد، ومقبولة لدى السفارات والقنصليات والهيئات الرسمية.',
    aEn: 'Yes. Every certified document carries our official EVEREST seal, accredited translator signature, and verification code accepted by embassies and authorities.',
  },
  {
    qAr: 'كيف أتابع حالة طلبي لحظياً دون الحاجة للاتصال؟',
    qEn: 'How can I track my translation order in real time?',
    aAr: 'بمجرد تأكيد الطلب تحصل على كود تتبع فريد. أدخله في شريط التتبع بالصفحة الرئيسية أو سجل الدخول في بوابة العملاء لمتابعة كل مرحلة وتنزيل النسخة النهائية.',
    aEn: 'Upon confirmation, you receive a unique tracking code. Enter it in the homepage live tracker or sign into the Client Portal to follow every stage and download deliverables.',
  },
  {
    qAr: 'ما وسائل الدفع الإلكتروني المتاحة؟',
    qEn: 'What online payment options are supported?',
    aAr: 'نوفر الدفع عبر البطاقات البنكية، إنستاباي (InstaPay)، فودافون كاش، والتحويل البنكي مع إصدار إيصال رسمي فوري.',
    aEn: 'We accept bank cards, InstaPay, Vodafone Cash, and bank transfer with instant official digital receipts.',
  },
  {
    qAr: 'كيف تضمنون سرية العقود والتقارير الطبية؟',
    qEn: 'How do you protect sensitive legal and medical documents?',
    aAr: 'تُحفظ جميع الملفات بصلاحيات وصول مقيدة لمالك الطلب وفريق العمل المختص فقط، مع التحكم الكامل في صلاحية عرض وتنزيل المستندات.',
    aEn: 'All files are restricted strictly to the order owner and assigned linguists, with granular document visibility controls.',
  },
];

export const SEED_ORDERS: OrderItem[] = [];

export const SEED_TRACKING: OrderTrackingItem[] = [];

export const SEED_CLIENTS: ClientItem[] = [];

export const SEED_QUOTES: QuoteItem[] = [];

export const SEED_PAYMENT_LINKS: PaymentLinkItem[] = [];

export const SEED_TRANSACTIONS: TransactionItem[] = [];

export const SEED_INVENTORY: InventoryItem[] = [];
