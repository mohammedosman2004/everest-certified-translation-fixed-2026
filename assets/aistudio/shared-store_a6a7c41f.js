// EVEREST Translation OS v4.0 — Enterprise Store, Promo/Discount Engine, Payment API Hub, Multi-Branch & IndexedDB Vault
(function (global) {
  'use strict';

  const STORE_KEY = 'everest_os_enterprise_v4';
  const SESSION_KEY = 'everest_os_client_session_v4';
  const ADMIN_SESSION_KEY = 'everest_os_admin_session_v4';
  const CHANNEL_NAME = 'everest_os_sync_v4';
  const bc = ('BroadcastChannel' in window) ? new BroadcastChannel(CHANNEL_NAME) : null;

  /* ================= EGYPT GOVERNORATES ================= */
  const EGYPT_GOVS = {
    "القاهرة": ["مدينة نصر", "المعادي", "مصر الجديدة", "التجمع الخامس", "الزمالك", "المهندسين", "وسط البلد", "الشروق"],
    "الجيزة": ["الدقي", "المهندسين", "6 أكتوبر", "الشيخ زايد", "الهرم", "فيصل", "العجوزة"],
    "الدقهلية": ["المنصورة", "طلخا", "ميت غمر", "السنبلاوين", "دكرنس", "شربين", "بلقاس", "أجا"],
    "الإسكندرية": ["سموحة", "سيدي جابر", "ستانلي", "محطة الرمل", "المنتزة", "محرم بك", "العجمي"],
    "الغربية": ["طنطا", "المحلة الكبرى", "زفتى", "كفر الزيات", "السنطة", "سمنود"],
    "الشرقية": ["الزقازيق", "العاشر من رمضان", "بلبيس", "منيا القمح", "فاقوس"],
    "المنوفية": ["شبين الكوم", "أشمون", "منوف", "قويسنا", "السادات"],
    "البحيرة": ["دمنهور", "كفر الدوار", "رشيد", "إيتاي البارود"],
    "كفر الشيخ": ["كفر الشيخ", "دسوق", "سيدي سالم", "قلين"],
    "القليوبية": ["بنها", "شبرا الخيمة", "العبور", "قليوب", "طوخ"],
    "دمياط": ["دمياط", "دمياط الجديدة", "رأس البر", "فارسكور"],
    "بورسعيد": ["حي الشرق", "حي العرب", "بورفؤاد"],
    "الإسماعيلية": ["الإسماعيلية", "فايد", "التل الكبير"],
    "السويس": ["حي السويس", "الأربعين", "عتاقة"],
    "الفيوم": ["الفيوم", "سنورس", "إبشواي"],
    "بني سويف": ["بني سويف", "الواسطى", "ببا"],
    "المنيا": ["المنيا", "ملوي", "سمالوط"],
    "أسيوط": ["أسيوط", "ديروط", "منفلوط"],
    "سوهاج": ["سوهاج", "أخميم", "جرجا"],
    "قنا": ["قنا", "نجع حمادي", "دشنا"],
    "الأقصر": ["الأقصر", "إسنا", "أرمنت"],
    "أسوان": ["أسوان", "كوم أمبو", "إدفو"],
    "البحر الأحمر": ["الغردقة", "الجونة", "سفاجا", "مرسى علم"],
    "مطروح": ["مرسى مطروح", "العلمين الجديدة", "سيوة"],
    "جنوب سيناء": ["شرم الشيخ", "دهب", "طور سيناء"],
    "شمال سيناء": ["العريش", "بئر العبد"],
    "الوادي الجديد": ["الخارجة", "الداخلة"],
    "خارج مصر / دولي": ["السعودية", "الإمارات", "الكويت", "قطر", "أوروبا", "أمريكا وكندا", "أخرى"]
  };

  /* ================= ORDER WORKFLOW STAGES ================= */
  const ORDER_STAGES = [
    { key: 'RECEIVED', labelAr: 'تم الاستلام', labelEn: 'Received', progress: 15, color: '#0284c7', bg: '#e0f2fe' },
    { key: 'TRANSLATING', labelAr: 'قيد الترجمة', labelEn: 'Translating', progress: 42, color: '#0e7490', bg: '#cffafe' },
    { key: 'QA_REVIEW', labelAr: 'المراجعة اللغوية', labelEn: 'QA Review', progress: 68, color: '#b45309', bg: '#fef3c7' },
    { key: 'CERTIFYING', labelAr: 'الاعتماد والختم', labelEn: 'Certification & Seal', progress: 85, color: '#99701e', bg: '#fdf9ef' },
    { key: 'READY', labelAr: 'جاهز للاستلام', labelEn: 'Ready for Pickup', progress: 96, color: '#047857', bg: '#d1fae5' },
    { key: 'DELIVERED', labelAr: 'تم التسليم', labelEn: 'Delivered', progress: 100, color: '#15803d', bg: '#dcfce7' },
    { key: 'CANCELLED', labelAr: 'ملغي', labelEn: 'Cancelled', progress: 0, color: '#dc2626', bg: '#fee2e2' }
  ];
  const STAGE_MAP = ORDER_STAGES.reduce((a, s) => { a[s.key] = s; return a; }, {});

  /* ================= ENTERPRISE ADMIN MODULES ================= */
  const ADMIN_SECTIONS = [
    { key: 'DASHBOARD', title: 'لوحة القيادة التنفيذية', icon: '📊', group: 'نظرة عامة' },
    { key: 'POS_INTAKE', title: 'استقبال المكتب (POS فوري)', icon: '🖥️', group: 'إدارة المكان والعمليات' },
    { key: 'WORKFLOW_BOARD', title: 'سير العمل والطلبات (Kanban)', icon: '🗂️', group: 'إدارة المكان والعمليات' },
    { key: 'QUOTES', title: 'طلبات عروض السعر', icon: '🧾', group: 'إدارة المكان والعمليات' },
    { key: 'CLIENTS_CRM', title: 'إدارة العملاء والشركات B2B', icon: '👥', group: 'إدارة المكان والعمليات' },
    { key: 'TRANSLATORS', title: 'المترجمون ومستحقاتهم', icon: '✍️', group: 'إدارة المكان والعمليات' },
    { key: 'AI_COPILOT', title: 'مساعد AI للموظفين والاستقبال', icon: '🤖', group: 'الذكاء الاصطناعي والموافقات' },
    { key: 'APPROVALS', title: 'طلبات موافقات الأدمن', icon: '🛡️', group: 'الذكاء الاصطناعي والموافقات' },
    { key: 'PAYMENT_API', title: 'روابط الدفع وربط API', icon: '⚡', group: 'المالية وبوابات الدفع' },
    { key: 'PROMOS_DISCOUNTS', title: 'خصم المحترفين والكوبونات', icon: '🏷️', group: 'المالية وبوابات الدفع' },
    { key: 'FINANCE', title: 'الخزينة والمحاسبة والمصروفات', icon: '💼', group: 'المالية وبوابات الدفع' },
    { key: 'PAYMENTS', title: 'التحويلات ووسائل الدفع', icon: '💳', group: 'المالية وبوابات الدفع' },
    { key: 'BRANCHES_INVENTORY', title: 'الفروع ومخزون الأختام والورق', icon: '🏢', group: 'إدارة المؤسسة والمقر' },
    { key: 'SERVICES_PRICING', title: 'الخدمات والتسعير الذكي', icon: '🌐', group: 'محتوى الموقع والإعدادات' },
    { key: 'CONTENT_CMS', title: 'محتوى الموقع والهوية', icon: '🏛️', group: 'محتوى الموقع والإعدادات' },
    { key: 'ATTENDANCE', title: 'الحضور والانصراف والبصمة', icon: '⏱️', group: 'الموارد البشرية والنظام' },
    { key: 'CLOUD_SYNC', title: 'ربط Gmail و Google Drive', icon: '☁️', group: 'الموارد البشرية والنظام' },
    { key: 'REPORTS_BACKUP', title: 'التقارير وExcel والنسخ', icon: '🏆', group: 'الموارد البشرية والنظام' },
    { key: 'PERMISSIONS', title: 'الموظفون والصلاحيات وسجل النشاط', icon: '🔐', group: 'الموارد البشرية والنظام' },
    { key: 'NOTIFICATIONS', title: 'مركز الإشعارات', icon: '🔔', group: 'الموارد البشرية والنظام' }
  ];

  const EXPENSE_CATEGORIES = [
    'مستحقات مترجمين',
    'إيجار المقر والخدمات',
    'أختام وطباعة وورق معتمد',
    'رواتب إدارية وموظفين',
    'تسويق وإعلانات رقمية',
    'إنترنت واشتراكات برمجية',
    'توثيق خارجية وشحن سريع',
    'نثريات ومصروفات عامة'
  ];

  /* ================= HYBRID FILE VAULT (SERVER DISK + INDEXEDDB) ================= */
  const DB_NAME = 'EverestFileVaultDB_v4';
  const DB_STORE = 'files';

  function openVaultDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('IndexedDB unavailable'));
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function formatFileSize(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return b + ' B';
    if (b < 1048576) return Math.ceil(b / 1024) + ' KB';
    return (b / 1048576).toFixed(2) + ' MB';
  }

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || '').split(',')[1] || '');
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  async function saveVaultFile(file) {
    // 1. Try uploading to real Node.js SQLite server first
    if (window.location.protocol.startsWith('http')) {
      try {
        const base64 = await fileToBase64(file);
        const res = await fetch('/api/files/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, type: file.type, base64 })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.id) {
            return { id: data.id, name: file.name, type: file.type || 'application/octet-stream', size: file.size || 0, sizeFormatted: formatFileSize(file.size || 0), serverStored: true };
          }
        }
      } catch {}
    }
    // 2. Fallback to IndexedDB when offline
    const id = 'FILE-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    const record = { id, name: file.name, type: file.type || 'application/octet-stream', size: file.size || 0, sizeFormatted: formatFileSize(file.size || 0), blob: file, createdAt: new Date().toISOString() };
    try {
      const db = await openVaultDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch {}
    return { id: record.id, name: record.name, type: record.type, size: record.size, sizeFormatted: record.sizeFormatted };
  }

  async function getVaultFile(id) {
    if (!id) return null;
    try {
      const db = await openVaultDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(DB_STORE, 'readonly');
        const req = tx.objectStore(DB_STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch { return null; }
  }

  async function downloadVaultFile(id, fallbackName) {
    const rec = await getVaultFile(id);
    if (rec && rec.blob) {
      const url = URL.createObjectURL(rec.blob);
      const a = document.createElement('a');
      a.href = url; a.download = rec.name || fallbackName || 'everest-document';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    }
    if (id && window.location.protocol.startsWith('http')) {
      window.open('/api/files/' + encodeURIComponent(id), '_blank');
      return true;
    }
    return false;
  }

  function isoDateOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  /* ================= ENTERPRISE DEFAULT STATE ================= */
  const DEFAULT_STATE = {
    companyInfo: {
      brandName: "EVEREST",
      brandAr: "مؤسسة إيفرست للترجمة المعتمدة والخدمات اللغوية",
      slogan: "نقرّب المعاني، وننقل وثائقك إلى العالم بدقة واعتماد دولي.",
      sloganEn: "Global Certified Translation & Institutional Language Operations.",
      description1: "مؤسسة EVEREST الدولية للترجمة المعتمدة والخدمات اللغوية تقدم حلولاً متكاملة للترجمة القانونية والطبية والتقنية والتجارية المعتمدة لدى السفارات والوزارات والهيئات الدولية، مع بوابة دفع إلكترونية فورية ونظام تتبع رقمي لحظي.",
      description1En: "EVEREST Global Certified Translation delivers embassy-accepted legal, medical, technical, and enterprise language solutions powered by dual-stage QA, instant online payment links, and live tracking.",
      description2: "مجهزون بفروع استقبال فعلية وبوابة رقمية متكاملة للأفراد والشركات ومكاتب المحاماة، مع ضمان السرية التامة واتفاقيات عدم الإفصاح NDA.",
      description2En: "Operating physical reception branches alongside a full digital client & corporate B2B portal with strict NDA confidentiality.",
      location: "القاهرة — مدينة نصر، محور مصطفى النحاس، برج الأعمال الدور الرابع (وفرع الجيزة والمنصورة)",
      locationEn: "Cairo — Nasr City Business Tower, 4th Floor (Giza & Mansoura Branches)",
      workingHours: "السبت – الخميس: 9:00 صباحاً حتى 9:00 مساءً",
      workingHoursEn: "Sat – Thu: 9:00 AM – 9:00 PM",
      phone: "01024889910",
      whatsapp: "201024889910",
      bookingWhatsapp: "201024889910",
      email: "desk@everest-translation.com",
      website: "https://everest-translation.com",
      taxNumber: "TRN-402-889-112",
      commercialReg: "CR-2026-99410",
      defaultCurrency: "EGP"
    },
    branches: [
      { id: "BR-CAI", name: "الفرع الرئيسي — مدينة نصر", city: "القاهرة", manager: "د. سارة المنشاوي", phone: "01024889910", status: "مفتوح", address: "محور مصطفى النحاس، برج الأعمال الدور 4" },
      { id: "BR-GIZ", name: "فرع الجيزة — المهندسين", city: "الجيزة", manager: "أ. طارق العزب", phone: "01024889920", status: "مفتوح", address: "شارع جامعة الدول العربية، برج النخبة" },
      { id: "BR-MNS", name: "فرع الدقهلية — المنصورة", city: "المنصورة", manager: "أ. مريم شريف", phone: "01024889930", status: "مفتوح", address: "شارع الجمهورية أمام الجامعة" },
      { id: "BR-INT", name: "المكتب الرقمي الدولي (أونلاين)", city: "دولي 24/7", manager: "م. كريم الزيني", phone: "01024889910", status: "مفتوح", address: "بوابة EVEREST الإلكترونية وروابط الدفع" }
    ],
    inventory: [
      { id: "INV-1", name: "ورق رسمي معتمد بعلامة مائية (رزمة 500 ورقة)", category: "ورق معتمد", qty: 18, minQty: 6, unitCost: 420, branchId: "BR-CAI", updatedAt: isoDateOffset(-1) },
      { id: "INV-2", name: "ملفات وحافظات سفارات بشعار EVEREST الذهبي", category: "حافظات", qty: 145, minQty: 40, unitCost: 18, branchId: "BR-CAI", updatedAt: isoDateOffset(-2) },
      { id: "INV-3", name: "ختم اعتماد رسمي + وسادة حبر أزرق سفارات", category: "أختام", qty: 5, minQty: 3, unitCost: 260, branchId: "BR-CAI", updatedAt: isoDateOffset(-4) },
      { id: "INV-4", name: "خراطيش حبر ليزر عالية الدقة (HP/Canon)", category: "أحبار وطباعة", qty: 3, minQty: 4, unitCost: 950, branchId: "BR-GIZ", updatedAt: isoDateOffset(-3) }
    ],
    pricingConfig: {
      basePer100Words: 95,
      wordsPerPage: 250,
      stampFee: 150,
      notaryFee: 250,
      minOrderPrice: 250,
      volumeDiscounts: [
        { minPages: 10, percent: 8, labelAr: "خصم كميات محترف (+10 صفحات)" },
        { minPages: 25, percent: 15, labelAr: "خصم عقود ومشروعات كبرى (+25 صفحة)" },
        { minPages: 50, percent: 22, labelAr: "خصم مؤسسات وشركات كبرى (+50 صفحة)" }
      ],
      serviceMultipliers: {
        "ترجمة وثائق معتمدة": 1.0,
        "ترجمة قانونية وعقود": 1.25,
        "ترجمة طبية وتقارير": 1.35,
        "ترجمة تقنية وتوطين": 1.2,
        "ترجمة مالية وتجارية": 1.25,
        "ترجمة فورية ومؤتمرات": 1.6
      },
      languageMultipliers: {
        "العربية": 1.0,
        "الإنجليزية": 1.0,
        "الفرنسية": 1.2,
        "الألمانية": 1.3,
        "الإيطالية": 1.25,
        "الإسبانية": 1.2,
        "التركية": 1.2,
        "الروسية": 1.35,
        "الصينية": 1.45
      },
      urgencyMultipliers: {
        standard: { labelAr: "عادي (2-3 أيام عمل)", labelEn: "Standard (2-3 Business Days)", mult: 1.0, days: 3 },
        express: { labelAr: "سريع (خلال 24 ساعة)", labelEn: "Express (Within 24 Hours)", mult: 1.3, days: 1 },
        urgent: { labelAr: "عاجل (خلال 8 ساعات)", labelEn: "Urgent (Within 8 Hours)", mult: 1.65, days: 0 }
      },
      currencies: {
        EGP: { symbolAr: "ج.م", symbolEn: "EGP", rate: 1 },
        USD: { symbolAr: "$", symbolEn: "USD", rate: 0.021 },
        SAR: { symbolAr: "ر.س", symbolEn: "SAR", rate: 0.078 },
        EUR: { symbolAr: "€", symbolEn: "EUR", rate: 0.019 }
      }
    },
    promoCodes: [
      { id: "PR-1", code: "EVEREST15", title: "خصم ترحيبي احترافي 15%", type: "PERCENT", value: 15, minOrder: 300, maxDiscount: 1200, active: true, usedCount: 14, maxUses: 500, expiresAt: "2027-12-31", segment: "الكل" },
      { id: "PR-2", code: "VIP20", title: "خصم المحترفين وعملاء VIP (20%)", type: "PERCENT", value: 20, minOrder: 800, maxDiscount: 2500, active: true, usedCount: 9, maxUses: 200, expiresAt: "2027-12-31", segment: "VIP وشركات" },
      { id: "PR-3", code: "EMBASSY10", title: "خصم باقات السفارات والتأشيرات", type: "PERCENT", value: 10, minOrder: 400, maxDiscount: 800, active: true, usedCount: 22, maxUses: 1000, expiresAt: "2027-12-31", segment: "وثائق سفارات" },
      { id: "PR-4", code: "PRO150", title: "خصم فوري 150 ج.م على الطلبات", type: "FIXED", value: 150, minOrder: 900, maxDiscount: 150, active: true, usedCount: 6, maxUses: 300, expiresAt: "2027-12-31", segment: "الكل" }
    ],
    paymentApiConfig: {
      mode: "SANDBOX", // SANDBOX | LIVE
      webhookUrl: "",
      webhookSecret: "whsec_everest_live_guard",
      callbackSuccessUrl: "index.html",
      autoIssueReceipt: true,
      providers: {
        paymob: {
          enabled: true,
          name: "Paymob Egypt (Visa / Mastercard / Meeza / Wallets)",
          apiKey: "",
          integrationIdCard: "4829103",
          integrationIdWallet: "4829104",
          iframeId: "849201",
          hmacSecret: "",
          endpoint: "https://accept.paymob.com/api/acceptance/payment_keys"
        },
        fawry: {
          enabled: true,
          name: "FawryPay (كود دفع فوري بالمحلات والتطبيق)",
          merchantCode: "EV-FAWRY-7741",
          securityKey: "",
          endpoint: "https://atfawry.fawrystaging.com/ECommerceWeb/Fawry/payments/charge"
        },
        stripe: {
          enabled: true,
          name: "Stripe Global (بطاقات دولية / Apple Pay / USD & EUR)",
          publishableKey: "",
          secretKey: "",
          endpoint: "https://api.stripe.com/v1/checkout/sessions"
        },
        tap: {
          enabled: true,
          name: "Tap Payments (مدى / Apple Pay / الخليج والشرق الأوسط)",
          publishableKey: "",
          secretKey: "",
          endpoint: "https://api.tap.company/v2/charges"
        },
        instapay: {
          enabled: true,
          name: "InstaPay / Vodafone Cash (التحويل الفوري المباشر)",
          ipaAddress: "everest.translation@instapay",
          walletNumber: "01024889910"
        }
      }
    },
    paymentLinks: [
      {
        id: "PL-2026-8801",
        orderId: "ORD-1001",
        orderCode: "EV-2026-1001",
        clientName: "أحمد محمود المنصوري",
        clientPhone: "01015523411",
        title: "سداد متبقي ملف تأشيرة ألمانيا (6 شهادات)",
        amount: 1050,
        currency: "EGP",
        status: "ACTIVE",
        createdAt: isoDateOffset(0),
        expiresAt: isoDateOffset(7),
        paidAt: "",
        gatewayRef: "",
        provider: ""
      },
      {
        id: "PL-2026-8802",
        orderId: "ORD-1004",
        orderCode: "EV-2026-1004",
        clientName: "EVEREST-CLIENT",
        clientPhone: "01000000001",
        title: "سداد متبقي شهادة التخرج وبيان الدرجات المعتمد",
        amount: 400,
        currency: "EGP",
        status: "ACTIVE",
        createdAt: isoDateOffset(0),
        expiresAt: isoDateOffset(5),
        paidAt: "",
        gatewayRef: "",
        provider: ""
      }
    ],
    paymentGatewayLogs: [
      {
        id: "GW-LOG-9001",
        ref: "PMB-2026-441092",
        provider: "Paymob Egypt",
        method: "Visa •••• 4242",
        orderCode: "EV-2026-1003",
        amount: 2450,
        currency: "EGP",
        status: "SUCCESS",
        httpStatus: 200,
        mode: "SANDBOX",
        timestamp: isoDateOffset(0) + " 09:02",
        payload: { event: "payment.succeeded", order: "EV-2026-1003", verified: true }
      }
    ],
    aboutPills: [
      { id: "p1", icon: "🌐", text: "أكثر من 32 لغة عالمية", textEn: "32+ Global Languages" },
      { id: "p2", icon: "⚖️", text: "اعتماد رسمي للسفارات", textEn: "Embassy Certified Seal" },
      { id: "p3", icon: "⚡", text: "روابط دفع إلكتروني فورية", textEn: "Instant Payment Links & API" },
      { id: "p4", icon: "🔒", text: "سرية تامة واتفاقيات NDA", textEn: "Strict NDA Confidentiality" }
    ],
    statistics: [
      { id: "stat_languages", count: "+32", labelAr: "لغة عالمية معتمدة", labelEn: "Certified Languages", icon: "🌐", bg: "#e0f2fe", tint: "#0284c7" },
      { id: "stat_docs", count: "+18,400", labelAr: "وثيقة ومشروع منجز", labelEn: "Documents Delivered", icon: "📄", bg: "#fdf9ef", tint: "#99701e" },
      { id: "stat_qa", count: "99.8%", labelAr: "معدل قبول السفارات", labelEn: "Embassy Acceptance", icon: "✓", bg: "#dcfce7", tint: "#15803d" },
      { id: "stat_sla", count: "4 فروع", labelAr: "مقرات فعلية وبوابة 24/7", labelEn: "Branches & 24/7 Portal", icon: "🏛️", bg: "#e6f6fa", tint: "#0e7490" }
    ],
    services: [
      {
        id: "srv-embassy",
        title: "ترجمة وثائق معتمدة للسفارات",
        titleEn: "Embassy-Certified Document Translation",
        category: "ترجمة وثائق معتمدة",
        description: "ترجمة مختومة ومعتمدة لشهادات الميلاد والزواج والتخرج، جوازات السفر، كشوف الحسابات، وملفات التأشيرات والهجرة.",
        descriptionEn: "Stamped official translation for civil certificates, bank statements, and embassy visa dossiers.",
        detailedSummary: "نجهّز ملفات السفارات وفق اشتراطات كل سفارة مع الختم الرسمي المعتمد، ومطابقة تامة لتهجئة الأسماء في جواز السفر، ودفع إلكتروني فوري.",
        detailedSummaryEn: "Prepared to exact embassy specifications with official certification stamps, passport-matched transliteration, and instant online checkout.",
        topics: ["مطابقة تهجئة الأسماء بجواز السفر", "ختم الاعتماد الرسمي وشهادة الدقة", "تنسيق مطابق للوثيقة الأصلية", "تفعيل فوري لرابط الدفع والتتبع"],
        topicsEn: ["Passport-exact name verification", "Official stamp & certificate of accuracy", "Mirror layout formatting", "Instant payment link & live tracking"],
        leadTranslator: "د. سارة المنشاوي",
        imageUrl: "assets/service-embassy.jpg",
        turnaroundAr: "24 ساعة – يومان",
        turnaroundEn: "24h – 2 Days",
        price: 250,
        unitAr: "للصفحة المعتمدة",
        unitEn: "per certified page",
        discountPercentage: 0,
        isFeatured: true,
        isStampIncluded: true,
        isActive: true
      },
      {
        id: "srv-legal",
        title: "الترجمة القانونية والعقود",
        titleEn: "Legal & Corporate Contracts",
        category: "ترجمة قانونية وعقود",
        description: "ترجمة عقود التأسيس، التوكيلات، الأحكام القضائية، مذكرات التحكيم، واتفاقيات الشراكة بدقة قانونية ومصطلحات موحدة.",
        descriptionEn: "Precision translation of incorporation deeds, POAs, court rulings, arbitration briefs, and commercial agreements.",
        detailedSummary: "يتولى الترجمة مترجمون ذوو خلفية قانونية مع بناء مسرد مصطلحات موحد للملف ومراجعة مزدوجة من مدقق قانوني أول.",
        detailedSummaryEn: "Handled by legal linguists using unified glossaries and dual-stage senior legal proofreading under full NDA.",
        topics: ["مسرد مصطلحات قانونية موحد", "مراجعة قانونية ولغوية مزدوجة", "التزام كامل باتفاقية عدم الإفصاح NDA", "خصم خاص للشركات ومكاتب المحاماة"],
        topicsEn: ["Unified legal terminology glossary", "Dual legal & linguistic QA", "Binding NDA confidentiality", "Corporate B2B discount tiers"],
        leadTranslator: "أ. طارق العزب",
        imageUrl: "assets/service-legal.jpg",
        turnaroundAr: "1 – 3 أيام عمل",
        turnaroundEn: "1 – 3 Business Days",
        price: 320,
        unitAr: "للصفحة القانونية",
        unitEn: "per legal page",
        discountPercentage: 10,
        isFeatured: true,
        isStampIncluded: true,
        isActive: true
      },
      {
        id: "srv-medical",
        title: "الترجمة الطبية والتقارير السريرية",
        titleEn: "Medical & Clinical Translation",
        category: "ترجمة طبية وتقارير",
        description: "ترجمة التقارير الطبية، الفحوصات المخبرية، ملفات العلاج بالخارج، النشرات الدوائية، والأبحاث السريرية.",
        descriptionEn: "Clinical reports, lab diagnostics, overseas treatment dossiers, pharmaceutical leaflets, and peer-reviewed studies.",
        detailedSummary: "إشراف كامل من مترجمين متخصصين في العلوم الطبية لضمان دقة التشخيصات والجرعات والمصطلحات الإكلينيكية.",
        detailedSummaryEn: "Translated and verified by healthcare specialists ensuring 100% accuracy in diagnoses, dosages, and clinical terminology.",
        topics: ["تدقيق المصطلحات والرموز التشخيصية", "مراجعة دقيقة للأرقام والجرعات", "حماية خصوصية بيانات المرضى", "تسليم عاجل خلال 8 ساعات للعلاج بالخارج"],
        topicsEn: ["Clinical & ICD terminology check", "Strict dosage & lab figure audit", "Patient data privacy protection", "8h priority turnaround for medical travel"],
        leadTranslator: "د. ندى الخولي",
        imageUrl: "assets/service-medical.jpg",
        turnaroundAr: "خلال 24 – 48 ساعة",
        turnaroundEn: "24 – 48 Hours",
        price: 350,
        unitAr: "للصفحة الطبية",
        unitEn: "per medical page",
        discountPercentage: 0,
        isFeatured: true,
        isStampIncluded: true,
        isActive: true
      },
      {
        id: "srv-tech",
        title: "توطين البرمجيات والترجمة التقنية",
        titleEn: "Software Localization & Technical Docs",
        category: "ترجمة تقنية وتوطين",
        description: "توطين واجهات المواقع والتطبيقات (JSON/XML/PO)، أدلة التشغيل الهندسية، ومواصفات المشاريع الصناعية.",
        descriptionEn: "End-to-end UI/UX localization (JSON, XML, PO), engineering manuals, and industrial specifications.",
        detailedSummary: "نحافظ على سلامة الأكواد والمتغيرات مع تكييف المحتوى ثقافياً ولغوياً للأسواق العربية والأوروبية.",
        detailedSummaryEn: "Preserving placeholders and code integrity while culturally adapting copy for MENA and global markets.",
        topics: ["دعم ملفات المطورين JSON / YAML / XLIFF", "مراعاة اتجاه RTL وطول النصوص بالواجهة", "إدارة ذاكرة الترجمة لتقليل التكلفة", "اختبار لغوي بعد الدمج LQA"],
        topicsEn: ["Native JSON / YAML / XLIFF support", "RTL layout & UI string constraints", "Translation memory cost savings", "Post-integration Linguistic QA"],
        leadTranslator: "م. كريم الزيني",
        imageUrl: "assets/service-tech.jpg",
        turnaroundAr: "حسب حجم المشروع",
        turnaroundEn: "Per Project Scope",
        price: 300,
        unitAr: "لكل 250 كلمة",
        unitEn: "per 250 words",
        discountPercentage: 15,
        isFeatured: false,
        isStampIncluded: false,
        isActive: true
      },
      {
        id: "srv-finance",
        title: "الترجمة المالية والتجارية للشركات",
        titleEn: "Corporate & Financial Reporting",
        category: "ترجمة مالية وتجارية",
        description: "القوائم المالية المدققة، دراسات الجدوى، الميزانيات العمومية، تقارير الحوكمة، وملفات المناقصات الدولية.",
        descriptionEn: "Audited financial statements, feasibility studies, IFRS reports, governance decks, and international tenders.",
        detailedSummary: "دقة محاسبية متكاملة وفق معايير IFRS مع تنسيق الجداول والأرقام لتكون جاهزة للعرض على المستثمرين والبنوك.",
        detailedSummaryEn: "IFRS-aligned financial precision with board-ready tables and figures formatted for banks and investors.",
        topics: ["توافق مع معايير المحاسبة الدولية IFRS", "مطابقة الجداول والأرقام 100%", "باقات شهرية وحسابات آجلة للشركات", "تنسيق احترافي للعرض التقديمي"],
        topicsEn: ["IFRS accounting terminology alignment", "100% numeric & table reconciliation", "Corporate retainer & B2B billing", "Executive presentation formatting"],
        leadTranslator: "أ. طارق العزب",
        imageUrl: "assets/service-finance.jpg",
        turnaroundAr: "2 – 4 أيام عمل",
        turnaroundEn: "2 – 4 Business Days",
        price: 310,
        unitAr: "للصفحة المالية",
        unitEn: "per financial page",
        discountPercentage: 0,
        isFeatured: false,
        isStampIncluded: true,
        isActive: true
      },
      {
        id: "srv-interpreting",
        title: "الترجمة الفورية والمؤتمرات",
        titleEn: "Simultaneous & Conference Interpreting",
        category: "ترجمة فورية ومؤتمرات",
        description: "مترجمون فوريون معتمدون للمؤتمرات الدولية، الاجتماعات التنفيذية، الجلسات القانونية، والندوات عن بُعد (Zoom/Teams).",
        descriptionEn: "Accredited conference interpreters for summits, executive boardrooms, legal hearings, and remote Zoom/Teams events.",
        detailedSummary: "توفير مترجمين فوريين وتتابعيين بأعلى كفاءة مع إمكانية الإعداد المسبق لمادة المؤتمر ومصطلحاته.",
        detailedSummaryEn: "Simultaneous and consecutive interpreters with advance briefing on your agenda and sector terminology.",
        topics: ["ترجمة فورية وتتابعية وهمسية", "دعم الاجتماعات عن بُعد Zoom / Teams", "إعداد مسبق لمصطلحات المؤتمر", "تعاقد بالساعة أو باليوم الكامل"],
        topicsEn: ["Simultaneous, consecutive & whispered", "Remote Zoom / Teams interpreting", "Pre-event glossary preparation", "Hourly or full-day booking"],
        leadTranslator: "د. سارة المنشاوي",
        imageUrl: "assets/service-interpreting.jpg",
        turnaroundAr: "حجز مسبق قبل 48 ساعة",
        turnaroundEn: "Book 48h in Advance",
        price: 1800,
        unitAr: "للساعة الواحدة",
        unitEn: "per hour",
        discountPercentage: 0,
        isFeatured: false,
        isStampIncluded: false,
        isActive: true
      }
    ],
    translators: [
      { id: "tr_1", trainerId: "TR-EV101", branchId: "BR-CAI", name: "د. سارة المنشاوي", nameEn: "Dr. Sara El-Menshawy", title: "رئيسة قسم الاعتماد والوثائق الدبلوماسية", titleEn: "Head of Certified & Diplomatic Translation", roleType: "مدير جودة ومترجم معتمد", languages: ["العربية", "الإنجليزية", "الفرنسية"], specializations: ["وثائق السفارات والهجرة", "الترجمة الفورية", "المراجعة النهائية"], ratePerPage: 110, paidPayouts: 330, availability: "متاح", rating: 4.98, completedCount: 640, phone: "01024889911", email: "sara@everest-translation.com", bio: "خبرة 12 عاماً في ترجمة ومراجعة الوثائق الرسمية المعتمدة لدى السفارات الأوروبية والأمريكية والخليجية.", imageUrl: "assets/everest-logo-icon.png", isVisible: true, isBanned: false },
      { id: "tr_2", trainerId: "TR-EV102", branchId: "BR-GIZ", name: "أ. طارق العزب", nameEn: "Tarek El-Azab", title: "مترجم قانوني ومالي أول", titleEn: "Senior Legal & Financial Translator", roleType: "مترجم قانوني أول", languages: ["العربية", "الإنجليزية", "الألمانية"], specializations: ["عقود الشركات والتحكيم", "القوائم المالية IFRS", "الأحكام القضائية"], ratePerPage: 135, paidPayouts: 0, availability: "متاح", rating: 4.95, completedCount: 512, phone: "01024889912", email: "tarek@everest-translation.com", bio: "متخصص في الصياغة القانونية المقارنة وعقود الاستثمار والمناقصات الدولية للشركات الكبرى.", imageUrl: "assets/everest-logo-icon.png", isVisible: true, isBanned: false },
      { id: "tr_3", trainerId: "TR-EV103", branchId: "BR-CAI", name: "د. ندى الخولي", nameEn: "Dr. Nada El-Kholy", title: "أخصائية الترجمة الطبية والعلمية", titleEn: "Medical & Clinical Translation Lead", roleType: "مترجم طبي متخصص", languages: ["العربية", "الإنجليزية", "الإيطالية"], specializations: ["التقارير الطبية والسريرية", "الأبحاث الدوائية", "ملفات العلاج بالخارج"], ratePerPage: 145, paidPayouts: 0, availability: "مشغول", rating: 4.97, completedCount: 389, phone: "01024889913", email: "nada@everest-translation.com", bio: "صيدلانية ومترجمة طبية معتمدة متخصصة في التقارير التشخيصية وملفات التقديم للهيئات الصحية الدولية.", imageUrl: "assets/everest-logo-icon.png", isVisible: true, isBanned: false },
      { id: "tr_4", trainerId: "TR-EV104", branchId: "BR-INT", name: "م. كريم الزيني", nameEn: "Eng. Karim El-Zeiny", title: "خبير التوطين والترجمة التقنية", titleEn: "Localization & Technical Specialist", roleType: "مهندس توطين", languages: ["العربية", "الإنجليزية", "الألمانية", "التركية"], specializations: ["توطين المواقع والتطبيقات", "الكتالوجات الهندسية", "إدارة ذاكرة الترجمة"], ratePerPage: 120, paidPayouts: 1560, availability: "متاح", rating: 4.94, completedCount: 418, phone: "01024889914", email: "karim@everest-translation.com", bio: "متخصص في تعريب وتوطين المنصات الرقمية والأدلة الهندسية مع خبرة في أدوات CAT واختبار الواجهات.", imageUrl: "assets/everest-logo-icon.png", isVisible: true, isBanned: false },
      { id: "tr_5", trainerId: "TR-EV105", branchId: "BR-MNS", name: "أ. مريم شريف", nameEn: "Mariam Sherif", title: "منسقة استقبال وخدمة العملاء", titleEn: "Office Reception & Client Coordinator", roleType: "استقبال وتنسيق مكتب", languages: ["العربية", "الإنجليزية", "الإسبانية"], specializations: ["استقبال المقر", "متابعة التسليمات", "تنسيق حسابات الشركات"], ratePerPage: 0, paidPayouts: 0, availability: "متاح", rating: 4.99, completedCount: 820, phone: "01024889915", email: "mariam@everest-translation.com", bio: "مسؤولة عن استقبال الطلبات بالمقر ومتابعة جداول التسليم وتجربة العملاء من الاستلام حتى الختم النهائي.", imageUrl: "assets/everest-logo-icon.png", isVisible: true, isBanned: false }
    ],
    clients: [
      { id: "CL-1001", studentId: "EV-CL1001", username: "أحمد محمود المنصوري", nationalId: "29405121201451", phone: "01015523411", email: "ahmed.mansoury@example.com", governorate: "القاهرة", city: "مدينة نصر", clientType: "فرد", companyName: "", isVip: true, contractDiscount: 10, registeredDate: "2026-10-12", profilePictureUri: "", password: "PREVIEW-ONLY", isBlocked: false, currentActivity: "يتابع ملف التأشيرة", notes: "عميل VIP — خصم تلقائي 10%", role: "CLIENT" },
      { id: "CL-1002", studentId: "EV-CL1002", username: "مكتب النيل للمحاماة والاستشارات", nationalId: "30101010102211", phone: "01122334455", email: "legal@nile-law.example.com", governorate: "الجيزة", city: "المهندسين", clientType: "شركة", companyName: "مكتب النيل للمحاماة والاستشارات", isVip: true, contractDiscount: 15, registeredDate: "2026-09-05", profilePictureUri: "", password: "PREVIEW-ONLY", isBlocked: false, currentActivity: "حساب شركات B2B", notes: "عقد شركات سنوي — خصم 15% على العقود", role: "CLIENT" },
      { id: "CL-1003", studentId: "EV-CL1003", username: "د. سلمى عبد الرحمن", nationalId: "29208141200892", phone: "01288776655", email: "dr.salma@example.com", governorate: "الدقهلية", city: "المنصورة", clientType: "فرد", companyName: "", isVip: false, contractDiscount: 0, registeredDate: "2026-11-20", profilePictureUri: "", password: "PREVIEW-ONLY", isBlocked: false, currentActivity: "بوابة العميل", notes: "شهادات زمالة وتقارير طبية", role: "CLIENT" },
      { id: "CL-1004", studentId: "EV-DEMO-01", username: "EVEREST-CLIENT", nationalId: "29901011200001", phone: "01000000001", email: "client@everest-translation.com", governorate: "القاهرة", city: "التجمع الخامس", clientType: "فرد", companyName: "", isVip: false, contractDiscount: 0, registeredDate: "2026-12-01", profilePictureUri: "", password: "PREVIEW-ONLY", isBlocked: false, currentActivity: "حساب جاهز للتجربة", notes: "حساب سريع لتجربة بوابة العملاء وروابط الدفع", role: "CLIENT" }
    ],
    orders: [
      {
        id: "ORD-1001", trackingCode: "EV-2026-1001", branchId: "BR-CAI", source: "مكتب / حضوري",
        clientId: "EV-CL1001", clientName: "أحمد محمود المنصوري", clientPhone: "01015523411", clientEmail: "ahmed.mansoury@example.com", clientType: "فرد",
        title: "ملف تأشيرة ألمانيا (6 شهادات رسمية)", serviceType: "ترجمة وثائق معتمدة", sourceLang: "العربية", targetLang: "الألمانية",
        wordCount: 1500, pageCount: 6, urgency: "express", requiresStamp: true, requiresNotary: false,
        stage: "CERTIFYING", translatorId: "tr_1", translatorName: "د. سارة المنشاوي", translatorCost: 660,
        subtotal: 2400, stampFee: 150, discount: 0, promoCode: "", totalAmount: 2550, paidAmount: 1500, remainingAmount: 1050,
        paymentMethod: "نقدي بالمكتب", paymentStatus: "PARTIAL", originalFileName: "visa_bundle_ahmed.pdf", originalFileId: "",
        deliveredFileName: "", deliveredFileId: "", createdAt: isoDateOffset(-2), dueDate: isoDateOffset(0), deliveredAt: "",
        notes: "العميل سيستلم النسخ الورقية المختومة أو يسدد عبر رابط الدفع",
        timeline: [
          { at: isoDateOffset(-2) + " 10:15", stage: "RECEIVED", by: "أ. مريم شريف", note: "استلام أصول الوثائق وسداد دفعة مقدمة 1,500 ج.م" },
          { at: isoDateOffset(-1) + " 14:30", stage: "TRANSLATING", by: "د. سارة المنشاوي", note: "بدء الترجمة إلى الألمانية ومطابقة جواز السفر" },
          { at: isoDateOffset(0) + " 09:40", stage: "CERTIFYING", by: "د. سارة المنشاوي", note: "اكتملت المراجعة وجارٍ الختم الرسمي" }
        ]
      },
      {
        id: "ORD-1002", trackingCode: "EV-2026-1002", branchId: "BR-GIZ", source: "شركات B2B",
        clientId: "EV-CL1002", clientName: "مكتب النيل للمحاماة والاستشارات", clientPhone: "01122334455", clientEmail: "legal@nile-law.example.com", clientType: "شركة",
        title: "عقد تأسيس شركة مساهمة واتفاقية مساهمين", serviceType: "ترجمة قانونية وعقود", sourceLang: "العربية", targetLang: "الإنجليزية",
        wordCount: 4500, pageCount: 18, urgency: "standard", requiresStamp: true, requiresNotary: true,
        stage: "TRANSLATING", translatorId: "tr_2", translatorName: "أ. طارق العزب", translatorCost: 2430,
        subtotal: 5400, stampFee: 400, discount: 540, promoCode: "VIP20", totalAmount: 5260, paidAmount: 5260, remainingAmount: 0,
        paymentMethod: "تحويل بنكي", paymentStatus: "PAID", originalFileName: "shareholders_agreement_v3.docx", originalFileId: "",
        deliveredFileName: "", deliveredFileId: "", createdAt: isoDateOffset(-1), dueDate: isoDateOffset(2), deliveredAt: "",
        notes: "توحيد المصطلحات مع المسرد السابق للشركة + تصديق خارجية",
        timeline: [
          { at: isoDateOffset(-1) + " 11:00", stage: "RECEIVED", by: "الإدارة", note: "استلام الملف وتأكيد التحويل البنكي" },
          { at: isoDateOffset(0) + " 08:30", stage: "TRANSLATING", by: "أ. طارق العزب", note: "إنجاز 45% من بنود العقد" }
        ]
      },
      {
        id: "ORD-1003", trackingCode: "EV-2026-1003", branchId: "BR-INT", source: "الموقع + دفع API",
        clientId: "EV-CL1003", clientName: "د. سلمى عبد الرحمن", clientPhone: "01288776655", clientEmail: "dr.salma@example.com", clientType: "فرد",
        title: "تقارير أشعة وتشخيص سريري للعلاج بالخارج", serviceType: "ترجمة طبية وتقارير", sourceLang: "العربية", targetLang: "الإنجليزية",
        wordCount: 1200, pageCount: 5, urgency: "urgent", requiresStamp: true, requiresNotary: false,
        stage: "QA_REVIEW", translatorId: "tr_3", translatorName: "د. ندى الخولي", translatorCost: 725,
        subtotal: 2300, stampFee: 150, discount: 0, promoCode: "", totalAmount: 2450, paidAmount: 2450, remainingAmount: 0,
        paymentMethod: "Paymob Visa", paymentStatus: "PAID", originalFileName: "clinical_report_salma.pdf", originalFileId: "",
        deliveredFileName: "", deliveredFileId: "", createdAt: isoDateOffset(0), dueDate: isoDateOffset(0), deliveredAt: "",
        notes: "سداد فوري عبر بوابة Paymob — أولوية قصوى",
        timeline: [
          { at: isoDateOffset(0) + " 09:00", stage: "RECEIVED", by: "Paymob API", note: "دفع إلكتروني ناجح (PMB-2026-441092)" },
          { at: isoDateOffset(0) + " 11:20", stage: "QA_REVIEW", by: "د. ندى الخولي", note: "اكتمال الترجمة الطبية وفي التدقيق النهائي" }
        ]
      },
      {
        id: "ORD-1004", trackingCode: "EV-2026-1004", branchId: "BR-MNS", source: "الموقع",
        clientId: "EV-DEMO-01", clientName: "EVEREST-CLIENT", clientPhone: "01000000001", clientEmail: "client@everest-translation.com", clientType: "فرد",
        title: "شهادة تخرج وبيان درجات معتمد", serviceType: "ترجمة وثائق معتمدة", sourceLang: "العربية", targetLang: "الإنجليزية",
        wordCount: 750, pageCount: 3, urgency: "standard", requiresStamp: true, requiresNotary: false,
        stage: "READY", translatorId: "tr_1", translatorName: "د. سارة المنشاوي", translatorCost: 330,
        subtotal: 750, stampFee: 150, discount: 0, promoCode: "", totalAmount: 900, paidAmount: 500, remainingAmount: 400,
        paymentMethod: "فودافون كاش", paymentStatus: "PARTIAL", originalFileName: "graduation_transcript.pdf", originalFileId: "",
        deliveredFileName: "graduation_transcript_CERTIFIED_EN.pdf", deliveredFileId: "", createdAt: isoDateOffset(-3), dueDate: isoDateOffset(0), deliveredAt: "",
        notes: "جاهز للاستلام — رابط الدفع للمتبقي مفعّل",
        timeline: [
          { at: isoDateOffset(-3) + " 12:10", stage: "RECEIVED", by: "الموقع", note: "استلام المستند عبر بوابة العملاء" },
          { at: isoDateOffset(-1) + " 18:15", stage: "READY", by: "أ. مريم شريف", note: "تم الختم والملف جاهز للتسليم" }
        ]
      },
      {
        id: "ORD-1005", trackingCode: "EV-2026-1005", branchId: "BR-INT", source: "شركات B2B",
        clientId: "EV-CL1002", clientName: "مكتب النيل للمحاماة والاستشارات", clientPhone: "01122334455", clientEmail: "legal@nile-law.example.com", clientType: "شركة",
        title: "توطين واجهة تطبيق خدمات مالية (ملف JSON)", serviceType: "ترجمة تقنية وتوطين", sourceLang: "الإنجليزية", targetLang: "العربية",
        wordCount: 3200, pageCount: 13, urgency: "standard", requiresStamp: false, requiresNotary: false,
        stage: "DELIVERED", translatorId: "tr_4", translatorName: "م. كريم الزيني", translatorCost: 1560,
        subtotal: 3840, stampFee: 0, discount: 240, promoCode: "EVEREST15", totalAmount: 3600, paidAmount: 3600, remainingAmount: 0,
        paymentMethod: "تحويل بنكي", paymentStatus: "PAID", originalFileName: "fintech_locales_en.json", originalFileId: "",
        deliveredFileName: "fintech_locales_ar_QA.json", deliveredFileId: "", createdAt: isoDateOffset(-6), dueDate: isoDateOffset(-2), deliveredAt: isoDateOffset(-2),
        notes: "تم التسليم والاعتماد دون أي ملاحظات",
        timeline: [
          { at: isoDateOffset(-6) + " 10:00", stage: "RECEIVED", by: "الإدارة", note: "استلام ملفات الواجهة" },
          { at: isoDateOffset(-2) + " 13:20", stage: "DELIVERED", by: "م. كريم الزيني", note: "تسليم النسخة النهائية وإغلاق الفاتورة" }
        ]
      }
    ],
    quotes: [
      { id: "EV-Q-20261", name: "م. حسام الدين الشاذلي", phone: "01099881122", email: "hossam@arch-eng.example.com", service: "ترجمة تقنية وتوطين", fromLanguage: "الإنجليزية", toLanguage: "العربية", words: 2500, pages: 10, urgency: "standard", requiresStamp: false, estimatedPrice: 2620, promoCode: "EVEREST15", currency: "EGP", notes: "دليل تشغيل محطة طاقة شمسية PDF", status: "جديد", createdAt: isoDateOffset(0) + " 11:15" },
      { id: "EV-Q-20262", name: "أ. رنا فؤاد", phone: "01144556677", email: "rana.fouad@example.com", service: "ترجمة وثائق معتمدة", fromLanguage: "العربية", toLanguage: "الفرنسية", words: 750, pages: 3, urgency: "express", requiresStamp: true, estimatedPrice: 1260, promoCode: "", currency: "EGP", notes: "أوراق تقديم ماجستير في فرنسا — مطلوب ختم معتمد", status: "جديد", createdAt: isoDateOffset(-1) + " 16:40" }
    ],
    transactions: [
      { id: "TX-1", type: "INCOME", category: "تحصيل طلب ترجمة", orderCode: "EV-2026-1005", description: "سداد كامل طلب توطين تطبيق مالي — مكتب النيل", amount: 3600, method: "تحويل بنكي", date: isoDateOffset(-5), by: "الإدارة" },
      { id: "TX-2", type: "INCOME", category: "تحصيل طلب ترجمة", orderCode: "EV-2026-1001", description: "دفعة مقدمة ملف تأشيرة ألمانيا — أحمد المنصوري", amount: 1500, method: "نقدي بالمكتب", date: isoDateOffset(-2), by: "أ. مريم شريف" },
      { id: "TX-3", type: "INCOME", category: "تحصيل طلب ترجمة", orderCode: "EV-2026-1002", description: "سداد عقد تأسيس شركة — مكتب النيل للمحاماة", amount: 5260, method: "تحويل بنكي", date: isoDateOffset(-1), by: "الإدارة" },
      { id: "TX-4", type: "INCOME", category: "تحصيل بوابة الدفع API", orderCode: "EV-2026-1003", description: "دفع إلكتروني Paymob (PMB-2026-441092) — د. سلمى", amount: 2450, method: "Paymob Visa", date: isoDateOffset(0), by: "Paymob API" },
      { id: "TX-5", type: "INCOME", category: "تحصيل طلب ترجمة", orderCode: "EV-2026-1004", description: "دفعة شهادة التخرج — EVEREST-CLIENT", amount: 500, method: "فودافون كاش", date: isoDateOffset(-3), by: "أ. مريم شريف" },
      { id: "TX-6", type: "EXPENSE", category: "مستحقات مترجمين", orderCode: "EV-2026-1005", description: "صرف مستحقات م. كريم الزيني عن مشروع التوطين", amount: 1560, method: "إنستاباي", date: isoDateOffset(-2), by: "الإدارة" },
      { id: "TX-7", type: "EXPENSE", category: "أختام وطباعة وورق معتمد", orderCode: "", description: "ورق معتمد بعلامة مائية وأحبار وأختام سفارات", amount: 850, method: "نقدي بالمكتب", date: isoDateOffset(-3), by: "أ. مريم شريف" },
      { id: "TX-8", type: "EXPENSE", category: "إيجار المقر والخدمات", orderCode: "", description: "اشتراك إنترنت فايبر ومرافق الفروع", amount: 1200, method: "نقدي بالمكتب", date: isoDateOffset(-4), by: "الإدارة" }
    ],
    paymentMethods: [
      { id: "pm_paymob", name: "البطاقات البنكية والمحافظ (Paymob API)", number: "دفع فوري أونلاين Visa / Mastercard / Meeza", link: "pay.html", instructions: "سداد إلكتروني فوري آمن مع إصدار فاتورة مختومة لحظياً.", isEnabled: true, iconType: "API" },
      { id: "pm_fawry", name: "فوري باي (FawryPay API)", number: "كود مرجعي فوري", link: "pay.html", instructions: "احصل على رقم مرجعي فوري للدفع من أي منفذ أو تطبيق فوري.", isEnabled: true, iconType: "API" },
      { id: "pm_instapay", name: "إنستاباي (InstaPay)", number: "everest.translation@instapay", link: "", instructions: "تحويل فوري على مدار الساعة مع تأكيد تلقائي.", isEnabled: true, iconType: "INSTAPAY" },
      { id: "pm_vodafone", name: "فودافون كاش (Vodafone Cash)", number: "01024889910", link: "", instructions: "متاح للتحويل الفوري مع إدخال رقم المحفظة المحوّل منها.", isEnabled: true, iconType: "WALLET" },
      { id: "pm_cash", name: "الدفع النقدي بالفروع (Cash)", number: "مدينة نصر / المهندسين / المنصورة", link: "", instructions: "الدفع المباشر بالاستقبال واستلام إيصال رسمي مختوم.", isEnabled: true, iconType: "CASH" }
    ],
    paymentRequests: [
      { id: "PAY-7041", orderCode: "EV-2026-1004", orderId: "ORD-1004", userId: "EV-DEMO-01", username: "EVEREST-CLIENT", userPhone: "01000000001", serviceTitle: "سداد متبقي شهادة تخرج وبيان درجات", method: "فودافون كاش", transferNumber: "01000000001", amount: 400, status: "PENDING", timestamp: isoDateOffset(0) + " 12:20" }
    ],
    projects: [
      { id: "proj-1", title: "توطين منصة مصرفية رقمية بـ 4 لغات", titleEn: "4-Language FinTech Banking Localization", description: "تعريب وتوطين 140,000 كلمة لواجهات تطبيق بنكي ومركز المساعدة مع اختبار RTL كامل.", descriptionEn: "Localized 140,000 words of banking UI across 4 languages with full RTL LQA.", category: "ترجمة تقنية وتوطين", technologies: ["JSON / XLIFF", "مراجعة LQA", "ذاكرة ترجمة"], imageUrl: "assets/service-tech.jpg", client: "مجموعة مالية إقليمية", isLive: true },
      { id: "proj-2", title: "ملف تحكيم تجاري دولي (420 صفحة)", titleEn: "International Arbitration Dossier (420 Pages)", description: "ترجمة قانونية معتمدة لعقود مقاولات ومذكرات دفاع دولية خلال 6 أيام.", descriptionEn: "Certified legal translation of construction contracts & arbitration briefs in 6 days.", category: "ترجمة قانونية وعقود", technologies: ["صياغة قانونية", "اعتماد رسمي", "اتفاقية NDA"], imageUrl: "assets/service-legal.jpg", client: "مكتب استشارات قانونية دولي", isLive: true },
      { id: "proj-3", title: "باقة ملفات هجرة واعتماد سفارات أوروبية", titleEn: "European Embassy & Visa Documentation", description: "إنجاز أكثر من 1,200 ملف تأشيرة ودراسة لألمانيا وفرنسا وإيطاليا بنسبة قبول 100%.", descriptionEn: "Over 1,200 German, French, and Italian visa & study dossiers accepted on first submission.", category: "ترجمة وثائق معتمدة", technologies: ["ختم سفارات", "مطابقة جوازات", "تسليم 24 ساعة"], imageUrl: "assets/service-embassy.jpg", client: "عملاء أفراد وبعثات دراسية", isLive: true }
    ],
    testimonials: [
      { id: 101, name: "أ. طارق المنصوري", role: "مستشار قانوني وشريك بمكتب محاماة", rating: 5, comment: "نتعامل مع EVEREST في عقود التأسيس ومذكرات التحكيم؛ سرعة روابط الدفع والتتبع والاعتماد الرسمي لا مثيل لها." },
      { id: 102, name: "د. سلمى عبد الرحمن", role: "طبيبة استشارية", rating: 5, comment: "دفعت أونلاين واستلمت تقاريري الطبية المعتمدة في نفس اليوم وتم قبولها في السفارة من أول مرة." },
      { id: 103, name: "م. كريم الشناوي", role: "مدير منتج بشركة برمجيات", rating: 5, comment: "توطين تطبيقنا للغة العربية والإنجليزية والألمانية مع خصومات الشركات كان احترافياً بأعلى مستوى عالمي." }
    ],
    faqs: [
      { id: 1, question: "هل الترجمة معتمدة ومقبولة لدى السفارات والوزارات؟", questionEn: "Are translations officially certified for embassies and ministries?", answer: "نعم، نقدم ترجمة رسمية مختومة بختم EVEREST المعتمد ومرفقة بشهادة دقة مقبولة لدى السفارات والجامعات والوزارات.", answerEn: "Yes. Every certified document carries EVEREST's official seal and Certificate of Accuracy accepted by embassies and ministries." },
      { id: 2, question: "كيف تعمل روابط الدفع الإلكتروني والخصومات؟", questionEn: "How do online payment links and pro discounts work?", answer: "يمكنك الدفع فورياً بالبطاقة البنكية (Paymob / Stripe / Tap) أو كود فوري أو إنستاباي عبر رابط الدفع المخصص لطلبك، وتطبيق كوبونات الخصم مثل EVEREST15 أو خصم الكميات التلقائي.", answerEn: "Pay instantly via card (Paymob / Stripe / Tap), Fawry reference, or InstaPay through your hosted payment link, with promo codes like EVEREST15 and automatic volume discounts." },
      { id: 3, question: "كيف أتابع حالة طلبي لحظياً؟", questionEn: "How do I track my translation order status?", answer: "أدخل رقم التتبع (مثل EV-2026-1001) في متتبع الطلبات بالصفحة الرئيسية لمتابعة المراحل الستة وتحميل النسخة المترجمة المختومة.", answerEn: "Enter your tracking code (e.g., EV-2026-1001) on the homepage to monitor all 6 workflow stages and download deliverables." },
      { id: 4, question: "هل تتوفر باقات وعقود خصم للشركات ومكاتب المحاماة؟", questionEn: "Do you offer corporate B2B contracts and discounts?", answer: "نعم، نمنح خصم كميات تلقائي يبدأ من 8% وحتى 22% بالإضافة لكوبونات عملاء VIP وفواتير ضريبية مجمعة.", answerEn: "Yes, automatic volume discounts from 8% up to 22%, VIP promo tiers, and consolidated corporate tax invoices." }
    ],
    socialLinks: [
      { id: "soc1", nameAr: "واتساب المكتب", handle: "01024889910", url: "https://wa.me/201024889910", icon: "💬", bg: "#dcfce7" },
      { id: "soc2", nameAr: "البريد الرسمي", handle: "desk@everest-translation.com", url: "mailto:desk@everest-translation.com", icon: "✉️", bg: "#e0f2fe" }
    ],
    attendanceConfig: { startTime: "09:00", endTime: "09:15", departureTime: "18:00" },
    attendanceRecords: [
      { id: "ATT-1", employeeId: "TR-EV101", employeeName: "د. سارة المنشاوي", workingDate: isoDateOffset(0), attemptTimestamp: isoDateOffset(0) + " 08:55", status: "حاضر في الموعد", isCheckOut: false, delayMinutes: 0, selfieUri: "" },
      { id: "ATT-2", employeeId: "TR-EV105", employeeName: "أ. مريم شريف", workingDate: isoDateOffset(0), attemptTimestamp: isoDateOffset(0) + " 09:04", status: "حاضر في الموعد", isCheckOut: false, delayMinutes: 0, selfieUri: "" },
      { id: "ATT-3", employeeId: "TR-EV102", employeeName: "أ. طارق العزب", workingDate: isoDateOffset(0), attemptTimestamp: isoDateOffset(0) + " 09:27", status: "تأخير (12 دقيقة)", isCheckOut: false, delayMinutes: 12, selfieUri: "" }
    ],
    notifications: [
      { id: "notif_1", title: "تفعيل روابط الدفع الفوري وخصم المحترفين (EVEREST15) ⚡", content: "استخدم كود EVEREST15 للحصول على خصم 15% فوري وسدد عبر Paymob أو فوري أو إنستاباي بكل سهولة.", priority: "PROMO", targetClientId: "ALL", imageUrl: "", timestamp: Date.now() - 1800000 },
      { id: "notif_2", title: "مرحباً بكم في الإصدار المؤسسي المتكامل لـ EVEREST v4 🌐", content: "تتبع طلباتك لحظياً برقم الفاتورة EV-2026-1001 أو سدد عبر بوابة الدفع الإلكتروني المعتمدة.", priority: "INFO", targetClientId: "ALL", imageUrl: "", timestamp: Date.now() - 3600000 }
    ],
    subAdmins: [
      {
        id: "sa_reception",
        username: "reception",
        password: "PREVIEW-ONLY",
        roleTitle: "موظف استقبال المكتب (الريسبشن)",
        allowedSections: ["DASHBOARD", "POS_INTAKE", "WORKFLOW_BOARD", "QUOTES", "CLIENTS_CRM", "AI_COPILOT", "APPROVALS", "PAYMENT_API", "ATTENDANCE", "NOTIFICATIONS"],
        actions: {
          canDelete: false,
          canEditPrices: false,
          canApprovePayments: false,
          canSettlePayroll: false,
          canEditApiConfig: false
        },
        mustChangePasswordOnce: false,
        passwordExpiryMinutes: 0,
        passwordExpiresAt: 0,
        canChangeCredentials: true,
        passwordChangedCount: 0,
        lastPasswordChangeAt: "",
        isBlocked: false
      }
    ],
    approvalRequests: [
      {
        id: "APR-1001",
        requester: "reception",
        requesterRole: "موظف استقبال المكتب (الريسبشن)",
        actionType: "APPLY_MANUAL_DISCOUNT",
        actionLabel: "طلب خصم استثنائي 200 ج.م على الطلب EV-2026-1001",
        targetId: "ORD-1001",
        targetLabel: "EV-2026-1001 — أحمد محمود المنصوري",
        reason: "العميل دائم وطلب خصم إضافي نظراً لتأخر ساعة في الطباعة",
        payload: { orderId: "ORD-1001", discountAmount: 200 },
        status: "PENDING",
        createdAt: isoDateOffset(0) + " 11:45",
        resolvedAt: "",
        resolvedBy: "",
        adminNote: ""
      }
    ],
    aiConfig: {
      provider: "local", // local | gemini | openai | openrouter | custom
      model: "gemini-2.5-flash",
      apiKey: "",
      customEndpoint: ""
    },
    cloudSyncConfig: {
      gmailBridgeUrl: "",
      gmailEmail: "",
      driveFolderLink: "",
      autoSyncEnabled: true,
      syncImages: true,
      lastSyncAt: "",
      lastSyncStatus: "غير مربوط بعد"
    },
    archivedReports: [],
    auditLog: [
      { id: "AUD-1", at: isoDateOffset(0) + " 09:02", actor: "Paymob API", action: "تأكيد دفع إلكتروني ناجح (2,450 ج.م)", target: "EV-2026-1003" },
      { id: "AUD-2", at: isoDateOffset(0) + " 09:40", actor: "د. سارة المنشاوي", action: "تحديث مرحلة طلب إلى الاعتماد والختم", target: "EV-2026-1001" },
      { id: "AUD-3", at: isoDateOffset(0) + " 10:10", actor: "النظام", action: "إصدار رابط دفع إلكتروني نشط", target: "PL-2026-8801" }
    ]
  };

  /* ================= LIVE SQLITE DB BRIDGE + STATE ACCESSORS ================= */
  let dbConnected = false;
  let dbCapabilities = { paymobLive: false, stripeLive: false, fawryLive: false, tapLive: false, aiLive: false, gmailCloudLive: false };
  let lastServerUpdatedAt = '';
  let syncCallbacks = [];

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function ensureSchema(parsed) {
    Object.keys(DEFAULT_STATE).forEach(k => {
      if (parsed[k] === undefined) parsed[k] = clone(DEFAULT_STATE[k]);
    });
    if (!parsed.pricingConfig?.volumeDiscounts) parsed.pricingConfig.volumeDiscounts = clone(DEFAULT_STATE.pricingConfig.volumeDiscounts);
    if (!parsed.cloudSyncConfig) parsed.cloudSyncConfig = clone(DEFAULT_STATE.cloudSyncConfig);
    (parsed.subAdmins || []).forEach(sa => {
      if (!sa.actions) sa.actions = { canDelete: false, canEditPrices: false, canApprovePayments: false, canSettlePayroll: false, canEditApiConfig: false };
      if (sa.canChangeCredentials === undefined) sa.canChangeCredentials = true;
      if (sa.mustChangePasswordOnce === undefined) sa.mustChangePasswordOnce = false;
      if (sa.passwordExpiryMinutes === undefined) sa.passwordExpiryMinutes = 0;
      if (sa.passwordExpiresAt === undefined) sa.passwordExpiresAt = 0;
      if (sa.passwordChangedCount === undefined) sa.passwordChangedCount = 0;
      if (Array.isArray(sa.allowedSections)) {
        if (!sa.allowedSections.includes('AI_COPILOT')) sa.allowedSections.push('AI_COPILOT');
        if (!sa.allowedSections.includes('APPROVALS')) sa.allowedSections.push('APPROVALS');
      }
    });
    return parsed;
  }

  function getState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        const init = clone(DEFAULT_STATE);
        localStorage.setItem(STORE_KEY, JSON.stringify(init));
        return init;
      }
      return ensureSchema(JSON.parse(raw));
    } catch {
      return clone(DEFAULT_STATE);
    }
  }

  function pushStateToServer(st) {
    if (!window.location.protocol.startsWith('http')) return;
    fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ state: st })
    }).then(r => r.ok ? r.json() : null).then(data => {
      if (data && data.ok) {
        dbConnected = true;
        lastServerUpdatedAt = data.updatedAt || '';
      }
    }).catch(() => {});
  }

  function setState(st) {
    localStorage.setItem(STORE_KEY, JSON.stringify(st));
    pushStateToServer(st);
    if (bc) bc.postMessage({ type: 'SYNC', ts: Date.now() });
  }

  async function initServerSync() {
    if (!window.location.protocol.startsWith('http')) return;
    try {
      const [hRes, sRes] = await Promise.all([fetch('/api/health'), fetch('/api/state')]);
      if (hRes.ok) {
        const h = await hRes.json();
        dbConnected = Boolean(h.ok);
        if (h.capabilities) dbCapabilities = h.capabilities;
      }
      if (sRes.ok) {
        const d = await sRes.json();
        if (d.initialized && d.state) {
          lastServerUpdatedAt = d.updatedAt || '';
          localStorage.setItem(STORE_KEY, JSON.stringify(ensureSchema(d.state)));
          syncCallbacks.forEach(cb => { try { cb(); } catch {} });
        } else {
          // Seed SQLite DB with initial state on first boot
          pushStateToServer(getState());
          syncCallbacks.forEach(cb => { try { cb(); } catch {} });
        }
      }
    } catch {
      dbConnected = false;
    }
  }

  // Light real-time cross-device polling when connected to SQLite server
  if (window.location.protocol.startsWith('http')) {
    initServerSync();
    setInterval(async () => {
      if (document.hidden || !dbConnected) return;
      try {
        const res = await fetch('/api/state');
        if (!res.ok) return;
        const d = await res.json();
        if (d.initialized && d.updatedAt && d.updatedAt !== lastServerUpdatedAt && d.state) {
          lastServerUpdatedAt = d.updatedAt;
          localStorage.setItem(STORE_KEY, JSON.stringify(ensureSchema(d.state)));
          syncCallbacks.forEach(cb => { try { cb(); } catch {} });
        }
      } catch {}
    }, 6000);
  }

  function getServerStatus() {
    return { connected: dbConnected, capabilities: dbCapabilities, updatedAt: lastServerUpdatedAt };
  }

  function resetToDefaultState() {
    const fresh = clone(DEFAULT_STATE);
    setState(fresh);
    return fresh;
  }

  function getSession() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } }
  function setSession(u) {
    if (u) localStorage.setItem(SESSION_KEY, JSON.stringify(u));
    else localStorage.removeItem(SESSION_KEY);
    if (bc) bc.postMessage({ type: 'SESSION', ts: Date.now() });
  }
  function getAdminSession() { try { return JSON.parse(localStorage.getItem(ADMIN_SESSION_KEY) || 'null'); } catch { return null; } }
  function setAdminSession(a) {
    if (a) localStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(a));
    else localStorage.removeItem(ADMIN_SESSION_KEY);
  }

  /* ================= PRO PROMO & VOLUME DISCOUNT ENGINE ================= */
  function validatePromoCode(codeStr, subtotalEGP, stateOpt) {
    const st = stateOpt || getState();
    const clean = String(codeStr || '').trim().toUpperCase();
    if (!clean) return { valid: false, reason: 'أدخل كود الخصم' };
    const promo = (st.promoCodes || []).find(p => p.code.toUpperCase() === clean);
    if (!promo) return { valid: false, reason: 'كود الخصم غير موجود' };
    if (!promo.active) return { valid: false, reason: 'هذا الكود غير مفعل حالياً' };
    if (promo.expiresAt && promo.expiresAt < new Date().toISOString().slice(0, 10)) return { valid: false, reason: 'انتهت صلاحية الكود' };
    if (promo.maxUses && promo.usedCount >= promo.maxUses) return { valid: false, reason: 'تم بلوغ الحد الأقصى لاستخدام الكود' };
    if (subtotalEGP < Number(promo.minOrder || 0)) return { valid: false, reason: `الحد الأدنى لتفعيل الكود ${promo.minOrder} ج.م` };

    let discount = promo.type === 'PERCENT'
      ? Math.round(subtotalEGP * (Number(promo.value) / 100))
      : Math.round(Number(promo.value) || 0);
    if (promo.maxDiscount > 0) discount = Math.min(discount, Number(promo.maxDiscount));
    discount = Math.min(discount, subtotalEGP);
    return { valid: true, promo, discount };
  }

  /* ================= DYNAMIC PRICING ENGINE (WITH VOLUME + PROMO) ================= */
  function calculateEstimate(params, stateOpt) {
    const st = stateOpt || getState();
    const cfg = st.pricingConfig || DEFAULT_STATE.pricingConfig;
    const mode = params.unitMode === 'pages' ? 'pages' : 'words';
    const wordsPerPage = Number(cfg.wordsPerPage) || 250;
    const words = mode === 'pages'
      ? Math.max(1, Number(params.pages) || 1) * wordsPerPage
      : Math.max(100, Number(params.words) || 500);
    const pages = Math.max(1, Math.ceil(words / wordsPerPage));

    const svcMult = Number(cfg.serviceMultipliers?.[params.serviceType]) || 1.0;
    const fromMult = Number(cfg.languageMultipliers?.[params.sourceLang]) || 1.0;
    const toMult = Number(cfg.languageMultipliers?.[params.targetLang]) || 1.0;
    const langMult = Math.max(fromMult, toMult);
    const urgObj = cfg.urgencyMultipliers?.[params.urgency] || cfg.urgencyMultipliers.standard;
    const urgMult = Number(urgObj.mult) || 1.0;

    let subtotalEGP = (words / 100) * (Number(cfg.basePer100Words) || 95) * svcMult * langMult * urgMult;
    subtotalEGP = Math.max(Number(cfg.minOrderPrice) || 250, Math.round(subtotalEGP / 5) * 5);

    // Automatic volume discount tier
    let volumeDiscountPct = 0;
    let volumeDiscountLabel = '';
    (cfg.volumeDiscounts || []).forEach(tier => {
      if (pages >= Number(tier.minPages) && Number(tier.percent) > volumeDiscountPct) {
        volumeDiscountPct = Number(tier.percent);
        volumeDiscountLabel = tier.labelAr || '';
      }
    });
    const volumeDiscountEGP = Math.round(subtotalEGP * (volumeDiscountPct / 100));

    const stampFeeEGP = params.requiresStamp ? (Number(cfg.stampFee) || 150) : 0;
    const notaryFeeEGP = params.requiresNotary ? (Number(cfg.notaryFee) || 250) : 0;
    const prePromoTotalEGP = Math.max(0, subtotalEGP - volumeDiscountEGP + stampFeeEGP + notaryFeeEGP);

    let promoDiscountEGP = 0;
    let promoInfo = null;
    if (params.promoCode) {
      const check = validatePromoCode(params.promoCode, prePromoTotalEGP, st);
      if (check.valid) {
        promoDiscountEGP = check.discount;
        promoInfo = check.promo;
      }
    }

    const totalEGP = Math.max(0, prePromoTotalEGP - promoDiscountEGP);
    const currencyCode = params.currency && cfg.currencies[params.currency] ? params.currency : 'EGP';
    const cur = cfg.currencies[currencyCode] || cfg.currencies.EGP;
    const rate = Number(cur.rate) || 1;
    const conv = (v) => currencyCode === 'EGP' ? Math.round(v) : Number((v * rate).toFixed(1));

    return {
      words, pages,
      subtotalEGP,
      volumeDiscountPct, volumeDiscountLabel, volumeDiscountEGP,
      stampFeeEGP, notaryFeeEGP,
      promoDiscountEGP, promoInfo,
      totalDiscountEGP: volumeDiscountEGP + promoDiscountEGP,
      totalEGP,
      currency: currencyCode,
      rate,
      convertedTotal: conv(totalEGP),
      convertAmount: conv,
      symbolAr: cur.symbolAr,
      symbolEn: cur.symbolEn,
      urgencyInfo: urgObj,
      dueDate: isoDateOffset(urgObj.days || 0)
    };
  }

  /* ================= PAYMENT LINKS & API GATEWAY ENGINE ================= */
  function createPaymentLink(st, orderId, expiryDays = 7, customTitle = '', actor = 'الإدارة') {
    const ord = (st.orders || []).find(o => o.id === orderId || o.trackingCode === orderId);
    if (!ord) return null;
    const amount = Number(ord.remainingAmount) > 0 ? Number(ord.remainingAmount) : Number(ord.totalAmount || 0);
    const id = 'PL-' + new Date().getFullYear() + '-' + Math.floor(1000 + Math.random() * 9000);
    const link = {
      id,
      orderId: ord.id,
      orderCode: ord.trackingCode,
      clientName: ord.clientName,
      clientPhone: ord.clientPhone,
      title: customTitle || `سداد مستحقات: ${ord.title}`,
      amount,
      currency: 'EGP',
      status: 'ACTIVE',
      createdAt: isoDateOffset(0),
      expiresAt: isoDateOffset(Number(expiryDays) || 7),
      paidAt: '',
      gatewayRef: '',
      provider: ''
    };
    st.paymentLinks = st.paymentLinks || [];
    st.paymentLinks.unshift(link);
    logAudit(st, actor, `إصدار رابط دفع فوري (${amount} ج.م)`, `${id} / ${ord.trackingCode}`);
    return link;
  }

  function getPaymentLinkUrl(link) {
    const base = window.location.href.split('?')[0].replace(/[^/]+$/, '');
    return `${base}pay.html?link=${encodeURIComponent(link.id)}&code=${encodeURIComponent(link.orderCode)}`;
  }

  async function executeGatewayPayment(st, opts) {
    const cfg = st.paymentApiConfig || DEFAULT_STATE.paymentApiConfig;
    const prefixMap = { paymob: 'PMB', fawry: 'FWR', stripe: 'STR', tap: 'TAP', instapay: 'INP' };
    const pfx = prefixMap[opts.provider] || 'EVP';
    const ref = `${pfx}-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
    const now = new Date();
    const ts = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;

    const payload = {
      event: 'payment.succeeded',
      transaction_ref: ref,
      provider: opts.provider,
      method: opts.methodLabel,
      mode: cfg.mode,
      order_code: opts.orderCode || '',
      payment_link_id: opts.linkId || '',
      amount_egp: Number(opts.amount || 0),
      discount_egp: Number(opts.discountAmount || 0),
      promo_code: opts.promoCode || '',
      payer_name: opts.payerName || '',
      payer_phone: opts.payerPhone || '',
      timestamp: now.toISOString()
    };

    // Optional live webhook dispatch if configured in LIVE mode
    let httpStatus = 200;
    if (cfg.mode === 'LIVE' && cfg.webhookUrl && /^https?:\/\//i.test(cfg.webhookUrl)) {
      try {
        const res = await fetch(cfg.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Everest-Signature': cfg.webhookSecret || '' },
          body: JSON.stringify(payload)
        });
        httpStatus = res.status;
      } catch {
        httpStatus = 202; // queued locally if CORS/offline
      }
    }

    // Increment promo usage if applied
    if (opts.promoCode) {
      const pr = (st.promoCodes || []).find(p => p.code.toUpperCase() === opts.promoCode.toUpperCase());
      if (pr) pr.usedCount = Number(pr.usedCount || 0) + 1;
    }

    // Update linked order
    const ord = (st.orders || []).find(o => o.id === opts.orderId || o.trackingCode === opts.orderCode);
    if (ord) {
      if (opts.discountAmount > 0 && !ord.promoCode) {
        ord.discount = Number(ord.discount || 0) + Number(opts.discountAmount);
        ord.promoCode = opts.promoCode || '';
        ord.totalAmount = Math.max(0, Number(ord.totalAmount) - Number(opts.discountAmount));
        ord.remainingAmount = Math.max(0, ord.totalAmount - Number(ord.paidAmount || 0));
      }
      recordOrderPayment(st, ord.id, opts.amount, opts.methodLabel, `دفع إلكتروني ${opts.methodLabel} (${ref})`, `${opts.provider.toUpperCase()} API`);
    } else {
      st.transactions = st.transactions || [];
      st.transactions.unshift({
        id: 'TX-' + Date.now(), type: 'INCOME', category: 'تحصيل بوابة الدفع API',
        orderCode: opts.orderCode || ref, description: `دفع إلكتروني ${opts.methodLabel} — ${opts.payerName || 'عميل'}`,
        amount: Number(opts.amount || 0), method: opts.methodLabel, date: now.toISOString().slice(0, 10), by: `${opts.provider.toUpperCase()} API`
      });
    }

    // Update payment link status
    if (opts.linkId) {
      const lnk = (st.paymentLinks || []).find(l => l.id === opts.linkId);
      if (lnk) {
        lnk.status = 'PAID';
        lnk.paidAt = ts;
        lnk.gatewayRef = ref;
        lnk.provider = opts.methodLabel;
      }
    }

    // Log API gateway transaction
    st.paymentGatewayLogs = st.paymentGatewayLogs || [];
    const logEntry = {
      id: 'GW-LOG-' + Date.now(),
      ref,
      provider: opts.providerName || opts.provider,
      method: opts.methodLabel,
      orderCode: opts.orderCode || opts.linkId || 'DIRECT',
      amount: Number(opts.amount || 0),
      currency: 'EGP',
      status: 'SUCCESS',
      httpStatus,
      mode: cfg.mode,
      timestamp: ts,
      payload
    };
    st.paymentGatewayLogs.unshift(logEntry);
    st.notifications.unshift({
      id: 'nf_' + Date.now(),
      title: `تم تأكيد الدفع الإلكتروني بنجاح ✓ (${ref})`,
      content: `تم استلام مبلغ ${Number(opts.amount).toLocaleString('ar-EG')} ج.م عبر ${opts.methodLabel} للطلب ${opts.orderCode || ''}.`,
      priority: 'INFO', targetClientId: ord ? ord.clientId : 'ALL', imageUrl: '', timestamp: Date.now()
    });
    logAudit(st, `${opts.provider.toUpperCase()} API`, `تأكيد سداد إلكتروني ${opts.amount} ج.م`, ref);
    return logEntry;
  }

  /* ================= COMMON UTILITIES ================= */
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function formatMoney(val, currency = 'EGP', lang = 'ar') {
    const n = Number(val) || 0;
    const st = getState();
    const cur = st.pricingConfig?.currencies?.[currency] || { symbolAr: 'ج.م', symbolEn: 'EGP' };
    return lang === 'en' ? `${n.toLocaleString('en-US')} ${cur.symbolEn}` : `${n.toLocaleString('ar-EG')} ${cur.symbolAr}`;
  }
  function normalizePhone(phone) {
    const clean = String(phone || '').replace(/[^0-9+]/g, '').trim();
    if (!clean) return null;
    if (clean.startsWith('+')) return clean.slice(1);
    if (clean.startsWith('20') && clean.length === 12) return clean;
    if (clean.startsWith('01') && clean.length === 11) return '20' + clean;
    return clean.length >= 8 ? clean : null;
  }
  function generateUniqueId(prefix = 'EV', existingSet) {
    const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let candidate = "";
    do {
      let part = "";
      for (let i = 0; i < 6; i++) part += chars[Math.floor(Math.random() * chars.length)];
      candidate = `${prefix}-${part}`;
    } while (existingSet && existingSet.has(candidate));
    return candidate;
  }
  function generateOrderCode(existingOrders) {
    const year = new Date().getFullYear();
    const nums = (existingOrders || []).map(o => {
      const m = String(o.trackingCode || '').match(/(\d+)$/);
      return m ? parseInt(m[1], 10) : 1000;
    }).filter(n => !isNaN(n));
    return `EV-${year}-${(nums.length ? Math.max(...nums) : 1000) + 1}`;
  }
  function logAudit(st, actor, action, target = '') {
    st.auditLog = st.auditLog || [];
    const now = new Date();
    st.auditLog.unshift({
      id: 'AUD-' + Date.now() + '-' + Math.floor(Math.random() * 999),
      at: now.toISOString().slice(0, 10) + ' ' + now.toTimeString().slice(0, 5),
      actor: actor || 'النظام', action, target
    });
    if (st.auditLog.length > 250) st.auditLog = st.auditLog.slice(0, 250);
  }
  function recordOrderPayment(st, orderId, amount, method, note, actor) {
    const payVal = Math.max(0, Number(amount) || 0);
    if (!payVal) return null;
    const ord = (st.orders || []).find(o => o.id === orderId || o.trackingCode === orderId);
    if (!ord) return null;
    ord.paidAmount = Math.min(Number(ord.totalAmount) || 0, (Number(ord.paidAmount) || 0) + payVal);
    ord.remainingAmount = Math.max(0, (Number(ord.totalAmount) || 0) - ord.paidAmount);
    ord.paymentStatus = ord.remainingAmount === 0 ? 'PAID' : (ord.paidAmount > 0 ? 'PARTIAL' : 'UNPAID');
    ord.paymentMethod = method || ord.paymentMethod;
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const tx = {
      id: 'TX-' + Date.now() + Math.floor(Math.random() * 99),
      type: 'INCOME', category: 'تحصيل طلب ترجمة', orderCode: ord.trackingCode,
      description: note || `تحصيل دفعة للطلب ${ord.trackingCode} — ${ord.clientName}`,
      amount: payVal, method: method || 'نقدي بالمكتب', date: dateStr, by: actor || 'الإدارة'
    };
    st.transactions = st.transactions || [];
    st.transactions.unshift(tx);
    ord.timeline = ord.timeline || [];
    ord.timeline.push({ at: dateStr + ' ' + now.toTimeString().slice(0, 5), stage: ord.stage, by: actor || 'الإدارة', note: `تم تسجيل دفعة بمبلغ ${payVal} ج.م (${method || 'نقدي'})` });
    logAudit(st, actor || 'الإدارة', `تحصيل ${payVal} ج.م`, ord.trackingCode);
    return tx;
  }
  function getStageMeta(stageKey) { return STAGE_MAP[stageKey] || ORDER_STAGES[0]; }
  function playTone(type) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const seq = type === 'checkin' ? [523, 659, 784, 1046] : type === 'checkout' ? [880, 784, 659, 523] : [659, 523, 659];
      let t = ctx.currentTime;
      seq.forEach(freq => {
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = freq; osc.type = 'sine';
        gain.gain.setValueAtTime(0.15, t); gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t); osc.stop(t + 0.13); t += 0.1;
      });
    } catch {}
  }
  function generateOrderWhatsAppMessage(order, lang = 'ar', payLinkUrl = '') {
    const stg = getStageMeta(order.stage);
    if (lang === 'en') {
      return `Hello ${order.clientName},\n\nEVEREST Global Certified Translation Update:\n• Tracking Code: ${order.trackingCode}\n• Document: ${order.title}\n• Service: ${order.serviceType} (${order.sourceLang} → ${order.targetLang})\n• Status: ${stg.labelEn} (${stg.progress}%)\n• Total: ${order.totalAmount} EGP | Paid: ${order.paidAmount} EGP | Remaining: ${order.remainingAmount} EGP\n${payLinkUrl ? `• Online Payment Link: ${payLinkUrl}\n` : ''}• Due Date: ${order.dueDate}\n\nThank you for choosing EVEREST.`;
    }
    return `مرحباً ${order.clientName}،\n\nتحديث رسمي من مؤسسة EVEREST للترجمة المعتمدة:\n• رقم التتبع: *${order.trackingCode}*\n• المستند: ${order.title}\n• الخدمة: ${order.serviceType} (${order.sourceLang} ← ${order.targetLang})\n• الحالة الحالية: *${stg.labelAr}* (${stg.progress}%)\n• الإجمالي: ${order.totalAmount} ج.م | المدفوع: ${order.paidAmount} ج.م | المتبقي: ${order.remainingAmount} ج.م\n${payLinkUrl ? `• رابط الدفع الإلكتروني السريع: ${payLinkUrl}\n` : ''}• موعد التسليم: ${order.dueDate}\n\nشكراً لثقتكم في EVEREST.`;
  }
  function exportCSV(filename, headers, rows) {
    const csvEscape = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [headers.map(csvEscape).join(','), ...rows.map(r => r.map(csvEscape).join(','))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  function openPrintableInvoice(order, stateOpt) {
    const st = stateOpt || getState();
    const info = st.companyInfo || DEFAULT_STATE.companyInfo;
    const stg = getStageMeta(order.stage);
    const win = window.open('', '_blank', 'width=860,height=920');
    if (!win) return false;
    win.document.write(`<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="UTF-8" /><title>فاتورة رسمية — ${esc(order.trackingCode)}</title>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<style>
  body{font-family:'Cairo',sans-serif;background:#f4f6f9;color:#0f172a;margin:0;padding:24px;}
  .sheet{max-width:780px;margin:0 auto;background:#fff;border:1px solid #dbe4ef;border-radius:16px;overflow:hidden;box-shadow:0 12px 34px rgba(5,17,33,.1);}
  .head{background:linear-gradient(145deg,#040d1a,#0f2c4e);color:#fff;padding:24px 28px;display:flex;justify-content:space-between;align-items:center;gap:16px;border-bottom:3px solid #c29436;}
  .brand{display:flex;align-items:center;gap:14px;}
  .brand img{width:64px;height:64px;border-radius:50%;border:2px solid #c29436;background:#040d1a;padding:2px;}
  .body{padding:24px 28px;}
  .code-bar{display:flex;justify-content:space-between;align-items:center;background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:12px 18px;margin-bottom:18px;}
  .code-val{font-size:21px;font-weight:900;color:#051121;direction:ltr;}
  .barcode{height:24px;width:190px;background:repeating-linear-gradient(90deg,#051121 0 2px,transparent 2px 5px,#051121 5px 8px,transparent 8px 11px);opacity:.85;}
  .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:18px;}
  .box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px 15px;font-size:13px;line-height:1.9;}
  table{width:100%;border-collapse:collapse;margin-bottom:18px;}
  th,td{padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;}
  th{background:#f1f5f9;font-weight:800;}
  .totals{width:330px;margin-right:auto;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 16px;font-size:14px;}
  .tot-row{display:flex;justify-content:space-between;padding:5px 0;}
  .tot-row.grand{border-top:2px solid #051121;margin-top:6px;padding-top:9px;font-weight:900;font-size:16px;}
  .seal{display:inline-block;border:2px double #99701e;color:#99701e;padding:6px 14px;border-radius:8px;font-weight:900;font-size:12px;background:#fdf9ef;}
  .foot{border-top:1px solid #e2e8f0;margin-top:20px;padding-top:14px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#64748b;}
  .print-btn{position:fixed;bottom:20px;left:20px;background:#0b84a6;color:#fff;border:none;padding:12px 22px;border-radius:40px;font-family:inherit;font-weight:800;cursor:pointer;}
  @media print{body{background:#fff;padding:0;}.sheet{box-shadow:none;border:none;}.print-btn{display:none;}}
</style></head><body>
<button class="print-btn" onclick="window.print()">🖨️ طباعة / حفظ PDF</button>
<div class="sheet">
  <div class="head">
    <div class="brand"><img src="assets/everest-logo-icon.png" alt="EVEREST" /><div><div style="font-size:22px;font-weight:900;letter-spacing:1px;">EVEREST</div><div style="font-size:12px;color:#e6c57a;">${esc(info.brandAr)}</div></div></div>
    <div style="text-align:left;font-size:12px;line-height:1.8;"><strong>فاتورة رسمية وإيصال استلام</strong><br>التاريخ: ${esc(order.createdAt)}<br>س.ت: ${esc(info.commercialReg)} • ض: ${esc(info.taxNumber)}</div>
  </div>
  <div class="body">
    <div class="code-bar"><div><div style="font-size:11px;color:#0369a1;font-weight:800;">رقم التتبع والفاتورة</div><div class="code-val">${esc(order.trackingCode)}</div></div><div class="barcode"></div></div>
    <div class="grid">
      <div class="box"><strong>بيانات العميل:</strong><br>${esc(order.clientName)} (${esc(order.clientType || 'فرد')})<br>الهاتف: <span dir="ltr">${esc(order.clientPhone)}</span></div>
      <div class="box"><strong>حالة التنفيذ:</strong><br>${esc(stg.labelAr)} (${stg.progress}%) • التسليم: ${esc(order.dueDate)}<br>المترجم: ${esc(order.translatorName || 'فريق EVEREST')}</div>
    </div>
    <table><thead><tr><th>المستند / البيان</th><th>الخدمة واللغات</th><th>الكمية</th><th>القيمة</th></tr></thead><tbody>
      <tr><td><strong>${esc(order.title)}</strong></td><td>${esc(order.serviceType)}<br><small>${esc(order.sourceLang)} ← ${esc(order.targetLang)}</small></td><td>${order.pageCount || 1} ص (${order.wordCount || 0} كلمة)</td><td><strong>${Number(order.subtotal || 0).toLocaleString('ar-EG')} ج.م</strong></td></tr>
      ${order.stampFee > 0 ? `<tr><td colspan="3">رسوم الختم الرسمي المعتمد ${order.requiresNotary ? '+ التصديق' : ''}</td><td><strong>${Number(order.stampFee).toLocaleString('ar-EG')} ج.م</strong></td></tr>` : ''}
      ${order.discount > 0 ? `<tr><td colspan="3" style="color:#047857;">خصم محترفين ${order.promoCode ? '(' + esc(order.promoCode) + ')' : ''}</td><td style="color:#047857;"><strong>- ${Number(order.discount).toLocaleString('ar-EG')} ج.م</strong></td></tr>` : ''}
    </tbody></table>
    <div class="totals">
      <div class="tot-row"><span>الإجمالي النهائي</span><strong>${Number(order.totalAmount || 0).toLocaleString('ar-EG')} ج.م</strong></div>
      <div class="tot-row" style="color:#047857;"><span>المدفوع (${esc(order.paymentMethod)})</span><strong>${Number(order.paidAmount || 0).toLocaleString('ar-EG')} ج.م</strong></div>
      <div class="tot-row grand"><span>المتبقي</span><span>${Number(order.remainingAmount || 0).toLocaleString('ar-EG')} ج.م</span></div>
    </div>
    <div class="foot"><div>${esc(info.location)}<br>${esc(info.phone)} • ${esc(info.email)}</div><div class="seal">${order.remainingAmount === 0 ? 'PAID & CERTIFIED ✓' : 'EVEREST CERTIFIED SEAL ✓'}</div></div>
  </div>
</div></body></html>`);
    win.document.close();
    return true;
  }
  /* ================= MAKER-CHECKER APPROVAL ENGINE ================= */
  function canAdminAction(adminUserObj, actionFlag) {
    if (!adminUserObj) return false;
    if (adminUserObj.role === 'SUPER_ADMIN') return true;
    const st = getState();
    const sub = (st.subAdmins || []).find(s => s.username.toLowerCase() === String(adminUserObj.username || '').toLowerCase());
    return Boolean(sub && sub.actions && sub.actions[actionFlag]);
  }

  function submitApprovalRequest(st, { requester, requesterRole, actionType, actionLabel, targetId, targetLabel, reason, payload }) {
    st.approvalRequests = st.approvalRequests || [];
    const now = new Date();
    const req = {
      id: 'APR-' + Math.floor(1000 + Math.random() * 9000),
      requester: requester || 'موظف',
      requesterRole: requesterRole || 'موظف',
      actionType,
      actionLabel,
      targetId: targetId || '',
      targetLabel: targetLabel || targetId || '',
      reason: reason || 'طلب اعتماد إجراء من الإدارة',
      payload: payload || {},
      status: 'PENDING',
      createdAt: now.toISOString().slice(0, 10) + ' ' + now.toTimeString().slice(0, 5),
      resolvedAt: '',
      resolvedBy: '',
      adminNote: ''
    };
    st.approvalRequests.unshift(req);
    st.notifications.unshift({
      id: 'nf_' + Date.now(),
      title: `🛡️ طلب موافقة جديد من ${req.requester}`,
      content: `${req.actionLabel} — السبب: ${req.reason}`,
      priority: 'INFO', targetClientId: 'ADMIN', imageUrl: '', timestamp: Date.now()
    });
    logAudit(st, req.requester, `إرسال طلب موافقة للأدمن: ${req.actionLabel}`, req.id);
    return req;
  }

  function resolveApprovalRequest(st, reqId, decision, adminActor, adminNote = '') {
    const req = (st.approvalRequests || []).find(r => r.id === reqId);
    if (!req || req.status !== 'PENDING') return null;
    const now = new Date();
    const ts = now.toISOString().slice(0, 10) + ' ' + now.toTimeString().slice(0, 5);
    req.status = decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    req.resolvedAt = ts;
    req.resolvedBy = adminActor || 'مدير النظام';
    req.adminNote = adminNote || '';

    if (req.status === 'APPROVED') {
      const p = req.payload || {};
      if (req.actionType === 'DELETE_ORDER') {
        st.orders = (st.orders || []).filter(o => o.id !== req.targetId);
      } else if (req.actionType === 'DELETE_CLIENT') {
        st.clients = (st.clients || []).filter(c => c.studentId !== req.targetId);
      } else if (req.actionType === 'DELETE_QUOTE') {
        st.quotes = (st.quotes || []).filter(q => q.id !== req.targetId);
      } else if (req.actionType === 'DELETE_TX') {
        st.transactions = (st.transactions || []).filter(t => t.id !== req.targetId);
      } else if (req.actionType === 'DELETE_PAYLINK') {
        st.paymentLinks = (st.paymentLinks || []).filter(l => l.id !== req.targetId);
      } else if (req.actionType === 'DELETE_PROMO') {
        st.promoCodes = (st.promoCodes || []).filter(x => x.id !== req.targetId);
      } else if (req.actionType === 'DELETE_SERVICE') {
        st.services = (st.services || []).filter(x => x.id !== req.targetId);
      } else if (req.actionType === 'DELETE_TRANSLATOR') {
        st.translators = (st.translators || []).filter(x => x.id !== req.targetId);
      } else if (req.actionType === 'DELETE_INVENTORY') {
        st.inventory = (st.inventory || []).filter(x => x.id !== req.targetId);
      } else if (req.actionType === 'APPLY_MANUAL_DISCOUNT') {
        const ord = (st.orders || []).find(o => o.id === (p.orderId || req.targetId));
        if (ord) {
          const d = Math.max(0, Number(p.discountAmount || 0));
          ord.discount = Number(ord.discount || 0) + d;
          ord.totalAmount = Math.max(0, Number(ord.totalAmount || 0) - d);
          ord.remainingAmount = Math.max(0, ord.totalAmount - Number(ord.paidAmount || 0));
          ord.paymentStatus = ord.remainingAmount === 0 ? 'PAID' : (ord.paidAmount > 0 ? 'PARTIAL' : 'UNPAID');
          ord.timeline = ord.timeline || [];
          ord.timeline.push({ at: ts, stage: ord.stage, by: adminActor, note: `اعتماد خصم استثنائي ${d} ج.م بناءً على طلب ${req.requester}` });
        }
      } else if (req.actionType === 'APPROVE_PAYMENT') {
        const payReq = (st.paymentRequests || []).find(x => x.id === req.targetId);
        if (payReq && payReq.status === 'PENDING') {
          payReq.status = 'APPROVED';
          if (payReq.orderId || payReq.orderCode) {
            recordOrderPayment(st, payReq.orderId || payReq.orderCode, payReq.amount, payReq.method || 'تحويل', `اعتماد تحويل (${payReq.transferNumber})`, adminActor);
          }
        }
      }
      logAudit(st, adminActor, `موافقة وتنفيذ طلب (${req.actionLabel})`, req.id);
    } else {
      logAudit(st, adminActor, `رفض طلب (${req.actionLabel})`, req.id);
    }
    return req;
  }

  /* ================= STAFF TIMED/ONE-TIME PASSWORD & CREDENTIALS ENGINE ================= */
  function needsPasswordChange(sub) {
    if (!sub) return { required: false, reason: '' };
    if (sub.mustChangePasswordOnce) return { required: true, reason: 'ONCE' };
    if (Number(sub.passwordExpiresAt || 0) > 0 && Date.now() >= Number(sub.passwordExpiresAt)) {
      return { required: true, reason: 'EXPIRED' };
    }
    return { required: false, reason: '' };
  }

  function updateStaffCredentials(st, currentUsername, newUsername, newPassword) {
    const sub = (st.subAdmins || []).find(s => s.username.toLowerCase() === String(currentUsername || '').toLowerCase());
    if (!sub) return { ok: false, error: 'لم يتم العثور على حساب الموظف.' };
    const cleanUser = String(newUsername || sub.username).trim();
    const cleanPass = String(newPassword || '').trim();
    if (cleanUser.length < 3) return { ok: false, error: 'اسم المستخدم يجب أن لا يقل عن 3 أحرف.' };
    if (cleanUser.toLowerCase() === 'everest-demo') return { ok: false, error: 'اسم المستخدم محجوز لمدير النظام.' };
    const conflict = (st.subAdmins || []).find(s => s.id !== sub.id && s.username.toLowerCase() === cleanUser.toLowerCase());
    if (conflict) return { ok: false, error: 'اسم المستخدم مستخدم بالفعل لموظف آخر.' };
    if (cleanPass && cleanPass.length < 4) return { ok: false, error: 'كلمة المرور يجب أن تكون 4 أحرف على الأقل.' };

    const oldUser = sub.username;
    sub.username = cleanUser;
    if (cleanPass) {
      sub.password = cleanPass;
      sub.mustChangePasswordOnce = false;
      sub.passwordChangedCount = Number(sub.passwordChangedCount || 0) + 1;
      sub.lastPasswordChangeAt = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const mins = Number(sub.passwordExpiryMinutes || 0);
      sub.passwordExpiresAt = mins > 0 ? (Date.now() + mins * 60 * 1000) : 0;
    }

    logAudit(st, cleanUser, `تحديث بيانات دخول الموظف (${oldUser}${oldUser !== cleanUser ? ' → ' + cleanUser : ''})`, sub.id);
    return { ok: true, sub };
  }

  /* ================= REAL PAYMENT SESSION, AUTO-VERIFY, CLOUD SYNC & MULTI-TURN AI ================= */
  async function initiateRealPaymentSession(opts) {
    if (window.location.protocol.startsWith('http')) {
      try {
        const res = await fetch('/api/payments/create-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(opts)
        });
        return await res.json();
      } catch (err) {
        return { live: false, error: err.message };
      }
    }
    return { live: false, needsConfig: true, message: 'شغّل الخادم (node server.js) وأضف مفاتيح الدفع الحقيقية في .env.' };
  }

  async function verifyPaymentAutomatically(payload) {
    if (window.location.protocol.startsWith('http')) {
      try {
        const res = await fetch('/api/payments/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.verified) {
          await initServerSync();
        }
        return data;
      } catch (err) {
        return { verified: false, error: err.message };
      }
    }
    // Offline fallback
    const st = getState();
    const res = executeGatewayPayment(st, payload);
    if (res.ok) {
      setState(st);
      return { verified: true, verificationCode: 'VER-LOCAL-' + Date.now().toString().slice(-6), gatewayRef: res.gatewayRef, verifySource: 'EVEREST Local Auto-Verify' };
    }
    return { verified: false, message: res.error || 'تعذر التحقق من الدفع' };
  }

  async function testCloudBridge(cfg) {
    if (!window.location.protocol.startsWith('http')) return { ok: false, error: 'يتطلب تشغيل الخادم (node server.js).' };
    try {
      const res = await fetch('/api/cloud/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfg)
      });
      return await res.json();
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  async function syncCloudBridgeNow() {
    if (!window.location.protocol.startsWith('http')) return { ok: false, error: 'يتطلب تشغيل الخادم (node server.js).' };
    try {
      const res = await fetch('/api/cloud/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      return await res.json();
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }

  function runClientInteractiveAi(prompt, mode = 'GENERAL', history = []) {
    const st = getState();
    const p = String(prompt || '').toLowerCase();
    const prevText = (history || []).slice(-2).map(h => h.text || '').join(' ').toLowerCase();
    const orders = st.orders || [];
    const clients = st.clients || [];
    const translators = st.translators || [];
    const txs = st.transactions || [];
    const cfg = st.pricingConfig || { basePer100Words: 95, wordsPerPage: 250, stampFee: 150, notaryFee: 250, currencyRates: { EGP: 1, USD: 50, SAR: 13.3, EUR: 54, AED: 13.6 } };
    const activeOrders = orders.filter(o => !['DELIVERED', 'CANCELLED'].includes(o.stage));
    const unpaid = orders.filter(o => Number(o.remainingAmount) > 0 && o.stage !== 'CANCELLED');

    const codeMatch = String(prompt || '').match(/EV-\d{4}-\d+/i);
    if (codeMatch && mode !== 'WHATSAPP' && !/واتس|رسال|تذكير/.test(p)) {
      const ord = orders.find(o => o.trackingCode.toUpperCase() === codeMatch[0].toUpperCase());
      if (ord) {
        return {
          ok: true, engine: 'EVEREST Interactive AI (Local Live)',
          suggestedActions: [{ label: '💬 صياغة واتساب للطلب', prompt: `اكتب رسالة واتساب للعميل عن الطلب ${ord.trackingCode}` }],
          reply: `🔎 **نتيجة البحث الفوري عن الطلب ${ord.trackingCode}:**\n• **العميل:** ${ord.clientName} (${ord.clientPhone || 'بدون هاتف'})\n• **المستند:** ${ord.title} (${ord.serviceType})\n• **اللغات والحجم:** ${ord.sourceLang} ← ${ord.targetLang} (${ord.pageCount} صفحات)\n• **المرحلة:** **${ord.stage}** | **المترجم:** ${ord.translatorName || 'غير مسند'}\n• **الموعد:** ${ord.dueDate}\n• **المالية:** الإجمالي **${Number(ord.totalAmount).toLocaleString('ar-EG')} ج.م** | المتبقي: **${Number(ord.remainingAmount).toLocaleString('ar-EG')} ج.م**`
        };
      }
    }

    if (/^ترجم|ترجملي|معنى|بالانجليز|بالإنجليزية|بالألماني|translate/.test(p)) {
      const glossary = [
        [/شهادة ميلاد|birth/i, 'Birth Certificate — Geburtsurkunde (DE)'],
        [/قيد عائلي|family/i, 'Family Registry Extract — Familienregisterauszug (DE)'],
        [/عقد زواج|marriage/i, 'Marriage Certificate — Heiratsurkunde (DE)'],
        [/شهادة تخرج|graduation/i, 'Graduation Certificate — Abschlusszeugnis (DE)'],
        [/سجل تجاري|commercial/i, 'Commercial Register Extract — Handelsregisterauszug (DE)'],
        [/بطاقة ضريبية|tax/i, 'Tax Registration Card — Steuerkarte (DE)'],
        [/توكيل|power of attorney/i, 'Official Power of Attorney (POA) — Vollmacht (DE)'],
        [/فيش|جنائي|criminal/i, 'Criminal Record Certificate — Führungszeugnis (DE)']
      ];
      const hits = glossary.filter(([rx]) => rx.test(prompt));
      if (hits.length) {
        return {
          ok: true, engine: 'EVEREST Certified Legal Glossary AI',
          reply: `🌐 **المصطلح الرسمي المعتمد للسفارات:**\n${hits.map(([, txt]) => `• **${txt}**`).join('\n')}\n\n💡 يُراعى مطابقة تهجئة الأسماء حرفياً مع جواز السفر.`
        };
      }
    }

    if ((/دولار|ريال|يورو|درهم|usd|sar|eur|aed/.test(p) || /خصم\s*\d+%/.test(p)) && /الإجمالي القياسي|تحليل التسعير/.test(prevText) && !/صفح|ورق|كلم/.test(p)) {
      const prevTotalMatch = (history || []).slice(-2).map(h => h.text || '').join(' ').match(/(\d[\d,٬]*)\s*ج\.م/);
      const baseEgp = prevTotalMatch ? Number(prevTotalMatch[1].replace(/[,٬]/g, '')) : 1000;
      const rates = cfg.currencyRates || { USD: 50, SAR: 13.3, EUR: 54, AED: 13.6 };
      const discMatch = p.match(/خصم\s*(\d+)/);
      const discPct = discMatch ? Math.min(50, Number(discMatch[1])) : 0;
      const afterDisc = Math.round(baseEgp * (1 - discPct / 100));
      return {
        ok: true, engine: 'EVEREST Interactive AI (Follow-Up Memory)',
        reply: `💱 **تحديث عرض السعر السابق (${baseEgp.toLocaleString('ar-EG')} ج.م${discPct ? ` بعد خصم ${discPct}% = ${afterDisc.toLocaleString('ar-EG')} ج.م` : ''}):**\n• **بالدولار (USD):** **\$${(afterDisc / (rates.USD || 50)).toFixed(2)}**\n• **بالريال السعودي (SAR):** **${Math.ceil(afterDisc / (rates.SAR || 13.3))} ر.س**\n• **باليورو (EUR):** **€${(afterDisc / (rates.EUR || 54)).toFixed(2)}**\n• **بالدرهم الإماراتي (AED):** **${Math.ceil(afterDisc / (rates.AED || 13.6))} د.إ**`
      };
    }

    if (mode === 'QUOTE' || /سعر|كام|تكل[فف]|صفح|ورق|كلم|عرض سعر|quote|price|حساب/.test(p)) {
      const numMatch = String(prompt || '').match(/(\d+)/);
      const pages = numMatch ? Math.max(1, parseInt(numMatch[1], 10)) : 3;
      const isPages = !/كلم|word/.test(p);
      const countPages = isPages ? pages : Math.max(1, Math.ceil(pages / (cfg.wordsPerPage || 250)));
      const words = isPages ? countPages * (cfg.wordsPerPage || 250) : pages;
      let lang = 'الإنجليزية', langMult = 1.0;
      if (/ألمان|المان|german/.test(p)) { lang = 'الألمانية'; langMult = 1.3; }
      else if (/فرنس|french/.test(p)) { lang = 'الفرنسية'; langMult = 1.2; }
      else if (/إيطال|ايطال|italian/.test(p)) { lang = 'الإيطالية'; langMult = 1.25; }
      let svc = 'ترجمة وثائق معتمدة', svcMult = 1.0;
      if (/قانون|عقد|محكم|توكيل|legal/.test(p)) { svc = 'ترجمة قانونية وعقود'; svcMult = 1.25; }
      else if (/طب|تحليل|مرض|medical/.test(p)) { svc = 'ترجمة طبية وتقارير'; svcMult = 1.35; }
      let urg = 'عادي (2-3 أيام)', urgMult = 1.0;
      if (/عاجل|النهارده|8 ساع|urgent/.test(p)) { urg = 'عاجل (خلال 8 ساعات)'; urgMult = 1.65; }
      else if (/سريع|مستعجل|بكر|24|express/.test(p)) { urg = 'سريع (خلال 24 ساعة)'; urgMult = 1.3; }
      const hasStamp = /ختم|سفار|معتمد|رسم|stamp|embassy/.test(p);
      const hasNotary = /تصديق|خارجي|notary/.test(p);
      const sub = Math.max(cfg.minOrderPrice || 250, Math.round(((words / 100) * (cfg.basePer100Words || 95) * svcMult * langMult * urgMult) / 5) * 5);
      const fees = (hasStamp ? (cfg.stampFee || 150) : 0) + (hasNotary ? (cfg.notaryFee || 250) : 0);
      const total = sub + fees;
      const with15 = Math.round(total * 0.85);
      const bestTr = translators.find(t => t.availability === 'متاح' && (t.languages || []).includes(lang)) || translators.find(t => t.availability === 'متاح') || translators[0];
      return {
        ok: true, engine: 'EVEREST Interactive AI (Instant Quote)',
        suggestedActions: [
          { label: '➕ تسجيل كطلب جديد (POS)', action: 'OPEN_POS' },
          { label: '💱 تحويل للدولار والريال', prompt: 'احسب السعر السابق بالدولار والريال واليورو' }
        ],
        reply: `🧮 **تحليل التسعير المقترح للاستقبال:**\n• **الخدمة:** ${svc} (${lang})\n• **الحجم:** ${countPages} صفحات (~${words} كلمة) | **السرعة:** ${urg}\n• **الإجمالي القياسي:** **${total.toLocaleString('ar-EG')} ج.م**\n• **السعر بكود خصم المحترفين (EVEREST15):** **${with15.toLocaleString('ar-EG')} ج.م**\n• **أنسب مترجم متاح:** ${bestTr ? `${bestTr.name} (${bestTr.title})` : 'فريق EVEREST'}`
      };
    }

    if (mode === 'WHATSAPP' || /واتس|رد|رسال|تذكير|whatsapp/.test(p)) {
      const ord = (codeMatch ? orders.find(o => o.trackingCode.toUpperCase() === codeMatch[0].toUpperCase()) : activeOrders[0]);
      if (ord) {
        return {
          ok: true, engine: 'EVEREST Communication AI',
          reply: `💬 **رسالة جاهزة للعميل (${ord.clientName} — ${ord.trackingCode}):**\n"مساء الخير أستاذ/ة ${ord.clientName}، ملف (${ord.title}) برقم **${ord.trackingCode}** قيد التنفيذ وموعد تسليمه ${ord.dueDate}.${ord.remainingAmount > 0 ? ` المتبقي ${ord.remainingAmount} ج.م ويمكن سداده عبر رابط الدفع التلقائي.` : ' مسدد بالكامل.'} يسعدنا خدمتكم ✨"`
        };
      }
    }

    if (mode === 'BRIEFING' || /ملخص|اليوم|خزين|مترجم|مخزون|تقرير/.test(p)) {
      const inc = txs.filter(t => t.type === 'INCOME').reduce((s, t) => s + Number(t.amount || 0), 0);
      return {
        ok: true, engine: 'EVEREST Analytics AI',
        reply: `📋 **ملخص المؤسسة اللحظي:**\n• **الطلبات النشطة:** ${activeOrders.length} طلبات\n• **إجمالي الإيرادات:** **${inc.toLocaleString('ar-EG')} ج.م**\n• **فواتير بها متبقي:** ${unpaid.length} بإجمالي **${unpaid.reduce((s, o) => s + Number(o.remainingAmount || 0), 0).toLocaleString('ar-EG')} ج.م**\n• **المترجمون المتاحون:** ${translators.filter(t => t.availability === 'متاح').map(t => t.name).join('، ')}`
      };
    }

    return {
      ok: true, engine: 'EVEREST Interactive AI',
      suggestedActions: [
        { label: '🧮 احسب عرض سعر', prompt: 'احسب سعر 5 صفحات قانوني ألماني سريع بختم' },
        { label: '📋 ملخص المكتب', prompt: 'ملخص المكتب اليوم' }
      ],
      reply: `🤖 **مساعد EVEREST التفاعلي جاهز لخدمتك!**\nلديك **${activeOrders.length} طلبات نشطة** و **${clients.length} عملاء**.\nجرب سؤالي عن أي رقم تتبع (مثل \`EV-2026-1001\`)، أو تسعير صفحات بأي لغة وعملة، أو ترجمة مصطلحات السفارات — أو أضف مفتاح **Gemini المجاني** لتفعيل الذكاء الاصطناعي الحر الكامل!`
    };
  }

  async function askStaffAi(prompt, mode = 'GENERAL', history = []) {
    if (window.location.protocol.startsWith('http')) {
      try {
        const res = await fetch('/api/ai/assist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, mode, history })
        });
        if (res.ok) return await res.json();
      } catch {}
    }
    return runClientInteractiveAi(prompt, mode, history);
  }

  function onSync(cb) {
    syncCallbacks.push(cb);
    if (bc) bc.onmessage = () => cb();
    window.addEventListener('storage', (e) => {
      if (e.key === STORE_KEY || e.key === SESSION_KEY || e.key === ADMIN_SESSION_KEY) cb();
    });
  }

  const API = {
    EGYPT_GOVS, ORDER_STAGES, ADMIN_SECTIONS, EXPENSE_CATEGORIES,
    getState, setState, resetToDefaultState, getServerStatus, initServerSync,
    getSession, setSession, getAdminSession, setAdminSession,
    canAdminAction, submitApprovalRequest, resolveApprovalRequest,
    needsPasswordChange, updateStaffCredentials,
    validatePromoCode, calculateEstimate,
    createPaymentLink, getPaymentLinkUrl, executeGatewayPayment, initiateRealPaymentSession, verifyPaymentAutomatically,
    testCloudBridge, syncCloudBridgeNow, askStaffAi,
    getStageMeta, esc, formatMoney, formatFileSize, normalizePhone,
    generateUniqueId, generateOrderCode, logAudit, recordOrderPayment,
    playTone, generateOrderWhatsAppMessage, exportCSV, openPrintableInvoice,
    saveVaultFile, getVaultFile, downloadVaultFile, onSync
  };
  global.EverestStore = API;
  global.NovaStore = API;
})(window);
