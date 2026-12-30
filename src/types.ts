export type Lang = 'ar' | 'en';
export type Currency = 'EGP' | 'USD' | 'SAR' | 'EUR';
export type OrderStage = 'new' | 'translating' | 'review' | 'stamping' | 'ready' | 'delivered';
export type UserRole = 'guest' | 'client' | 'staff' | 'admin';
export type AppView = 'home' | 'services' | 'portal' | 'team' | 'projects' | 'about' | 'attendance' | 'pay' | 'admin';

export interface CompanyInfo {
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
  phone: string;
  whatsapp: string;
  email: string;
  addressAr: string;
  addressEn: string;
  instapayHandle: string;
  vodafoneCashNumber: string;
  bankAccountInfo: string;
  isoCert: string;
}

export interface PricingConfig {
  baseRates: Record<string, number>; // EGP per page (250 words)
  urgencyMultipliers: Record<string, number>;
  langMultipliers: Record<string, number>;
  stampFee: number;
  notaryFee: number;
  wordsPerPage: number;
  currencyRates: Record<Currency, number>; // EGP per 1 unit
  volumeTiers: Array<{ minPages: number; discountPercent: number; labelAr: string; labelEn: string }>;
}

export interface StatItem {
  value: string;
  labelAr: string;
  labelEn: string;
}

export interface FaqItem {
  qAr: string;
  qEn: string;
  aAr: string;
  aEn: string;
}

export interface ServiceItem {
  id: string;
  serviceCode?: string;
  key: string;
  category: 'certified' | 'legal' | 'medical' | 'technical' | 'financial' | 'interpreting';
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  price: number;
  unitAr: string;
  unitEn: string;
  deliveryAr: string;
  deliveryEn: string;
  image?: string;
  featuresAr?: string[];
  featuresEn?: string[];
  featured?: boolean;
  active?: boolean;
}

export interface TranslatorItem {
  id: string;
  nameAr: string;
  nameEn: string;
  specialtyAr: string;
  specialtyEn: string;
  languages: string;
  experience: string;
  rating: number;
  available: boolean;
  ratePerPage: number;
  totalEarned: number;
  totalPaid: number;
}

export interface ProjectItem {
  id: string;
  titleAr: string;
  titleEn: string;
  clientAr: string;
  clientEn: string;
  category: string;
  volumeAr: string;
  volumeEn: string;
  summaryAr: string;
  summaryEn: string;
  year: string;
}

export interface BranchItem {
  id: string;
  nameAr: string;
  nameEn: string;
  addressAr: string;
  addressEn: string;
  phone: string;
  hoursAr: string;
  hoursEn: string;
  manager: string;
  active: boolean;
  lat?: number;
  lng?: number;
  radiusMeters?: number;
}

export interface OfficeGeofenceBranch {
  branchId: string;
  branchNameAr: string;
  branchNameEn: string;
  lat: number;
  lng: number;
  radiusMeters: number;
}

export interface AttendanceGeofenceConfig {
  shiftStartTime: string;
  defaultRadiusMeters: number;
  requireGps: boolean;
  branches: OfficeGeofenceBranch[];
}

