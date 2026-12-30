import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const AUTH_STORE_PATH = path.resolve(DATA_DIR, 'staff-auth.json');
const OPS_STORE_PATH = path.resolve(DATA_DIR, 'office-ops.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_EXTENSIONS = new Set(['pdf', 'doc', 'docx', 'txt', 'jpg', 'jpeg', 'png', 'webp', 'xlsx', 'xls', 'csv']);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15MB per document sheet
const uploadAttempts = new Map<string, number[]>();

// Session signing key. Production must use a stable, externally managed secret.
const configuredSessionSecret = (process.env.SESSION_SECRET || '').trim();
if (process.env.NODE_ENV === 'production' && configuredSessionSecret.length < 64) {
  throw new Error('SESSION_SECRET must be configured with at least 64 characters in production.');
}
const SESSION_SECRET = configuredSessionSecret || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const SUPER_ADMIN_EMAIL = 'mohammefothman@gmail.com';
const PRIMARY_ADMIN_USERNAME = 'admin';
const DEFAULT_ADMIN_USERNAME = (process.env.ADMIN_USERNAME || PRIMARY_ADMIN_USERNAME).trim();

function loadFirebaseWebApiKey(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        return parsed.apiKey.trim();
      }
    }
  } catch {
    // ignore missing config
  }
  return '';
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

const PERMISSION_KEYS = [
  'dashboard',
  'pos',
  'workflow',
  'quotes',
  'ai',
  'clients',
  'documents',
  'services',
  'translators',
  'approvals',
  'payments',
  'promos',
  'finance',
  'inventory',
  'pricing',
  'cms',
  'attendance',
  'reports',
  'notifications',
  'canDelete',
  'canApprove',
] as const;

type PermKey = (typeof PERMISSION_KEYS)[number];
type PermMap = Record<PermKey, boolean>;

interface StoredStaffAccount {
  id: string;
  username: string;
  fullName: string;
  title: string;
  branchName: string;
  isSuperAdmin: boolean;
  active: boolean;
  mustChangePassword?: boolean;
  passwordUpdatedAt?: string;
  permissions: PermMap;
  salt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
}

interface AuthStoreData {
  adminClaimed: boolean;
  accounts: StoredStaffAccount[];
}

function allPermissions(val: boolean): PermMap {
  const map = {} as PermMap;
  for (const k of PERMISSION_KEYS) map[k] = val;
  return map;
}

