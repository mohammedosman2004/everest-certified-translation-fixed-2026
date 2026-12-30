export function generateNextCode(
  prefix: string,
  existingCodes: Array<string | undefined | null>,
  padLength = 4,
  includeYear = true
): string {
  const year = new Date().getFullYear();
  const basePrefix = includeYear ? `${prefix}-${year}-` : `${prefix}-`;
  let maxNum = 0;

  for (const code of existingCodes) {
    if (!code) continue;
    const match = code.match(/(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }

  }

  return `${basePrefix}${String(maxNum + 1).padStart(padLength, '0')}`;
}

export function generateSecureTrackingCode(date = new Date()): string {
  const randomPart = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `EV-${date.getFullYear()}-${randomPart}`;
}

export function ensureClientCode(code: string | undefined, indexFallback: number): string {
  if (code && code.trim()) return code.trim();
  const year = new Date().getFullYear();
  return `CLI-${year}-${String(indexFallback + 1).padStart(4, '0')}`;
}

export function isPdfFile(fileName?: string, fileUrl?: string): boolean {
  const target = `${fileName || ''} ${fileUrl || ''}`.toLowerCase();
  return target.includes('.pdf');
}

export function isImageFile(fileName?: string, fileUrl?: string): boolean {
  const target = `${fileName || ''} ${fileUrl || ''}`.toLowerCase();
  return /\.(jpg|jpeg|png|webp)(\?|$|\s)/.test(target);
}

export function withFileAccessParams(
  fileUrl: string,
  opts?: { download?: boolean; staffViewToken?: string | null }
): string {
  if (!fileUrl) return '';
  const sep = fileUrl.includes('?') ? '&' : '?';
  const params: string[] = [];
  if (opts?.download) params.push('download=1');
  if (opts?.staffViewToken && fileUrl.startsWith('/api/files/')) {
    params.push(`staffView=${encodeURIComponent(opts.staffViewToken)}`);
  }
  return params.length ? `${fileUrl}${sep}${params.join('&')}` : fileUrl;
}

