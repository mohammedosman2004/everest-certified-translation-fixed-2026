import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  LocateFixed,
  LogIn,
  LogOut as CheckoutIcon,
  MapPin,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AttendanceRecord, BranchItem, Lang, StaffSession, UserRole } from '../types';
import { loadAdminOperationalData, saveEntity } from '../services/firestoreService';
import { captureMandatoryGps, formatDistanceLabel, haversineMeters } from '../utils/geo';

interface StaffAttendanceProps {
  lang: Lang;
  user: User | null;
  role: UserRole;
  staffSession: StaffSession | null;
  branches: BranchItem[];
  onSignIn: () => Promise<User | null>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const StaffAttendance: React.FC<StaffAttendanceProps> = ({
  lang,
  user,
  role,
  staffSession,
  branches,
  onSignIn,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [branchId, setBranchId] = useState(branches[0]?.id || 'br-mohandessin');
  const [notes, setNotes] = useState('');
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const today = new Date().toISOString().slice(0, 10);
  const isAuthorized = Boolean(staffSession) || Boolean(user && (role === 'admin' || role === 'staff'));
  const actorUid = staffSession?.account.id || user?.uid || '';
  const actorName = staffSession?.account.fullName || user?.displayName || user?.email || 'Staff';

  useEffect(() => {
    if (!isAuthorized) return;
    if (staffSession) {
      fetch('/api/ops/bundle', {
        headers: { Authorization: `Bearer ${staffSession.token}` },
      })
        .then((r) => r.json())
        .then((json) => {
          if (json?.ok && Array.isArray(json.bundle?.attendance)) {
            setRecords(json.bundle.attendance);
          }
        })
        .catch(() => {});
      return;
    }
    if (user && (role === 'admin' || role === 'staff')) {
      loadAdminOperationalData(role, user.uid)
        .then((bundle) => setRecords(bundle.attendance))
        .catch(() => {});
    }
  }, [isAuthorized, staffSession, user, role]);

  const myTodayRecord = records.find((r) => r.staffUid === actorUid && r.date === today);

  const handleCheckIn = async () => {
    if (!isAuthorized) return;
    setGpsError('');
    setBusy(true);
    try {
      const gps = await captureMandatoryGps(isAr);

      if (staffSession) {
        const res = await fetch('/api/attendance/check-in', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staffSession.token}`,
          },
          body: JSON.stringify({
            lat: gps.lat,
            lng: gps.lng,
            accuracy: gps.accuracy,
            branchId,
            notes: notes.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'GPS check-in failed');
        const rec = json.record as AttendanceRecord;
        setRecords((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
        setNotes('');
        if (rec.offSiteAlert) {
          onToast(
            isAr
              ? `تم التسجيل مع تنبيه: خارج مقر المكتب (${formatDistanceLabel(rec.distanceMeters, true)})`
              : `Recorded OFF-SITE alert (${formatDistanceLabel(rec.distanceMeters, false)} away)`,
            'error'
          );
        } else {
          onToast(isAr ? `تم تأكيد بصمة الحضور داخل المقر الساعة ${rec.checkIn}` : `Checked in on-site at ${rec.checkIn}`, 'success');
        }
        return;
      }

      if (!user) return;
      const targetBranch = branches.find((b) => b.id === branchId) || branches[0];
      const now = new Date();
      const timeStr = now.toTimeString().slice(0, 5);
      const dist = haversineMeters(gps.lat, gps.lng, targetBranch?.lat ?? 30.0561, targetBranch?.lng ?? 31.2001);
      const allowed = targetBranch?.radiusMeters ?? 200;
      const verified = dist <= allowed;
      const isTimeLate = now.getHours() * 60 + now.getMinutes() > 9 * 60 + 30;

      const rec: AttendanceRecord = {
        id: `att-${user.uid}-${today}`,
        staffUid: user.uid,
        staffName: actorName,
        branchId: targetBranch?.id || 'br-mohandessin',
        branchName: targetBranch?.nameAr || 'الفرع الرئيسي — المهندسين',
        date: today,
        checkIn: timeStr,
        status: !verified ? 'off_site' : isTimeLate ? 'late' : 'present',
        isLate: isTimeLate || !verified,
        locationVerified: verified,
        offSiteAlert: !verified,
        checkInLat: gps.lat,
        checkInLng: gps.lng,
        checkInAccuracy: gps.accuracy,
        distanceMeters: dist,
        allowedRadiusMeters: allowed,
        notes: notes.trim() || (!verified ? `تسجيل حضور خارج نطاق المقر (${dist} متر)` : ''),
      };
      await saveEntity('attendance', rec.id, rec as unknown as Record<string, unknown>);
      setRecords((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
      setNotes('');
      onToast(
        !verified
          ? isAr
            ? `تنبيه: تسجيل حضور خارج مقر المكتب (${formatDistanceLabel(dist, true)})`
            : `Alert: Off-site check-in (${formatDistanceLabel(dist, false)})`
          : isAr
          ? `تم تسجيل الحضور داخل المقر الساعة ${timeStr}`
          : `Checked in at ${timeStr}`,
        !verified ? 'error' : 'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'تعذر التقاط موقع GPS لتسجيل الحضور' : 'Unable to capture GPS';
      setGpsError(msg);
      onToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckOut = async () => {
    if (!isAuthorized || !myTodayRecord) return;
    setGpsError('');
    setBusy(true);
    try {
      const gps = await captureMandatoryGps(isAr);

      if (staffSession) {
        const res = await fetch('/api/attendance/check-out', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staffSession.token}`,
          },
          body: JSON.stringify({ lat: gps.lat, lng: gps.lng }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'GPS check-out failed');
        const updated = json.record as AttendanceRecord;
        setRecords((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        onToast(isAr ? `تم تسجيل الانصراف باللوكيشن الساعة ${updated.checkOut}` : `Checked out at ${updated.checkOut}`, 'success');
        return;
      }

      const timeStr = new Date().toTimeString().slice(0, 5);
      const targetBranch = branches.find((b) => b.id === myTodayRecord.branchId) || branches[0];
      const dist = haversineMeters(gps.lat, gps.lng, targetBranch?.lat ?? 30.0561, targetBranch?.lng ?? 31.2001);
      const allowed = targetBranch?.radiusMeters ?? 200;
      const updated: AttendanceRecord = {
        ...myTodayRecord,
        checkOut: timeStr,
        checkOutLat: gps.lat,
        checkOutLng: gps.lng,
        checkOutDistanceMeters: dist,
        checkOutLocationVerified: dist <= allowed,
        status: myTodayRecord.offSiteAlert ? 'off_site' : 'checked_out',
      };
      await saveEntity('attendance', updated.id, updated as unknown as Record<string, unknown>);
      setRecords((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
      onToast(isAr ? `تم تسجيل الانصراف الساعة ${timeStr}` : `Checked out at ${timeStr}`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'تعذر تسجيل الانصراف باللوكيشن' : 'Unable to record check-out';
      setGpsError(msg);
      onToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!isAuthorized) {
    return (
      <section className="max-w-xl mx-auto px-4 py-20">
        <div className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-5 shadow-sm">
          <ShieldCheck className="w-10 h-10 text-[#0B2D4D] mx-auto" />
          <h1 className="text-xl font-extrabold text-[#0B2D4D]">
            {isAr ? 'بوابة بصمة الحضور باللوكيشن (GPS) — إيفرست' : 'EVEREST Mandatory GPS Attendance Desk'}
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {isAr
              ? 'هذه الصفحة مخصصة لموظفي وإدارة مكتب إيفرست المسجلين. سجّل الدخول من لوحة الإدارة بحساب الموظف أو عبر حساب العمل المعتمد.'
              : 'Restricted to registered EVEREST staff and administrators. Sign in from Admin OS or with your staff Google account.'}
          </p>
          {!user && (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B2D4D] text-white text-sm font-bold"
            >
              <LogIn className="w-4 h-4" />
              {isAr ? 'تسجيل الدخول عبر Google' : 'Sign in with Google'}
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="w-full max-w-[1600px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      <div className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-center justify-between gap-8 shadow-xs">
        <div className="space-y-3 flex-1 w-full">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0B2D4D] text-[#E8C983] text-xs font-extrabold">
              <LocateFixed className="w-3.5 h-3.5" />
              {isAr ? 'تحقق GPS إجباري' : 'Mandatory GPS'}
            </span>
            <span className="text-xs font-mono-num text-[#B68A35] font-bold">{today}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#0B2D4D]">
            {isAr ? `مرحباً، ${actorName}` : `Welcome, ${actorName}`}
          </h1>
          <p className="text-xs text-slate-600">
            {isAr
              ? 'يجب تفعيل اللوكيشن (GPS) قبل الضغط على البصمة. التسجيل من خارج مقر الفرع يُسجل تلقائياً كتنبيه غياب عن المقر وتأخير.'
              : 'Live GPS location is required. Punching in outside branch geofence automatically triggers an Off-Site & Late alert.'}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {isAr ? 'الفرع' : 'Branch'}
              </label>
              <select
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {isAr ? b.nameAr : b.nameEn}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                {isAr ? 'ملاحظة الوردية (اختياري)' : 'Shift Note (Optional)'}
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isAr ? 'وردية صباحية...' : 'Morning shift...'}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {myTodayRecord && (
            <div
              className={`everest-reveal rounded-xl p-3 border text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
                myTodayRecord.offSiteAlert
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <span className="flex items-center gap-1.5">
                {myTodayRecord.offSiteAlert ? (
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                {myTodayRecord.offSiteAlert
                  ? isAr
                    ? `تنبيه: سجلت حضورك من خارج مقر المكتب (${formatDistanceLabel(myTodayRecord.distanceMeters, true)})`
                    : `Alert: Checked in OFF-SITE (${formatDistanceLabel(myTodayRecord.distanceMeters, false)})`
                  : isAr
                  ? `حضور مؤكد داخل المقر الساعة ${myTodayRecord.checkIn}`
                  : `Verified on-site at ${myTodayRecord.checkIn}`}
              </span>
              {typeof myTodayRecord.checkInLat === 'number' && typeof myTodayRecord.checkInLng === 'number' && (
                <a
                  href={`https://www.google.com/maps?q=${myTodayRecord.checkInLat},${myTodayRecord.checkInLng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline inline-flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  {isAr ? 'خريطة GPS' : 'Map'}
                </a>
              )}
            </div>
          )}

          {gpsError && (
            <div className="everest-reveal rounded-xl p-3 bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{gpsError}</span>
            </div>
          )}
        </div>

        <div className="shrink-0">
          {!myTodayRecord ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckIn}
              className="everest-attendance-pulse w-44 h-44 rounded-full bg-[#0B2D4D] hover:bg-[#071E35] text-white flex flex-col items-center justify-center gap-2 shadow-xl ring-4 ring-[#B68A35]/30 transition disabled:opacity-60"
            >
              <LocateFixed className={`w-9 h-9 text-[#E8C983] ${busy ? 'animate-spin' : ''}`} />
              <span className="text-sm font-extrabold">
                {busy ? (isAr ? 'جاري قراءة GPS...' : 'Reading GPS...') : isAr ? 'بصمة حضور GPS' : 'GPS Check-In'}
              </span>
              <span className="text-[11px] text-[#E8C983]/90">{isAr ? 'اللوكيشن إجباري' : 'Location required'}</span>
            </button>
          ) : !myTodayRecord.checkOut ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleCheckOut}
              className="everest-attendance-pulse w-44 h-44 rounded-full bg-[#B68A35] hover:bg-[#9C7429] text-white flex flex-col items-center justify-center gap-2 shadow-xl transition disabled:opacity-60"
            >
              <CheckoutIcon className="w-9 h-9" />
              <span className="text-sm font-extrabold">
                {busy ? (isAr ? 'جاري قراءة GPS...' : 'Reading GPS...') : isAr ? 'بصمة انصراف GPS' : 'GPS Check-Out'}
              </span>
              <span className="text-xs font-mono-num opacity-90">{myTodayRecord.checkIn}</span>
            </button>
          ) : (
            <div className="everest-reveal w-44 h-44 rounded-full bg-emerald-50 border-2 border-emerald-200 text-emerald-800 flex flex-col items-center justify-center gap-1 text-center p-4">
              <CheckCircle2 className="w-7 h-7 text-emerald-600" />
              <span className="text-xs font-bold">{isAr ? 'اكتملت الوردية' : 'Shift Complete'}</span>
              <span className="text-xs font-mono-num">
                {myTodayRecord.checkIn} → {myTodayRecord.checkOut}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="everest-reveal everest-motion-card bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-6 py-4 border-b border-slate-200 font-bold text-sm text-[#0B2D4D]">
          {isAr ? 'سجل بصمة الحضور والتحقق الجغرافي' : 'Recent GPS Attendance Logs'}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="py-3 px-4 text-start">{isAr ? 'الموظف' : 'Staff'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الحضور' : 'In'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الانصراف' : 'Out'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'حالة الموقع GPS' : 'GPS Status'}</th>
                <th className="py-3 px-4 text-start">{isAr ? 'الخريطة' : 'Map'}</th>
              </tr>
            </thead>
            <tbody className="everest-reveal-stagger divide-y divide-slate-100">
              {records.slice(0, 20).map((r) => {
                const isOffSite = Boolean(r.offSiteAlert || r.status === 'off_site');
                return (
                  <tr key={r.id} className={`everest-reveal ${isOffSite ? 'bg-red-50/60' : ''}`}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{r.staffName}</td>
                    <td className="py-3 px-4 text-slate-600 text-xs">{r.branchName}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{r.date}</td>
                    <td className="py-3 px-4 font-mono-num text-xs font-bold text-emerald-700">{r.checkIn}</td>
                    <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{r.checkOut || '—'}</td>
                    <td className="py-3 px-4 text-xs font-bold">
                      {isOffSite ? (
                        <span className="text-red-700">
                          {isAr
                            ? `⚠ خارج المقر (${formatDistanceLabel(r.distanceMeters, true)})`
                            : `⚠ Off-Site (${formatDistanceLabel(r.distanceMeters, false)})`}
                        </span>
                      ) : r.isLate || r.status === 'late' ? (
                        <span className="text-amber-700">{isAr ? 'داخل المقر · متأخر' : 'On-Site · Late'}</span>
                      ) : (
                        <span className="text-emerald-700">{isAr ? '✓ مؤكد داخل المقر' : '✓ On-Site'}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {typeof r.checkInLat === 'number' && typeof r.checkInLng === 'number' ? (
                        <a
                          href={`https://www.google.com/maps?q=${r.checkInLat},${r.checkInLng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0B2D4D] font-bold hover:underline"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#B68A35]" />
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
              {records.length === 0 && (
                <tr className="everest-reveal">
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                    {isAr ? 'لا توجد سجلات حضور بعد' : 'No attendance records yet'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
