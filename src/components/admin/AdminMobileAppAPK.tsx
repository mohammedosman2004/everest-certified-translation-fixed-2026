import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  Github,
  KeyRound,
  Link2,
  Loader2,
  Package,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Lang } from '../../types';

interface MobileAppConfigPayload {
  packageName: string;
  versionName: string;
  sha256Fingerprints: string[];
  externalApkUrl: string;
  uploadedApkName?: string;
  uploadedApkSize?: number;
  uploadedApkUpdatedAt?: string;
  hasUploadedFile?: boolean;
  hasPlayBundle?: boolean;
}

interface AdminMobileAppAPKProps {
  lang: Lang;
  authToken: string | null;
  isSuperAdmin: boolean;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const AdminMobileAppAPK: React.FC<AdminMobileAppAPKProps> = ({
  lang,
  authToken,
  isSuperAdmin,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const defaultPublishedUrl = currentOrigin.includes('ais-dev-')
    ? currentOrigin.replace('ais-dev-', 'ais-pre-')
    : currentOrigin;

  const [liveUrl, setLiveUrl] = useState(defaultPublishedUrl);
  const [packageName, setPackageName] = useState('com.everest.translation');
  const [versionName, setVersionName] = useState('1.0.0');
  const [externalApkUrl, setExternalApkUrl] = useState('');
  const [fingerprintsText, setFingerprintsText] = useState('');
  const [hasUploadedFile, setHasUploadedFile] = useState(false);
  const [hasPlayBundle, setHasPlayBundle] = useState(false);
  const [uploadedApkName, setUploadedApkName] = useState('');
  const [uploadedApkSize, setUploadedApkSize] = useState(0);
  const [uploadedApkUpdatedAt, setUploadedApkUpdatedAt] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/ops/mobile-app-config', { headers });
      if (res.ok) {
        const json = (await res.json()) as { ok?: boolean; config?: MobileAppConfigPayload };
        if (json.config) {
          setPackageName(json.config.packageName || 'com.everest.translation');
          setVersionName(json.config.versionName || '1.0.0');
          setExternalApkUrl(json.config.externalApkUrl || '');
          setFingerprintsText((json.config.sha256Fingerprints || []).join('\n'));
          setHasUploadedFile(Boolean(json.config.hasUploadedFile));
          setHasPlayBundle(Boolean(json.config.hasPlayBundle));
          setUploadedApkName(json.config.uploadedApkName || '');
          setUploadedApkSize(json.config.uploadedApkSize || 0);
          setUploadedApkUpdatedAt(json.config.uploadedApkUpdatedAt || '');
        }
      }
    } catch {
      onToast(isAr ? 'تعذر تحميل إعدادات تطبيق الأندرويد' : 'Failed to load Android APK config', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authToken]);

  const copyLiveUrl = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl || currentOrigin);
      setCopiedUrl(true);
      onToast(isAr ? 'تم نسخ رابط الموقع بنجاح' : 'Live site URL copied', 'success');
      setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      onToast(isAr ? 'انسخ الرابط يدوياً من الشريط' : 'Please copy the URL manually', 'info');
    }
  };

  const handleGenerateApk = async () => {
    if (!authToken || !isSuperAdmin) {
      onToast(isAr ? 'يتطلب صلاحية المدير العام (Super Admin)' : 'Super Admin permission required', 'error');
      return;
    }
    setGenerateError('');
    setGenerating(true);
    try {
      const res = await fetch('/api/ops/generate-apk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          liveUrl: liveUrl.trim(),
          packageName: packageName.trim(),
          versionName: versionName.trim(),
          appName: 'EVEREST Translation',
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; downloadUrl?: string };
      if (!res.ok || !json.ok) {
        const msg = json.error || (isAr ? 'تعذر توليد ملف APK' : 'Failed to generate APK');
        setGenerateError(msg);
        onToast(msg, 'error');
        return;
      }
      onToast(
        isAr
          ? 'تم بناء وتوقيع ملف EVEREST.apk وربطه بملف Asset Links بنجاح! جاري تنزيل الملف الآن...'
          : 'Signed EVEREST.apk generated and hosted live! Starting download...',
        'success'
      );
      await loadConfig();
      if (json.downloadUrl) {
        const a = document.createElement('a');
        a.href = json.downloadUrl;
        a.download = `EVEREST-Translation-${versionName}.apk`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch {
      const msg = isAr ? 'تعذر الاتصال بالسيرفر أثناء بناء ملف APK' : 'Network error during APK build';
      setGenerateError(msg);
      onToast(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPlayBundle = async () => {
    if (!authToken) return;
    try {
      const res = await fetch('/api/ops/download-play-bundle', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        onToast(isAr ? 'تعذر تحميل حزمة Google Play' : 'Failed to download Play bundle', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'EVEREST-GooglePlay-Bundle.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      onToast(isAr ? 'حدث خطأ أثناء تحميل الحزمة' : 'Error downloading bundle', 'error');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || !isSuperAdmin) {
      onToast(isAr ? 'يتطلب صلاحية المدير العام (Super Admin)' : 'Super Admin permission required', 'error');
      return;
    }
    setSaving(true);
    try {
      const sha256Fingerprints = fingerprintsText
        .split(/[\n,;]+/)
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      const res = await fetch('/api/ops/mobile-app-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          packageName: packageName.trim(),
          versionName: versionName.trim(),
          externalApkUrl: externalApkUrl.trim(),
          sha256Fingerprints,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string; config?: MobileAppConfigPayload };
      if (!res.ok || !json.ok) {
        onToast(json.error || (isAr ? 'تعذر حفظ الإعدادات' : 'Failed to save config'), 'error');
        return;
      }
      onToast(
        isAr ? 'تم حفظ إعدادات تطبيق الأندرويد وملف Asset Links بنجاح' : 'Android APK & Asset Links saved',
        'success'
      );
      await loadConfig();
    } finally {
      setSaving(false);
    }
  };

  const handleUploadApk = async (file: File) => {
    if (!authToken || !isSuperAdmin) {
      onToast(isAr ? 'يتطلب صلاحية المدير العام (Super Admin)' : 'Super Admin permission required', 'error');
      return;
    }
    if (!file.name.toLowerCase().endsWith('.apk')) {
      onToast(isAr ? 'يرجى اختيار ملف بامتداد .apk فقط' : 'Please select a valid .apk file', 'error');
      return;
    }
    if (file.size > 80 * 1024 * 1024) {
      onToast(isAr ? 'الحد الأقصى لحجم ملف APK هو 80 ميجابايت' : 'Maximum APK size is 80 MB', 'error');
      return;
    }
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch('/api/ops/upload-apk', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/vnd.android.package-archive',
          'X-APK-Filename': file.name,
          Authorization: `Bearer ${authToken}`,
        },
        body: buf,
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onToast(json.error || (isAr ? 'فشل رفع ملف APK' : 'APK upload failed'), 'error');
        return;
      }
      onToast(
        isAr
          ? 'تم رفع ملف APK بنجاح! أصبح زر «تحميل تطبيق الأندرويد (.apk)» مفعّلاً على الموقع الآن.'
          : 'APK uploaded! Direct Android download button is now live on the website.',
        'success'
      );
      await loadConfig();
    } catch {
      onToast(isAr ? 'حدث خطأ أثناء رفع الملف' : 'Error uploading APK', 'error');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeleteApk = async () => {
    if (!authToken || !isSuperAdmin) return;
    const res = await fetch('/api/ops/upload-apk', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    if (res.ok) {
      onToast(isAr ? 'تم حذف ملف APK المرفوع من السيرفر' : 'Hosted APK removed', 'info');
      await loadConfig();
    }
  };

  const hasLiveDownload = hasUploadedFile || /^https:\/\//i.test(externalApkUrl.trim());
  const pwaBuilderUrl = `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(liveUrl || currentOrigin)}`;

  return (
    <div className="w-full space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-[#071E35] text-white p-6 border border-[#B68A35]/40 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#B68A35]/20 border border-[#E8C983]/40 flex items-center justify-center shrink-0">
            <Smartphone className="w-6 h-6 text-[#E8C983]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-extrabold">
                {isAr ? 'إصدار وإدارة تطبيق الأندرويد (APK & Google Play)' : 'Android APK & Google Play App Center'}
              </h2>
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md ${
                  hasLiveDownload
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                }`}
              >
                {hasLiveDownload
                  ? isAr
                    ? 'ملف APK متاح للتحميل المباشر'
                    : 'Direct APK Live'
                  : isAr
                    ? 'جاهز لتوليد ملف APK بضغطة واحدة'
                    : 'Ready for 1-Click APK Build'}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed max-w-2xl">
              {isAr
                ? 'تطبيق أندرويد حقيقي (APK) يُثبّت على الهواتف مثل أي تطبيق من Google Play، ومربوط لحظياً بالموقع وقاعدة البيانات: أي تعديل في التطبيق يظهر فوراً في الموقع والعكس.'
                : 'Real installable Android APK (and Google Play AAB) synced live with your website & database so every change reflects instantly.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {hasLiveDownload && (
            <a
              href="/api/public/download-apk"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B68A35] hover:bg-[#9C7327] text-white text-xs font-extrabold transition-colors"
            >
              <Download className="w-4 h-4" />
              {isAr ? 'تحميل ملف APK الحالي' : 'Download Live APK'}
            </a>
          )}
          {hasPlayBundle && isSuperAdmin && (
            <button
              type="button"
              onClick={handleDownloadPlayBundle}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors"
            >
              <Package className="w-4 h-4" />
              {isAr ? 'حزمة Google Play (.aab)' : 'Play Bundle (.aab)'}
            </button>
          )}
          <button
            type="button"
            onClick={loadConfig}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {isAr ? 'تحديث' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* 1-Click Automated Signed APK Builder */}
      <div className="rounded-2xl bg-linear-to-br from-[#FFFDF7] to-white border-2 border-[#B68A35]/60 p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#0B2D4D] text-[#E8C983] flex items-center justify-center shrink-0">
              <Rocket className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0B2D4D]">
                {isAr ? 'بناء وتنزيل ملف EVEREST.apk أوتوماتيكياً بضغطة واحدة' : '1-Click Automated Signed Android APK Builder'}
              </h3>
              <p className="text-xs text-slate-600">
                {isAr
                  ? 'يبني ملف APK مُوقّع جاهز للتثبيت المباشر على الموبايل + ملف .aab لمتجر Google Play + يضبط بصمة SHA-256 تلقائياً على الموقع.'
                  : 'Automatically builds signed EVEREST.apk + Play Store .aab via Microsoft CloudAPK and configures Asset Links.'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              {isAr ? 'رابط الموقع المنشور (HTTPS العام — بعد الضغط على Publish)' : 'Published Public HTTPS URL (after clicking Publish)'}
            </label>
            <input
              type="url"
              dir="ltr"
              value={liveUrl}
              onChange={(e) => setLiveUrl(e.target.value)}
              placeholder="https://your-published-site.run.app"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-mono focus:outline-none focus:border-[#0B2D4D]"
            />
          </div>
          <div className="flex items-end">
            <button
              type="button"
              disabled={!isSuperAdmin || generating || !liveUrl.trim()}
              onClick={handleGenerateApk}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 text-[#E8C983] animate-spin" />
                  <span>{isAr ? 'جاري بناء ملف APK (20-45 ثانية)...' : 'Building signed APK (20-45s)...'}</span>
                </>
              ) : (
                <>
                  <Rocket className="w-4 h-4 text-[#E8C983]" />
                  <span>{isAr ? 'توليد وتنزيل ملف APK الآن' : 'Build & Download APK Now'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {generateError && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900">
            {generateError}
          </div>
        )}
      </div>

      {/* Two Official Real APK Generation Paths */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Method 1: PWABuilder (60 seconds, zero code, official Play Store TWA APK + AAB) */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#0B2D4D] text-[#E8C983] flex items-center justify-center">
                <Package className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-[#0B2D4D]">
                  {isAr ? 'الطريقة 1 (الأسرع — دقيقة واحدة): توليد APK عبر PWABuilder' : 'Method 1 (Fastest — 60s): PWABuilder APK'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {isAr ? 'بدون برمجة — ينتج ملف APK للتثبيت المباشر + ملف AAB لمتجر جوجل بلاي' : 'No coding — outputs installable APK + Google Play AAB'}
                </p>
              </div>
            </div>
          </div>

          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-700 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <li>
              {isAr
                ? 'تأكد أولاً من نشر الموقع (Publish) للحصول على الرابط العام الدائم، ثم انسخ الرابط بالأسفل.'
                : 'Publish the app first to get your permanent HTTPS URL, then copy it below.'}
            </li>
            <li>
              {isAr
                ? 'افتح PWABuilder الرسمي من مايكروسوفت وأدخل رابط الموقع ثم اختر Android → Generate Package.'
                : 'Open Microsoft PWABuilder, paste your live HTTPS URL, and select Android → Generate Package.'}
            </li>
            <li>
              {isAr
                ? 'حمّل الحزمة (تحتوي على ملف .apk للتثبيت المباشر على الموبايل وملف .aab لمتجر Google Play وبصمة SHA-256).'
                : 'Download the bundle (includes direct-install .apk, Play Store .aab, and SHA-256 fingerprint).'}
            </li>
            <li>
              {isAr
                ? 'ارفع ملف .apk بالأسفل ليصبح متاحاً للتحميل المباشر لكل العملاء والموظفين من موقع إيفرست.'
                : 'Upload the .apk below so clients & staff can download it directly from your site.'}
            </li>
          </ol>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyLiveUrl}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
            >
              {copiedUrl ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-[#B68A35]" />}
              {isAr ? 'نسخ رابط الموقع الحالي' : 'Copy Live URL'}
            </button>
            <a
              href={pwaBuilderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-extrabold"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#E8C983]" />
              {isAr ? 'فتح PWABuilder وتوليد APK الآن' : 'Open PWABuilder & Build APK'}
            </a>
          </div>
        </div>

        {/* Method 2: GitHub Actions Native Capacitor Android APK Builder */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center">
              <Github className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'الطريقة 2: بناء APK تلقائياً عبر GitHub (Capacitor Android)' : 'Method 2: Automated GitHub Cloud APK Builder'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr ? 'تم تجهيز ملفات Capacitor وسكربت البناء السحابي داخل المشروع جاهزة للتشغيل' : 'Capacitor Android config & GitHub Action workflow pre-installed'}
              </p>
            </div>
          </div>

          <ol className="list-decimal list-inside space-y-2 text-xs text-slate-700 leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-200">
            <li>
              {isAr
                ? 'اربط المشروع بحساب GitHub الخاص بك من زر GitHub في المنصة.'
                : 'Sync this project to your GitHub repository.'}
            </li>
            <li>
              {isAr
                ? 'في GitHub افتح تبويب Actions ثم اختر «Build EVEREST Android APK» واضغط Run workflow.'
                : 'Open the Actions tab in GitHub, choose "Build EVEREST Android APK", and click Run workflow.'}
            </li>
            <li>
              {isAr
                ? 'أدخل رابط الموقع المنشور (live_url) وسيبني GitHub ملف EVEREST-Translation.apk تلقائياً خلال 3 دقائق مع صلاحيات GPS والإنترنت.'
                : 'Enter your published HTTPS live_url — GitHub compiles EVEREST-Translation.apk automatically with GPS & live sync.'}
            </li>
          </ol>

          <div className="flex items-center gap-2 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {isAr
                ? 'ملف capacitor.config.ts وملف البناء التلقائي build-android-apk.yml جاهزان ومضافان بالمشروع.'
                : 'capacitor.config.ts and .github/workflows/build-android-apk.yml are ready in the project.'}
            </span>
          </div>
        </div>
      </div>

      {/* Direct APK Hosting & Digital Asset Links Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Upload / Host APK on Website */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <FileArchive className="w-5 h-5 text-[#B68A35]" />
            <div>
              <h3 className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'استضافة ملف APK للتحميل المباشر من الموقع' : 'Host Direct APK Download on Website'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'بمجرد رفع ملف .apk هنا، يظهر زر «تحميل تطبيق الأندرويد (.apk)» تلقائياً لكل مستخدمي الموقع.'
                  : 'Upload your built .apk here to enable 1-click APK downloads across your website.'}
              </p>
            </div>
          </div>

          {hasUploadedFile ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  {uploadedApkName || 'EVEREST-Translation.apk'}
                </div>
                <div className="text-[11px] text-emerald-700">
                  {isAr ? 'الحجم:' : 'Size:'} {formatBytes(uploadedApkSize)}
                  {uploadedApkUpdatedAt
                    ? ` • ${new Date(uploadedApkUpdatedAt).toLocaleDateString(isAr ? 'ar-EG' : 'en-US')}`
                    : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href="/api/public/download-apk"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  {isAr ? 'تحميل' : 'Download'}
                </a>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={handleDeleteApk}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-bold"
                    title={isAr ? 'حذف ملف APK' : 'Delete APK'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center space-y-2">
              <Smartphone className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="text-xs font-bold text-slate-700">
                {isAr ? 'لم يتم رفع ملف APK بعد' : 'No APK uploaded yet'}
              </div>
              <div className="text-[11px] text-slate-500">
                {isAr ? 'يدعم ملفات .apk الحقيقية حتى 80 ميجابايت' : 'Supports valid Android .apk packages up to 80 MB'}
              </div>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleUploadApk(file);
            }}
          />

          <button
            type="button"
            disabled={!isSuperAdmin || uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4 text-[#E8C983]" />
            {uploading
              ? isAr
                ? 'جاري رفع ملف APK...'
                : 'Uploading APK...'
              : hasUploadedFile
                ? isAr
                  ? 'استبدال بملف APK أحدث'
                  : 'Replace with Newer APK'
                : isAr
                  ? 'رفع ملف EVEREST.apk من جهازك'
                  : 'Upload EVEREST.apk from Device'}
          </button>
        </div>

        {/* Package ID, External APK URL & Digital Asset Links (SHA-256) */}
        <form onSubmit={handleSaveConfig} className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[#B68A35]" />
            <div>
              <h3 className="text-sm font-extrabold text-[#0B2D4D]">
                {isAr ? 'إعدادات الحزمة وملف التوثيق (Asset Links)' : 'Package Config & Digital Asset Links'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? 'يُفعّل /.well-known/assetlinks.json تلقائياً لإخفاء شريط المتصفح وجعل التطبيق يعمل بكامل الشاشة.'
                  : 'Automatically serves /.well-known/assetlinks.json for full-screen native Android TWA mode.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {isAr ? 'معرّف التطبيق (Package Name)' : 'Android Package Name'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="com.everest.translation"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0B2D4D]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {isAr ? 'رقم الإصدار (Version)' : 'Version Name'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="1.0.0"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0B2D4D]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
              <Link2 className="w-3.5 h-3.5 text-[#B68A35]" />
              {isAr ? 'رابط خارجي مباشر لملف APK (اختياري — مثل GitHub Release أو Drive)' : 'External HTTPS APK Download URL (optional)'}
            </label>
            <input
              type="url"
              dir="ltr"
              value={externalApkUrl}
              onChange={(e) => setExternalApkUrl(e.target.value)}
              placeholder="https://github.com/.../releases/download/v1.0.0/EVEREST.apk"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono focus:outline-none focus:border-[#0B2D4D]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              {isAr
                ? 'بصمة توقيع التطبيق SHA-256 (من PWABuilder أو Google Play Console — سطر لكل بصمة)'
                : 'SHA-256 Certificate Fingerprints (from PWABuilder / Play Console, one per line)'}
            </label>
            <textarea
              dir="ltr"
              rows={2}
              value={fingerprintsText}
              onChange={(e) => setFingerprintsText(e.target.value)}
              placeholder="AA:BB:CC:DD:... (32 hex pairs)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-mono focus:outline-none focus:border-[#0B2D4D]"
            />
          </div>

          <button
            type="submit"
            disabled={!isSuperAdmin || saving}
            className="w-full py-2.5 rounded-xl bg-[#B68A35] hover:bg-[#9C7327] disabled:opacity-50 text-white text-xs font-extrabold transition-colors"
          >
            {saving
              ? isAr
                ? 'جاري الحفظ...'
                : 'Saving...'
              : isAr
                ? 'حفظ إعدادات التطبيق وتفعيل Asset Links'
                : 'Save APK Settings & Asset Links'}
          </button>
        </form>
      </div>
    </div>
  );
};
