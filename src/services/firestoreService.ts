import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, SUPER_ADMIN_EMAIL } from '../firebase';
import {
  DEFAULT_BRANCHES,
  DEFAULT_COMPANY,
  DEFAULT_FAQS,
  DEFAULT_PRICING,
  DEFAULT_PROJECTS,
  DEFAULT_PROMOS,
  DEFAULT_SERVICES,
  DEFAULT_STATS,
  DEFAULT_TESTIMONIALS,
  DEFAULT_TRANSLATORS,
  SEED_CLIENTS,
  SEED_INVENTORY,
  SEED_ORDERS,
  SEED_PAYMENT_LINKS,
  SEED_QUOTES,
  SEED_TRACKING,
  SEED_TRANSACTIONS,
} from '../data/seedData';
import type {
  ApprovalRequestItem,
  AttendanceRecord,
  AuditLogItem,
  BranchItem,
  ClientItem,
  CompanyInfo,
  FaqItem,
  InventoryItem,
  NotificationItem,
  OrderItem,
  OrderTrackingItem,
  PaymentLinkItem,
  PricingConfig,
  ProjectItem,
  PromoCodeItem,
  QuoteItem,
  RoleGrantItem,
  ServiceItem,
  StatItem,
  TestimonialItem,
  TransactionItem,
  TranslatorItem,
  UserRole,
} from '../types';

export function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export function buildTrackingProjection(order: OrderItem): OrderTrackingItem {
  return {
    trackingCode: order.trackingCode,
    title: order.title,
    serviceType: order.serviceType || 'certified',
    sourceLang: order.sourceLang || 'ar',
    targetLang: order.targetLang || 'en',
    stage: order.stage,
    progress: order.progress,
    dueDate: order.dueDate || '',
    totalAmount: order.totalAmount,
    paidAmount: order.paidAmount,
    remainingAmount: Math.max(0, order.totalAmount - order.paidAmount),
    currency: order.currency || 'EGP',
    requiresStamp: Boolean(order.requiresStamp),
    translatorName: order.translatorName || '',
    updatedAt: order.updatedAt || new Date().toISOString(),
  };
}

export async function resolveUserRole(uid: string, email: string | null): Promise<UserRole> {
  if (email && email.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
    return 'admin';
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', uid));
    if (adminSnap.exists()) return 'admin';
    const staffSnap = await getDoc(doc(db, 'staff', uid));
    if (staffSnap.exists()) return 'staff';
  } catch {
    // Fallback to client role if role lookup is restricted
  }
  return 'client';
}

