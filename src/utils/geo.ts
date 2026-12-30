export interface CapturedGpsPoint {
  lat: number;
  lng: number;
  accuracy: number;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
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

export function formatDistanceLabel(meters: number | undefined, isAr: boolean): string {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return '—';
  if (meters < 1000) {
    return isAr ? `${Math.round(meters)} متر` : `${Math.round(meters)} m`;
  }
  const km = (meters / 1000).toFixed(2);
  return isAr ? `${km} كم` : `${km} km`;
}

export function captureMandatoryGps(isAr: boolean): Promise<CapturedGpsPoint> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(
        new Error(
          isAr
            ? 'المتصفح لا يدعم تحديد الموقع الجغرافي GPS. يرجى استخدام جهاز يدعم GPS لتسجيل الحضور.'
            : 'Browser does not support GPS geolocation. Please use a GPS-enabled device.'
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              isAr
                ? 'تسجيل الحضور يتطلب فتح اللوكيشن (GPS) إجبارياً. يرجى السماح بصلاحية الموقع من المتصفح ثم المحاولة مرة أخرى.'
                : 'Mandatory GPS location permission was denied. Enable location access to check in.'
            )
          );
        } else if (err.code === err.TIMEOUT) {
          reject(
            new Error(
              isAr
                ? 'انتهت مهلة قراءة الموقع الجغرافي GPS. تأكد من تفعيل GPS في جهازك وحاول مرة أخرى.'
                : 'GPS location lookup timed out. Ensure GPS is enabled and try again.'
            )
          );
        } else {
          reject(
            new Error(
              isAr
                ? 'تعذر التقاط إشارة الموقع الجغرافي (GPS) حالياً. يرجى تفعيل الموقع والمحاولة مجدداً.'
                : 'Could not obtain GPS signal. Enable location services and retry.'
            )
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  });
}
