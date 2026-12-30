import React from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import type { Lang } from '../types';
import { isImageFile, isPdfFile, withFileAccessParams } from '../utils/codes';

export interface PreviewFilePayload {
  title: string;
  fileName: string;
  fileUrl: string;
  docCode?: string;
  clientName?: string;
  clientCode?: string;
}

interface PdfPreviewModalProps {
  file: PreviewFilePayload | null;
  lang: Lang;
  staffViewToken?: string | null;
  onClose: () => void;
}

export const PdfPreviewModal: React.FC<PdfPreviewModalProps> = ({ file, lang, staffViewToken, onClose }) => {
  if (!file) return null;
  const isAr = lang === 'ar';
  const pdf = isPdfFile(file.fileName, file.fileUrl);
  const img = isImageFile(file.fileName, file.fileUrl);
  const viewUrl = withFileAccessParams(file.fileUrl, { staffViewToken });
  const downloadUrl = withFileAccessParams(file.fileUrl, { download: true, staffViewToken });

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-3 sm:p-6">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="px-5 py-3.5 bg-[#071E35] text-white flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#B68A35]/20 border border-[#E8C983]/30 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-[#E8C983]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">{file.title}</h3>
              <div className="text-[11px] text-slate-300 font-mono-num truncate">
                {file.docCode ? `${file.docCode} · ` : ''}
                {file.clientCode ? `${file.clientCode} · ` : ''}
                {file.clientName ? `${file.clientName} · ` : ''}
                {file.fileName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={viewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {isAr ? 'فتح في نافذة' : 'Open Tab'}
            </a>
            <a
              href={downloadUrl}
              download={file.fileName}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#B68A35] hover:bg-[#9C7429] text-white text-xs font-bold transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {isAr ? 'تحميل الملف' : 'Download'}
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white transition"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Viewer Viewport */}
        <div className="flex-1 bg-slate-100 overflow-hidden relative flex items-center justify-center">
          {pdf ? (
            <iframe
              title={file.fileName}
              src={`${viewUrl}#toolbar=1&navpanes=0`}
              className="w-full h-full border-0 bg-white"
            />
          ) : img ? (
            <div className="w-full h-full overflow-auto p-6 flex items-center justify-center">
              <img
                src={viewUrl}
                alt={file.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full rounded-xl shadow-lg border border-slate-200 bg-white"
              />
            </div>
          ) : (
            <div className="max-w-md text-center p-8 bg-white border border-slate-200 rounded-2xl space-y-4">
              <FileText className="w-10 h-10 text-[#0B2D4D] mx-auto" />
              <div>
                <h4 className="font-bold text-sm text-[#0B2D4D]">{file.fileName}</h4>
                <p className="text-xs text-slate-500 mt-1">
                  {isAr
                    ? 'هذا التنسيق لا يدعم المعاينة المباشرة داخل المتصفح. يمكنك تحميله فوراً للاطلاع عليه.'
                    : 'This document format requires direct download to open.'}
                </p>
              </div>
              <a
                href={downloadUrl}
                download={file.fileName}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
              >
                <Download className="w-4 h-4" />
                {isAr ? 'تنزيل المستند الآن' : 'Download Document'}
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
