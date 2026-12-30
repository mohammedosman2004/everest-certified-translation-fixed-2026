import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderUp,
  Loader2,
  Search,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import type { ClientDocumentItem, ClientItem, Lang } from '../../types';

interface AdminClientBulkImportProps {
  lang: Lang;
  authToken: string | null;
  staffViewToken: string | null;
  clients: ClientItem[];
  onClientsSynced: (nextClients: ClientItem[]) => void;
  onJumpToClient: (clientCode: string) => void;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

interface ImportReport {
  createdClients: number;
  updatedClients: number;
  importedDocuments: number;
  skippedFiles: number;
  timestamp: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function withStaffToken(url: string, token: string | null, download = false): string {
  if (!url) return '#';
  const sep = url.includes('?') ? '&' : '?';
  const params: string[] = [];
  if (token && url.startsWith('/api/files/')) {
    params.push(`token=${encodeURIComponent(token)}`);
  }
  if (download) {
    params.push('download=1');
  }
  return params.length ? `${url}${sep}${params.join('&')}` : url;
}

export const AdminClientBulkImport: React.FC<AdminClientBulkImportProps> = ({
  lang,
  authToken,
  staffViewToken,
  clients,
  onClientsSynced,
  onJumpToClient,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [busy, setBusy] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [defaultClientVisible, setDefaultClientVisible] = useState(false);
  const [lastReport, setLastReport] = useState<ImportReport | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sheetFilter, setSheetFilter] = useState<'all' | 'with_docs' | 'no_docs'>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [togglingDocKey, setTogglingDocKey] = useState<string | null>(null);

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const sheetInputRef = useRef<HTMLInputElement | null>(null);
  const multiFilesInputRef = useRef<HTMLInputElement | null>(null);

  const totalDocs = useMemo(
    () => clients.reduce((acc, c) => acc + (c.documents?.length || 0), 0),
    [clients]
  );
  const visibleDocsCount = useMemo(
    () =>
      clients.reduce(
        (acc, c) => acc + (c.documents?.filter((d) => d.clientVisible).length || 0),
        0
      ),
    [clients]
  );

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clients.filter((c) => {
      const docs = c.documents || [];
      if (sheetFilter === 'with_docs' && docs.length === 0) return false;
      if (sheetFilter === 'no_docs' && docs.length > 0) return false;
      if (!q) return true;
      const hitClient =
        c.name.toLowerCase().includes(q) ||
        (c.clientCode || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.notes || '').toLowerCase().includes(q);
      const hitDoc = docs.some(
        (d) =>
          (d.fileName || '').toLowerCase().includes(q) ||
          (d.title || '').toLowerCase().includes(q) ||
          (d.docCode || '').toLowerCase().includes(q)
      );
      return hitClient || hitDoc;
    });
  }, [clients, searchQuery, sheetFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAllVisible = (open: boolean) => {
    const next: Record<string, boolean> = {};
    filteredClients.forEach((c) => {
      next[c.id] = open;
    });
    setExpandedIds(next);
  };

  const downloadCsvTemplate = () => {
    const bom = '\uFEFF';
    const csv =
      bom +
      [
        'اسم العميل,رقم الهاتف,البريد الإلكتروني,الشركة,النوع,ملاحظات',
        'أحمد محمد علي,01012345678,ahmed@example.com,,فرد,ملف ترجمة شهادات',
        'شركة النيل للتجارة,01198765432,info@nile.com,شركة النيل للتجارة,شركة,عقود ومستندات رسمية',
      ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'EVEREST-Clients-Template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleZipUpload = async (file: File) => {
    if (!authToken) {
      onToast(isAr ? 'يرجى تسجيل الدخول للإدارة أولاً' : 'Admin session required', 'error');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.zip')) {
      onToast(isAr ? 'يرجى اختيار ملف مضغوط بامتداد .zip' : 'Please select a .zip archive', 'error');
      return;
    }
    setBusy(true);
    setProgressText(
      isAr
        ? `جاري فك ضغط "${file.name}" وإنشاء حسابات العملاء وتقسيم الشيتات...`
        : `Extracting "${file.name}", creating client accounts & grouping sheets...`
    );
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch('/api/ops/import-clients-zip', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/zip',
          'X-Client-Visible': String(defaultClientVisible),
          Authorization: `Bearer ${authToken}`,
        },
        body: buf,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        createdClients?: number;
        updatedClients?: number;
        importedDocuments?: number;
        skippedFiles?: number;
        clients?: ClientItem[];
      };
      if (!res.ok || !json.ok) {
        onToast(json.error || (isAr ? 'تعذر استيراد ملف ZIP' : 'ZIP import failed'), 'error');
        return;
      }
      if (Array.isArray(json.clients)) {
        onClientsSynced(json.clients);
      }
      setLastReport({
        createdClients: json.createdClients || 0,
        updatedClients: json.updatedClients || 0,
        importedDocuments: json.importedDocuments || 0,
        skippedFiles: json.skippedFiles || 0,
        timestamp: new Date().toISOString(),
      });
      onToast(
        isAr
          ? `تم إنشاء ${json.createdClients || 0} حساب عميل جديد وتقسيم ${json.importedDocuments || 0} شيت/ملف بنجاح`
          : `Created ${json.createdClients || 0} client accounts and grouped ${json.importedDocuments || 0} files`,
        'success'
      );
    } catch {
      onToast(isAr ? 'حدث خطأ أثناء رفع ملف ZIP' : 'Error uploading ZIP archive', 'error');
    } finally {
      setBusy(false);
      setProgressText('');
      if (zipInputRef.current) zipInputRef.current.value = '';
    }
  };

