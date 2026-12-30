import React, { useEffect, useState } from 'react';
import { Download, Package, Share, Smartphone, WifiOff, X } from 'lucide-react';
import type { Lang } from '../types';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PublicMobileAppInfo {
  hasApk: boolean;
  downloadUrl: string | null;
  versionName: string;
  apkSize: number;
}

interface PWAInstallButtonProps {
  lang: Lang;
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  compact = false,
  fullWidth = false,
}) => {
  const isAr = lang === 'ar';
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [apkInfo, setApkInfo] = useState<PublicMobileAppInfo | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/public/mobile-app')
      .then((res) => (res.ok ? res.json() : null))
      .then((json: (PublicMobileAppInfo & { ok?: boolean }) | null) => {
        if (active && json && json.ok) {
          setApkInfo({
            hasApk: Boolean(json.hasApk),
            downloadUrl: json.downloadUrl || null,
            versionName: json.versionName || '1.0.0',
            apkSize: Number(json.apkSize) || 0,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (isInstalled && !apkInfo?.hasApk) {
    return null;
  }

  const handleClick = async () => {
    if (apkInfo?.hasApk && !isIOS) {
      setShowGuide(true);
      return;
    }
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[#B68A35]/60 bg-[#FFFDF7] text-[#0B2D4D] hover:bg-[#FDF6E4] transition-colors font-bold whitespace-nowrap ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        } ${fullWidth ? 'w-full py-2.5 text-sm' : ''}`}
        title={
          isAr
            ? apkInfo?.hasApk
              ? 'تحميل تطبيق إيفرست للأندرويد (APK) وتثبيت iOS'
              : 'تثبيت تطبيق إيفرست على الموبايل (Android & iOS)'
            : 'Download EVEREST Mobile App (Android APK & iOS)'
        }
      >
        {apkInfo?.hasApk || isInstallable ? (
          <Download className="w-3.5 h-3.5 text-[#B68A35]" />
        ) : (
          <Smartphone className="w-3.5 h-3.5 text-[#B68A35]" />
        )}
        <span>
          {isAr
            ? apkInfo?.hasApk
              ? compact
                ? 'APK'
                : 'تحميل التطبيق APK'
              : compact
                ? 'التطبيق'
                : 'تثبيت التطبيق'
            : apkInfo?.hasApk
              ? compact
                ? 'APK'
                : 'Download APK'
              : compact
                ? 'App'
                : 'Install App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="bg-[#071E35] text-white px-5 py-4 flex items-center justify-between border-b border-[#B68A35]/40">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-[#E8C983]" />
                <div>
                  <h3 className="text-sm font-extrabold">
                    {isAr ? 'تطبيق إيفرست للموبايل (Android APK & iOS)' : 'EVEREST Mobile App (Android APK & iOS)'}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {isAr ? 'متزامن لحظياً مع الموقع وقاعدة البيانات' : 'Live-synced with website & database'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
                aria-label={isAr ? 'إغلاق' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700 leading-relaxed">
              {apkInfo?.hasApk && (
                <a
                  href="/api/public/download-apk"
                  className="w-full py-3.5 px-4 rounded-xl bg-[#B68A35] hover:bg-[#9C7327] text-white font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <Package className="w-4 h-4" />
                  <span>
                    {isAr
                      ? `تحميل ملف تطبيق الأندرويد المباشر (EVEREST v${apkInfo.versionName}.apk)`
                      : `Download Android App (EVEREST v${apkInfo.versionName}.apk)`}
                  </span>
                </a>
              )}

              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await install();
                    if (ok) setShowGuide(false);
                  }}
                  className="w-full py-3 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white font-extrabold flex items-center justify-center gap-2"
                >
                  <Download className="w-4 h-4 text-[#E8C983]" />
                  {isAr ? 'تثبيت فوري للتطبيق (بدون متجر)' : 'Instant Web App Install (1-Tap)'}
                </button>
              )}

              <div className={`rounded-xl border p-3.5 space-y-2 ${isIOS ? 'border-[#B68A35] bg-[#FFFDF7]' : 'border-slate-200 bg-slate-50'}`}>
                <div className="font-extrabold text-[#0B2D4D] flex items-center gap-2">
                  <Share className="w-4 h-4 text-[#B68A35]" />
                  {isAr ? 'أجهزة آيفون وآيباد (iOS Safari)' : 'iPhone & iPad (iOS Safari)'}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600">
                  <li>
                    {isAr
                      ? 'افتح رابط الموقع في متصفح Safari ثم اضغط على زر المشاركة (Share) أسفل الشاشة.'
                      : 'Open the site in Safari and tap the Share icon at the bottom.'}
                  </li>
                  <li>
                    {isAr
                      ? 'اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen) ثم اضغط «إضافة».'
                      : 'Scroll down, tap "Add to Home Screen", then tap "Add".'}
                  </li>
                </ol>
              </div>

              <div className={`rounded-xl border p-3.5 space-y-2 ${!isIOS ? 'border-[#B68A35] bg-[#FFFDF7]' : 'border-slate-200 bg-slate-50'}`}>
                <div className="font-extrabold text-[#0B2D4D] flex items-center gap-2">
                  <Download className="w-4 h-4 text-[#B68A35]" />
                  {isAr ? 'أجهزة أندرويد (Android)' : 'Android Devices'}
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600">
                  <li>
                    {isAr
                      ? apkInfo?.hasApk
                        ? 'اضغط زر «تحميل ملف تطبيق الأندرويد المباشر» بالأعلى ثم افتح الملف لتثبيته كتطبيق مستقل.'
                        : 'افتح الموقع في متصفح Chrome واضغط قائمة النقاط الثلاث (⋮) ثم اختر «تثبيت التطبيق».'
                      : apkInfo?.hasApk
                        ? 'Tap "Download Android App (.apk)" above and open the downloaded file to install.'
                        : 'Open in Chrome, tap (⋮), and choose "Install App".'}
                  </li>
                  <li>
                    {isAr
                      ? 'يمكن للإدارة رفع أحدث نسخة APK أو ربطها بمتجر Google Play من لوحة الإدارة ← تطبيق الأندرويد APK.'
                      : 'Admins can upload or update the signed APK anytime under Admin → Android APK App.'}
                  </li>
                </ol>
              </div>

              <p className="text-[11px] text-slate-500 text-center">
                {isAr
                  ? 'أي تعديل أو طلب أو عميل يتم إضافته من تطبيق الموبايل ينعكس فوراً على الموقع الإلكتروني.'
                  : 'Every order, client, or change made in the mobile app syncs immediately with the website.'}
              </p>

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{ lang: Lang }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const isAr = lang === 'ar';

  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-20 lg:bottom-5 start-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>
        {isAr ? 'وضع عدم الاتصال — بعض البيانات محفوظة مؤقتاً' : 'Offline Mode — Viewing cached data'}
      </span>
    </div>
  );
};