function sanitizePermissions(raw: unknown, isSuperAdmin: boolean): PermMap {
  if (isSuperAdmin) return allPermissions(true);
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const map = {} as PermMap;
  for (const k of PERMISSION_KEYS) {
    map[k] = Boolean(src[k]);
  }
  return map;
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPasswordHash(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function timingSafeStringEquals(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function normalizeUsername(u: string): string {
  return u
    .trim()
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeArabicDigits(val: string): string {
  return val
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function isSuperAdminAlias(username: string): boolean {
  const norm = normalizeUsername(username);
  const aliases = new Set(
    [
      DEFAULT_ADMIN_USERNAME,
      PRIMARY_ADMIN_USERNAME,
      'admin',
      'محمد عثمان',
      'mohammed othman',
      'mohamed othman',
      SUPER_ADMIN_EMAIL,
    ].map(normalizeUsername)
  );
  return aliases.has(norm);
}

function passwordMatchesSecret(input: string, secret: string): boolean {
  if (timingSafeStringEquals(input, secret)) return true;
  const trimmedSecret = secret.trim();
  if (!trimmedSecret) return false;
  if (timingSafeStringEquals(input.trim(), trimmedSecret)) return true;
  const normalizedInput = normalizeArabicDigits(input.trim());
  const normalizedSecret = normalizeArabicDigits(trimmedSecret);
  return timingSafeStringEquals(normalizedInput, normalizedSecret);
}

function verifyPasswordHashWithDigitsFallback(password: string, salt: string, expectedHash: string): boolean {
  if (verifyPasswordHash(password, salt, expectedHash)) return true;
  const normalized = normalizeArabicDigits(password);
  if (normalized !== password && verifyPasswordHash(normalized, salt, expectedHash)) return true;
  return false;
}

function readAuthStore(): AuthStoreData {
  try {
    if (fs.existsSync(AUTH_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(AUTH_STORE_PATH, 'utf8')) as AuthStoreData;
      if (parsed && Array.isArray(parsed.accounts)) return parsed;
    }
  } catch (err) {
    console.error('Failed to read auth store:', err);
  }
  return { adminClaimed: false, accounts: [] };
}

function writeAuthStore(data: AuthStoreData): void {
  const tmpPath = `${AUTH_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, AUTH_STORE_PATH);
}

function toPublicAccount(acc: StoredStaffAccount) {
  return {
    id: acc.id,
    username: acc.username,
    fullName: acc.fullName,
    title: acc.title,
    branchName: acc.branchName,
    isSuperAdmin: acc.isSuperAdmin,
    active: acc.active,
    mustChangePassword: Boolean(acc.mustChangePassword),
    passwordUpdatedAt: acc.passwordUpdatedAt,
    permissions: acc.isSuperAdmin ? allPermissions(true) : acc.permissions,
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
  };
}

function signSessionToken(accountId: string, isSuperAdmin: boolean): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: accountId,
      adm: isSuperAdmin,
      exp: Date.now() + TOKEN_TTL_MS,
      jti: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { sub: string; adm: boolean; exp: number } | null {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    if (!timingSafeStringEquals(sig, expected)) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      adm?: boolean;
      exp?: number;
      scope?: string;
    };
    if (decoded.scope === 'files:read') return null; // Never accept read-only file tokens as session tokens
    if (!decoded.sub || !decoded.exp || decoded.exp < Date.now()) return null;
    return { sub: decoded.sub, adm: Boolean(decoded.adm), exp: decoded.exp };
  } catch {
    return null;
  }
}

function signFileViewToken(accountId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: accountId,
      scope: 'files:read',
      exp: Date.now() + TOKEN_TTL_MS,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`fv:${payload}`).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyFileViewToken(token: string): boolean {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`fv:${payload}`).digest('base64url');
    if (!timingSafeStringEquals(sig, expected)) return false;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      scope?: string;
      exp?: number;
    };
    return Boolean(decoded.sub && decoded.scope === 'files:read' && decoded.exp && decoded.exp > Date.now());
  } catch {
    return false;
  }
}

// Simple sliding-window login rate limiter (15 attempts / 10 minutes per IP)
const loginAttempts = new Map<string, number[]>();
function isLoginRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const recent = (loginAttempts.get(ip) || []).filter((ts) => now - ts < windowMs);
  loginAttempts.set(ip, recent);
  return recent.length >= 15;
}
function recordLoginFailure(ip: string): void {
  const list = loginAttempts.get(ip) || [];
  list.push(Date.now());
  loginAttempts.set(ip, list.slice(-20));
}

const paymentAttempts = new Map<string, number[]>();
function isPaymentRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (paymentAttempts.get(ip) || []).filter((ts) => now - ts < 10 * 60 * 1000);
  paymentAttempts.set(ip, recent);
  return recent.length >= 15;
}
function recordPaymentAttempt(ip: string): void {
  const recent = (paymentAttempts.get(ip) || []).filter((ts) => Date.now() - ts < 10 * 60 * 1000);
  recent.push(Date.now());
  paymentAttempts.set(ip, recent);
}

// Operational Server Store (for Username/Password Admin & Staff sessions)
const ALLOWED_OPS_COLLECTIONS = new Set([
  'orders',
  'quotes',
  'clients',
  'services',
  'paymentLinks',
  'transactions',
  'inventory',
  'attendance',
  'staffReports',
  'attendanceConfig',
  'approvals',
  'auditLogs',
  'notifications',
  'promoCodes',
  'translators',
  'pricing',
  'company',
  'stats',
  'projects',
  'faqs',
  'branches',
]);

interface OpsStoreData {
  orders: Record<string, unknown>[];
  quotes: Record<string, unknown>[];
  clients: Record<string, unknown>[];
  services: Record<string, unknown>[];
  paymentLinks: Record<string, unknown>[];
  transactions: Record<string, unknown>[];
  inventory: Record<string, unknown>[];
  attendance: Record<string, unknown>[];
  staffReports: Record<string, unknown>[];
  attendanceConfig?: Record<string, unknown>;
  approvals: Record<string, unknown>[];
  auditLogs: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
  promoCodes: Record<string, unknown>[];
  translators: Record<string, unknown>[];
  pricing?: Record<string, unknown>;
  company?: Record<string, unknown>;
  stats?: Record<string, unknown>[];
  projects?: Record<string, unknown>[];
  faqs?: Record<string, unknown>[];
  branches?: Record<string, unknown>[];
  mobileAppConfig?: MobileAppConfig;
}

interface MobileAppConfig {
  packageName: string;
  versionName: string;
  sha256Fingerprints: string[];
  externalApkUrl: string;
  uploadedApkName?: string;
  uploadedApkSize?: number;
  uploadedApkUpdatedAt?: string;
}

function defaultMobileAppConfig(): MobileAppConfig {
  return {
    packageName: 'com.everest.translation',
    versionName: '1.0.0',
    sha256Fingerprints: [],
    externalApkUrl: '',
  };
}

const APK_FILE_PATH = path.resolve(UPLOADS_DIR, 'everest-app.apk');
const PLAY_BUNDLE_PATH = path.resolve(UPLOADS_DIR, 'everest-play-bundle.zip');

function extractZipEntries(zipBuf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBuf.length - 65557);
  for (let i = zipBuf.length - 22; i >= minOffset; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return entries;

  const totalEntries = zipBuf.readUInt16LE(eocdOffset + 10);
  let ptr = zipBuf.readUInt32LE(eocdOffset + 16);

  for (let idx = 0; idx < totalEntries && ptr + 46 <= zipBuf.length; idx++) {
    if (zipBuf.readUInt32LE(ptr) !== 0x02014b50) break;
    const method = zipBuf.readUInt16LE(ptr + 10);
    const compSize = zipBuf.readUInt32LE(ptr + 20);
    const nameLen = zipBuf.readUInt16LE(ptr + 28);
    const extraLen = zipBuf.readUInt16LE(ptr + 30);
    const commentLen = zipBuf.readUInt16LE(ptr + 32);
    const localOffset = zipBuf.readUInt32LE(ptr + 42);
    const name = zipBuf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;

    if (name.endsWith('/') || localOffset + 30 > zipBuf.length) continue;
    if (zipBuf.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const lfNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const lfExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lfNameLen + lfExtraLen;
    if (dataStart + compSize > zipBuf.length) continue;
    const slice = zipBuf.subarray(dataStart, dataStart + compSize);
    if (method === 0) {
      entries.set(name, Buffer.from(slice));
    } else if (method === 8) {
      try {
        entries.set(name, zlib.inflateRawSync(slice));
      } catch {
        // Skip unreadable entry
      }
    }
  }
  return entries;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function parseXlsxRows(xlsxBuf: Buffer): string[][] {
  const entries = extractZipEntries(xlsxBuf);
  const sharedStrings: string[] = [];
  const ssBuf = entries.get('xl/sharedStrings.xml');
  if (ssBuf) {
    const ssXml = ssBuf.toString('utf8');
    const siMatches = ssXml.match(/<si\b[^>]*>[\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const tMatches = [...si.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];
      const combined = tMatches.map((m) => decodeXmlEntities(m[1] || '')).join('');
      sharedStrings.push(combined);
    }
  }

  const sheetNames = [...entries.keys()]
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const allRows: string[][] = [];
  for (const sheetName of sheetNames) {
    const sheetBuf = entries.get(sheetName);
    if (!sheetBuf) continue;
    const xml = sheetBuf.toString('utf8');
    const rowMatches = xml.match(/<row\b[^>]*>[\s\S]*?<\/row>/g) || [];
    for (const rowXml of rowMatches) {
      const cells: string[] = [];
      const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
      let match: RegExpExecArray | null;
      while ((match = cellRegex.exec(rowXml)) !== null) {
        const attrs = match[1] || '';
        const inner = match[2] || '';
        const refMatch = attrs.match(/\br="([A-Z]+)\d+"/i);
        const typeMatch = attrs.match(/\bt="([^"]+)"/i);
        const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : cells.length;
        const cellType = typeMatch ? typeMatch[1] : '';

        let val = '';
        if (cellType === 's') {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          const sIdx = vMatch ? parseInt(vMatch[1].trim(), 10) : -1;
          val = Number.isFinite(sIdx) && sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if (cellType === 'inlineStr') {
          const tMatches = [...inner.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)];
          val = tMatches.map((m) => decodeXmlEntities(m[1] || '')).join('');
        } else {
          const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
          val = vMatch ? decodeXmlEntities(vMatch[1].trim()) : '';
        }
        cells[colIdx] = val.trim();
      }
      if (cells.some((c) => c && c.trim().length > 0)) {
        allRows.push(cells.map((c) => (c ?? '').trim()));
      }
    }
    if (allRows.length > 0) break; // Primary sheet with client rows
  }
  return allRows;
}

function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] || '';
  const commaCount = (firstLine.match(/,/g) || []).length;
  const semiCount = (firstLine.match(/;/g) || []).length;
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const delim = tabCount > commaCount && tabCount >= semiCount ? '\t' : semiCount > commaCount ? ';' : ',';

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      continue;
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

interface ParsedClientRow {
  name: string;
  phone?: string;
  email?: string;
  companyName?: string;
  type?: 'individual' | 'corporate' | 'vip';
  notes?: string;
  clientCode?: string;
}

function normalizePhoneDigits(raw: string): string {
  return String(raw || '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\d+]/g, '');
}

function normalizeClientKey(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[\s_-]+/g, ' ');
}

function parseClientTableRows(rows: string[][]): ParsedClientRow[] {
  if (rows.length === 0) return [];
  const headerKeywords = [
    'name', 'client', 'customer', 'full name', 'phone', 'mobile', 'tel', 'email', 'mail', 'company', 'notes', 'code',
    'الاسم', 'اسم', 'عميل', 'العميل', 'الهاتف', 'هاتف', 'موبايل', 'الموبايل', 'تليفون', 'جوال', 'رقم', 'البريد', 'بريد', 'ايميل', 'إيميل', 'الشركة', 'شركة', 'ملاحظات', 'الكود', 'كود',
  ];
  const firstRowJoined = rows[0].join(' ').toLowerCase();
  const hasHeader = headerKeywords.some((kw) => firstRowJoined.includes(kw));

  let idxName = 0;
  let idxPhone = 1;
  let idxEmail = 2;
  let idxCompany = -1;
  let idxType = -1;
  let idxNotes = -1;
  let idxCode = -1;

  if (hasHeader) {
    idxName = -1;
    idxPhone = -1;
    idxEmail = -1;
    rows[0].forEach((rawCol, i) => {
      const c = normalizeClientKey(rawCol);
      if (idxName < 0 && /(name|client|customer|الاسم|اسم العميل|اسم|العميل|عميل)/.test(c) && !/(company|الشركه|شركه)/.test(c)) {
        idxName = i;
      } else if (idxPhone < 0 && /(phone|mobile|tel|whatsapp|الهاتف|هاتف|موبايل|الموبايل|تليفون|جوال|واتس|رقم)/.test(c)) {
        idxPhone = i;
      } else if (idxEmail < 0 && /(email|mail|البريد|بريد|ايميل)/.test(c)) {
        idxEmail = i;
      } else if (idxCompany < 0 && /(company|org|business|الشركه|شركه|مؤسسه|جهه)/.test(c)) {
        idxCompany = i;
      } else if (idxType < 0 && /(type|category|tier|النوع|نوع|فئه)/.test(c)) {
        idxType = i;
      } else if (idxNotes < 0 && /(note|remark|comment|address|ملاحظ|عنوان|تفاصيل)/.test(c)) {
        idxNotes = i;
      } else if (idxCode < 0 && /(code|id|كود|الكود|رقم العميل)/.test(c)) {
        idxCode = i;
      }
    });
    if (idxName < 0) idxName = 0;
  }

  const start = hasHeader ? 1 : 0;
  const out: ParsedClientRow[] = [];
  for (let r = start; r < rows.length; r++) {
    const row = rows[r];
    const name = String(row[idxName] || '').trim();
    if (!name || name.length < 2) continue;
    const phone = idxPhone >= 0 ? normalizePhoneDigits(row[idxPhone] || '') : '';
    const email = idxEmail >= 0 ? String(row[idxEmail] || '').trim() : '';
    const companyName = idxCompany >= 0 ? String(row[idxCompany] || '').trim() : '';
    const notes = idxNotes >= 0 ? String(row[idxNotes] || '').trim() : '';
    const rawCode = idxCode >= 0 ? String(row[idxCode] || '').trim().toUpperCase() : '';
    const rawType = idxType >= 0 ? normalizeClientKey(row[idxType] || '') : '';

    let type: 'individual' | 'corporate' | 'vip' = 'individual';
    if (/vip|مميز/.test(rawType)) type = 'vip';
    else if (/corp|company|شركه|شركات|مؤسسه/.test(rawType) || Boolean(companyName) || /(شركة|مؤسسة|مكتب|llc|ltd|corp|co\.)/i.test(name)) {
      type = 'corporate';
    }

    out.push({
      name,
      phone: phone || undefined,
      email: email || undefined,
      companyName: companyName || undefined,
      type,
      notes: notes || undefined,
      clientCode: rawCode || undefined,
    });
  }
  return out;
}

function deriveClientInfoFromPath(rawRelPath: string, overrideClientName?: string): {
  clientName: string;
  fileName: string;
  phone?: string;
  email?: string;
} {
  const normalized = String(rawRelPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const parts = normalized.split('/').filter((p) => p && p !== '.' && p !== '..');
  const fileName = parts[parts.length - 1] || 'document.pdf';
  const baseNoExt = fileName.replace(/\.[^.]+$/, '');

  // If organized in folders like "Archive/Ahmed Ali/birth.pdf" or "Ahmed Ali/birth.pdf",
  // the immediate parent folder is the Client Name!
  let rawClient = (overrideClientName || '').trim();
  if (!rawClient) {
    if (parts.length >= 2) {
      rawClient = parts[parts.length - 2].trim();
    } else {
      // Flat file: extract prefix before " - " or "_" if available, otherwise filename without extension
      const dashSplit = baseNoExt.split(/\s+[-–—]\s+/);
      if (dashSplit.length >= 2 && dashSplit[0].trim().length >= 2) {
        rawClient = dashSplit[0].trim();
      } else {
        rawClient = baseNoExt.trim();
      }
    }
  }

  // Extract phone & email if embedded inside folder/file name
  const emailMatch = `${rawClient} ${baseNoExt}`.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const digitsSource = normalizePhoneDigits(`${rawClient} ${baseNoExt}`);
  const phoneMatch = digitsSource.match(/(?:\+?\d{10,15}|01[0125]\d{8})/);

  const cleanedClientName = rawClient
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '')
    .replace(/(?:\+?\d[\d\s-]{8,15}\d)/g, '')
    .replace(/^[\s\-_]+|[\s\-_]+$/g, '')
    .trim();

  return {
    clientName: cleanedClientName || rawClient || 'عميل بدون اسم',
    fileName,
    phone: phoneMatch ? phoneMatch[0] : undefined,
    email: emailMatch ? emailMatch[0].toLowerCase() : undefined,
  };
}

function nextSequentialClientCode(clients: Record<string, unknown>[]): string {
  let maxNum = 0;
  for (const c of clients) {
    const code = String(c.clientCode || '');
    const m = code.match(/CLI-(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `CLI-${String(maxNum + 1).padStart(4, '0')}`;
}

function detectDocCategory(fileName: string): 'source' | 'deliverable' | 'contract' | 'id_doc' | 'other' {
  const n = fileName.toLowerCase();
  if (/(ترجم|translated|final|معتمد|certified)/.test(n)) return 'deliverable';
  if (/(جواز|بطاق|هوي|passport|id|national|ميلاد|birth)/.test(n)) return 'id_doc';
  if (/(عقد|سجل|توكيل|contract|agreement|poa)/.test(n)) return 'contract';
  return 'source';
}

function nextSequentialDocCode(clients: Record<string, unknown>[]): string {
  let maxNum = 0;
  for (const c of clients) {
    const docs = Array.isArray(c.documents) ? (c.documents as Record<string, unknown>[]) : [];
    for (const d of docs) {
      const m = String(d.docCode || '').match(/DOC-(\d+)/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      }
    }
  }
  return `DOC-${String(maxNum + 1).padStart(4, '0')}`;
}

function upsertClientRecord(
  ops: OpsStoreData,
  info: ParsedClientRow,
  docToAttach?: {
    name: string;
    fileUrl: string;
    fileType: string;
    sizeBytes: number;
    uploadedBy: string;
    category: 'source' | 'deliverable' | 'contract' | 'id_doc' | 'other';
    clientVisible: boolean;
  }
): { client: Record<string, unknown>; created: boolean; docAdded: boolean } {
  const targetKey = normalizeClientKey(info.name);
  const targetPhone = info.phone ? normalizePhoneDigits(info.phone).replace(/^\+?2/, '') : '';
  const targetEmail = info.email ? info.email.trim().toLowerCase() : '';
  const targetCode = info.clientCode ? info.clientCode.trim().toUpperCase() : '';

  let existing = ops.clients.find((c) => {
    const cCode = String(c.clientCode || '').trim().toUpperCase();
    if (targetCode && cCode && cCode === targetCode) return true;
    const cKey = normalizeClientKey(String(c.name || ''));
    if (targetKey && cKey && cKey === targetKey) return true;
    const cPhone = normalizePhoneDigits(String(c.phone || '')).replace(/^\+?2/, '');
    if (targetPhone && targetPhone.length >= 9 && cPhone && cPhone === targetPhone) return true;
    const cEmail = String(c.email || '').trim().toLowerCase();
    if (targetEmail && cEmail && cEmail === targetEmail) return true;
    return false;
  });

  const now = new Date().toISOString();
  let created = false;
  if (!existing) {
    created = true;
    const isCorp =
      info.type === 'corporate' ||
      Boolean(info.companyName) ||
      /(شركة|مؤسسة|مكتب|llc|ltd|corp|co\.)/i.test(info.name);
    existing = {
      id: `cli-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      clientCode: targetCode || nextSequentialClientCode(ops.clients),
      name: info.name.trim(),
      phone: info.phone || '',
      email: info.email || '',
      type: isCorp ? 'company' : 'individual',
      vip: info.type === 'vip',
      totalOrders: 0,
      totalSpent: 0,
      notes: [info.companyName ? `الشركة: ${info.companyName}` : '', info.notes || 'تم إنشاء الحساب أوتوماتيكياً عبر استيراد ملفات العملاء']
        .filter(Boolean)
        .join(' · '),
      documents: [],
      createdAt: now,
    };
    ops.clients.unshift(existing);
  } else {
    if (!existing.phone && info.phone) existing.phone = info.phone;
    if (!existing.email && info.email) existing.email = info.email;
    if (info.notes && !String(existing.notes || '').includes(info.notes)) {
      existing.notes = existing.notes ? `${existing.notes}\n${info.notes}` : info.notes;
    }
  }

  let docAdded = false;
  if (docToAttach) {
    const docs = Array.isArray(existing.documents)
      ? (existing.documents as Record<string, unknown>[])
      : [];
    const alreadyExists = docs.some(
      (d) =>
        String(d.fileName || d.title || '').trim().toLowerCase() === docToAttach.name.trim().toLowerCase()
    );
    if (!alreadyExists) {
      const cleanTitle = docToAttach.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || docToAttach.name;
      docs.unshift({
        id: `doc-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        docCode: nextSequentialDocCode(ops.clients),
        title: cleanTitle,
        fileName: docToAttach.name,
        fileUrl: docToAttach.fileUrl,
        category: docToAttach.category,
        uploadedAt: now,
        notes: `${Math.max(1, Math.round(docToAttach.sizeBytes / 1024))} KB · ${docToAttach.uploadedBy}`,
        clientVisible: docToAttach.clientVisible,
        clientAccessUpdatedAt: now,
      });
      existing.documents = docs;
      docAdded = true;
    }
  }

  return { client: existing, created, docAdded };
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function defaultAttendanceConfig(): Record<string, unknown> {
  return {
    shiftStartTime: '09:30',
    defaultRadiusMeters: 200,
    requireGps: true,
    branches: [
      {
        branchId: 'br-mohandessin',
        branchNameAr: 'الفرع الرئيسي — المهندسين',
        branchNameEn: 'Headquarters — Mohandessin',
        lat: 30.0561,
        lng: 31.2001,
        radiusMeters: 200,
      },
      {
        branchId: 'br-newcairo',
        branchNameAr: 'فرع التجمع الخامس — القاهرة الجديدة',
        branchNameEn: 'New Cairo — 5th Settlement Branch',
        lat: 30.0258,
        lng: 31.4913,
        radiusMeters: 200,
      },
      {
        branchId: 'br-alex',
        branchNameAr: 'فرع الإسكندرية — سموحة',
        branchNameEn: 'Alexandria — Smouha Branch',
        lat: 31.2156,
        lng: 29.9482,
        radiusMeters: 200,
      },
    ],
  };
}

// Clean zero operational store — ready for live database upload
function defaultOpsStore(): OpsStoreData {
  return {
    orders: [],
    quotes: [],
    clients: [],
    services: [],
    paymentLinks: [],
    transactions: [],
    inventory: [],
    attendance: [],
    staffReports: [],
    attendanceConfig: defaultAttendanceConfig(),
    approvals: [],
    auditLogs: [],
    notifications: [],
    promoCodes: [],
    translators: [],
    mobileAppConfig: defaultMobileAppConfig(),
  };
}

function readOpsStore(): OpsStoreData {
  try {
    if (fs.existsSync(OPS_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(OPS_STORE_PATH, 'utf8')) as Partial<OpsStoreData>;
      const defaults = defaultOpsStore();
      const merged: OpsStoreData = {
        ...defaults,
        ...parsed,
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        quotes: Array.isArray(parsed.quotes) ? parsed.quotes : [],
        clients: Array.isArray(parsed.clients) ? parsed.clients : [],
        services: Array.isArray(parsed.services) ? parsed.services : [],
        paymentLinks: Array.isArray(parsed.paymentLinks) ? parsed.paymentLinks : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
        attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
        staffReports: Array.isArray(parsed.staffReports) ? parsed.staffReports : [],
        approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
        promoCodes: Array.isArray(parsed.promoCodes) ? parsed.promoCodes : [],
        translators: Array.isArray(parsed.translators) ? parsed.translators : [],
        mobileAppConfig: {
          ...defaultMobileAppConfig(),
          ...(parsed.mobileAppConfig || {}),
          sha256Fingerprints: Array.isArray(parsed.mobileAppConfig?.sha256Fingerprints)
            ? parsed.mobileAppConfig.sha256Fingerprints
            : [],
        },
      };
      if (!merged.attendanceConfig || !Array.isArray((merged.attendanceConfig as { branches?: unknown[] }).branches)) {
        merged.attendanceConfig = defaultAttendanceConfig();
      }
      return merged;
    }
  } catch (err) {
    console.error('Failed to read ops store:', err);
  }
  const fresh = defaultOpsStore();
  writeOpsStore(fresh);
  return fresh;
}

function writeOpsStore(data: OpsStoreData): void {
  const tmpPath = `${OPS_STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, OPS_STORE_PATH);
}

interface AuthedRequest extends Request {
  staffAccount?: ReturnType<typeof toPublicAccount>;
}

function resolveAccountFromRequest(req: Request): ReturnType<typeof toPublicAccount> | null {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const decoded = verifySessionToken(token);
  if (!decoded) return null;

  if (decoded.sub === 'env-super-admin' && process.env.ADMIN_PASSWORD) {
    const friendlyName =
      normalizeUsername(DEFAULT_ADMIN_USERNAME) === 'admin'
        ? PRIMARY_ADMIN_USERNAME
        : DEFAULT_ADMIN_USERNAME;
    return {
      id: 'env-super-admin',
      username: friendlyName,
      fullName: friendlyName,
      title: 'المدير العام — Super Admin',
      branchName: 'الفرع الرئيسي — المهندسين',
      isSuperAdmin: true,
      active: true,
      mustChangePassword: false,
      passwordUpdatedAt: undefined,
      permissions: allPermissions(true),
      createdAt: new Date().toISOString(),
      lastLoginAt: undefined,
    };
  }

  if (decoded.sub === 'firebase-super-admin' && decoded.adm) {
    return {
      id: 'firebase-super-admin',
      username: PRIMARY_ADMIN_USERNAME,
      fullName: PRIMARY_ADMIN_USERNAME,
      title: 'المدير العام — Super Admin (Google)',
      branchName: 'الفرع الرئيسي — المهندسين',
      isSuperAdmin: true,
      active: true,
      mustChangePassword: false,
      passwordUpdatedAt: undefined,
      permissions: allPermissions(true),
      createdAt: new Date().toISOString(),
      lastLoginAt: undefined,
    };
  }

  const store = readAuthStore();
  const found = store.accounts.find((a) => a.id === decoded.sub && a.active);
  return found ? toPublicAccount(found) : null;
}

function requireStaffAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const account = resolveAccountFromRequest(req);
  if (!account) {
    return res.status(401).json({ ok: false, error: 'Unauthorized. Please sign in.' });
  }
  req.staffAccount = account;
  return next();
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const account = resolveAccountFromRequest(req);
  if (!account) {
    return res.status(401).json({ ok: false, error: 'Unauthorized. Please sign in.' });
  }
  if (!account.isSuperAdmin) {
    return res.status(403).json({ ok: false, error: 'Super Admin permission required.' });
  }
  req.staffAccount = account;
  return next();
}

function collectionPermission(col: string): PermKey | null {
  switch (col) {
    case 'orders': return 'workflow';
    case 'quotes': return 'quotes';
    case 'clients': return 'clients';
    case 'services': return 'services';
    case 'paymentLinks': return 'payments';
    case 'transactions': return 'finance';
    case 'inventory': return 'inventory';
    case 'attendance': return 'attendance';
    case 'staffReports': return 'reports';
    case 'attendanceConfig': return 'attendance';
    case 'approvals': return 'approvals';
    case 'notifications': return 'notifications';
    case 'promoCodes': return 'promos';
    case 'translators': return 'translators';
    case 'pricing': return 'pricing';
    case 'company': return 'cms';
    case 'stats': return 'cms';
    case 'projects': return 'cms';
    case 'faqs': return 'cms';
    case 'branches': return 'cms';
    case 'auditLogs': return 'dashboard';
    default: return null;
  }
}

function sanitizeFilename(name: string): string {
  const base = path.basename(name || 'document.pdf');
  return base.replace(/[^a-zA-Z0-9._\-\u0600-\u06FF ]+/g, '_').slice(0, 140);
}

function getExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function hasExpectedFileSignature(ext: string, buffer: Buffer): boolean {
  const starts = (...bytes: number[]) => bytes.every((value, index) => buffer[index] === value);
  if (ext === 'pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (ext === 'png') return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  if (ext === 'jpg' || ext === 'jpeg') return starts(0xff, 0xd8, 0xff);
  if (ext === 'webp') return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (['doc', 'xls'].includes(ext)) return starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1);
  if (['docx', 'xlsx'].includes(ext)) return starts(0x50, 0x4b, 0x03, 0x04);
  if (ext === 'txt' || ext === 'csv') return !buffer.includes(0);
  return false;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '22mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  // Health & Gateway capability discovery
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiEnabled: Boolean(process.env.GEMINI_API_KEY),
      gateways: {
        paymob: Boolean(process.env.PAYMOB_API_KEY && process.env.PAYMOB_INTEGRATION_ID),
        stripe: Boolean(process.env.STRIPE_SECRET_KEY),
        fawry: false,
      },
    });
  });

  // ------------------------------------------------------------------
  // Admin & Staff Username/Password Authentication (Server-Side scrypt)
  // ------------------------------------------------------------------
  app.get('/api/staff-auth/status', (_req, res) => {
    const envConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
    const store = readAuthStore();
    const hasSuperAdmin = store.adminClaimed && store.accounts.some((a) => a.isSuperAdmin && a.active);
    const friendlyDefault =
      normalizeUsername(DEFAULT_ADMIN_USERNAME) === 'admin'
        ? PRIMARY_ADMIN_USERNAME
        : DEFAULT_ADMIN_USERNAME;
    res.json({
      ok: true,
      envConfigured,
      needsSetup: !envConfigured && !hasSuperAdmin,
      defaultUsername: friendlyDefault,
      hasLocalAccounts: store.accounts.length > 0,
    });
  });

  // One-time atomic first-run Super Admin setup/claim (locks once claimed or if env secret is set)
  app.post('/api/staff-auth/bootstrap', (req, res) => {
    if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0) {
      return res.status(409).json({ ok: false, error: 'Admin credentials are managed via server secrets.' });
    }
    const store = readAuthStore();
    if (store.adminClaimed && store.accounts.some((a) => a.isSuperAdmin)) {
      return res.status(409).json({ ok: false, error: 'Super Admin account has already been configured.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : PRIMARY_ADMIN_USERNAME;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 2 || username.length > 80) {
      return res.status(400).json({ ok: false, error: 'Username must be between 2 and 80 characters.' });
    }
    if (password.length < 12 || password.length > 128) {
      return res.status(400).json({ ok: false, error: 'Password must be at least 12 characters.' });
    }

    const { salt, hash } = hashPassword(password);
    const now = new Date().toISOString();
    const adminAccount: StoredStaffAccount = {
      id: 'admin-root',
      username,
      fullName: username,
      title: 'المدير العام — Super Admin',
      branchName: 'الفرع الرئيسي — المهندسين',
      isSuperAdmin: true,
      active: true,
      permissions: allPermissions(true),
      salt,
      passwordHash: hash,
      createdAt: now,
      lastLoginAt: now,
    };

    store.adminClaimed = true;
    store.accounts = [adminAccount, ...store.accounts.filter((a) => !a.isSuperAdmin)];
    writeAuthStore(store);

    const token = signSessionToken(adminAccount.id, true);
    return res.json({ ok: true, token, account: toPublicAccount(adminAccount) });
  });

  // Exchange a verified Firebase Google ID Token (for Super Admin email) into a server-signed Admin OS session
  app.post('/api/staff-auth/firebase-exchange', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (isLoginRateLimited(ip)) {
      return res.status(429).json({ ok: false, error: 'Too many login attempts. Please wait a few minutes.' });
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken || idToken.length > 8192) {
      return res.status(400).json({ ok: false, error: 'Missing Firebase ID token.' });
    }
    if (!FIREBASE_WEB_API_KEY) {
      return res.status(503).json({ ok: false, error: 'Firebase verification is not configured on the server.' });
    }

    try {
      const verifyResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        }
      );
      if (!verifyResp.ok) {
        recordLoginFailure(ip);
        return res.status(401).json({ ok: false, error: 'تعذر التحقق من جلسة Google.' });
      }
      const data = (await verifyResp.json()) as {
        users?: Array<{
          localId?: string;
          email?: string;
          emailVerified?: boolean;
          displayName?: string;
          disabled?: boolean;
        }>;
      };
      const fbUser = data.users?.[0];
      if (!fbUser || fbUser.disabled || fbUser.emailVerified !== true || !fbUser.email) {
        recordLoginFailure(ip);
        return res.status(401).json({ ok: false, error: 'حساب Google غير موثق أو موقوف.' });
      }

      if (fbUser.email.toLowerCase() !== SUPER_ADMIN_EMAIL.toLowerCase()) {
        return res.status(403).json({
          ok: false,
          error: 'هذا الحساب غير مصرح له بالدخول كمدير عام. استخدم حساب المدير العام أو اسم المستخدم وكلمة المرور.',
        });
      }

      const token = signSessionToken('firebase-super-admin', true);
      const now = new Date().toISOString();
      return res.json({
        ok: true,
        token,
        account: {
          id: 'firebase-super-admin',
          username: PRIMARY_ADMIN_USERNAME,
          fullName: fbUser.displayName || PRIMARY_ADMIN_USERNAME,
          title: 'المدير العام — Super Admin (Google)',
          branchName: 'الفرع الرئيسي — المهندسين',
          isSuperAdmin: true,
          active: true,
          mustChangePassword: false,
          permissions: allPermissions(true),
          createdAt: now,
          lastLoginAt: now,
        },
      });
    } catch (err) {
      console.error('Firebase token exchange failed:', err);
      return res.status(502).json({ ok: false, error: 'حدث خطأ أثناء الاتصال بخدمة التحقق.' });
    }
  });

  // Login for Super Admin (env override OR claimed scrypt hash) AND all Staff accounts
  app.post('/api/staff-auth/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (isLoginRateLimited(ip)) {
      return res.status(429).json({ ok: false, error: 'Too many login attempts. Please wait a few minutes.' });
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      return res.status(400).json({ ok: false, error: 'Username and password are required.' });
    }

    // 1. Check process.env.ADMIN_PASSWORD override first (accepts DEFAULT_ADMIN_USERNAME or PRIMARY_ADMIN_USERNAME aliases)
    const envPass = process.env.ADMIN_PASSWORD;
    if (envPass && envPass.trim().length > 0) {
      if (isSuperAdminAlias(username) && passwordMatchesSecret(password, envPass)) {
        const friendlyName =
          normalizeUsername(DEFAULT_ADMIN_USERNAME) === 'admin'
            ? PRIMARY_ADMIN_USERNAME
            : DEFAULT_ADMIN_USERNAME;
        const token = signSessionToken('env-super-admin', true);
        return res.json({
          ok: true,
          token,
          account: {
            id: 'env-super-admin',
            username: friendlyName,
            fullName: friendlyName,
            title: 'المدير العام — Super Admin',
            branchName: 'الفرع الرئيسي — المهندسين',
            isSuperAdmin: true,
            active: true,
            mustChangePassword: false,
            permissions: allPermissions(true),
            createdAt: new Date().toISOString(),
            lastLoginAt: new Date().toISOString(),
          },
        });
      }
    }

    // 2. Check stored scrypt-hashed accounts (Super Admin & Staff)
    const store = readAuthStore();
    const target = store.accounts.find((a) => normalizeUsername(a.username) === normalizeUsername(username));
    if (!target || !verifyPasswordHashWithDigitsFallback(password, target.salt, target.passwordHash)) {
      recordLoginFailure(ip);
      return res.status(401).json({ ok: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة.' });
    }
    if (!target.active) {
      return res.status(403).json({ ok: false, error: 'تم إيقاف هذا الحساب مؤقتاً من قبل الإدارة.' });
    }

    target.lastLoginAt = new Date().toISOString();
    writeAuthStore(store);

    const token = signSessionToken(target.id, target.isSuperAdmin);
    return res.json({ ok: true, token, account: toPublicAccount(target) });
  });

  app.get('/api/staff-auth/me', requireStaffAuth, (req: AuthedRequest, res) => {
    res.json({ ok: true, account: req.staffAccount });
  });

  // Self-Service Account & Mandatory First-Login Password Update
  app.post('/api/staff-auth/my-account', requireStaffAuth, (req: AuthedRequest, res) => {
    const caller = req.staffAccount!;
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 120) : '';
    const newUsername = typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 80) : '';
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    // Allow verified Super Admin (via Google or env secret) to set or update their local scrypt-hashed Admin login
    if (caller.id === 'env-super-admin' || caller.id === 'firebase-super-admin') {
      if (newPassword.length < 6 || newPassword.length > 128) {
        return res.status(400).json({
          ok: false,
          error: 'أدخل كلمة مرور جديدة (6 أحرف أو أرقام على الأقل) لحفظ بيانات الدخول المباشر.',
        });
      }
      const chosenUsername = newUsername.length >= 2 ? newUsername : PRIMARY_ADMIN_USERNAME;
      const chosenFullName = fullName.length >= 2 ? fullName : chosenUsername;
      const store = readAuthStore();
      const conflict = store.accounts.some(
        (a) => a.id !== 'admin-root' && normalizeUsername(a.username) === normalizeUsername(chosenUsername)
      );
      if (conflict) {
        return res.status(409).json({ ok: false, error: 'اسم المستخدم مستخدم بالفعل لموظف آخر.' });
      }
      const { salt, hash } = hashPassword(newPassword);
      const now = new Date().toISOString();
      const existing = store.accounts.find((a) => a.id === 'admin-root');
      const rootAccount: StoredStaffAccount = {
        id: 'admin-root',
        username: chosenUsername,
        fullName: chosenFullName,
        title: 'المدير العام — Super Admin',
        branchName: 'الفرع الرئيسي — المهندسين',
        isSuperAdmin: true,
        active: true,
        mustChangePassword: false,
        passwordUpdatedAt: now,
        permissions: allPermissions(true),
        salt,
        passwordHash: hash,
        createdAt: existing?.createdAt || now,
        lastLoginAt: now,
      };
      store.adminClaimed = true;
      store.accounts = [rootAccount, ...store.accounts.filter((a) => a.id !== 'admin-root')];
      writeAuthStore(store);

      const refreshedToken = signSessionToken(rootAccount.id, true);
      return res.json({ ok: true, token: refreshedToken, account: toPublicAccount(rootAccount) });
    }

    const store = readAuthStore();
    const target = store.accounts.find((a) => a.id === caller.id && a.active);
    if (!target) {
      return res.status(404).json({ ok: false, error: 'Account not found.' });
    }

    if (fullName && fullName.length >= 2) {
      target.fullName = fullName;
    }

    if (newUsername && normalizeUsername(newUsername) !== normalizeUsername(target.username)) {
      if (newUsername.length < 2) {
        return res.status(400).json({ ok: false, error: 'اسم المستخدم يجب أن لا يقل عن حرفين.' });
      }
      const taken = store.accounts.some(
        (a) => a.id !== target.id && normalizeUsername(a.username) === normalizeUsername(newUsername)
      );
      if (taken) {
        return res.status(409).json({ ok: false, error: 'اسم المستخدم مستخدم بالفعل لموظف آخر.' });
      }
      target.username = newUsername;
    }

    if (newPassword.length > 0) {
      if (newPassword.length < 6 || newPassword.length > 128) {
        return res.status(400).json({ ok: false, error: 'كلمة المرور الجديدة يجب أن تكون 6 أحرف/أرقام على الأقل.' });
      }
      // Require current password verification unless this is a mandatory forced reset
      if (!target.mustChangePassword) {
        if (!currentPassword || !verifyPasswordHashWithDigitsFallback(currentPassword, target.salt, target.passwordHash)) {
          return res.status(401).json({ ok: false, error: 'كلمة المرور الحالية غير صحيحة.' });
        }
      }
      const { salt, hash } = hashPassword(newPassword);
      target.salt = salt;
      target.passwordHash = hash;
      target.mustChangePassword = false;
      target.passwordUpdatedAt = new Date().toISOString();
    } else if (target.mustChangePassword) {
      return res.status(400).json({ ok: false, error: 'يرجى تعيين كلمة مرور جديدة للمتابعة.' });
    }

    writeAuthStore(store);
    const refreshedToken = signSessionToken(target.id, target.isSuperAdmin);
    return res.json({ ok: true, token: refreshedToken, account: toPublicAccount(target) });
  });

  // Staff Accounts & Granular Permissions CRUD (Super Admin Only)
  app.get('/api/staff-auth/accounts', requireSuperAdmin, (_req, res) => {
    const store = readAuthStore();
    res.json({ ok: true, accounts: store.accounts.map(toPublicAccount) });
  });

  app.post('/api/staff-auth/accounts', requireSuperAdmin, (req, res) => {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 100) : 'موظف تشغيل';
    const branchName = typeof req.body?.branchName === 'string' ? req.body.branchName.trim().slice(0, 120) : 'الفرع الرئيسي — المهندسين';
    const isSuperAdmin = Boolean(req.body?.isSuperAdmin);
    const mustChangePassword = Boolean(req.body?.mustChangePassword);

    if (username.length < 2 || username.length > 80) {
      return res.status(400).json({ ok: false, error: 'اسم المستخدم يجب أن يكون بين 2 و 80 حرفاً.' });
    }
    if (!fullName || fullName.length > 120) {
      return res.status(400).json({ ok: false, error: 'الاسم الكامل للموظف مطلوب.' });
    }
    if (password.length < 12 || password.length > 128) {
      return res.status(400).json({ ok: false, error: 'كلمة المرور يجب أن لا تقل عن 12 حرفاً.' });
    }

    const store = readAuthStore();
    if (store.accounts.some((a) => normalizeUsername(a.username) === normalizeUsername(username))) {
      return res.status(409).json({ ok: false, error: 'اسم المستخدم مسجل بالفعل لموظف آخر.' });
    }

    const { salt, hash } = hashPassword(password);
    const created: StoredStaffAccount = {
      id: `stf-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      username,
      fullName,
      title,
      branchName,
      isSuperAdmin,
      active: true,
      mustChangePassword,
      permissions: sanitizePermissions(req.body?.permissions, isSuperAdmin),
      salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    store.accounts.push(created);
    writeAuthStore(store);

    return res.status(201).json({ ok: true, account: toPublicAccount(created) });
  });

  app.patch('/api/staff-auth/accounts/:id', requireSuperAdmin, (req, res) => {
    const id = req.params.id || '';
    const store = readAuthStore();
    const target = store.accounts.find((a) => a.id === id);
    if (!target) {
      return res.status(404).json({ ok: false, error: 'Account not found.' });
    }

    if (typeof req.body?.fullName === 'string' && req.body.fullName.trim()) {
      target.fullName = req.body.fullName.trim().slice(0, 120);
    }
    if (typeof req.body?.title === 'string') {
      target.title = req.body.title.trim().slice(0, 100);
    }
    if (typeof req.body?.branchName === 'string') {
      target.branchName = req.body.branchName.trim().slice(0, 120);
    }
    if (typeof req.body?.active === 'boolean' && target.id !== 'admin-root') {
      target.active = req.body.active;
    }
    if (typeof req.body?.isSuperAdmin === 'boolean' && target.id !== 'admin-root') {
      target.isSuperAdmin = req.body.isSuperAdmin;
    }
    if (typeof req.body?.mustChangePassword === 'boolean' && target.id !== 'admin-root') {
      target.mustChangePassword = req.body.mustChangePassword;
    }
    if (req.body?.permissions && typeof req.body.permissions === 'object') {
      target.permissions = sanitizePermissions(req.body.permissions, target.isSuperAdmin);
    }
    if (typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0) {
      if (req.body.newPassword.length < 12 || req.body.newPassword.length > 128) {
        return res.status(400).json({ ok: false, error: 'Password must be at least 12 characters.' });
      }
      const { salt, hash } = hashPassword(req.body.newPassword);
      target.salt = salt;
      target.passwordHash = hash;
    }

    writeAuthStore(store);
    return res.json({ ok: true, account: toPublicAccount(target) });
  });

  app.delete('/api/staff-auth/accounts/:id', requireSuperAdmin, (req, res) => {
    const id = req.params.id || '';
    if (id === 'admin-root') {
      return res.status(400).json({ ok: false, error: 'لا يمكن حذف حساب المدير العام الأساسي.' });
    }
    const store = readAuthStore();
    const before = store.accounts.length;
    store.accounts = store.accounts.filter((a) => a.id !== id);
    if (store.accounts.length === before) {
      return res.status(404).json({ ok: false, error: 'Account not found.' });
    }
    writeAuthStore(store);
    return res.json({ ok: true });
  });

  // Public catalog sync endpoint (reflects Admin edits immediately on Public Website)
  app.get('/api/public/catalog', (_req, res) => {
    const ops = readOpsStore();
    res.json({
      ok: true,
      services: ops.services?.length ? ops.services : undefined,
      pricing: ops.pricing,
      company: ops.company,
      promoCodes: ops.promoCodes?.length ? ops.promoCodes : undefined,
      translators: ops.translators?.length ? ops.translators : undefined,
      stats: Array.isArray(ops.stats) && ops.stats.length ? ops.stats : undefined,
      projects: Array.isArray(ops.projects) && ops.projects.length ? ops.projects : undefined,
      faqs: Array.isArray(ops.faqs) && ops.faqs.length ? ops.faqs : undefined,
      branches: Array.isArray(ops.branches) && ops.branches.length ? ops.branches : undefined,
    });
  });

  // ------------------------------------------------------------------
  // Android APK Distribution & Digital Asset Links (Google Play / TWA)
  // ------------------------------------------------------------------
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const ops = readOpsStore();
    const cfg = ops.mobileAppConfig || defaultMobileAppConfig();
    const fingerprints = (cfg.sha256Fingerprints || []).filter((fp) =>
      /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(fp)
    );
    const statements =
      fingerprints.length > 0
        ? [
            {
              relation: ['delegate_permission/common.handle_all_urls'],
              target: {
                namespace: 'android_app',
                package_name: cfg.packageName || 'com.everest.translation',
                sha256_cert_fingerprints: fingerprints,
              },
            },
          ]
        : [];
    res.setHeader('Cache-Control', 'no-cache');
    return res.json(statements);
  });

  app.get('/api/public/mobile-app', (_req, res) => {
    const ops = readOpsStore();
    const cfg = ops.mobileAppConfig || defaultMobileAppConfig();
    const hasUploadedFile = fs.existsSync(APK_FILE_PATH);
    const externalUrl =
      typeof cfg.externalApkUrl === 'string' && /^https:\/\//i.test(cfg.externalApkUrl.trim())
        ? cfg.externalApkUrl.trim()
        : '';
    const hasApk = hasUploadedFile || Boolean(externalUrl);
    return res.json({
      ok: true,
      hasApk,
      source: hasUploadedFile ? 'hosted' : externalUrl ? 'external' : 'none',
      downloadUrl: hasUploadedFile ? '/api/public/download-apk' : externalUrl || null,
      packageName: cfg.packageName || 'com.everest.translation',
      versionName: cfg.versionName || '1.0.0',
      apkSize: hasUploadedFile ? fs.statSync(APK_FILE_PATH).size : cfg.uploadedApkSize || 0,
      updatedAt: cfg.uploadedApkUpdatedAt || null,
      sha256Count: (cfg.sha256Fingerprints || []).length,
    });
  });

  app.get('/api/public/download-apk', (_req, res) => {
    const ops = readOpsStore();
    const cfg = ops.mobileAppConfig || defaultMobileAppConfig();
    if (fs.existsSync(APK_FILE_PATH)) {
      const safeVer = (cfg.versionName || '1.0.0').replace(/[^0-9A-Za-z._-]/g, '');
      res.setHeader('Content-Type', 'application/vnd.android.package-archive');
      res.setHeader('Content-Disposition', `attachment; filename="EVEREST-Translation-${safeVer}.apk"`);
      return res.sendFile(APK_FILE_PATH);
    }
    const externalUrl =
      typeof cfg.externalApkUrl === 'string' && /^https:\/\//i.test(cfg.externalApkUrl.trim())
        ? cfg.externalApkUrl.trim()
        : '';
    if (externalUrl) {
      return res.redirect(302, externalUrl);
    }
    return res.status(404).json({ ok: false, error: 'Android APK has not been uploaded yet.' });
  });

  app.get('/api/ops/mobile-app-config', requireStaffAuth, (_req, res) => {
    const ops = readOpsStore();
    const cfg = ops.mobileAppConfig || defaultMobileAppConfig();
    const hasUploadedFile = fs.existsSync(APK_FILE_PATH);
    const hasPlayBundle = fs.existsSync(PLAY_BUNDLE_PATH);
    return res.json({
      ok: true,
      config: {
        ...cfg,
        hasUploadedFile,
        hasPlayBundle,
        uploadedApkSize: hasUploadedFile ? fs.statSync(APK_FILE_PATH).size : 0,
      },
    });
  });

  app.post('/api/ops/mobile-app-config', requireSuperAdmin, (req: AuthedRequest, res) => {
    const body = (req.body || {}) as Partial<MobileAppConfig>;
    const pkg = String(body.packageName || 'com.everest.translation').trim();
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(pkg)) {
      return res.status(400).json({ ok: false, error: 'Invalid Android package name (e.g. com.everest.translation).' });
    }
    const versionName = String(body.versionName || '1.0.0')
      .trim()
      .slice(0, 32);
    const externalApkUrl = String(body.externalApkUrl || '').trim();
    if (externalApkUrl && !/^https:\/\//i.test(externalApkUrl)) {
      return res.status(400).json({ ok: false, error: 'APK URL must start with https://' });
    }
    const rawFingerprints = Array.isArray(body.sha256Fingerprints) ? body.sha256Fingerprints : [];
    const fingerprints: string[] = [];
    for (const item of rawFingerprints) {
      const clean = String(item || '')
        .trim()
        .toUpperCase();
      if (!clean) continue;
      if (!/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(clean)) {
        return res.status(400).json({
          ok: false,
          error: 'Invalid SHA-256 fingerprint format (expected 32 hex pairs separated by colons).',
        });
      }
      if (!fingerprints.includes(clean)) fingerprints.push(clean);
    }

    const ops = readOpsStore();
    ops.mobileAppConfig = {
      ...(ops.mobileAppConfig || defaultMobileAppConfig()),
      packageName: pkg,
      versionName: versionName || '1.0.0',
      externalApkUrl,
      sha256Fingerprints: fingerprints,
    };
    writeOpsStore(ops);
    return res.json({
      ok: true,
      config: {
        ...ops.mobileAppConfig,
        hasUploadedFile: fs.existsSync(APK_FILE_PATH),
        uploadedApkSize: fs.existsSync(APK_FILE_PATH) ? fs.statSync(APK_FILE_PATH).size : 0,
      },
    });
  });

  app.post(
    '/api/ops/upload-apk',
    requireSuperAdmin,
    express.raw({ type: ['application/vnd.android.package-archive', 'application/octet-stream'], limit: '80mb' }),
    (req: AuthedRequest, res) => {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 64) {
        return res.status(400).json({ ok: false, error: 'No APK binary uploaded.' });
      }
      // Every valid Android APK is a ZIP archive beginning with PK\x03\x04
      if (buf[0] !== 0x50 || buf[1] !== 0x4b || buf[2] !== 0x03 || buf[3] !== 0x04) {
        return res.status(400).json({ ok: false, error: 'Invalid APK file (must be a valid Android .apk package).' });
      }
      const rawName = String(req.headers['x-apk-filename'] || 'EVEREST-Translation.apk');
      const safeName = rawName.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 80) || 'EVEREST-Translation.apk';
      const tmpPath = `${APK_FILE_PATH}.tmp`;
      fs.writeFileSync(tmpPath, buf, { mode: 0o600 });
      fs.renameSync(tmpPath, APK_FILE_PATH);

      const ops = readOpsStore();
      ops.mobileAppConfig = {
        ...(ops.mobileAppConfig || defaultMobileAppConfig()),
        uploadedApkName: safeName,
        uploadedApkSize: buf.length,
        uploadedApkUpdatedAt: new Date().toISOString(),
      };
      writeOpsStore(ops);
      return res.json({
        ok: true,
        config: {
          ...ops.mobileAppConfig,
          hasUploadedFile: true,
        },
      });
    }
  );

  app.delete('/api/ops/upload-apk', requireSuperAdmin, (_req, res) => {
    if (fs.existsSync(APK_FILE_PATH)) {
      fs.unlinkSync(APK_FILE_PATH);
    }
    const ops = readOpsStore();
    ops.mobileAppConfig = {
      ...(ops.mobileAppConfig || defaultMobileAppConfig()),
      uploadedApkName: undefined,
      uploadedApkSize: 0,
      uploadedApkUpdatedAt: undefined,
    };
    writeOpsStore(ops);
    return res.json({ ok: true });
  });

  app.get('/api/ops/download-play-bundle', requireSuperAdmin, (_req, res) => {
    if (!fs.existsSync(PLAY_BUNDLE_PATH)) {
      return res.status(404).json({ ok: false, error: 'Google Play bundle has not been generated yet.' });
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="EVEREST-GooglePlay-Bundle.zip"');
    return res.sendFile(PLAY_BUNDLE_PATH);
  });

  app.post('/api/ops/generate-apk', requireSuperAdmin, async (req: AuthedRequest, res) => {
    try {
      const body = (req.body || {}) as {
        liveUrl?: string;
        packageName?: string;
        versionName?: string;
        appName?: string;
      };
      const rawUrl = String(body.liveUrl || '').trim();
      let parsedUrl: URL;
      try {
        parsedUrl = new URL(rawUrl);
      } catch {
        return res.status(400).json({ ok: false, error: 'يرجى إدخال رابط HTTPS صحيح للموقع المنشور.' });
      }
      if (parsedUrl.protocol !== 'https:') {
        return res.status(400).json({ ok: false, error: 'يجب أن يبدأ رابط الموقع بـ https://' });
      }
      const hostLower = parsedUrl.hostname.toLowerCase();
      if (
        hostLower === 'localhost' ||
        hostLower.startsWith('127.') ||
        hostLower.startsWith('10.') ||
        hostLower.startsWith('192.168.') ||
        hostLower.startsWith('169.254.') ||
        hostLower === '::1'
      ) {
        return res.status(400).json({ ok: false, error: 'يجب استخدام رابط موقع منشور عام وليس رابط محلي.' });
      }

      const ops = readOpsStore();
      const existing = ops.mobileAppConfig || defaultMobileAppConfig();
      const packageId = String(body.packageName || existing.packageName || 'com.everest.translation').trim();
      if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/.test(packageId)) {
        return res.status(400).json({ ok: false, error: 'صيغة معرّف الحزمة غير صحيحة (مثال: com.everest.translation).' });
      }
      const versionName = String(body.versionName || existing.versionName || '1.0.0')
        .trim()
        .replace(/[^0-9.]/g, '') || '1.0.0';
      const appName = String(body.appName || 'EVEREST Translation').trim().slice(0, 48) || 'EVEREST Translation';
      const origin = parsedUrl.origin;

      const signingPassword = crypto.randomBytes(12).toString('base64url');
      const cloudPayload = {
        additionalTrustedOrigins: [],
        appVersion: versionName,
        appVersionCode: Math.max(1, Math.floor(Date.now() / 60000) % 2100000000),
        backgroundColor: '#071E35',
        display: 'standalone',
        enableSiteSettingsShortcut: true,
        enableNotifications: false,
        includeSourceCode: false,
        fallbackType: 'customtabs',
        features: {
          locationDelegation: { enabled: true },
          playBilling: { enabled: false },
        },
        host: origin,
        iconUrl: `${origin}/pwa-512x512.png`,
        launcherName: 'EVEREST',
        name: appName,
        maskableIconUrl: `${origin}/pwa-maskable-512x512.png`,
        navigationColor: '#071E35',
        navigationColorDark: '#071E35',
        navigationDividerColor: '#B68A35',
        navigationDividerColorDark: '#B68A35',
        orientation: 'portrait',
        packageId,
        pwaUrl: `${origin}/`,
        shortcuts: [
          {
            name: 'تتبع طلبك',
            short_name: 'تتبع',
            url: '/#tracking',
            icons: [{ sizes: '192x192', src: `${origin}/pwa-192x192.png` }],
          },
          {
            name: 'لوحة الإدارة',
            short_name: 'الإدارة',
            url: '/admin',
            icons: [{ sizes: '192x192', src: `${origin}/pwa-192x192.png` }],
          },
        ],
        signingMode: 'new',
        signing: {
          file: null,
          alias: 'everest-release-key',
          fullName: 'EVEREST Certified Translation',
          organization: 'EVEREST',
          organizationalUnit: 'Mobile',
          countryCode: 'EG',
          keyPassword: signingPassword,
          storePassword: signingPassword,
        },
        splashScreenFadeOutDuration: 300,
        startUrl: '/',
        themeColor: '#071E35',
        themeColorDark: '#071E35',
        webManifestUrl: `${origin}/manifest.webmanifest`,
      };

      const CLOUDAPK_BASE = 'https://pwabuilder-cloudapk.azurewebsites.net';
      const enqueueRes = await fetch(`${CLOUDAPK_BASE}/enqueuePackageJob`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'platform-identifier': 'EVEREST-OS',
          'platform-identifier-version': '1.0.0',
        },
        body: JSON.stringify(cloudPayload),
      });
      if (!enqueueRes.ok) {
        return res.status(502).json({
          ok: false,
          error: `تعذر بدء بناء الـ APK عبر CloudAPK (HTTP ${enqueueRes.status}). تأكد من نشر الموقع أولاً.`,
        });
      }
      const { id: jobId, accessToken } = (await enqueueRes.json()) as { id?: string; accessToken?: string };
      if (!jobId || !accessToken) {
        return res.status(502).json({ ok: false, error: 'لم يتم استلام معرّف مهمة البناء من CloudAPK.' });
      }

      let jobStatus = 'Queued';
      let lastErrors: string[] = [];
      const startedAt = Date.now();
      while (Date.now() - startedAt < 110_000) {
        await new Promise((r) => setTimeout(r, 2500));
        const pollRes = await fetch(`${CLOUDAPK_BASE}/getPackageJob?id=${encodeURIComponent(jobId)}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!pollRes.ok) continue;
        const job = (await pollRes.json()) as { status?: string; errors?: string[] };
        jobStatus = job.status || jobStatus;
        if (Array.isArray(job.errors)) lastErrors = job.errors;
        if (jobStatus === 'Completed' || jobStatus === 'Failed') break;
      }

      if (jobStatus !== 'Completed') {
        const rawErr = lastErrors[lastErrors.length - 1] || '';
        const isNotPublished = /404|302|401|403|ENOTFOUND|Failed to download icon/i.test(rawErr);
        return res.status(422).json({
          ok: false,
          error: isNotPublished
            ? 'رابط الموقع غير متاح للعامة بعد (404/محمي بتسجيل الدخول). اضغط زر Publish لنشر الموقع أولاً ثم أعد الضغط على «توليد ملف APK الآن».'
            : `تعذر إكمال بناء ملف الـ APK (${jobStatus}). تأكد من نشر الموقع بشكل عام ثم أعد المحاولة.`,
        });
      }

      const zipRes = await fetch(`${CLOUDAPK_BASE}/downloadPackageZip?id=${encodeURIComponent(jobId)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!zipRes.ok) {
        return res.status(502).json({ ok: false, error: 'تم البناء لكن تعذر تنزيل حزمة الـ APK.' });
      }
      const zipBuf = Buffer.from(await zipRes.arrayBuffer());
      const entries = extractZipEntries(zipBuf);

      let apkBuf: Buffer | null = null;
      let apkEntryName = 'EVEREST-Translation.apk';
      let extractedFingerprints: string[] = [];

      for (const [entryName, entryBuf] of entries.entries()) {
        const lower = entryName.toLowerCase();
        if (lower.endsWith('-signed.apk') || (lower.endsWith('.apk') && !apkBuf)) {
          apkBuf = entryBuf;
          apkEntryName = path.basename(entryName);
        }
        if (lower.endsWith('assetlinks.json')) {
          try {
            const parsed = JSON.parse(entryBuf.toString('utf8')) as Array<{
              target?: { sha256_cert_fingerprints?: string[] };
            }>;
            for (const stmt of parsed) {
              const fps = stmt?.target?.sha256_cert_fingerprints || [];
              for (const fp of fps) {
                const clean = String(fp || '').trim().toUpperCase();
                if (/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(clean) && !extractedFingerprints.includes(clean)) {
                  extractedFingerprints.push(clean);
                }
              }
            }
          } catch {
            // Ignore assetlinks parse issue
          }
        }
      }

      if (!apkBuf || apkBuf.length < 64 || apkBuf[0] !== 0x50 || apkBuf[1] !== 0x4b) {
        return res.status(502).json({ ok: false, error: 'لم يتم العثور على ملف APK صالح داخل الحزمة المبنية.' });
      }

      const apkTmp = `${APK_FILE_PATH}.tmp`;
      fs.writeFileSync(apkTmp, apkBuf, { mode: 0o600 });
      fs.renameSync(apkTmp, APK_FILE_PATH);

      const zipTmp = `${PLAY_BUNDLE_PATH}.tmp`;
      fs.writeFileSync(zipTmp, zipBuf, { mode: 0o600 });
      fs.renameSync(zipTmp, PLAY_BUNDLE_PATH);

      const mergedFingerprints = Array.from(
        new Set([...(existing.sha256Fingerprints || []), ...extractedFingerprints])
      );
      ops.mobileAppConfig = {
        ...existing,
        packageName: packageId,
        versionName,
        sha256Fingerprints: mergedFingerprints,
        uploadedApkName: apkEntryName,
        uploadedApkSize: apkBuf.length,
        uploadedApkUpdatedAt: new Date().toISOString(),
      };
      writeOpsStore(ops);

      return res.json({
        ok: true,
        downloadUrl: '/api/public/download-apk',
        apkSize: apkBuf.length,
        fingerprintsAdded: extractedFingerprints.length,
        config: {
          ...ops.mobileAppConfig,
          hasUploadedFile: true,
          hasPlayBundle: true,
        },
      });
    } catch (err) {
      console.error('Automated APK build failed:', err);
      return res.status(500).json({ ok: false, error: 'حدث خطأ أثناء الاتصال بخدمة بناء الأندرويد.' });
    }
  });

  // ------------------------------------------------------------------
  // Bulk Client Account Creator & Grouped Client Document Sheets Importer
  // ------------------------------------------------------------------
  const requireClientImportPerm = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const acc = req.staffAccount;
    if (!acc) return res.status(401).json({ ok: false, error: 'Authentication required' });
    if (acc.isSuperAdmin || acc.permissions.clients || acc.permissions.documents) return next();
    return res.status(403).json({ ok: false, error: 'Clients or Documents permission required.' });
  };

  // 1) Import organized ZIP archive (folders named after clients + PDF/Image/Word/Excel sheets)
  app.post(
    '/api/ops/import-clients-zip',
    requireStaffAuth,
    requireClientImportPerm,
    express.raw({ type: ['application/zip', 'application/x-zip-compressed', 'application/octet-stream'], limit: '80mb' }),
    (req: AuthedRequest, res) => {
      const zipBuf = req.body;
      if (!Buffer.isBuffer(zipBuf) || zipBuf.length < 22 || zipBuf[0] !== 0x50 || zipBuf[1] !== 0x4b) {
        return res.status(400).json({ ok: false, error: 'الملف المرفوع ليس ملف ZIP صالحاً.' });
      }
      const actor = req.staffAccount?.fullName || req.staffAccount?.username || 'admin';
      const defaultVisible = String(req.headers['x-client-visible'] || 'false') === 'true';
      const entries = extractZipEntries(zipBuf);
      if (entries.size === 0) {
        return res.status(400).json({ ok: false, error: 'ملف ZIP فارغ أو غير مدعوم.' });
      }

      const ops = readOpsStore();
      let createdClients = 0;
      let updatedClients = 0;
      let importedDocuments = 0;
      let skippedFiles = 0;
      const touchedClientIds = new Set<string>();
      const MAX_BATCH_FILES = 500;
      let processedCount = 0;

      // Pass 1: Process any Excel/CSV master client lists embedded inside the ZIP first
      for (const [rawEntryName, entryBuf] of entries.entries()) {
        if (
          rawEntryName.startsWith('__MACOSX/') ||
          rawEntryName.includes('/._') ||
          path.basename(rawEntryName).startsWith('.') ||
          rawEntryName.includes('..')
        ) {
          continue;
        }
        const ext = path.extname(rawEntryName).replace('.', '').toLowerCase();
        if (ext === 'xlsx' || ext === 'csv') {
          try {
            const rows = ext === 'xlsx' ? parseXlsxRows(entryBuf) : parseCsvRows(entryBuf.toString('utf8'));
            const parsedClients = parseClientTableRows(rows);
            for (const rowClient of parsedClients) {
              const r = upsertClientRecord(ops, rowClient);
              if (r.created) createdClients++;
              else if (!touchedClientIds.has(String(r.client.id))) updatedClients++;
              touchedClientIds.add(String(r.client.id));
            }
          } catch {
            // Non-client spreadsheet — still attachable below if inside a client folder
          }
        }
      }

      // Pass 2: Group all client document sheets by folder/client name and store safely
      for (const [rawEntryName, entryBuf] of entries.entries()) {
        if (processedCount >= MAX_BATCH_FILES) {
          skippedFiles++;
          continue;
        }
        if (
          rawEntryName.startsWith('__MACOSX/') ||
          rawEntryName.includes('/._') ||
          path.basename(rawEntryName).startsWith('.') ||
          rawEntryName.includes('..')
        ) {
          continue;
        }
        const ext = path.extname(rawEntryName).replace('.', '').toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext) || entryBuf.length === 0 || entryBuf.length > MAX_UPLOAD_BYTES) {
          skippedFiles++;
          continue;
        }

        const derived = deriveClientInfoFromPath(rawEntryName);
        // Skip root-level master CSV/XLSX files from being attached as a fake client named after the sheet
        const pathParts = rawEntryName.replace(/\\/g, '/').split('/').filter(Boolean);
        if (pathParts.length === 1 && (ext === 'xlsx' || ext === 'csv')) {
          continue;
        }

        const fileId = `imp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
        const targetPath = path.resolve(UPLOADS_DIR, fileId);
        if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
          skippedFiles++;
          continue;
        }
        fs.writeFileSync(targetPath, entryBuf, { mode: 0o600 });
        processedCount++;

        const result = upsertClientRecord(
          ops,
          {
            name: derived.clientName,
            phone: derived.phone,
            email: derived.email,
          },
          {
            name: derived.fileName,
            fileUrl: `/api/files/${fileId}`,
            fileType: ext === 'pdf' ? 'application/pdf' : ext,
            sizeBytes: entryBuf.length,
            uploadedBy: actor,
            category: detectDocCategory(derived.fileName),
            clientVisible: defaultVisible,
          }
        );

        if (result.created) createdClients++;
        else if (!touchedClientIds.has(String(result.client.id))) updatedClients++;
        touchedClientIds.add(String(result.client.id));
        if (result.docAdded) importedDocuments++;
      }

      writeOpsStore(ops);
      return res.json({
        ok: true,
        createdClients,
        updatedClients,
        importedDocuments,
        skippedFiles,
        totalClients: ops.clients.length,
        clients: ops.clients,
      });
    }
  );

  // 2) Import standalone Excel (.xlsx) or CSV (.csv) client list
  app.post(
    '/api/ops/import-clients-sheet',
    requireStaffAuth,
    requireClientImportPerm,
    express.raw({
      type: [
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/csv',
        'application/csv',
        'application/octet-stream',
      ],
      limit: '25mb',
    }),
    (req: AuthedRequest, res) => {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 4) {
        return res.status(400).json({ ok: false, error: 'الملف فارغ أو غير صالح.' });
      }
      const rawName = decodeURIComponent(String(req.headers['x-sheet-filename'] || 'clients.csv'));
      const ext = path.extname(rawName).replace('.', '').toLowerCase();
      let rows: string[][] = [];
      try {
        if (ext === 'xlsx' || (buf[0] === 0x50 && buf[1] === 0x4b)) {
          rows = parseXlsxRows(buf);
        } else {
          rows = parseCsvRows(buf.toString('utf8'));
        }
      } catch {
        return res.status(400).json({ ok: false, error: 'تعذر قراءة ملف Excel / CSV. تأكد أنه بصيغة .xlsx أو .csv صحيحة.' });
      }

      const parsedClients = parseClientTableRows(rows);
      if (parsedClients.length === 0) {
        return res.status(400).json({ ok: false, error: 'لم يتم العثور على أسماء عملاء داخل الشيت.' });
      }

      const ops = readOpsStore();
      let createdClients = 0;
      let updatedClients = 0;
      for (const item of parsedClients) {
        const r = upsertClientRecord(ops, item);
        if (r.created) createdClients++;
        else updatedClients++;
      }
      writeOpsStore(ops);

      return res.json({
        ok: true,
        createdClients,
        updatedClients,
        importedDocuments: 0,
        totalClients: ops.clients.length,
        clients: ops.clients,
      });
    }
  );

  // 3) Import batch of folder/multi-file uploads (browser webkitdirectory or multi-file drop)
  app.post('/api/ops/import-client-files', requireStaffAuth, requireClientImportPerm, (req: AuthedRequest, res) => {
    const body = (req.body || {}) as {
      files?: Array<{
        relativePath?: string;
        fileName?: string;
        mimeType?: string;
        dataBase64?: string;
        clientNameOverride?: string;
      }>;
      clientVisible?: boolean;
    };
    const items = Array.isArray(body.files) ? body.files : [];
    if (items.length === 0) {
      return res.status(400).json({ ok: false, error: 'لم يتم إرسال أي ملفات.' });
    }
    const actor = req.staffAccount?.fullName || req.staffAccount?.username || 'admin';
    const defaultVisible = Boolean(body.clientVisible);
    const ops = readOpsStore();

    let createdClients = 0;
    let updatedClients = 0;
    let importedDocuments = 0;
    let skippedFiles = 0;
    const touchedIds = new Set<string>();

    for (const item of items.slice(0, 100)) {
      const relPath = String(item.relativePath || item.fileName || '').trim();
      const baseName = path.basename(relPath.replace(/\\/g, '/'));
      if (!baseName || baseName.startsWith('.') || relPath.includes('..')) {
        skippedFiles++;
        continue;
      }
      const ext = path.extname(baseName).replace('.', '').toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext) || !item.dataBase64) {
        skippedFiles++;
        continue;
      }
      const cleanB64 = item.dataBase64.includes(',') ? item.dataBase64.split(',')[1] : item.dataBase64;
      const buf = Buffer.from(cleanB64, 'base64');
      if (buf.length === 0 || buf.length > MAX_UPLOAD_BYTES) {
        skippedFiles++;
        continue;
      }

      // If it's a root-level Excel/CSV client sheet inside a folder upload, also create client accounts from its rows
      const relParts = relPath.replace(/\\/g, '/').split('/').filter(Boolean);
      if (relParts.length <= 2 && (ext === 'xlsx' || ext === 'csv') && !item.clientNameOverride) {
        try {
          const rows = ext === 'xlsx' ? parseXlsxRows(buf) : parseCsvRows(buf.toString('utf8'));
          const parsedClients = parseClientTableRows(rows);
          if (parsedClients.length > 0) {
            for (const cRow of parsedClients) {
              const r = upsertClientRecord(ops, cRow);
              if (r.created) createdClients++;
              else if (!touchedIds.has(String(r.client.id))) updatedClients++;
              touchedIds.add(String(r.client.id));
            }
            continue;
          }
        } catch {
          // Fall through and attach as document
        }
      }

      const fileId = `imp-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, fileId);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        skippedFiles++;
        continue;
      }
      fs.writeFileSync(targetPath, buf, { mode: 0o600 });

      const derived = deriveClientInfoFromPath(relPath, item.clientNameOverride);
      const result = upsertClientRecord(
        ops,
        {
          name: derived.clientName,
          phone: derived.phone,
          email: derived.email,
        },
        {
          name: derived.fileName,
          fileUrl: `/api/files/${fileId}`,
          fileType: item.mimeType || (ext === 'pdf' ? 'application/pdf' : ext),
          sizeBytes: buf.length,
          uploadedBy: actor,
          category: detectDocCategory(derived.fileName),
          clientVisible: defaultVisible,
        }
      );

      if (result.created) createdClients++;
      else if (!touchedIds.has(String(result.client.id))) updatedClients++;
      touchedIds.add(String(result.client.id));
      if (result.docAdded) importedDocuments++;
    }

    writeOpsStore(ops);
    return res.json({
      ok: true,
      createdClients,
      updatedClients,
      importedDocuments,
      skippedFiles,
      totalClients: ops.clients.length,
      clients: ops.clients,
    });
  });

  // 4) Toggle client visibility on any individual sheet from the grouped Client Sheets explorer
  app.patch('/api/ops/client-document-visibility', requireStaffAuth, requireClientImportPerm, (req: AuthedRequest, res) => {
    const { clientId, docId, clientVisible } = (req.body || {}) as {
      clientId?: string;
      docId?: string;
      clientVisible?: boolean;
    };
    if (!clientId || !docId) {
      return res.status(400).json({ ok: false, error: 'clientId and docId are required.' });
    }
    const ops = readOpsStore();
    const client = ops.clients.find((c) => String(c.id) === String(clientId));
    if (!client) return res.status(404).json({ ok: false, error: 'Client not found.' });
    const docs = Array.isArray(client.documents) ? (client.documents as Record<string, unknown>[]) : [];
    const targetDoc = docs.find((d) => String(d.id) === String(docId));
    if (!targetDoc) return res.status(404).json({ ok: false, error: 'Document not found.' });
    targetDoc.clientVisible = Boolean(clientVisible);
    targetDoc.clientAccessUpdatedAt = new Date().toISOString();
    writeOpsStore(ops);
    return res.json({ ok: true, client });
  });

  // ------------------------------------------------------------------
  // Authenticated Server-Side Operational Data Store (for Staff/Admin Bearer sessions)
  // ------------------------------------------------------------------
  app.get('/api/ops/bundle', requireStaffAuth, (req: AuthedRequest, res) => {
    const account = req.staffAccount!;
    const ops = readOpsStore();
    const can = (k: PermKey) => account.isSuperAdmin || Boolean(account.permissions[k]);

    res.json({
      ok: true,
      fileViewToken: signFileViewToken(account.id),
      bundle: {
        orders: can('workflow') || can('dashboard') || can('pos') || can('documents') ? ops.orders : [],
        quotes: can('quotes') || can('dashboard') ? ops.quotes : [],
        clients: can('clients') || can('documents') || can('pos') ? ops.clients : [],
        services: ops.services || [],
        paymentLinks: can('payments') ? ops.paymentLinks : [],
        transactions: can('finance') || can('dashboard') ? ops.transactions : [],
        inventory: can('inventory') ? ops.inventory : [],
        attendance: account.isSuperAdmin || can('attendance')
          ? (account.isSuperAdmin ? ops.attendance : ops.attendance.filter((a) => String(a.staffUid) === account.id))
          : [],
        staffReports: account.isSuperAdmin
          ? ops.staffReports || []
          : (ops.staffReports || []).filter((r) => String(r.staffUid) === account.id),
        attendanceConfig: ops.attendanceConfig || defaultAttendanceConfig(),
        approvals: account.isSuperAdmin
          ? ops.approvals
          : ops.approvals.filter((a) => a.requesterUid === account.id),
        auditLogs: account.isSuperAdmin ? ops.auditLogs : ops.auditLogs.slice(0, 20),
        notifications: ops.notifications,
        promoCodes: ops.promoCodes,
        translators: ops.translators,
        pricing: ops.pricing,
        company: ops.company,
        stats: ops.stats,
        projects: ops.projects,
        faqs: ops.faqs,
        branches: ops.branches,
      },
    });
  });

  // ------------------------------------------------------------------
  // Mandatory GPS Attendance Check-In / Check-Out & Branch Geofence Config
  // ------------------------------------------------------------------
  app.post('/api/attendance/check-in', requireStaffAuth, (req: AuthedRequest, res) => {
    const account = req.staffAccount!;
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    const accuracy = Math.max(0, Math.round(Number(req.body?.accuracy || 0)));
    const branchId = typeof req.body?.branchId === 'string' ? req.body.branchId.trim() : '';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 350) : '';

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        ok: false,
        error: 'موقع GPS إجباري لتسجيل الحضور. يرجى فتح اللوكيشن والمحاولة مرة أخرى.',
      });
    }

    const ops = readOpsStore();
    const cfg = (ops.attendanceConfig || defaultAttendanceConfig()) as {
      shiftStartTime?: string;
      defaultRadiusMeters?: number;
      branches?: Array<{
        branchId: string;
        branchNameAr: string;
        branchNameEn: string;
        lat: number;
        lng: number;
        radiusMeters: number;
      }>;
    };
    const branchList = Array.isArray(cfg.branches) && cfg.branches.length > 0
      ? cfg.branches
      : ((defaultAttendanceConfig().branches as typeof cfg.branches) || []);
    const targetBranch = branchList.find((b) => b.branchId === branchId) || branchList[0];

    const allowedRadius = Math.max(25, Number(targetBranch?.radiusMeters || cfg.defaultRadiusMeters || 200));
    const distanceMeters = targetBranch
      ? haversineMeters(lat, lng, Number(targetBranch.lat), Number(targetBranch.lng))
      : 0;
    const locationVerified = distanceMeters <= allowedRadius;

    // Evaluate local Cairo time against shiftStartTime (HH:MM)
    const now = new Date();
    const cairoParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const getPart = (t: string) => cairoParts.find((p) => p.type === t)?.value || '00';
    const today = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
    const checkInTime = `${getPart('hour')}:${getPart('minute')}`;

    const [startH, startM] = String(cfg.shiftStartTime || '09:30').split(':').map((n) => Number(n) || 0);
    const curMins = Number(getPart('hour')) * 60 + Number(getPart('minute'));
    const shiftMins = startH * 60 + startM;
    const isTimeLate = curMins > shiftMins;

    // Outside office geofence => flagged immediately as off_site + isLate + offSiteAlert
    const status = !locationVerified ? 'off_site' : isTimeLate ? 'late' : 'present';
    const recordId = `att-${account.id}-${today}`;
    const record: Record<string, unknown> = {
      id: recordId,
      staffUid: account.id,
      staffName: account.fullName,
      branchId: targetBranch?.branchId || 'br-mohandessin',
      branchName: targetBranch?.branchNameAr || account.branchName || 'الفرع الرئيسي — المهندسين',
      date: today,
      checkIn: checkInTime,
      status,
      isLate: isTimeLate || !locationVerified,
      locationVerified,
      offSiteAlert: !locationVerified,
      checkInLat: Number(lat.toFixed(6)),
      checkInLng: Number(lng.toFixed(6)),
      checkInAccuracy: accuracy,
      distanceMeters,
      allowedRadiusMeters: allowedRadius,
      notes: notes || (!locationVerified ? `تسجيل حضور خارج نطاق المقر (يبعد ${distanceMeters} متر)` : ''),
    };

    const existingIdx = ops.attendance.findIndex((a) => String(a.id) === recordId);
    if (existingIdx >= 0) {
      return res.status(409).json({ ok: false, error: 'تم تسجيل الحضور لهذا اليوم بالفعل.' });
    }
    ops.attendance.unshift(record);

    if (!locationVerified) {
      ops.notifications.unshift({
        id: `ntf-gps-${Date.now()}`,
        targetUid: 'ALL',
        title: `تنبيه بصمة خارج مقر المكتب — ${account.fullName}`,
        message: `سجّل الموظف ${account.fullName} الحضور الساعة ${checkInTime} من خارج نطاق ${targetBranch?.branchNameAr || 'الفرع'} بمسافة ${distanceMeters} متر (المسموح ${allowedRadius} متر).`,
        kind: 'gps_alert',
        isRead: false,
        createdAt: now.toISOString(),
      });
    }

    ops.auditLogs.unshift({
      id: `aud-att-${Date.now()}`,
      actorUid: account.id,
      actorName: account.fullName,
      action: locationVerified ? 'GPS_CHECKIN' : 'GPS_OFFSITE_ALERT',
      entity: 'attendance',
      details: `${account.fullName} @ ${checkInTime} (${distanceMeters}m from ${targetBranch?.branchNameAr || 'office'})`,
      createdAt: now.toISOString(),
    });

    writeOpsStore(ops);
    return res.json({ ok: true, record });
  });

  app.post('/api/attendance/check-out', requireStaffAuth, (req: AuthedRequest, res) => {
    const account = req.staffAccount!;
    const lat = Number(req.body?.lat);
    const lng = Number(req.body?.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        ok: false,
        error: 'موقع GPS إجباري لتسجيل الانصراف أيضاً.',
      });
    }

    const ops = readOpsStore();
    const now = new Date();
    const cairoParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const getPart = (t: string) => cairoParts.find((p) => p.type === t)?.value || '00';
    const today = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
    const checkOutTime = `${getPart('hour')}:${getPart('minute')}`;

    const recordId = `att-${account.id}-${today}`;
    const idx = ops.attendance.findIndex((a) => String(a.id) === recordId);
    if (idx < 0) {
      return res.status(404).json({ ok: false, error: 'لم يتم العثور على بصمة حضور اليوم.' });
    }

    const existing = ops.attendance[idx];
    if (!account.isSuperAdmin && String(existing.staffUid || '') !== account.id) {
      return res.status(403).json({ ok: false, error: 'لا يمكنك تعديل سجل حضور موظف آخر.' });
    }
    if (existing.checkOut) {
      return res.status(409).json({ ok: false, error: 'تم تسجيل الانصراف بالفعل.' });
    }
    const cfg = (ops.attendanceConfig || defaultAttendanceConfig()) as {
      defaultRadiusMeters?: number;
      branches?: Array<{ branchId: string; lat: number; lng: number; radiusMeters: number }>;
    };
    const branch = (cfg.branches || []).find((b) => b.branchId === String(existing.branchId || ''));
    const allowedRadius = Math.max(25, Number(branch?.radiusMeters || cfg.defaultRadiusMeters || 200));
    const checkOutDistanceMeters = branch ? haversineMeters(lat, lng, Number(branch.lat), Number(branch.lng)) : 0;
    const checkOutLocationVerified = checkOutDistanceMeters <= allowedRadius;

    const updated: Record<string, unknown> = {
      ...existing,
      checkOut: checkOutTime,
      checkOutLat: Number(lat.toFixed(6)),
      checkOutLng: Number(lng.toFixed(6)),
      checkOutDistanceMeters,
      checkOutLocationVerified,
      status: existing.offSiteAlert ? 'off_site' : 'checked_out',
    };
    ops.attendance[idx] = updated;
    writeOpsStore(ops);
    return res.json({ ok: true, record: updated });
  });

  app.post('/api/attendance/config', requireSuperAdmin, (req: AuthedRequest, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || !Array.isArray(body.branches)) {
      return res.status(400).json({ ok: false, error: 'Invalid geofence configuration.' });
    }
    const cleanBranches = body.branches.map((b: Record<string, unknown>) => ({
      branchId: String(b.branchId || '').slice(0, 60),
      branchNameAr: String(b.branchNameAr || '').slice(0, 120),
      branchNameEn: String(b.branchNameEn || '').slice(0, 120),
      lat: Number(b.lat) || 30.0561,
      lng: Number(b.lng) || 31.2001,
      radiusMeters: Math.min(5000, Math.max(30, Math.round(Number(b.radiusMeters) || 200))),
    }));
    const shiftStartTime =
      typeof body.shiftStartTime === 'string' && /^\d{2}:\d{2}$/.test(body.shiftStartTime)
        ? body.shiftStartTime
        : '09:30';
    const nextConfig = {
      shiftStartTime,
      defaultRadiusMeters: Math.min(5000, Math.max(30, Math.round(Number(body.defaultRadiusMeters) || 200))),
      requireGps: true,
      branches: cleanBranches,
    };
    const ops = readOpsStore();
    ops.attendanceConfig = nextConfig;
    ops.auditLogs.unshift({
      id: `aud-geo-${Date.now()}`,
      actorUid: req.staffAccount!.id,
      actorName: req.staffAccount!.fullName,
      action: 'UPDATE_GEOFENCE',
      entity: 'attendanceConfig',
      details: `Updated office GPS geofence (${cleanBranches.length} branches, shift ${shiftStartTime})`,
      createdAt: new Date().toISOString(),
    });
    writeOpsStore(ops);
    return res.json({ ok: true, attendanceConfig: nextConfig });
  });

  // ------------------------------------------------------------------
  // Staff Daily Reports (Every Employee submits -> Super Admin reviews & prints PDF)
  // ------------------------------------------------------------------
  app.post('/api/staff-reports', requireStaffAuth, (req: AuthedRequest, res) => {
    const account = req.staffAccount!;
    const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 180) : '';
    const completedTasks = typeof req.body?.completedTasks === 'string' ? req.body.completedTasks.trim().slice(0, 3000) : '';
    const clientUpdates = typeof req.body?.clientUpdates === 'string' ? req.body.clientUpdates.trim().slice(0, 1500) : '';
    const issuesOrNotes = typeof req.body?.issuesOrNotes === 'string' ? req.body.issuesOrNotes.trim().slice(0, 1500) : '';
    const ordersHandled = Math.max(0, Math.min(999, Math.round(Number(req.body?.ordersHandled) || 0)));

    if (!title || !completedTasks) {
      return res.status(400).json({ ok: false, error: 'عنوان التقرير وملخص الإنجاز مطلوبان.' });
    }

    const ops = readOpsStore();
    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const todayAtt = ops.attendance.find(
      (a) => String(a.staffUid) === account.id && String(a.date) === today
    );
    const existingReports = Array.isArray(ops.staffReports) ? ops.staffReports : [];
    const nextNum = existingReports.length + 1;
    const reportCode = `RPT-${now.getFullYear()}-${String(nextNum).padStart(4, '0')}`;

    const report: Record<string, unknown> = {
      id: `rpt-${Date.now()}`,
      reportCode,
      staffUid: account.id,
      staffName: account.fullName,
      staffTitle: account.title || 'موظف تشغيل',
      branchName: account.branchName || 'الفرع الرئيسي — المهندسين',
      date: today,
      shiftStatus: todayAtt
        ? todayAtt.offSiteAlert
          ? 'خارج موقع المكتب (تنبيه GPS)'
          : todayAtt.isLate
          ? 'حاضر متأخر — داخل المكتب'
          : 'حاضر — داخل المكتب'
        : 'لم يسجل بصمة اليوم',
      locationVerified: todayAtt ? Boolean(todayAtt.locationVerified) : undefined,
      title,
      completedTasks,
      ordersHandled,
      clientUpdates,
      issuesOrNotes,
      status: 'submitted',
      createdAt: now.toISOString(),
    };

    ops.staffReports = [report, ...existingReports];
    ops.notifications.unshift({
      id: `ntf-rpt-${Date.now()}`,
      targetUid: 'ALL',
      title: `تقرير عمل جديد (${reportCode}) — ${account.fullName}`,
      message: `${title} (${ordersHandled} طلبات منجزة)`,
      kind: 'staff_report',
      isRead: false,
      createdAt: now.toISOString(),
    });
    writeOpsStore(ops);
    return res.json({ ok: true, report });
  });

  app.patch('/api/staff-reports/:id', requireSuperAdmin, (req: AuthedRequest, res) => {
    const id = req.params.id || '';
    const status = req.body?.status === 'approved' || req.body?.status === 'reviewed' ? req.body.status : 'reviewed';
    const adminReply = typeof req.body?.adminReply === 'string' ? req.body.adminReply.trim().slice(0, 1000) : '';

    const ops = readOpsStore();
    const list = Array.isArray(ops.staffReports) ? ops.staffReports : [];
    const idx = list.findIndex((r) => String(r.id) === id);
    if (idx < 0) return res.status(404).json({ ok: false, error: 'Report not found.' });

    const updated: Record<string, unknown> = {
      ...list[idx],
      status,
      adminReply,
      reviewedBy: req.staffAccount!.fullName,
      reviewedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    ops.staffReports = list;
    writeOpsStore(ops);
    return res.json({ ok: true, report: updated });
  });

  // ------------------------------------------------------------------
  // Client Portal Authorized Files & Orders Access (Enforces Admin Open/Lock Controls)
  // ------------------------------------------------------------------
  app.post('/api/client-portal/access', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (isLoginRateLimited(ip)) {
      return res.status(429).json({ ok: false, error: 'Too many attempts. Please wait a few minutes.' });
    }

    const rawCode = typeof req.body?.clientCode === 'string' ? req.body.clientCode.trim().toUpperCase() : '';
    const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '') : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    let verifiedEmail = '';

    if (rawEmail) {
      const authHeader = req.headers.authorization || '';
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!idToken || !FIREBASE_WEB_API_KEY) {
        return res.status(401).json({ ok: false, error: 'يلزم تسجيل الدخول والتحقق من البريد الإلكتروني للوصول إلى الحساب.' });
      }
      try {
        const verifyResp = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }),
        });
        const verifyData = verifyResp.ok ? await verifyResp.json() as { users?: Array<{ email?: string; emailVerified?: boolean; disabled?: boolean }> } : null;
        const firebaseUser = verifyData?.users?.[0];
        if (
          !firebaseUser ||
          firebaseUser.disabled ||
          firebaseUser.emailVerified !== true ||
          typeof firebaseUser.email !== 'string' ||
          firebaseUser.email.toLowerCase() !== rawEmail
        ) {
          recordLoginFailure(ip);
          return res.status(401).json({ ok: false, error: 'تعذر التحقق من هوية صاحب البريد الإلكتروني.' });
        }
        verifiedEmail = firebaseUser.email.toLowerCase();
      } catch {
        return res.status(503).json({ ok: false, error: 'تعذر التحقق من جلسة Firebase حالياً.' });
      }
    }

    if (!rawEmail && (!rawCode || rawPhone.length < 8)) {
      return res.status(400).json({
        ok: false,
        error: 'يرجى إدخال كود العميل ورقم الهاتف المسجل بالكامل.',
      });
    }

    const ops = readOpsStore();
    const matchedClient = ops.clients.find((c) => {
      const cCode = String(c.clientCode || '').trim().toUpperCase();
      const cPhone = String(c.phone || '').replace(/\D/g, '');
      const cEmail = String(c.email || '').trim().toLowerCase();
      return Boolean((rawCode && rawPhone.length >= 8 && cCode === rawCode && cPhone === rawPhone) || (verifiedEmail && cEmail === verifiedEmail));
    });

    if (!matchedClient) {
      recordLoginFailure(ip);
      return res.status(404).json({
        ok: false,
        error: 'لم يتم العثور على ملف عميل مطابق للبيانات المدخلة.',
      });
    }

    const cCode = String(matchedClient.clientCode || '');
    const cName = String(matchedClient.name || '');

    // Strictly return ONLY documents explicitly unlocked by Admin (clientVisible === true)
    const allDocs = Array.isArray(matchedClient.documents)
      ? (matchedClient.documents as Record<string, unknown>[])
      : [];
    const visibleDocuments = allDocs
      .filter((d) => d.clientVisible === true)
      .map((d) => ({
        id: d.id,
        docCode: d.docCode,
        title: d.title,
        fileName: d.fileName,
        fileUrl: d.fileUrl,
        category: d.category,
        uploadedAt: d.uploadedAt,
      }));
    const lockedDocumentsCount = Math.max(0, allDocs.length - visibleDocuments.length);

    // Filter linked orders and strip locked file URLs so locked files are never exposed
    const linkedOrders = ops.orders
      .filter((o) => {
        const oCode = String(o.clientCode || '').trim().toUpperCase();
        return Boolean(cCode) && oCode === cCode.trim().toUpperCase();
      })
      .map((o) => {
        const srcVisible = o.sourceVisibleToClient === true;
        const delVisible = o.deliverableVisibleToClient === true;
        // Return only client-facing fields; never expose the internal CRM order object.
        return {
          id: o.id,
          trackingCode: o.trackingCode,
          clientCode: o.clientCode,
          ownerUid: '',
          clientName: cName,
          clientPhone: '',
          clientEmail: '',
          title: o.title,
          serviceType: o.serviceType,
          sourceLang: o.sourceLang,
          targetLang: o.targetLang,
          pages: o.pages,
          words: o.words,
          urgency: o.urgency,
          requiresStamp: Boolean(o.requiresStamp),
          requiresNotary: Boolean(o.requiresNotary),
          stage: o.stage,
          progress: o.progress,
          totalAmount: o.totalAmount,
          paidAmount: o.paidAmount,
          currency: o.currency,
          dueDate: o.dueDate,
          createdAt: o.createdAt,
          updatedAt: o.updatedAt,
          translatorName: o.translatorName,
          sourceFileUrl: srcVisible ? o.sourceFileUrl : undefined,
          sourceFileName: srcVisible ? o.sourceFileName : undefined,
          hasLockedSource: Boolean(o.sourceFileUrl) && !srcVisible,
          deliverableFileUrl: delVisible ? o.deliverableFileUrl : undefined,
          deliverableFileName: delVisible ? o.deliverableFileName : undefined,
          hasLockedDeliverable: Boolean(o.deliverableFileUrl) && !delVisible,
        };
      });

    return res.json({
      ok: true,
      client: {
        clientCode: cCode,
        name: cName,
        archived: Boolean(matchedClient.archived),
      },
      documents: visibleDocuments,
      lockedDocumentsCount,
      orders: linkedOrders,
    });
  });

  app.post('/api/ops/seed', requireSuperAdmin, (req, res) => {
    const payload = req.body && typeof req.body === 'object' ? (req.body as Partial<OpsStoreData>) : {};
    const ops = readOpsStore();
    if (Array.isArray(payload.orders)) ops.orders = payload.orders;
    if (Array.isArray(payload.quotes)) ops.quotes = payload.quotes;
    if (Array.isArray(payload.clients)) ops.clients = payload.clients;
    if (Array.isArray(payload.services)) ops.services = payload.services;
    if (Array.isArray(payload.paymentLinks)) ops.paymentLinks = payload.paymentLinks;
    if (Array.isArray(payload.transactions)) ops.transactions = payload.transactions;
    if (Array.isArray(payload.inventory)) ops.inventory = payload.inventory;
    if (Array.isArray(payload.promoCodes)) ops.promoCodes = payload.promoCodes;
    if (Array.isArray(payload.translators)) ops.translators = payload.translators;
    if (payload.pricing && typeof payload.pricing === 'object') ops.pricing = payload.pricing;
    if (payload.company && typeof payload.company === 'object') ops.company = payload.company;
    writeOpsStore(ops);
    res.json({ ok: true });
  });

  // Super Admin Clean Zero Reset (wipes all operational records back to empty arrays)
  app.post('/api/ops/reset-clean', requireSuperAdmin, (_req, res) => {
    const clean = defaultOpsStore();
    writeOpsStore(clean);
    res.json({ ok: true, bundle: clean });
  });

  // Super Admin JSON Backup Restore (strict allowlist + size caps + audit trail)
  app.post('/api/ops/restore', requireSuperAdmin, (req: AuthedRequest, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ ok: false, error: 'ملف النسخة الاحتياطية غير صالح.' });
    }
    const payload = body as Record<string, unknown>;
    const arrayKeys = [
      'orders',
      'quotes',
      'clients',
      'services',
      'paymentLinks',
      'transactions',
      'inventory',
      'attendance',
      'staffReports',
      'promoCodes',
      'translators',
      'stats',
      'projects',
      'faqs',
      'branches',
    ] as const;

    const ops = readOpsStore();
    const restoredCounts: Record<string, number> = {};
    let totalRestored = 0;

    for (const key of arrayKeys) {
      const raw = payload[key];
      if (Array.isArray(raw)) {
        const clean = raw
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item))
          .slice(0, 2000);
        (ops as unknown as Record<string, unknown>)[key] = clean;
        restoredCounts[key] = clean.length;
        totalRestored += clean.length;
      }
    }

    if (payload.pricing && typeof payload.pricing === 'object' && !Array.isArray(payload.pricing)) {
      ops.pricing = payload.pricing as Record<string, unknown>;
    }
    if (payload.company && typeof payload.company === 'object' && !Array.isArray(payload.company)) {
      ops.company = payload.company as Record<string, unknown>;
    }

    if (totalRestored === 0 && !payload.pricing && !payload.company) {
      return res.status(400).json({
        ok: false,
        error: 'لم يتم العثور على أي مجموعات بيانات صالحة داخل ملف JSON.',
      });
    }

    ops.auditLogs.unshift({
      id: `aud-rst-${Date.now()}`,
      actorUid: req.staffAccount!.id,
      actorName: req.staffAccount!.fullName,
      action: 'RESTORE_BACKUP',
      entity: 'system',
      details: `Restored JSON backup (${totalRestored} total records)`,
      createdAt: new Date().toISOString(),
    });

    writeOpsStore(ops);
    return res.json({ ok: true, restoredCounts, totalRestored });
  });

  app.post('/api/ops/entity/:col', requireStaffAuth, (req: AuthedRequest, res) => {
    const col = req.params.col || '';
    if (!ALLOWED_OPS_COLLECTIONS.has(col)) {
      return res.status(400).json({ ok: false, error: 'Unsupported collection.' });
    }
    const account = req.staffAccount!;
    const neededPerm = collectionPermission(col);
    const allowed =
      account.isSuperAdmin ||
      col === 'approvals' ||
      col === 'auditLogs' ||
      (col === 'orders' && (account.permissions.pos || account.permissions.workflow || account.permissions.documents || account.permissions.clients)) ||
      (col === 'clients' && (account.permissions.clients || account.permissions.documents || account.permissions.pos)) ||
      (col === 'services' && (account.permissions.services || account.permissions.pricing || account.permissions.cms)) ||
      (neededPerm ? Boolean(account.permissions[neededPerm]) : false);

    if (!allowed) {
      return res.status(403).json({ ok: false, error: 'ليس لديك صلاحية تنفيذ هذا الإجراء.' });
    }
    if ((col === 'pricing' || col === 'company' || col === 'promoCodes' || col === 'stats' || col === 'projects' || col === 'faqs' || col === 'branches') && !account.isSuperAdmin && !account.permissions[neededPerm!]) {
      return res.status(403).json({ ok: false, error: 'صلاحية الإدارة مطلوبة.' });
    }

    const item = req.body?.item;
    if (!item || typeof item !== 'object') {
      return res.status(400).json({ ok: false, error: 'Missing item payload.' });
    }

    const ops = readOpsStore();
    if (col === 'pricing' || col === 'company') {
      ops[col] = item as Record<string, unknown>;
    } else if ((col === 'stats' || col === 'projects' || col === 'faqs' || col === 'branches') && Array.isArray(item)) {
      (ops as unknown as Record<string, unknown>)[col] = item.slice(0, 200);
    } else {
      const list = (ops[col as keyof OpsStoreData] as Record<string, unknown>[]) || [];
      if (!Array.isArray(ops[col as keyof OpsStoreData])) {
        (ops as unknown as Record<string, unknown>)[col] = list;
      }
      const itemId = String((item as Record<string, unknown>).id || '');
      if (!itemId) return res.status(400).json({ ok: false, error: 'Item id required.' });
      const idx = list.findIndex((x) => String(x.id) === itemId);
      if (idx >= 0) list[idx] = item as Record<string, unknown>;
      else list.unshift(item as Record<string, unknown>);
    }

    writeOpsStore(ops);
    return res.json({ ok: true });
  });

  app.delete('/api/ops/entity/:col/:id', requireStaffAuth, (req: AuthedRequest, res) => {
    const col = req.params.col || '';
    const id = req.params.id || '';
    if (!ALLOWED_OPS_COLLECTIONS.has(col) || col === 'auditLogs' || col === 'pricing' || col === 'company') {
      return res.status(400).json({ ok: false, error: 'Cannot delete from this collection.' });
    }
    const account = req.staffAccount!;
    if (!account.isSuperAdmin && !account.permissions.canDelete) {
      return res.status(403).json({ ok: false, error: 'صلاحية الحذف مقيدة — يرجى رفع طلب اعتماد للمدير.' });
    }

    const ops = readOpsStore();
    const list = ops[col as keyof OpsStoreData] as Record<string, unknown>[];
    (ops as unknown as Record<string, unknown>)[col] = list.filter((x) => String(x.id) !== id);
    writeOpsStore(ops);
    return res.json({ ok: true });
  });

  // ------------------------------------------------------------------
  // Staff AI Copilot (Gemini Interactions API — gemini-helium)
  // ------------------------------------------------------------------
  app.post('/api/ai/assist', requireStaffAuth, async (req: AuthedRequest, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          ok: false,
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
      }

      const staffAcc = req.staffAccount!;
      if (!staffAcc.isSuperAdmin && !staffAcc.permissions.ai) {
        return res.status(403).json({ ok: false, error: 'AI Copilot permission not enabled for this account.' });
      }

      const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      const lang = req.body?.lang === 'en' ? 'en' : 'ar';
      const contextSummary = typeof req.body?.contextSummary === 'string'
        ? req.body.contextSummary.slice(0, 4000)
        : '';

      if (!message || message.length > 4000) {
        return res.status(400).json({ ok: false, error: 'Invalid prompt length.' });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const systemInstruction =
        lang === 'en'
          ? 'You are EVEREST Operations Copilot for an enterprise certified translation bureau in Cairo. Provide concise, actionable operational insights, bilingual client replies, pricing breakdowns, and workflow recommendations grounded strictly in the provided office snapshot. Respond in crisp, professional English.'
          : 'أنت المساعد التشغيلي الذكي لمكتب إيفرست للترجمة المعتمدة بالقاهرة. قدم إجابات عملية وموجزة ودقيقة باللغة العربية الاحترافية حول تحليل الطلبات، تحصيل المستحقات، صياغة ردود واتساب وبريد احترافية للعملاء، ومراجعة التسعير اعتماداً على بيانات المكتب المزودة فقط.';

      const composedInput = contextSummary
        ? `Office Operational Snapshot:\n${contextSummary}\n\nStaff Request:\n${message}`
        : message;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: composedInput,
        system_instruction: systemInstruction,
        store: false,
      });

      const reply = (interaction as { output_text?: string }).output_text?.trim() || '';
      if (!reply) {
        return res.status(502).json({ ok: false, error: 'Empty response from AI model.' });
      }

      return res.json({ ok: true, reply });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI request failed';
      console.error('[API /api/ai/assist] Error:', msg);
      return res.status(502).json({ ok: false, error: 'AI service is temporarily unavailable.' });
    }
  });

  // ------------------------------------------------------------------
  // Payment Gateway Session Initiation
  // ------------------------------------------------------------------
  app.post('/api/payments/create-session', async (req, res) => {
    try {
      const ip = req.ip || 'unknown';
      if (isPaymentRateLimited(ip)) return res.status(429).json({ ok: false, error: 'Too many payment attempts. Please try again later.' });
      recordPaymentAttempt(ip);
      const amount = Number(req.body?.amount || 0);
      const currency = typeof req.body?.currency === 'string' ? req.body.currency.toUpperCase() : 'EGP';
      const gateway = typeof req.body?.gateway === 'string' ? req.body.gateway.toLowerCase() : 'paymob';
      const orderCode = typeof req.body?.orderCode === 'string' ? req.body.orderCode.slice(0, 60) : '';
      const linkId = typeof req.body?.linkId === 'string' ? req.body.linkId.trim().slice(0, 80) : '';
      const title = typeof req.body?.title === 'string' ? req.body.title.slice(0, 160) : 'EVEREST Certified Translation';

      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
        return res.status(400).json({ ok: false, error: 'Invalid payment amount.' });
      }
      if (!orderCode || orderCode.length < 4) {
        return res.status(400).json({ ok: false, error: 'A valid order code is required.' });
      }
      if (!['EGP', 'USD', 'SAR', 'EUR'].includes(currency)) {
        return res.status(400).json({ ok: false, error: 'Unsupported currency.' });
      }
      if (!['paymob', 'fawry', 'stripe', 'instapay', 'vodafone'].includes(gateway) || !orderCode || !linkId) {
        return res.status(400).json({ ok: false, error: 'Invalid payment gateway, link, or order reference.' });
      }

      if (gateway === 'stripe' && process.env.STRIPE_SECRET_KEY) {
        const configuredAppUrl = (process.env.APP_URL || '').trim();
        if (!configuredAppUrl.startsWith('https://')) {
          return res.status(503).json({ ok: false, error: 'APP_URL must be configured with the public HTTPS website URL before enabling Stripe.' });
        }
        const appUrl = configuredAppUrl.replace(/\/+$/, '');
        const params = new URLSearchParams();
        params.append('mode', 'payment');
        params.append('success_url', `${appUrl}/?pay=${encodeURIComponent(linkId)}&pay_status=success&order=${encodeURIComponent(orderCode)}&session_id={CHECKOUT_SESSION_ID}`);
        params.append('client_reference_id', orderCode);
        params.append('metadata[orderCode]', orderCode);
        params.append('metadata[paymentLinkId]', linkId);
        params.append('cancel_url', `${appUrl}/?pay_status=cancelled&order=${encodeURIComponent(orderCode)}`);
        params.append('line_items[0][price_data][currency]', currency.toLowerCase());
        params.append('line_items[0][price_data][product_data][name]', `${title} (${orderCode})`);
        params.append('line_items[0][price_data][unit_amount]', String(Math.round(amount * 100)));
        params.append('line_items[0][quantity]', '1');

        const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: params.toString(),
        });
        const data = (await stripeRes.json()) as { id?: string; url?: string; error?: { message?: string } };
        if (stripeRes.ok && data.url) {
          return res.json({ ok: true, live: true, gateway: 'stripe', sessionId: data.id, checkoutUrl: data.url });
        }
        return res.status(502).json({ ok: false, error: data.error?.message || 'Stripe session failed.' });
      }

      if (gateway === 'paymob' && process.env.PAYMOB_API_KEY && process.env.PAYMOB_INTEGRATION_ID && process.env.PAYMOB_IFRAME_ID) {
        const authRes = await fetch('https://accept.paymob.com/api/auth/tokens', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ api_key: process.env.PAYMOB_API_KEY }),
        });
        const authData = (await authRes.json()) as { token?: string };
        if (!authData.token) {
          return res.status(502).json({ ok: false, error: 'Paymob authentication failed.' });
        }
        const orderRes = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            auth_token: authData.token,
            delivery_needed: 'false',
            amount_cents: String(Math.round(amount * 100)),
            currency,
            merchant_order_id: `${orderCode}-${Date.now()}`,
            items: [],
          }),
        });
        const orderData = (await orderRes.json()) as { id?: number };
        const keyRes = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            auth_token: authData.token,
            amount_cents: String(Math.round(amount * 100)),
            expiration: 3600,
            order_id: orderData.id,
            billing_data: {
              apartment: 'NA', email: 'client@everest-translation.com', floor: 'NA',
              first_name: 'EVEREST', street: 'Cairo', building: 'NA', phone_number: '+201000000000',
              shipping_method: 'NA', postal_code: '11511', city: 'Cairo', country: 'EG',
              last_name: 'Client', state: 'Cairo',
            },
            currency,
            integration_id: Number(process.env.PAYMOB_INTEGRATION_ID),
          }),
        });
        const keyData = (await keyRes.json()) as { token?: string };
        if (keyData.token) {
          return res.json({
            ok: true,
            live: true,
            gateway: 'paymob',
            checkoutUrl: `https://accept.paymob.com/api/acceptance/iframes/${process.env.PAYMOB_IFRAME_ID}?payment_token=${keyData.token}`,
          });
        }
      }

      if (['fawry', 'instapay', 'vodafone'].includes(gateway)) {
        return res.json({ ok: true, live: false, manual: true, gateway, message: 'Manual transfer selected. Submit the actual provider reference for admin review after payment.' });
      }
      return res.status(503).json({ ok: false, error: `The ${gateway} gateway is not configured. No payment has been created.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payment session failed';
      console.error('[API /api/payments/create-session] Error:', msg);
      return res.status(500).json({ ok: false, error: 'Payment session could not be created.' });
    }
  });

  // ------------------------------------------------------------------
  // Payment reference submission — creates an admin review request only.
  // It never marks a payment as settled; a Super Admin must independently
  // verify the provider/bank record and approve the request in the admin console.
  // ------------------------------------------------------------------
  app.post('/api/payments/verify', (req, res) => {
    const ip = req.ip || 'unknown';
    if (isPaymentRateLimited(ip)) {
      return res.status(429).json({ ok: false, error: 'Too many payment review attempts. Please try again later.' });
    }
    const gateway = typeof req.body?.gateway === 'string' ? req.body.gateway.toLowerCase().slice(0, 24) : '';
    const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim().slice(0, 120) : '';
    const orderCode = typeof req.body?.orderCode === 'string' ? req.body.orderCode.trim().slice(0, 60) : '';
    const linkId = typeof req.body?.linkId === 'string' ? req.body.linkId.trim().slice(0, 80) : '';
    const amount = Number(req.body?.amount);
    const promoCode = typeof req.body?.promoCode === 'string' ? req.body.promoCode.trim().slice(0, 40) : '';
    const discountAmount = Number(req.body?.discountAmount || 0);
    if (!['paymob', 'fawry', 'stripe', 'instapay', 'vodafone'].includes(gateway) ||
        reference.length < 5 || !orderCode || !linkId || !Number.isFinite(amount) || amount <= 0 ||
        !Number.isFinite(discountAmount) || discountAmount < 0) {
      recordPaymentAttempt(ip);
      return res.status(400).json({ ok: false, error: 'بيانات طلب مراجعة الدفع غير مكتملة أو غير صالحة.' });
    }

    const ops = readOpsStore();
    const duplicate = ops.approvals.some((item) => {
      const payload = item.payload && typeof item.payload === 'object' ? item.payload as Record<string, unknown> : {};
      return item.actionType === 'PAYMENT_VERIFICATION' &&
        payload.gateway === gateway && payload.reference === reference && item.status === 'pending';
    });
    if (duplicate) {
      return res.status(409).json({ ok: false, error: 'تم إرسال هذا المرجع بالفعل وهو قيد مراجعة الإدارة.' });
    }

    recordPaymentAttempt(ip);
    const now = new Date().toISOString();
    const approvalId = `payrev-${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
    ops.approvals.unshift({
      id: approvalId,
      requesterUid: 'external-client',
      requesterName: 'عميل بوابة الدفع',
      actionType: 'PAYMENT_VERIFICATION',
      targetCollection: 'paymentLinks',
      targetId: linkId,
      summary: `طلب مراجعة سداد ${orderCode} — ${gateway.toUpperCase()} — مرجع ${reference} — مبلغ ${amount}`,
      payload: { gateway, reference, orderCode, linkId, amount, promoCode, discountAmount },
      status: 'pending',
      createdAt: now,
    });
    ops.approvals = ops.approvals.slice(0, 1000);
    writeOpsStore(ops);
    return res.status(202).json({
      ok: true,
      verified: false,
      pendingReview: true,
      approvalId,
      message: 'تم إرسال بيانات السداد إلى الإدارة للمراجعة. لن يتغير وضع الطلب إلى مدفوع قبل اعتماد الإدارة بعد التحقق من كشف بوابة الدفع أو البنك.',
    });
  });

  // ------------------------------------------------------------------
  // Safe Document File Upload & Download (Path-Traversal Protected)
  // ------------------------------------------------------------------
  app.post('/api/files/upload', (req, res) => {
    const ip = req.ip || 'unknown';
    const nowMs = Date.now();
    const recentUploads = (uploadAttempts.get(ip) || []).filter((ts) => nowMs - ts < 10 * 60 * 1000);
    if (recentUploads.length >= 10) {
      return res.status(429).json({ ok: false, error: 'Upload limit reached. Please try again later.' });
    }
    recentUploads.push(nowMs);
    uploadAttempts.set(ip, recentUploads);
    try {
      const rawName = typeof req.body?.fileName === 'string' ? req.body.fileName : '';
      const base64Data = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64 : '';

      if (!rawName || !base64Data) {
        return res.status(400).json({ ok: false, error: 'Missing file name or data.' });
      }

      const safeOriginal = sanitizeFilename(rawName);
      const ext = getExtension(safeOriginal);
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return res.status(400).json({ ok: false, error: 'Unsupported file type. Allowed: PDF, DOC, DOCX, TXT, JPG, PNG, WEBP.' });
      }

      const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
      if (cleanBase64.length > Math.ceil(MAX_UPLOAD_BYTES * 4 / 3) + 16 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleanBase64)) {
        return res.status(400).json({ ok: false, error: 'Invalid or oversized base64 file payload.' });
      }
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(400).json({ ok: false, error: 'File size must be between 1 byte and 15 MB.' });
      }
      if (!hasExpectedFileSignature(ext, buffer)) {
        return res.status(400).json({ ok: false, error: 'The uploaded file content does not match its extension.' });
      }

      const fileId = `${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${ext}`;
      const targetPath = path.resolve(UPLOADS_DIR, fileId);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ ok: false, error: 'Invalid upload destination.' });
      }

      fs.writeFileSync(targetPath, buffer);
      return res.json({
        ok: true,
        fileId,
        fileName: safeOriginal,
        url: `/api/files/${fileId}`,
        size: buffer.length,
      });
    } catch (err: unknown) {
      console.error('[API /api/files/upload] Error:', err);
      return res.status(500).json({ ok: false, error: 'Upload failed.' });
    }
  });

  app.get('/api/files/:id', (req, res) => {
    const fileId = req.params.id || '';
    if (!/^[a-zA-Z0-9_\-]+\.[a-z0-9]{2,5}$/.test(fileId)) {
      return res.status(400).json({ ok: false, error: 'Invalid file identifier.' });
    }
    const targetPath = path.resolve(UPLOADS_DIR, fileId);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      return res.status(404).json({ ok: false, error: 'File not found.' });
    }

    // Server-side Admin visibility gate:
    // Staff/Admin with Bearer token or scoped read-only staffView token always have full access.
    // Non-staff requests can ONLY open files explicitly unlocked by Admin for the client.
    const isStaffCaller =
      Boolean(resolveAccountFromRequest(req)) ||
      (typeof req.query.staffView === 'string' && verifyFileViewToken(req.query.staffView));

    if (!isStaffCaller) {
      const ops = readOpsStore();
      const targetUrl = `/api/files/${fileId}`;
      let unlockedForClient = false;

      for (const c of ops.clients || []) {
        const docs = Array.isArray(c.documents) ? (c.documents as Record<string, unknown>[]) : [];
        for (const d of docs) {
          if (String(d.fileUrl || '') === targetUrl && d.clientVisible === true) {
            unlockedForClient = true;
          }
        }
      }
      for (const o of ops.orders || []) {
        if (String(o.sourceFileUrl || '') === targetUrl && o.sourceVisibleToClient === true) {
          unlockedForClient = true;
        }
        if (String(o.deliverableFileUrl || '') === targetUrl && o.deliverableVisibleToClient === true) {
          unlockedForClient = true;
        }
      }

      if (!unlockedForClient) {
        return res.status(403).json({
          ok: false,
          error: 'هذا الملف مغلق حالياً من قِبل الإدارة ولا يمكن عرضه إلا بعد إتاحته من لوحة التحكم.',
        });
      }
    }

    const ext = getExtension(fileId);
    const mimeMap: Record<string, string> = {
      pdf: 'application/pdf',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      webp: 'image/webp',
      txt: 'text/plain; charset=utf-8',
      doc: 'application/msword',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
    if (mimeMap[ext]) res.setHeader('Content-Type', mimeMap[ext]);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    res.setHeader(
      'Content-Disposition',
      `${forceDownload ? 'attachment' : 'inline'}; filename="${fileId}"`
    );
    return res.sendFile(targetPath);
  });

  // ------------------------------------------------------------------
  // Vite Dev Middleware or Production Static Serving
  // ------------------------------------------------------------------
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this environment; serve a WebSocket-free Vite client shim
    // so CSS injection and module helpers work without opening a failing HMR socket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends (globalThis.HTMLElement || Object) {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EVEREST server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start EVEREST server:', err);
  process.exit(1);
});