export async function upsertUserProfile(uid: string, displayName: string, email: string, phone?: string) {
  try {
    await setDoc(
      doc(db, 'users', uid),
      stripUndefined({
        uid,
        displayName: displayName || 'EVEREST Client',
        email,
        phone: phone || '',
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export interface PublicCatalogBundle {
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
}

export async function loadPublicCatalog(): Promise<PublicCatalogBundle> {
  const result: PublicCatalogBundle = {
    company: DEFAULT_COMPANY,
    pricing: DEFAULT_PRICING,
    stats: DEFAULT_STATS,
    faqs: DEFAULT_FAQS,
    services: DEFAULT_SERVICES,
    translators: DEFAULT_TRANSLATORS,
    projects: DEFAULT_PROJECTS,
    branches: DEFAULT_BRANCHES,
    testimonials: DEFAULT_TESTIMONIALS,
    promos: DEFAULT_PROMOS,
  };

  try {
    const [cfgSnap, srvSnap, trSnap, prjSnap, brSnap, revSnap, prmSnap] = await Promise.all([
      getDocs(query(collection(db, 'publicConfig'), limit(20))),
      getDocs(query(collection(db, 'services'), limit(50))),
      getDocs(query(collection(db, 'translators'), limit(50))),
      getDocs(query(collection(db, 'projects'), limit(50))),
      getDocs(query(collection(db, 'branches'), limit(30))),
      getDocs(query(collection(db, 'testimonials'), limit(50))),
      getDocs(query(collection(db, 'promoCodes'), limit(50))),
    ]);

    cfgSnap.forEach((d) => {
      const data = d.data() as { kind?: string; payload?: unknown };
      if (data.kind === 'company' && data.payload) result.company = data.payload as CompanyInfo;
      if (data.kind === 'pricing' && data.payload) result.pricing = data.payload as PricingConfig;
      if (data.kind === 'stats' && data.payload) result.stats = (data.payload as { items: StatItem[] }).items || DEFAULT_STATS;
      if (data.kind === 'faqs' && data.payload) result.faqs = (data.payload as { items: FaqItem[] }).items || DEFAULT_FAQS;
    });

    if (!srvSnap.empty) result.services = srvSnap.docs.map((d) => d.data() as ServiceItem);
    if (!trSnap.empty) result.translators = trSnap.docs.map((d) => d.data() as TranslatorItem);
    if (!prjSnap.empty) result.projects = prjSnap.docs.map((d) => d.data() as ProjectItem);
    if (!brSnap.empty) result.branches = brSnap.docs.map((d) => d.data() as BranchItem);
    if (!revSnap.empty) result.testimonials = revSnap.docs.map((d) => d.data() as TestimonialItem);
    if (!prmSnap.empty) result.promos = prmSnap.docs.map((d) => d.data() as PromoCodeItem);
  } catch (err) {
    console.warn('Using bundled catalog fallback:', err);
  }

  return result;
}

export async function lookupTrackingCode(code: string): Promise<OrderTrackingItem | null> {
  const clean = code.trim().toUpperCase();
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'orderTracking', clean));
    if (snap.exists()) return snap.data() as OrderTrackingItem;
  } catch (err) {
    console.warn('Tracking lookup fallback check:', err);
  }
  const fallback = SEED_TRACKING.find((t) => t.trackingCode.toUpperCase() === clean);
  return fallback || null;
}

export async function fetchMyOrders(uid: string): Promise<OrderItem[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'orders'), where('ownerUid', '==', uid), limit(100))
    );
    return snap.docs
      .map((d) => d.data() as OrderItem)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'orders');
  }
}

export async function createOrderWithTracking(order: OrderItem): Promise<void> {
  const tracking = buildTrackingProjection(order);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', order.id), stripUndefined(order as unknown as Record<string, unknown>));
    batch.set(doc(db, 'orderTracking', order.trackingCode), stripUndefined(tracking as unknown as Record<string, unknown>));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `orders/${order.id}`);
  }
}

export async function updateOrderWithTracking(order: OrderItem): Promise<void> {
  const tracking = buildTrackingProjection(order);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', order.id), stripUndefined(order as unknown as Record<string, unknown>));
    batch.set(doc(db, 'orderTracking', order.trackingCode), stripUndefined(tracking as unknown as Record<string, unknown>));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
  }
}

export async function updateOrderClientAttachment(
  orderId: string,
  sourceFileUrl: string,
  sourceFileName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      sourceFileUrl,
      sourceFileName,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
  }
}

export async function deleteOrderWithTracking(orderId: string, trackingCode: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'orders', orderId));
    batch.delete(doc(db, 'orderTracking', trackingCode));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `orders/${orderId}`);
  }
}