export interface TestimonialItem {
  id: string;
  ownerUid?: string;
  name: string;
  role: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface PromoCodeItem {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minAmount: number;
  active: boolean;
  uses: number;
  labelAr: string;
  labelEn: string;
}

export interface OrderTrackingItem {
  trackingCode: string;
  title: string;
  serviceType: string;
  sourceLang: string;
  targetLang: string;
  stage: OrderStage;
  progress: number;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  currency: Currency;
  requiresStamp: boolean;
  translatorName: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  trackingCode: string;
  clientCode?: string;
  ownerUid: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  title: string;
  serviceType: string;
  sourceLang: string;
  targetLang: string;
  pages: number;
  words: number;
  urgency: string;
  requiresStamp: boolean;
  requiresNotary: boolean;
  stage: OrderStage;
  progress: number;
  totalAmount: number;
  paidAmount: number;
  currency: Currency;
  promoCode?: string;
  discountAmount?: number;
  translatorId?: string;
  translatorName?: string;
  branchId?: string;
  source?: string;
  dueDate: string;
  notes?: string;
  sourceFileUrl?: string;
  sourceFileName?: string;
  sourceVisibleToClient?: boolean;
  deliverableFileUrl?: string;
  deliverableFileName?: string;
  deliverableVisibleToClient?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QuoteItem {
  id: string;
  quoteCode?: string;
  ownerUid: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  serviceType: string;
  sourceLang: string;
  targetLang: string;
  pages: number;
  words: number;
  urgency: string;
  requiresStamp: boolean;
  estimatedTotal: number;
  currency: Currency;
  notes?: string;
  status: 'pending' | 'converted' | 'archived';
  createdAt: string;
}

export interface ClientDocumentItem {
  id: string;
  docCode: string;
  title: string;
  fileName: string;
  fileUrl: string;
  category?: 'source' | 'deliverable' | 'contract' | 'id_doc' | 'other';
  uploadedAt: string;
  notes?: string;
  clientVisible?: boolean;
  clientAccessUpdatedAt?: string;
}

export interface ClientItem {
  id: string;
  clientCode: string;
  ownerUid?: string;
  name: string;
  phone: string;
  email: string;
  type: 'individual' | 'company';
  vip: boolean;
  archived?: boolean;
  archivedAt?: string;
  totalOrders: number;
  totalSpent: number;
  notes?: string;
  documents?: ClientDocumentItem[];
  createdAt: string;
}

export interface PaymentLinkItem {
  id: string;
  orderId?: string;
  orderCode: string;
  title: string;
  amount: number;
  currency: Currency;
  status: 'pending' | 'paid' | 'expired';
  gateway?: string;
  reference?: string;
  verificationCode?: string;
  promoCode?: string;
  discountAmount?: number;
  createdAt: string;
  paidAt?: string;
}

export interface TransactionItem {
  id: string;
  type: 'income' | 'expense';
  category: string;
  amount: number;
  currency: Currency;
  method: string;
  orderCode?: string;
  description: string;
  date: string;
  createdBy?: string;
}

export interface InventoryItem {
  id: string;
  nameAr: string;
  nameEn: string;
  branchId: string;
  quantity: number;
  minStock: number;
  unit: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string;
  staffUid: string;
  staffName: string;
  branchId?: string;
  branchName: string;
  date: string;
  checkIn: string;
  checkOut?: string;
  status: 'present' | 'late' | 'off_site' | 'checked_out';
  isLate?: boolean;
  locationVerified?: boolean;
  offSiteAlert?: boolean;
  checkInLat?: number;
  checkInLng?: number;
  checkInAccuracy?: number;
  distanceMeters?: number;
  allowedRadiusMeters?: number;
  checkOutLat?: number;
  checkOutLng?: number;
  checkOutDistanceMeters?: number;
  checkOutLocationVerified?: boolean;
  notes?: string;
}

export interface StaffReportItem {
  id: string;
  reportCode: string;
  staffUid: string;
  staffName: string;
  staffTitle?: string;
  branchName: string;
  date: string;
  shiftStatus?: string;
  locationVerified?: boolean;
  title: string;
  completedTasks: string;
  ordersHandled?: number;
  clientUpdates?: string;
  issuesOrNotes?: string;
  status: 'submitted' | 'reviewed' | 'approved';
  adminReply?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ApprovalRequestItem {
  id: string;
  requesterUid: string;
  requesterName: string;
  actionType: string;
  targetCollection?: string;
  targetId?: string;
  summary: string;
  payload?: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  actorName: string;
  action: string;
  entity: string;
  details: string;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  targetUid: string;
  title: string;
  message: string;
  kind: string;
  isRead: boolean;
  createdAt: string;
}

export interface RoleGrantItem {
  uid: string;
  email: string;
  name: string;
  title?: string;
  branchId?: string;
  grantedAt: string;
}

export type StaffPermissionKey =
  | 'dashboard'
  | 'pos'
  | 'workflow'
  | 'quotes'
  | 'ai'
  | 'clients'
  | 'documents'
  | 'services'
  | 'translators'
  | 'approvals'
  | 'payments'
  | 'promos'
  | 'finance'
  | 'inventory'
  | 'pricing'
  | 'cms'
  | 'attendance'
  | 'reports'
  | 'notifications'
  | 'canDelete'
  | 'canApprove';

export type StaffPermissions = Record<StaffPermissionKey, boolean>;

export interface StaffAccountPublic {
  id: string;
  username: string;
  fullName: string;
  title: string;
  branchName: string;
  isSuperAdmin: boolean;
  active: boolean;
  mustChangePassword?: boolean;
  passwordUpdatedAt?: string;
  permissions: StaffPermissions;
  createdAt: string;
  lastLoginAt?: string;
}

export interface StaffSession {
  token: string;
  account: StaffAccountPublic;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'error' | 'info';
}