  const handleSheetUpload = async (file: File) => {
    if (!authToken) {
      onToast(isAr ? 'يرجى تسجيل الدخول للإدارة أولاً' : 'Admin session required', 'error');
      return;
    }
    setBusy(true);
    setProgressText(
      isAr
        ? `جاري قراءة شيت "${file.name}" وإنشاء حسابات العملاء تلقائياً...`
        : `Parsing "${file.name}" and creating client accounts...`
    );
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch('/api/ops/import-clients-sheet', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/octet-stream',
          'X-Sheet-Filename': encodeURIComponent(file.name),
          Authorization: `Bearer ${authToken}`,
        },
        body: buf,
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        createdClients?: number;
        updatedClients?: number;
        importedDocuments?: number;
        clients?: ClientItem[];
      };
      if (!res.ok || !json.ok) {
        onToast(json.error || (isAr ? 'تعذر قراءة الشيت' : 'Sheet import failed'), 'error');
        return;
      }
      if (Array.isArray(json.clients)) {
        onClientsSynced(json.clients);
      }
      setLastReport({
        createdClients: json.createdClients || 0,
        updatedClients: json.updatedClients || 0,
        importedDocuments: json.importedDocuments || 0,
        skippedFiles: 0,
        timestamp: new Date().toISOString(),
      });
      onToast(
        isAr
          ? `تم إنشاء ${json.createdClients || 0} حساب عميل وتحديث ${json.updatedClients || 0} عميل من الشيت`
          : `Created ${json.createdClients || 0} and updated ${json.updatedClients || 0} clients`,
        'success'
      );
    } catch {
      onToast(isAr ? 'حدث خطأ أثناء قراءة الشيت' : 'Error importing sheet', 'error');
    } finally {
      setBusy(false);
      setProgressText('');
      if (sheetInputRef.current) sheetInputRef.current.value = '';
    }
  };

  const handleBatchFilesUpload = async (fileList: FileList | null) => {
    if (!authToken || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => !f.name.startsWith('.') && f.size > 0);
    if (files.length === 0) return;

    setBusy(true);
    let totalCreated = 0;
    let totalUpdated = 0;
    let totalDocsImported = 0;
    let totalSkipped = 0;
    let latestClients: ClientItem[] | null = null;

    try {
      const CHUNK_SIZE = 8;
      for (let i = 0; i < files.length; i += CHUNK_SIZE) {
        const chunk = files.slice(i, i + CHUNK_SIZE);
        setProgressText(
          isAr
            ? `جاري رفع وتقسيم الملفات (${Math.min(i + chunk.length, files.length)} / ${files.length})...`
            : `Uploading & grouping files (${Math.min(i + chunk.length, files.length)} / ${files.length})...`
        );
        const payloadFiles = await Promise.all(
          chunk.map(async (f) => ({
            relativePath: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
            fileName: f.name,
            mimeType: f.type || 'application/octet-stream',
            dataBase64: await readFileAsBase64(f),
          }))
        );
        const res = await fetch('/api/ops/import-client-files', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            files: payloadFiles,
            clientVisible: defaultClientVisible,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          error?: string;
          createdClients?: number;
          updatedClients?: number;
          importedDocuments?: number;
          skippedFiles?: number;
          clients?: ClientItem[];
        };
        if (res.ok && json.ok) {
          totalCreated += json.createdClients || 0;
          totalUpdated += json.updatedClients || 0;
          totalDocsImported += json.importedDocuments || 0;
          totalSkipped += json.skippedFiles || 0;
          if (Array.isArray(json.clients)) latestClients = json.clients;
        }
      }

      if (latestClients) {
        onClientsSynced(latestClients);
      }
      setLastReport({
        createdClients: totalCreated,
        updatedClients: totalUpdated,
        importedDocuments: totalDocsImported,
        skippedFiles: totalSkipped,
        timestamp: new Date().toISOString(),
      });
      onToast(
        isAr
          ? `تم إنشاء ${totalCreated} حساب عميل جديد وتقسيم ${totalDocsImported} شيت/ملف حسب اسم كل عميل`
          : `Created ${totalCreated} accounts & organized ${totalDocsImported} sheets by client name`,
        'success'
      );
    } catch {
      onToast(isAr ? 'حدث خطأ أثناء رفع المجلد أو الملفات' : 'Error uploading files', 'error');
    } finally {
      setBusy(false);
      setProgressText('');
      if (folderInputRef.current) folderInputRef.current.value = '';
      if (multiFilesInputRef.current) multiFilesInputRef.current.value = '';
    }
  };

  const handleToggleDocVisibility = async (client: ClientItem, doc: ClientDocumentItem) => {
    if (!authToken) return;
    const key = `${client.id}:${doc.id}`;
    setTogglingDocKey(key);
    try {
      const nextVisible = !doc.clientVisible;
      const res = await fetch('/api/ops/client-document-visibility', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          clientId: client.id,
          docId: doc.id,
          clientVisible: nextVisible,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; client?: ClientItem };
      if (res.ok && json.ok && json.client) {
        onClientsSynced(clients.map((c) => (c.id === client.id ? json.client! : c)));
        const docLabel = doc.fileName || doc.title;
        onToast(
          nextVisible
            ? isAr
              ? `تم فتح الملف "${docLabel}" للعميل ${client.name}`
              : `Unlocked "${docLabel}" for ${client.name}`
            : isAr
              ? `تم إخفاء الملف "${docLabel}" عن العميل`
              : `Hidden "${docLabel}" from client`,
          'info'
        );
      }
    } finally {
      setTogglingDocKey(null);
    }
  };

  return (
    <div className="w-full space-y-6">
      {/* Top Workspace Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#0B2D4D]">
            {isAr ? 'استيراد ملفات العملاء وإنشاء الحسابات تلقائياً' : 'Bulk Client Account & Document Sheets Importer'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {isAr
              ? 'ارفع ملف مضغوط (ZIP) أو مجلد العملاء من جهازك أو شيت Excel/CSV — سيقوم النظام تلقائياً بإنشاء حساب لكل عميل بكود تسلسلي وتقسيم كل الشيتات والأوراق تحت اسم كل عميل.'
              : 'Upload a ZIP archive, client folder, or Excel/CSV sheet — automatically creates sequenced client accounts and organizes every sheet under its client name.'}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 pt-1 font-mono-num">
            <span>
              {isAr ? `العملاء: ${clients.length}` : `Clients: ${clients.length}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isAr ? `إجمالي الشيتات والأوراق: ${totalDocs}` : `Total Sheets: ${totalDocs}`}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {isAr ? `متاح ببوابة العملاء: ${visibleDocsCount}` : `Client Visible: ${visibleDocsCount}`}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={downloadCsvTemplate}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#B68A35]" />
            {isAr ? 'تحميل قالب شيت CSV جاهز' : 'Download CSV Template'}
          </button>
        </div>
      </div>

      {/* Upload Actions Grid (3 Real Upload Modes) */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="text-sm font-extrabold text-[#0B2D4D]">
            {isAr ? 'اختر طريقة رفع ملفات العملاء' : 'Choose Import Method'}
          </div>
          <label className="inline-flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer select-none min-h-[40px]">
            <input
              type="checkbox"
              checked={defaultClientVisible}
              onChange={(e) => setDefaultClientVisible(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 accent-[#0B2D4D]"
            />
            <span>
              {isAr
                ? 'إظهار الأوراق المرفوعة للعميل تلقائياً (اتركه غير محدد للإخفاء والتحكم اليدوي)'
                : 'Auto-unlock uploaded sheets for clients (unchecked = private by default)'}
            </span>
          </label>
        </div>

        {/* Hidden File Inputs */}
        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleZipUpload(f);
          }}
        />
        <input
          ref={folderInputRef}
          type="file"
          multiple
          {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
          className="hidden"
          onChange={(e) => handleBatchFilesUpload(e.target.files)}
        />
        <input
          ref={sheetInputRef}
          type="file"
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleSheetUpload(f);
          }}
        />
        <input
          ref={multiFilesInputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xlsx,.csv,.txt"
          className="hidden"
          onChange={(e) => handleBatchFilesUpload(e.target.files)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Mode 1: ZIP Archive */}
          <button
            type="button"
            disabled={busy}
            onClick={() => zipInputRef.current?.click()}
            className="text-start min-h-[120px] rounded-xl border border-slate-200 hover:border-[#0B2D4D] bg-slate-50/70 hover:bg-[#FFFDF7] p-4 transition-colors flex flex-col justify-between gap-3 disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-2">
              <FileArchive className="w-6 h-6 text-[#B68A35]" />
              <span className="text-[11px] font-bold text-[#0B2D4D]">.ZIP</span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'رفع ملف مضغوط (ZIP)' : 'Upload ZIP Archive'}
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                {isAr
                  ? 'ارفع ملف ZIP يحتوي على مجلدات بأسماء العملاء وبداخل كل مجلد أوراقه وشيتاته.'
                  : 'Upload a ZIP with folders named per client containing their PDFs & sheets.'}
              </p>
            </div>
          </button>

          {/* Mode 2: Whole Folder Upload */}
          <button
            type="button"
            disabled={busy}
            onClick={() => folderInputRef.current?.click()}
            className="text-start min-h-[120px] rounded-xl border border-slate-200 hover:border-[#0B2D4D] bg-slate-50/70 hover:bg-[#FFFDF7] p-4 transition-colors flex flex-col justify-between gap-3 disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-2">
              <FolderUp className="w-6 h-6 text-[#0B2D4D]" />
              <span className="text-[11px] font-bold text-[#0B2D4D]">Folder</span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'اختيار مجلد العملاء كامل' : 'Select Clients Folder'}
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                {isAr
                  ? 'اختر مجلد العملاء مباشرة من جهازك بدون ضغط، وسيتم تقسيم كل عميل بأوراقه.'
                  : 'Pick an entire clients directory directly — auto-groups every subfolder.'}
              </p>
            </div>
          </button>

          {/* Mode 3: Excel / CSV */}
          <button
            type="button"
            disabled={busy}
            onClick={() => sheetInputRef.current?.click()}
            className="text-start min-h-[120px] rounded-xl border border-slate-200 hover:border-[#0B2D4D] bg-slate-50/70 hover:bg-[#FFFDF7] p-4 transition-colors flex flex-col justify-between gap-3 disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-2">
              <FileSpreadsheet className="w-6 h-6 text-emerald-700" />
              <span className="text-[11px] font-bold text-emerald-700">.XLSX / .CSV</span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'رفع شيت إكسل أو CSV' : 'Upload Excel / CSV Sheet'}
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                {isAr
                  ? 'ينشئ حسابات كل العملاء أوتوماتيكياً من صفوف الإكسل (الاسم، الهاتف، الإيميل).'
                  : 'Creates client accounts automatically from spreadsheet rows.'}
              </p>
            </div>
          </button>

          {/* Mode 4: Multiple PDFs / Images */}
          <button
            type="button"
            disabled={busy}
            onClick={() => multiFilesInputRef.current?.click()}
            className="text-start min-h-[120px] rounded-xl border border-slate-200 hover:border-[#0B2D4D] bg-slate-50/70 hover:bg-[#FFFDF7] p-4 transition-colors flex flex-col justify-between gap-3 disabled:opacity-50"
          >
            <div className="flex items-center justify-between gap-2">
              <Upload className="w-6 h-6 text-[#1E4E79]" />
              <span className="text-[11px] font-bold text-[#1E4E79]">PDF / IMG</span>
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'رفع عدة أوراق وملفات معاً' : 'Upload Multiple Files'}
              </div>
              <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                {isAr
                  ? 'اختر عدة ملفات PDF أو صور (مثال: أحمد علي - شهادة ميلاد.pdf) لفرزها تلقائياً.'
                  : 'Pick multiple PDFs/images named "Client Name - Doc.pdf" to auto-sort.'}
              </p>
            </div>
          </button>
        </div>

        {/* Live Progress Indicator */}
        {busy && (
          <div className="rounded-xl bg-[#071E35] text-white px-4 py-3.5 flex items-center gap-3 text-xs font-bold">
            <Loader2 className="w-4 h-4 text-[#E8C983] animate-spin shrink-0" />
            <span>{progressText || (isAr ? 'جاري المعالجة...' : 'Processing...')}</span>
          </div>
        )}

        {/* Last Import Summary */}
        {lastReport && !busy && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-mono-num">
                {isAr
                  ? `تم الاستيراد بنجاح: ${lastReport.createdClients} حساب عميل جديد · ${lastReport.updatedClients} عميل محدّث · ${lastReport.importedDocuments} شيت/ورقة مرتبطة`
                  : `Import complete: ${lastReport.createdClients} new clients · ${lastReport.updatedClients} updated · ${lastReport.importedDocuments} sheets linked`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => expandAllVisible(true)}
              className="text-xs font-extrabold text-emerald-800 hover:underline whitespace-nowrap self-start sm:self-auto"
            >
              {isAr ? 'عرض كل شيتات العملاء بالأسفل' : 'Expand All Client Sheets'}
            </button>
          </div>
        )}
      </div>

      {/* Grouped Client Document Sheets Explorer */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-[#0B2D4D]">
              {isAr ? 'شيتات وأوراق العملاء مقسمة حسب اسم كل عميل' : 'Client Sheets & Documents Grouped by Client Name'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'اضغط على أي عميل لعرض أوراقه، فتحها، تنزيلها، أو التحكم في ظهورها للعميل في حسابه.'
                : 'Click any client row to open, download, or toggle portal visibility for each sheet.'}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isAr ? 'بحث باسم العميل، الكود، أو اسم الورقة...' : 'Search client, code, or sheet...'}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 ps-9 pe-3 py-2 text-xs focus:outline-none focus:border-[#0B2D4D]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
              {(
                [
                  { id: 'all', ar: 'الكل', en: 'All' },
                  { id: 'with_docs', ar: 'بها أوراق', en: 'With Sheets' },
                  { id: 'no_docs', ar: 'بدون أوراق', en: 'No Sheets' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSheetFilter(f.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    sheetFilter === f.id
                      ? 'bg-white text-[#0B2D4D] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {isAr ? f.ar : f.en}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredClients.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-extrabold text-slate-700">
              {clients.length === 0
                ? isAr
                  ? 'لا يوجد عملاء مرفوعون بعد'
                  : 'No clients imported yet'
                : isAr
                  ? 'لا توجد نتائج مطابقة للبحث'
                  : 'No matching clients found'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {isAr
                ? 'استخدم أي زر بالأعلى لرفع ملف ZIP أو مجلد العملاء أو شيت إكسل ليتم إنشاء حسابات العملاء وتقسيم أوراقهم فوراً هنا.'
                : 'Use any upload option above to import a ZIP archive, client folder, or Excel/CSV sheet.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredClients.map((client) => {
              const docs = client.documents || [];
              const isExpanded = expandedIds[client.id] ?? docs.length > 0;
              return (
                <div key={client.id} className="bg-white">
                  {/* Client Group Header Row */}
                  <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                    <button
                      type="button"
                      onClick={() => toggleExpand(client.id)}
                      className="flex items-center gap-3 text-start flex-1 min-w-0 min-h-[44px]"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#0B2D4D]/8 text-[#0B2D4D] flex items-center justify-center shrink-0">
                        <FolderOpen className="w-5 h-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-extrabold text-slate-900 truncate">
                            {client.name}
                          </span>
                          <span className="text-xs font-mono-num font-bold text-[#B68A35]">
                            {client.clientCode}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 font-mono-num">
                          <span>{client.phone || (isAr ? 'بدون هاتف' : 'No phone')}</span>
                          {client.email && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="truncate">{client.email}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-bold text-[#0B2D4D]">
                            {isAr ? `${docs.length} ورقة / شيت` : `${docs.length} sheets`}
                          </span>
                        </div>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onJumpToClient(client.clientCode)}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-[#0B2D4D] text-xs font-bold text-[#0B2D4D] whitespace-nowrap"
                      >
                        <UserCheck className="w-3.5 h-3.5 text-[#B68A35]" />
                        {isAr ? 'فتح حساب العميل' : 'Open Client Account'}
                      </button>
                    </div>
                  </div>

                  {/* Grouped Document Sheets under this Client */}
                  {isExpanded && (
                    <div className="bg-slate-50/70 border-t border-slate-100 px-4 sm:px-6 py-3">
                      {docs.length === 0 ? (
                        <div className="text-xs text-slate-500 py-2">
                          {isAr
                            ? 'تم إنشاء حساب العميل — لم تُرفق أوراق أو شيتات لهذا العميل بعد.'
                            : 'Client account created — no document sheets attached yet.'}
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200/70">
                          {docs.map((doc) => {
                            const toggleKey = `${client.id}:${doc.id}`;
                            const viewHref = withStaffToken(doc.fileUrl, staffViewToken, false);
                            const downloadHref = withStaffToken(doc.fileUrl, staffViewToken, true);
                            return (
                              <div
                                key={doc.id}
                                className="py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <FileText className="w-4 h-4 text-[#B68A35] shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-900 truncate">
                                      {doc.fileName || doc.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500 font-mono-num flex flex-wrap items-center gap-2">
                                      <span>{doc.docCode}</span>
                                      {doc.notes && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span>{doc.notes}</span>
                                        </>
                                      )}
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {doc.uploadedAt
                                          ? new Date(doc.uploadedAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')
                                          : '—'}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span className={doc.clientVisible ? 'text-emerald-700 font-bold' : 'text-slate-500'}>
                                        {doc.clientVisible
                                          ? isAr
                                            ? 'مفتوح للعميل'
                                            : 'Visible to client'
                                          : isAr
                                            ? 'مخفي عن العميل'
                                            : 'Hidden from client'}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    disabled={togglingDocKey === toggleKey}
                                    onClick={() => handleToggleDocVisibility(client, doc)}
                                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors whitespace-nowrap ${
                                      doc.clientVisible
                                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                    }`}
                                  >
                                    {doc.clientVisible ? (
                                      <Eye className="w-3.5 h-3.5" />
                                    ) : (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    )}
                                    {doc.clientVisible
                                      ? isAr
                                        ? 'إخفاء عن العميل'
                                        : 'Hide'
                                      : isAr
                                        ? 'فتح للعميل'
                                        : 'Show to Client'}
                                  </button>

                                  <a
                                    href={viewHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-[#0B2D4D] whitespace-nowrap"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    {isAr ? 'معاينة' : 'View'}
                                  </a>

                                  <a
                                    href={downloadHref}
                                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-bold whitespace-nowrap"
                                  >
                                    <Download className="w-3.5 h-3.5 text-[#E8C983]" />
                                    {isAr ? 'تنزيل' : 'Download'}
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