export async function createQuote(quote: QuoteItem): Promise<void> {
  try {
    await setDoc(doc(db, 'quotes', quote.id), stripUndefined(quote as unknown as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `quotes/${quote.id}`);
  }
}

export async function createTestimonial(item: TestimonialItem): Promise<void> {
  try {
    await setDoc(doc(db, 'testimonials', item.id), stripUndefined(item as unknown as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `testimonials/${item.id}`);
  }
}

export async function getPaymentLink(linkId: string): Promise<PaymentLinkItem | null> {
  try {
    const snap = await getDoc(doc(db, 'paymentLinks', linkId));
    if (snap.exists()) return snap.data() as PaymentLinkItem;
  } catch (err) {
    console.warn('Payment link lookup error:', err);
  }
  return SEED_PAYMENT_LINKS.find((l) => l.id === linkId) || null;
}

export async function createPaymentLink(link: PaymentLinkItem): Promise<void> {
  try {
    await setDoc(doc(db, 'paymentLinks', link.id), stripUndefined(link as unknown as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `paymentLinks/${link.id}`);
  }
}

export async function settlePaymentLink(
  linkId: string,
  updates: {
    status: 'paid';
    paidAt: string;
    gateway: string;
    reference: string;
    verificationCode: string;
    promoCode?: string;
    discountAmount?: number;
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'paymentLinks', linkId), stripUndefined(updates as unknown as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `paymentLinks/${linkId}`);
  }
}

// ------------------------------------------------------------------
// Staff & Admin Operational Collections
// ------------------------------------------------------------------
export interface AdminDataBundle {
  orders: OrderItem[];
  quotes: QuoteItem[];
  clients: ClientItem[];
  paymentLinks: PaymentLinkItem[];
  transactions: TransactionItem[];
  inventory: InventoryItem[];
  attendance: AttendanceRecord[];
  approvals: ApprovalRequestItem[];
  auditLogs: AuditLogItem[];
  notifications: NotificationItem[];
  admins: RoleGrantItem[];
  staff: RoleGrantItem[];
}

export async function loadAdminOperationalData(role: UserRole, uid: string): Promise<AdminDataBundle> {
  try {
    const [
      ordersSnap,
      quotesSnap,
      clientsSnap,
      linksSnap,
      txSnap,
      invSnap,
      attSnap,
      appSnap,
      auditSnap,
      notifSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'orders'), limit(150))),
      getDocs(query(collection(db, 'quotes'), limit(100))),
      getDocs(query(collection(db, 'clients'), limit(150))),
      getDocs(query(collection(db, 'paymentLinks'), limit(100))),
      getDocs(query(collection(db, 'transactions'), limit(150))),
      getDocs(query(collection(db, 'inventory'), limit(100))),
      getDocs(query(collection(db, 'attendance'), limit(150))),
      role === 'admin'
        ? getDocs(query(collection(db, 'approvals'), limit(100)))
        : getDocs(query(collection(db, 'approvals'), where('requesterUid', '==', uid), limit(100))),
      getDocs(query(collection(db, 'auditLogs'), limit(100))),
      role === 'admin'
        ? getDocs(query(collection(db, 'notifications'), limit(100)))
        : getDocs(query(collection(db, 'notifications'), where('targetUid', 'in', ['ALL', uid]), limit(100))),
    ]);

    let admins: RoleGrantItem[] = [];
    let staff: RoleGrantItem[] = [];
    if (role === 'admin') {
      const [aSnap, sSnap] = await Promise.all([
        getDocs(query(collection(db, 'admins'), limit(50))),
        getDocs(query(collection(db, 'staff'), limit(100))),
      ]);
      admins = aSnap.docs.map((d) => d.data() as RoleGrantItem);
      staff = sSnap.docs.map((d) => d.data() as RoleGrantItem);
    }

    return {
      orders: ordersSnap.docs.map((d) => d.data() as OrderItem).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      quotes: quotesSnap.docs.map((d) => d.data() as QuoteItem).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      clients: clientsSnap.docs.map((d) => d.data() as ClientItem),
      paymentLinks: linksSnap.docs.map((d) => d.data() as PaymentLinkItem).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      transactions: txSnap.docs.map((d) => d.data() as TransactionItem).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      inventory: invSnap.docs.map((d) => d.data() as InventoryItem),
      attendance: attSnap.docs.map((d) => d.data() as AttendanceRecord).sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      approvals: appSnap.docs.map((d) => d.data() as ApprovalRequestItem).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      auditLogs: auditSnap.docs.map((d) => d.data() as AuditLogItem).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      notifications: notifSnap.docs.map((d) => d.data() as NotificationItem).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      admins,
      staff,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_bundle');
  }
}

export async function saveEntity(colName: string, id: string, data: Record<string, unknown>): Promise<void> {
  try {
    await setDoc(doc(db, colName, id), stripUndefined(data));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${colName}/${id}`);
  }
}

export async function removeEntity(colName: string, id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, colName, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
  }
}

export async function savePublicConfig(kind: string, payload: Record<string, unknown>): Promise<void> {
  try {
    await setDoc(doc(db, 'publicConfig', kind), {
      kind,
      payload,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `publicConfig/${kind}`);
  }
}

export async function recordAuditLog(log: AuditLogItem): Promise<void> {
  try {
    await setDoc(doc(db, 'auditLogs', log.id), stripUndefined(log as unknown as Record<string, unknown>));
  } catch (err) {
    console.warn('Audit log skipped:', err);
  }
}

export async function seedInitialEnterpriseDatabase(adminUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    const now = new Date().toISOString();

    batch.set(doc(db, 'publicConfig', 'company'), { kind: 'company', payload: DEFAULT_COMPANY, updatedAt: now });
    batch.set(doc(db, 'publicConfig', 'pricing'), { kind: 'pricing', payload: DEFAULT_PRICING, updatedAt: now });
    batch.set(doc(db, 'publicConfig', 'stats'), { kind: 'stats', payload: { items: DEFAULT_STATS }, updatedAt: now });
    batch.set(doc(db, 'publicConfig', 'faqs'), { kind: 'faqs', payload: { items: DEFAULT_FAQS }, updatedAt: now });

    DEFAULT_SERVICES.forEach((s) => batch.set(doc(db, 'services', s.id), stripUndefined(s as unknown as Record<string, unknown>)));
    DEFAULT_TRANSLATORS.forEach((t) => batch.set(doc(db, 'translators', t.id), stripUndefined(t as unknown as Record<string, unknown>)));
    DEFAULT_PROJECTS.forEach((p) => batch.set(doc(db, 'projects', p.id), stripUndefined(p as unknown as Record<string, unknown>)));
    DEFAULT_BRANCHES.forEach((b) => batch.set(doc(db, 'branches', b.id), stripUndefined(b as unknown as Record<string, unknown>)));
    DEFAULT_PROMOS.forEach((p) => batch.set(doc(db, 'promoCodes', p.id), stripUndefined(p as unknown as Record<string, unknown>)));
    DEFAULT_TESTIMONIALS.forEach((t) =>
      batch.set(doc(db, 'testimonials', t.id), stripUndefined({ ...t, ownerUid: adminUid } as unknown as Record<string, unknown>))
    );

    SEED_ORDERS.forEach((o) => {
      batch.set(doc(db, 'orders', o.id), stripUndefined(o as unknown as Record<string, unknown>));
      batch.set(doc(db, 'orderTracking', o.trackingCode), stripUndefined(buildTrackingProjection(o) as unknown as Record<string, unknown>));
    });
    SEED_CLIENTS.forEach((c) => batch.set(doc(db, 'clients', c.id), stripUndefined(c as unknown as Record<string, unknown>)));
    SEED_QUOTES.forEach((q) => batch.set(doc(db, 'quotes', q.id), stripUndefined(q as unknown as Record<string, unknown>)));
    SEED_PAYMENT_LINKS.forEach((l) => batch.set(doc(db, 'paymentLinks', l.id), stripUndefined(l as unknown as Record<string, unknown>)));
    SEED_TRANSACTIONS.forEach((t) => batch.set(doc(db, 'transactions', t.id), stripUndefined(t as unknown as Record<string, unknown>)));
    SEED_INVENTORY.forEach((i) => batch.set(doc(db, 'inventory', i.id), stripUndefined(i as unknown as Record<string, unknown>)));

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedInitialEnterpriseDatabase');
  }
}
