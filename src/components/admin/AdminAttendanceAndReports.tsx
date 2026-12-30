import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Crosshair,
  Database,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  LocateFixed,
  LogIn,
  LogOut as CheckoutIcon,
  MapPin,
  Printer,
  Send,
  Settings2,
  ShieldAlert,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AttendanceGeofenceConfig,
  AttendanceRecord,
  BranchItem,
  ClientItem,
  CompanyInfo,
  Lang,
  OrderItem,
  StaffReportItem,
  StaffSession,
  TransactionItem,
} from '../../types';
import { captureMandatoryGps, formatDistanceLabel, haversineMeters } from '../../utils/geo';
import { AdminPdfReportModal, type AdminPdfReportPayload } from './AdminPdfReportModal';

interface AdminAttendanceAndReportsProps {
  mode: 'attendance' | 'reports';
  lang: Lang;
  isSuperAdmin: boolean;
  actorId: string;
  actorName: string;
  staffTitle: string;
  defaultBranchName: string;
  staffSession: StaffSession | null;
  company: CompanyInfo;
  branches: BranchItem[];
  orders: OrderItem[];
  clients: ClientItem[];
  transactions: TransactionItem[];
  attendance: AttendanceRecord[];
  staffReports: StaffReportItem[];
  attendanceConfig: AttendanceGeofenceConfig;
  onAttendanceUpdated: (record: AttendanceRecord) => void;
  onAttendanceConfigSaved: (config: AttendanceGeofenceConfig) => void;
  onReportCreated: (report: StaffReportItem) => void;
  onReportReviewed: (report: StaffReportItem) => void;
  onPersistAttendanceFallback?: (record: AttendanceRecord) => Promise<void>;
  onPersistReportFallback?: (report: StaffReportItem) => Promise<void>;
  onRestoreSuccess?: () => Promise<void>;
  onToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

export const AdminAttendanceAndReports: React.FC<AdminAttendanceAndReportsProps> = ({
  mode,
  lang,
  isSuperAdmin,
  actorId,
  actorName,
  staffTitle,
  defaultBranchName,
  staffSession,
  company,
  branches,
  orders,
  clients,
  transactions,
  attendance,
  staffReports,
  attendanceConfig,
  onAttendanceUpdated,
  onAttendanceConfigSaved,
  onReportCreated,
  onReportReviewed,
  onPersistAttendanceFallback,
  onPersistReportFallback,
  onRestoreSuccess,
  onToast,
}) => {
  const isAr = lang === 'ar';
  const [pdfPayload, setPdfPayload] = useState<AdminPdfReportPayload | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    fileName: string;
    payload: Record<string, unknown>;
    summary: Array<{ key: string; labelAr: string; labelEn: string; count: number }>;
  } | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);

  // ============================================================
  // ATTENDANCE STATE (Mandatory GPS + Geofence Calibration)
  // ============================================================
  const geofenceBranches = useMemo(() => {
    if (attendanceConfig?.branches?.length) return attendanceConfig.branches;
    return branches.map((b) => ({
      branchId: b.id,
      branchNameAr: b.nameAr,
      branchNameEn: b.nameEn,
      lat: b.lat ?? 30.0561,
      lng: b.lng ?? 31.2001,
      radiusMeters: b.radiusMeters ?? 200,
    }));
  }, [attendanceConfig, branches]);

  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    geofenceBranches[0]?.branchId || 'br-mohandessin'
  );
  const [shiftNote, setShiftNote] = useState('');
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [lastGpsRead, setLastGpsRead] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    distanceMeters: number;
    verified: boolean;
  } | null>(null);
  const [attFilter, setAttFilter] = useState<'all' | 'verified' | 'off_site' | 'late'>('all');
  const [attQuery, setAttQuery] = useState('');
  const [showGeoConfig, setShowGeoConfig] = useState(false);
  const [geoDraft, setGeoDraft] = useState<AttendanceGeofenceConfig>(() => ({
    shiftStartTime: attendanceConfig.shiftStartTime || '09:30',
    defaultRadiusMeters: attendanceConfig.defaultRadiusMeters || 200,
    requireGps: true,
    branches: geofenceBranches,
  }));
  const [geoSaving, setGeoSaving] = useState(false);

  // ============================================================
  // STAFF REPORTS STATE
  // ============================================================
  const [rptTitle, setRptTitle] = useState('');
  const [rptTasks, setRptTasks] = useState('');
  const [rptOrdersCount, setRptOrdersCount] = useState(0);
  const [rptClientUpdates, setRptClientUpdates] = useState('');
  const [rptNotes, setRptNotes] = useState('');
  const [rptBusy, setRptBusy] = useState(false);
  const [rptStatusFilter, setRptStatusFilter] = useState<'all' | 'submitted' | 'reviewed' | 'approved'>('all');
  const [rptEmployeeFilter, setRptEmployeeFilter] = useState('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const myTodayRecord = useMemo(
    () => attendance.find((a) => a.staffUid === actorId && a.date === todayIso),
    [attendance, actorId, todayIso]
  );

  // ============================================================
  // GPS CHECK-IN / CHECK-OUT HANDLERS
  // ============================================================
  const handleMandatoryGpsCheckIn = async () => {
    setGpsError('');
    setGpsBusy(true);
    try {
      const gps = await captureMandatoryGps(isAr);
      const targetBranch =
        geofenceBranches.find((b) => b.branchId === selectedBranchId) || geofenceBranches[0];
      const previewDist = targetBranch
        ? haversineMeters(gps.lat, gps.lng, targetBranch.lat, targetBranch.lng)
        : 0;
      const previewRadius = targetBranch?.radiusMeters || attendanceConfig.defaultRadiusMeters || 200;

      setLastGpsRead({
        lat: gps.lat,
        lng: gps.lng,
        accuracy: gps.accuracy,
        distanceMeters: previewDist,
        verified: previewDist <= previewRadius,
      });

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
            branchId: selectedBranchId,
            notes: shiftNote.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(json.error || 'GPS check-in failed');
        }
        const rec = json.record as AttendanceRecord;
        onAttendanceUpdated(rec);
        setShiftNote('');
        if (rec.offSiteAlert) {
          onToast(
            isAr
              ? `تم تسجيل البصمة مع تنبيه: موقعك خارج مقر المكتب (${formatDistanceLabel(rec.distanceMeters, true)})`
              : `Recorded with OFF-SITE alert (${formatDistanceLabel(rec.distanceMeters, false)} away)`,
            'error'
          );
        } else {
          onToast(
            isAr
              ? `تم تأكيد بصمة الحضور داخل المقر الساعة ${rec.checkIn}`
              : `Verified on-site check-in at ${rec.checkIn}`,
            'success'
          );
        }
      } else {
        const now = new Date();
        const checkIn = now.toTimeString().slice(0, 5);
        const [sh, sm] = (attendanceConfig.shiftStartTime || '09:30').split(':').map(Number);
        const isTimeLate = now.getHours() * 60 + now.getMinutes() > sh * 60 + sm;
        const verified = previewDist <= previewRadius;
        const rec: AttendanceRecord = {
          id: `att-${actorId}-${todayIso}`,
          staffUid: actorId,
          staffName: actorName,
          branchId: targetBranch?.branchId || 'br-mohandessin',
          branchName: targetBranch?.branchNameAr || defaultBranchName,
          date: todayIso,
          checkIn,
          status: !verified ? 'off_site' : isTimeLate ? 'late' : 'present',
          isLate: isTimeLate || !verified,
          locationVerified: verified,
          offSiteAlert: !verified,
          checkInLat: gps.lat,
          checkInLng: gps.lng,
          checkInAccuracy: gps.accuracy,
          distanceMeters: previewDist,
          allowedRadiusMeters: previewRadius,
          notes: shiftNote.trim(),
        };
        if (onPersistAttendanceFallback) await onPersistAttendanceFallback(rec);
        onAttendanceUpdated(rec);
        setShiftNote('');
        onToast(
          !verified
            ? isAr
              ? `تنبيه: تسجيل حضور خارج مقر المكتب (${formatDistanceLabel(previewDist, true)})`
              : `Alert: Off-site check-in (${formatDistanceLabel(previewDist, false)})`
            : isAr
            ? `تم تسجيل الحضور داخل المقر الساعة ${checkIn}`
            : `Checked in on-site at ${checkIn}`,
          !verified ? 'error' : 'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'تعذر التقاط موقع GPS' : 'GPS failed';
      setGpsError(msg);
      onToast(msg, 'error');
    } finally {
      setGpsBusy(false);
    }
  };

  const handleMandatoryGpsCheckOut = async () => {
    if (!myTodayRecord) return;
    setGpsError('');
    setGpsBusy(true);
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
        if (!res.ok || !json.ok) throw new Error(json.error || 'Check-out failed');
        const rec = json.record as AttendanceRecord;
        onAttendanceUpdated(rec);
        onToast(isAr ? `تم تسجيل الانصراف باللوكيشن الساعة ${rec.checkOut}` : `Checked out at ${rec.checkOut}`, 'success');
      } else {
        const checkOut = new Date().toTimeString().slice(0, 5);
        const targetBranch = geofenceBranches.find((b) => b.branchId === myTodayRecord.branchId) || geofenceBranches[0];
        const dist = targetBranch ? haversineMeters(gps.lat, gps.lng, targetBranch.lat, targetBranch.lng) : 0;
        const allowed = targetBranch?.radiusMeters || 200;
        const updated: AttendanceRecord = {
          ...myTodayRecord,
          checkOut,
          checkOutLat: gps.lat,
          checkOutLng: gps.lng,
          checkOutDistanceMeters: dist,
          checkOutLocationVerified: dist <= allowed,
          status: myTodayRecord.offSiteAlert ? 'off_site' : 'checked_out',
        };
        if (onPersistAttendanceFallback) await onPersistAttendanceFallback(updated);
        onAttendanceUpdated(updated);
        onToast(isAr ? `تم تسجيل الانصراف الساعة ${checkOut}` : `Checked out at ${checkOut}`, 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : isAr ? 'تعذر تسجيل الانصراف' : 'Check-out failed';
      setGpsError(msg);
      onToast(msg, 'error');
    } finally {
      setGpsBusy(false);
    }
  };

  const handleCalibrateBranchFromMyGps = async (branchId: string) => {
    setGpsBusy(true);
    try {
      const gps = await captureMandatoryGps(isAr);
      setGeoDraft((prev) => ({
        ...prev,
        branches: prev.branches.map((b) =>
          b.branchId === branchId ? { ...b, lat: gps.lat, lng: gps.lng } : b
        ),
      }));
      onToast(
        isAr
          ? `تم التقاط إحداثيات موقعك الحالي (${gps.lat}, ${gps.lng}) — اضغط حفظ الإعدادات لاعتمادها`
          : `Captured current GPS (${gps.lat}, ${gps.lng}) — click Save to apply`,
        'info'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'GPS error', 'error');
    } finally {
      setGpsBusy(false);
    }
  };

  const handleSaveGeofenceConfig = async () => {
    setGeoSaving(true);
    try {
      if (staffSession) {
        const res = await fetch('/api/attendance/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staffSession.token}`,
          },
          body: JSON.stringify(geoDraft),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'Failed to save geofence');
        onAttendanceConfigSaved(json.attendanceConfig);
      } else {
        onAttendanceConfigSaved(geoDraft);
      }
      onToast(isAr ? 'تم حفظ إحداثيات ونطاق الفروع الجغرافية بنجاح' : 'Office GPS geofence saved', 'success');
      setShowGeoConfig(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setGeoSaving(false);
    }
  };

  // ============================================================
  // STAFF REPORT SUBMISSION & SUPER ADMIN REVIEW
  // ============================================================
  const handleSubmitStaffReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rptTitle.trim() || !rptTasks.trim()) return;
    setRptBusy(true);
    try {
      if (staffSession) {
        const res = await fetch('/api/staff-reports', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staffSession.token}`,
          },
          body: JSON.stringify({
            title: rptTitle.trim(),
            completedTasks: rptTasks.trim(),
            ordersHandled: Number(rptOrdersCount) || 0,
            clientUpdates: rptClientUpdates.trim(),
            issuesOrNotes: rptNotes.trim(),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'Failed to submit report');
        onReportCreated(json.report as StaffReportItem);
      } else {
        const nextCode = `RPT-${new Date().getFullYear()}-${String(staffReports.length + 1).padStart(4, '0')}`;
        const localReport: StaffReportItem = {
          id: `rpt-${Date.now()}`,
          reportCode: nextCode,
          staffUid: actorId,
          staffName: actorName,
          staffTitle,
          branchName: defaultBranchName,
          date: todayIso,
          shiftStatus: myTodayRecord
            ? myTodayRecord.offSiteAlert
              ? 'خارج موقع المكتب (تنبيه GPS)'
              : 'حاضر — داخل المكتب'
            : 'لم يسجل بصمة اليوم',
          locationVerified: myTodayRecord?.locationVerified,
          title: rptTitle.trim(),
          completedTasks: rptTasks.trim(),
          ordersHandled: Number(rptOrdersCount) || 0,
          clientUpdates: rptClientUpdates.trim(),
          issuesOrNotes: rptNotes.trim(),
          status: 'submitted',
          createdAt: new Date().toISOString(),
        };
        if (onPersistReportFallback) await onPersistReportFallback(localReport);
        onReportCreated(localReport);
      }
      setRptTitle('');
      setRptTasks('');
      setRptOrdersCount(0);
      setRptClientUpdates('');
      setRptNotes('');
      onToast(isAr ? 'تم إرسال تقرير العمل اليومي للمدير العام بنجاح' : 'Daily staff report submitted', 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Report failed', 'error');
    } finally {
      setRptBusy(false);
    }
  };

  const handleReviewStaffReport = async (report: StaffReportItem, status: 'reviewed' | 'approved') => {
    setReviewBusyId(report.id);
    const reply = (replyDrafts[report.id] ?? report.adminReply ?? '').trim();
    try {
      if (staffSession) {
        const res = await fetch(`/api/staff-reports/${encodeURIComponent(report.id)}`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staffSession.token}`,
          },
          body: JSON.stringify({ status, adminReply: reply }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || 'Review failed');
        onReportReviewed(json.report as StaffReportItem);
      } else {
        const updated: StaffReportItem = {
          ...report,
          status,
          adminReply: reply,
          reviewedBy: actorName,
          reviewedAt: new Date().toISOString(),
        };
        onReportReviewed(updated);
      }
      onToast(
        status === 'approved'
          ? isAr ? `تم اعتماد التقرير ${report.reportCode}` : `Report ${report.reportCode} approved`
          : isAr ? `تمت مراجعة التقرير ${report.reportCode}` : `Report ${report.reportCode} reviewed`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Review failed', 'error');
    } finally {
      setReviewBusyId(null);
    }
  };

  const exportAttendanceCsv = () => {
    const header = ['Staff', 'Branch', 'Date', 'CheckIn', 'CheckOut', 'Status', 'DistanceMeters', 'Lat', 'Lng'];
    const rows = attendance.map((a) => [
      a.staffName,
      a.branchName,
      a.date,
      a.checkIn,
      a.checkOut || '',
      a.offSiteAlert ? 'OFF_SITE_ALERT' : a.status,
      String(a.distanceMeters ?? ''),
      String(a.checkInLat ?? ''),
      String(a.checkInLng ?? ''),
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `everest-gps-attendance-${todayIso}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJsonBackup = () => {
    const blob = new Blob(
      [JSON.stringify({ orders, clients, transactions, attendance, staffReports, branches, company, exportedAt: new Date().toISOString() }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `everest-full-backup-${todayIso}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectRestoreFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error(isAr ? 'ملف JSON غير صالح للاستعادة' : 'Invalid backup JSON file');
      }
      const keyLabels: Array<{ key: string; labelAr: string; labelEn: string }> = [
        { key: 'orders', labelAr: 'الطلبات', labelEn: 'Orders' },
        { key: 'clients', labelAr: 'العملاء', labelEn: 'Clients' },
        { key: 'transactions', labelAr: 'حركات الخزينة', labelEn: 'Transactions' },
        { key: 'quotes', labelAr: 'عروض الأسعار', labelEn: 'Quotes' },
        { key: 'services', labelAr: 'الخدمات', labelEn: 'Services' },
        { key: 'attendance', labelAr: 'سجل البصمة', labelEn: 'Attendance' },
        { key: 'staffReports', labelAr: 'تقارير الموظفين', labelEn: 'Staff Reports' },
        { key: 'paymentLinks', labelAr: 'روابط الدفع', labelEn: 'Payment Links' },
        { key: 'inventory', labelAr: 'المخزون', labelEn: 'Inventory' },
        { key: 'promoCodes', labelAr: 'أكواد الخصم', labelEn: 'Promo Codes' },
        { key: 'translators', labelAr: 'المترجمون', labelEn: 'Translators' },
        { key: 'stats', labelAr: 'الإحصائيات', labelEn: 'Stats' },
        { key: 'projects', labelAr: 'أعمالنا', labelEn: 'Projects' },
        { key: 'faqs', labelAr: 'الأسئلة الشائعة', labelEn: 'FAQs' },
        { key: 'branches', labelAr: 'الفروع', labelEn: 'Branches' },
      ];
      const summary = keyLabels
        .filter((k) => Array.isArray(parsed[k.key]))
        .map((k) => ({ ...k, count: (parsed[k.key] as unknown[]).length }));
      if (summary.length === 0 && !parsed.company && !parsed.pricing) {
        throw new Error(isAr ? 'الملف لا يحتوي على أقسام بيانات معروفة لنظام إيفرست' : 'No recognizable EVEREST data sections found');
      }
      setRestorePreview({ fileName: file.name, payload: parsed as Record<string, unknown>, summary });
    } catch (err) {
      onToast(err instanceof Error ? err.message : isAr ? 'تعذر قراءة ملف JSON' : 'Could not parse JSON file', 'error');
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview || !staffSession) return;
    setRestoreBusy(true);
    try {
      const res = await fetch('/api/ops/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staffSession.token}`,
        },
        body: JSON.stringify(restorePreview.payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error || 'Restore failed');
      setRestorePreview(null);
      if (onRestoreSuccess) await onRestoreSuccess();
      onToast(
        isAr
          ? `تمت استعادة النسخة الاحتياطية بنجاح (${(json.restored || []).length} أقسام)`
          : `Backup restored successfully (${(json.restored || []).length} sections)`,
        'success'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Restore failed', 'error');
    } finally {
      setRestoreBusy(false);
    }
  };

  // Filtered lists
  const filteredAttendance = useMemo(() => {
    const q = attQuery.trim().toLowerCase();
    return attendance.filter((a) => {
      const isOffSite = Boolean(a.offSiteAlert || a.status === 'off_site');
      const isLate = Boolean(a.isLate || a.status === 'late');
      if (attFilter === 'verified' && !a.locationVerified) return false;
      if (attFilter === 'off_site' && !isOffSite) return false;
      if (attFilter === 'late' && !isLate) return false;
      if (q && !a.staffName.toLowerCase().includes(q) && !a.branchName.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [attendance, attFilter, attQuery]);

  const uniqueReportEmployees = useMemo(
    () => Array.from(new Set(staffReports.map((r) => r.staffName).filter(Boolean))),
    [staffReports]
  );

  const filteredReports = useMemo(() => {
    return staffReports.filter((r) => {
      if (rptStatusFilter !== 'all' && r.status !== rptStatusFilter) return false;
      if (rptEmployeeFilter !== 'all' && r.staffName !== rptEmployeeFilter) return false;
      return true;
    });
  }, [staffReports, rptStatusFilter, rptEmployeeFilter]);

  // ============================================================
  // RENDER: ATTENDANCE (MANDATORY GPS GEOFENCING)
  // ============================================================
  if (mode === 'attendance') {
    const offSiteTotal = attendance.filter((a) => a.offSiteAlert || a.status === 'off_site').length;
    const verifiedTotal = attendance.filter((a) => a.locationVerified === true).length;
    const lateTotal = attendance.filter((a) => a.isLate || a.status === 'late').length;

    return (
      <div className="space-y-6">
        {/* Mandatory GPS Biometric Punch Hero */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs">
          <div className="flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-6">
            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#0B2D4D] text-[#E8C983] text-xs font-extrabold">
                  <LocateFixed className="w-3.5 h-3.5" />
                  {isAr ? 'بصمة حضور وانصراف إجبارية عبر GPS' : 'Mandatory GPS Geofence Attendance'}
                </span>
                <span className="text-xs font-mono-num text-slate-500 font-bold">{todayIso}</span>
                <span className="text-xs text-slate-500">
                  {isAr ? `موعد بداية الوردية: ${attendanceConfig.shiftStartTime || '09:30'}` : `Shift start: ${attendanceConfig.shiftStartTime || '09:30'}`}
                </span>
              </div>

              <div>
                <h2 className="text-xl font-extrabold text-[#0B2D4D]">
                  {isAr ? `تسجيل البصمة اليومية — ${actorName}` : `Daily Biometric Check-In — ${actorName}`}
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  {isAr
                    ? 'يلزم فتح اللوكيشن (GPS) عند تسجيل الحضور والانصراف. إذا كان الموظف خارج نطاق مقر الفرع يظهر فوراً تنبيه «خارج المقر / غير متواجد بالمكان» ويُحتسب متأخراً تلقائياً.'
                    : 'Live GPS location is mandatory. Checking in outside the branch geofence automatically triggers an Off-Site & Late alert for management.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isAr ? 'الفرع المستهدف للتحقق الجغرافي' : 'Target Branch Geofence'}
                  </label>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm bg-white font-semibold"
                  >
                    {geofenceBranches.map((b) => (
                      <option key={b.branchId} value={b.branchId}>
                        {isAr ? b.branchNameAr : b.branchNameEn} ({b.radiusMeters}m)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {isAr ? 'ملاحظة الوردية (اختياري)' : 'Shift Note (Optional)'}
                  </label>
                  <input
                    value={shiftNote}
                    onChange={(e) => setShiftNote(e.target.value)}
                    placeholder={isAr ? 'مثال: وردية صباحية / مأمورية خارجية...' : 'e.g. Morning shift...'}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              {/* Current Punch Status Banner */}
              {myTodayRecord && (
                <div
                  className={`rounded-xl p-3.5 border flex flex-wrap items-center justify-between gap-3 text-xs ${
                    myTodayRecord.offSiteAlert
                      ? 'bg-red-50 border-red-200 text-red-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {myTodayRecord.offSiteAlert ? (
                      <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                    <span>
                      {myTodayRecord.offSiteAlert
                        ? isAr
                          ? `تم تسجيل بصمتك (${myTodayRecord.checkIn}) ولكنك خارج مقر المكتب بمسافة ${formatDistanceLabel(myTodayRecord.distanceMeters, true)} — تم إشعار الإدارة`
                          : `Punched in (${myTodayRecord.checkIn}) OFF-SITE (${formatDistanceLabel(myTodayRecord.distanceMeters, false)} away) — Admin notified`
                        : isAr
                        ? `تم تأكيد تواجدك داخل المقر الساعة ${myTodayRecord.checkIn} (المسافة: ${formatDistanceLabel(myTodayRecord.distanceMeters, true)})`
                        : `Verified on-site at ${myTodayRecord.checkIn} (${formatDistanceLabel(myTodayRecord.distanceMeters, false)})`}
                    </span>
                  </div>
                  {typeof myTodayRecord.checkInLat === 'number' && typeof myTodayRecord.checkInLng === 'number' && (
                    <a
                      href={`https://www.google.com/maps?q=${myTodayRecord.checkInLat},${myTodayRecord.checkInLng}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-extrabold underline"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      {isAr ? 'عرض الموقع على الخريطة' : 'Open Map Pin'}
                    </a>
                  )}
                </div>
              )}

              {gpsError && (
                <div className="rounded-xl p-3 bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{gpsError}</span>
                </div>
              )}

              {lastGpsRead && !gpsError && (
                <div className="text-[11px] font-mono-num text-slate-500 flex flex-wrap items-center gap-3">
                  <span>GPS: {lastGpsRead.lat}, {lastGpsRead.lng}</span>
                  <span>±{lastGpsRead.accuracy}m</span>
                  <span>
                    {isAr ? 'المسافة للفرع:' : 'Distance:'} {formatDistanceLabel(lastGpsRead.distanceMeters, isAr)}
                  </span>
                </div>
              )}
            </div>

            {/* Action Punch Button */}
            <div className="flex flex-col items-center justify-center gap-3 shrink-0 xl:border-s xl:border-slate-200 xl:ps-8">
              {!myTodayRecord ? (
                <button
                  type="button"
                  disabled={gpsBusy}
                  onClick={handleMandatoryGpsCheckIn}
                  className="w-44 h-44 rounded-full bg-gradient-to-br from-[#0B2D4D] to-[#071E35] hover:from-[#123E66] hover:to-[#0B2D4D] text-white flex flex-col items-center justify-center gap-2 shadow-xl ring-4 ring-[#B68A35]/30 transition active:scale-95 disabled:opacity-60"
                >
                  <LocateFixed className={`w-9 h-9 text-[#E8C983] ${gpsBusy ? 'animate-spin' : ''}`} />
                  <span className="text-sm font-extrabold">
                    {gpsBusy ? (isAr ? 'جاري قراءة GPS...' : 'Reading GPS...') : isAr ? 'بصمة حضور GPS' : 'GPS Check-In'}
                  </span>
                  <span className="text-[11px] text-[#E8C983]/90">
                    {isAr ? 'فتح اللوكيشن إجباري' : 'Location required'}
                  </span>
                </button>
              ) : !myTodayRecord.checkOut ? (
                <button
                  type="button"
                  disabled={gpsBusy}
                  onClick={handleMandatoryGpsCheckOut}
                  className="w-44 h-44 rounded-full bg-gradient-to-br from-[#B68A35] to-[#8F6922] hover:from-[#C79A40] hover:to-[#9F7628] text-white flex flex-col items-center justify-center gap-2 shadow-xl ring-4 ring-[#0B2D4D]/15 transition active:scale-95 disabled:opacity-60"
                >
                  <CheckoutIcon className="w-9 h-9" />
                  <span className="text-sm font-extrabold">
                    {gpsBusy ? (isAr ? 'جاري قراءة GPS...' : 'Reading GPS...') : isAr ? 'بصمة انصراف GPS' : 'GPS Check-Out'}
                  </span>
                  <span className="text-xs font-mono-num opacity-95">
                    {isAr ? `حضور: ${myTodayRecord.checkIn}` : `In: ${myTodayRecord.checkIn}`}
                  </span>
                </button>
              ) : (
                <div className="w-44 h-44 rounded-full bg-emerald-50 border-2 border-emerald-300 text-emerald-900 flex flex-col items-center justify-center gap-1.5 text-center p-4">
                  <CheckCircle2 className="w-8 h-8 text-emerald-600" />
                  <span className="text-xs font-extrabold">{isAr ? 'اكتملت وردية اليوم' : 'Shift Complete'}</span>
                  <span className="text-xs font-mono-num font-bold">
                    {myTodayRecord.checkIn} → {myTodayRecord.checkOut}
                  </span>
                </div>
              )}

              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setGeoDraft({
                      shiftStartTime: attendanceConfig.shiftStartTime || '09:30',
                      defaultRadiusMeters: attendanceConfig.defaultRadiusMeters || 200,
                      requireGps: true,
                      branches: geofenceBranches,
                    });
                    setShowGeoConfig((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50 transition"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#B68A35]" />
                  {isAr ? 'إعداد موقع الفروع GPS' : 'Branch GPS Settings'}
                </button>
              )}
            </div>
          </div>

          {/* Super Admin Branch Geofence Calibration Drawer */}
          {isSuperAdmin && showGeoConfig && (
            <div className="mt-6 pt-6 border-t border-slate-200 space-y-4 animate-tab-enter">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-[#0B2D4D]">
                    {isAr ? 'معايرة إحداثيات الفروع والنطاق الجغرافي المسموح (Geofence)' : 'Office Branch GPS Coordinates & Geofence Radius'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isAr
                      ? 'يمكنك الوقوف داخل الفرع والضغط على «اعتماد موقعي الحالي كمقر للفرع» لضبط الإحداثيات بدقة تلقائياً.'
                      : 'Click "Use My Current GPS" while inside the office to calibrate exact coordinates automatically.'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600">
                      {isAr ? 'بداية الوردية' : 'Shift Start'}
                    </label>
                    <input
                      type="time"
                      value={geoDraft.shiftStartTime}
                      onChange={(e) => setGeoDraft((p) => ({ ...p, shiftStartTime: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600">
                      {isAr ? 'النطاق الافتراضي (متر)' : 'Default Radius (m)'}
                    </label>
                    <input
                      type="number"
                      min={30}
                      max={5000}
                      value={geoDraft.defaultRadiusMeters}
                      onChange={(e) => setGeoDraft((p) => ({ ...p, defaultRadiusMeters: Number(e.target.value) || 200 }))}
                      className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono-num"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                {geoDraft.branches.map((b) => (
                  <div key={b.branchId} className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                    <div className="font-bold text-xs text-[#0B2D4D]">{isAr ? b.branchNameAr : b.branchNameEn}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 font-bold">Latitude</label>
                        <input
                          type="number"
                          step="0.000001"
                          value={b.lat}
                          onChange={(e) =>
                            setGeoDraft((p) => ({
                              ...p,
                              branches: p.branches.map((x) =>
                                x.branchId === b.branchId ? { ...x, lat: Number(e.target.value) } : x
                              ),
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 font-bold">Longitude</label>
                        <input
                          type="number"
                          step="0.000001"
                          value={b.lng}
                          onChange={(e) =>
                            setGeoDraft((p) => ({
                              ...p,
                              branches: p.branches.map((x) =>
                                x.branchId === b.branchId ? { ...x, lng: Number(e.target.value) } : x
                              ),
                            }))
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-600 font-semibold">{isAr ? 'النطاق (م):' : 'Radius (m):'}</span>
                        <input
                          type="number"
                          min={30}
                          max={5000}
                          value={b.radiusMeters}
                          onChange={(e) =>
                            setGeoDraft((p) => ({
                              ...p,
                              branches: p.branches.map((x) =>
                                x.branchId === b.branchId ? { ...x, radiusMeters: Number(e.target.value) || 200 } : x
                              ),
                            }))
                          }
                          className="w-20 px-2 py-1 rounded-lg border border-slate-300 bg-white text-xs font-mono-num"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={gpsBusy}
                        onClick={() => handleCalibrateBranchFromMyGps(b.branchId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0B2D4D] text-white text-[11px] font-bold hover:bg-[#071E35] transition"
                      >
                        <Crosshair className="w-3 h-3 text-[#E8C983]" />
                        {isAr ? 'اعتماد موقعي الحالي' : 'Use My GPS'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowGeoConfig(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={geoSaving}
                  onClick={handleSaveGeofenceConfig}
                  className="px-5 py-2 rounded-xl bg-[#0B2D4D] text-white text-xs font-extrabold hover:bg-[#071E35] disabled:opacity-60"
                >
                  {geoSaving ? (isAr ? 'جاري الحفظ...' : 'Saving...') : isAr ? 'حفظ إعدادات اللوكيشن' : 'Save Geofence Settings'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiBox label={isAr ? 'إجمالي سجلات البصمة' : 'Total Logs'} value={String(attendance.length)} />
          <KpiBox label={isAr ? 'حضور مؤكد داخل المقر' : 'Verified On-Site'} value={String(verifiedTotal)} tone="emerald" />
          <KpiBox label={isAr ? 'تنبيهات خارج الموقع' : 'Off-Site Alerts'} value={String(offSiteTotal)} tone="red" />
          <KpiBox label={isAr ? 'حالات التأخير' : 'Late / Flagged'} value={String(lateTotal)} tone="amber" />
        </div>

        {/* Attendance Log Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['all', 'verified', 'off_site', 'late'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAttFilter(f)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                    attFilter === f
                      ? 'bg-[#0B2D4D] text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f === 'all' && (isAr ? 'الكل' : 'All')}
                  {f === 'verified' && (isAr ? 'داخل المكتب ✓' : 'On-Site ✓')}
                  {f === 'off_site' && (isAr ? `خارج الموقع ⚠ (${offSiteTotal})` : `Off-Site (${offSiteTotal})`)}
                  {f === 'late' && (isAr ? 'متأخر' : 'Late')}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={attQuery}
                onChange={(e) => setAttQuery(e.target.value)}
                placeholder={isAr ? 'بحث باسم الموظف أو الفرع...' : 'Search employee or branch...'}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs w-52"
              />
              <button
                type="button"
                onClick={exportAttendanceCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  setPdfPayload({
                    kind: 'attendance',
                    titleAr: 'تقرير الحضور والانصراف والتحقق الجغرافي GPS',
                    titleEn: 'GPS Attendance & Off-Site Alerts Report',
                    subtitleAr: `إجمالي السجلات: ${filteredAttendance.length} · تنبيهات خارج المقر: ${offSiteTotal}`,
                    subtitleEn: `Total Logs: ${filteredAttendance.length} · Off-Site Alerts: ${offSiteTotal}`,
                    generatedBy: actorName,
                    attendance: filteredAttendance,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35]"
              >
                <Printer className="w-3.5 h-3.5 text-[#E8C983]" />
                {isAr ? 'تصدير PDF' : 'Export PDF'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 text-start">{isAr ? 'الموظف' : 'Employee'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الفرع' : 'Branch'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الحضور' : 'Check-In'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الانصراف' : 'Check-Out'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'حالة التواجد واللوكيشن' : 'GPS Verification'}</th>
                  <th className="py-3 px-4 text-start">{isAr ? 'الموقع على الخريطة' : 'Map Pin'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAttendance.map((a) => {
                  const isOffSite = Boolean(a.offSiteAlert || a.status === 'off_site');
                  const isLateOnly = !isOffSite && Boolean(a.isLate || a.status === 'late');
                  return (
                    <tr key={a.id} className={isOffSite ? 'bg-red-50/60' : ''}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#0B2D4D]">{a.staffName}</div>
                        {a.notes && <div className="text-[11px] text-slate-500 mt-0.5">{a.notes}</div>}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">{a.branchName}</td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{a.date}</td>
                      <td className="py-3 px-4 font-mono-num text-xs font-extrabold text-emerald-700">{a.checkIn}</td>
                      <td className="py-3 px-4 font-mono-num text-xs text-slate-600">{a.checkOut || '—'}</td>
                      <td className="py-3 px-4 text-xs">
                        {isOffSite ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-100 border border-red-200 text-red-800 font-extrabold">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isAr
                                ? `خارج مقر المكتب · غير متواجد (${formatDistanceLabel(a.distanceMeters, true)})`
                                : `Off-Site Alert (${formatDistanceLabel(a.distanceMeters, false)})`}
                            </span>
                          </div>
                        ) : isLateOnly ? (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-200 text-amber-900 font-bold">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isAr
                                ? `داخل المكتب · متأخر (${formatDistanceLabel(a.distanceMeters, true)})`
                                : `On-Site · Late (${formatDistanceLabel(a.distanceMeters, false)})`}
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isAr
                                ? `مؤكد داخل المقر (${formatDistanceLabel(a.distanceMeters, true)})`
                                : `Verified On-Site (${formatDistanceLabel(a.distanceMeters, false)})`}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">
                        {typeof a.checkInLat === 'number' && typeof a.checkInLng === 'number' ? (
                          <a
                            href={`https://www.google.com/maps?q=${a.checkInLat},${a.checkInLng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[#0B2D4D] font-bold hover:border-[#0B2D4D] transition"
                          >
                            <MapPin className="w-3.5 h-3.5 text-[#B68A35]" />
                            <span>{isAr ? 'خريطة GPS' : 'Map'}</span>
                            <ExternalLink className="w-3 h-3 opacity-70" />
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {filteredAttendance.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-slate-400">
                      {isAr ? 'لا توجد سجلات حضور مطابقة للبحث' : 'No matching attendance logs'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {pdfPayload && (
          <AdminPdfReportModal
            lang={lang}
            company={company}
            payload={pdfPayload}
            onClose={() => setPdfPayload(null)}
          />
        )}
      </div>
    );
  }

  // ============================================================
  // RENDER: REPORTS & UNIVERSAL PDF CENTER + STAFF DAILY REPORTS
  // ============================================================
  const pdfCards: Array<{
    id: string;
    titleAr: string;
    titleEn: string;
    descAr: string;
    descEn: string;
    icon: React.ReactNode;
    onOpen: () => void;
  }> = [
    {
      id: 'orders',
      titleAr: 'تقرير الطلبات وسير العمل PDF',
      titleEn: 'Orders & Workflow PDF',
      descAr: `${orders.length} طلب مسجل مع المراحل والمتبقي والمواعيد`,
      descEn: `${orders.length} dossiers with stages, dues & deadlines`,
      icon: <FileSpreadsheet className="w-5 h-5 text-[#B68A35]" />,
      onOpen: () =>
        setPdfPayload({
          kind: 'orders',
          titleAr: 'التقرير الرسمي للطلبات وسير العمل — إيفرست',
          titleEn: 'Official Orders & Workflow Report',
          generatedBy: actorName,
          orders,
        }),
    },
    {
      id: 'finance',
      titleAr: 'تقرير الخزينة والمالية PDF',
      titleEn: 'Treasury & Finance PDF',
      descAr: `${transactions.length} حركة إيرادات ومصروفات وصافي الرصيد`,
      descEn: `${transactions.length} ledger transactions & net balance`,
      icon: <Wallet className="w-5 h-5 text-emerald-600" />,
      onOpen: () =>
        setPdfPayload({
          kind: 'finance',
          titleAr: 'التقرير المالي وحركة الخزينة — إيفرست',
          titleEn: 'Financial Ledger & Treasury Report',
          generatedBy: actorName,
          transactions,
        }),
    },
    {
      id: 'clients',
      titleAr: 'تقرير سجل العملاء والأرشيف PDF',
      titleEn: 'Clients & Archive PDF',
      descAr: `${clients.length} عميل مرمّز بالأكواد الأوتوماتيكية وحالات VIP والأرشيف`,
      descEn: `${clients.length} coded clients with archive & VIP records`,
      icon: <Users className="w-5 h-5 text-blue-600" />,
      onOpen: () =>
        setPdfPayload({
          kind: 'clients',
          titleAr: 'سجل العملاء والأرشيف المعتمد — إيفرست',
          titleEn: 'Coded Clients & Archive Directory',
          generatedBy: actorName,
          clients,
        }),
    },
    {
      id: 'attendance',
      titleAr: 'تقرير البصمة واللوكيشن GPS PDF',
      titleEn: 'GPS Attendance & Alerts PDF',
      descAr: `${attendance.length} بصمة حضور مع المسافات وتنبيهات خارج المقر`,
      descEn: `${attendance.length} GPS punches with distances & off-site flags`,
      icon: <LocateFixed className="w-5 h-5 text-red-600" />,
      onOpen: () =>
        setPdfPayload({
          kind: 'attendance',
          titleAr: 'تقرير الحضور والانصراف والتحقق الجغرافي GPS',
          titleEn: 'GPS Attendance & Geofence Audit Report',
          generatedBy: actorName,
          attendance,
        }),
    },
    {
      id: 'staff_reports',
      titleAr: 'التقرير المجمّع لتقارير الموظفين PDF',
      titleEn: 'All Staff Daily Reports PDF',
      descAr: `${filteredReports.length} تقرير يومي مرفوع من الفريق مع ردود الإدارة`,
      descEn: `${filteredReports.length} staff activity reports with approvals`,
      icon: <ClipboardCheck className="w-5 h-5 text-[#0B2D4D]" />,
      onOpen: () =>
        setPdfPayload({
          kind: 'staff_reports',
          titleAr: 'التقرير المجمّع لتقارير إنجاز الموظفين اليومية',
          titleEn: 'Consolidated Staff Daily Activity Reports',
          generatedBy: actorName,
          staffReports: filteredReports,
        }),
    },
    {
      id: 'executive_cert',
      titleAr: 'شهادة الأداء التنفيذية الرسمية PDF',
      titleEn: 'Executive Performance Certificate PDF',
      descAr: 'شهادة رسمية ممهورة بشعار إيفرست ومؤشرات الأداء المعتمدة',
      descEn: 'Official EVEREST branded certificate with live KPIs',
      icon: <Award className="w-5 h-5 text-[#B68A35]" />,
      onOpen: () =>
        setPdfPayload({
          kind: 'executive_cert',
          titleAr: 'شهادة الأداء التشغيلي المعتمدة — إيفرست',
          titleEn: 'Official Executive Performance Certificate',
          generatedBy: actorName,
          orders,
          clients,
          transactions,
          staffReports,
        }),
    },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Universal One-Click PDF Reports Library */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B2D4D]">
              {isAr ? 'مكتبة تقارير PDF الرسمية المكررة (بضغطة واحدة)' : 'Universal Branded PDF Reports Center'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'استخرج تقارير PDF رسمية منسّقة بشعار شركة إيفرست لكل قسم في النظام، مع إمكانية طباعة تقرير مستقل لكل موظف.'
                : 'Generate instant EVEREST A4 branded PDF reports for every module and individual employee activity report.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={exportJsonBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-bold text-[#0B2D4D] hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5 text-[#B68A35]" />
              {isAr ? 'تنزيل نسخة احتياطية JSON' : 'Download JSON Backup'}
            </button>
            {isSuperAdmin && staffSession && (
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white text-xs font-bold cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-[#E8C983]" />
                {isAr ? 'استعادة نسخة احتياطية JSON' : 'Restore JSON Backup'}
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSelectRestoreFile(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {pdfCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={card.onOpen}
              className="text-start group bg-slate-50 hover:bg-[#0B2D4D] border border-slate-200 hover:border-[#0B2D4D] rounded-2xl p-4 transition flex items-start gap-3.5"
            >
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
                {card.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-extrabold text-[#0B2D4D] group-hover:text-white transition">
                  {isAr ? card.titleAr : card.titleEn}
                </div>
                <div className="text-xs text-slate-500 group-hover:text-slate-200 mt-1 transition">
                  {isAr ? card.descAr : card.descEn}
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#B68A35] group-hover:text-[#E8C983] mt-2">
                  <Printer className="w-3.5 h-3.5" />
                  {isAr ? 'معاينة وحفظ PDF' : 'Preview & Save PDF'}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Split Full-Width Layout: Submit Daily Staff Report + Reports Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Submit Report Card */}
        <form
          onSubmit={handleSubmitStaffReport}
          className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs"
        >
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-[#B68A35]" />
            <div>
              <h3 className="text-base font-extrabold text-[#0B2D4D]">
                {isAr ? 'إرسال تقرير عمل يومي للمدير' : 'Submit Daily Activity Report'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isAr
                  ? `الموظف: ${actorName} · يُربط تلقائياً بحالة بصمة GPS اليوم`
                  : `Staff: ${actorName} · Auto-linked with today's GPS attendance`}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] flex items-center justify-between">
            <span className="text-slate-600 font-semibold">{isAr ? 'حالة بصمتك اليوم:' : "Today's GPS Status:"}</span>
            <span
              className={`font-extrabold ${
                myTodayRecord?.offSiteAlert
                  ? 'text-red-700'
                  : myTodayRecord?.locationVerified
                  ? 'text-emerald-700'
                  : 'text-amber-700'
              }`}
            >
              {myTodayRecord
                ? myTodayRecord.offSiteAlert
                  ? isAr ? 'خارج موقع المكتب ⚠' : 'Off-Site Alert ⚠'
                  : isAr ? `داخل المقر (${myTodayRecord.checkIn})` : `On-Site (${myTodayRecord.checkIn})`
                : isAr ? 'لم تسجل بصمة بعد' : 'Not punched in yet'}
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'عنوان التقرير اليومي *' : 'Report Title *'}
            </label>
            <input
              required
              value={rptTitle}
              onChange={(e) => setRptTitle(e.target.value)}
              placeholder={isAr ? 'مثال: تقرير إنجاز وردية اليوم — طلبات السفارات' : 'e.g. Daily shift operations summary'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-[#0B2D4D] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'عدد الطلبات / الملفات المنجزة اليوم' : 'Orders / Files Handled Today'}
            </label>
            <input
              type="number"
              min={0}
              max={999}
              value={rptOrdersCount}
              onChange={(e) => setRptOrdersCount(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono-num"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'تفاصيل الأعمال التي تمت اليوم *' : 'Completed Tasks & Activities *'}
            </label>
            <textarea
              required
              rows={4}
              value={rptTasks}
              onChange={(e) => setRptTasks(e.target.value)}
              placeholder={isAr ? 'اكتب كل ما تم إنجازه خلال الوردية بالتفصيل...' : 'Detail all tasks completed during your shift...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:border-[#0B2D4D] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'تحديثات العملاء والمكالمات (اختياري)' : 'Client Updates & Follow-Ups'}
            </label>
            <textarea
              rows={2}
              value={rptClientUpdates}
              onChange={(e) => setRptClientUpdates(e.target.value)}
              placeholder={isAr ? 'أهم طلبات العملاء الجدد أو الملاحظات...' : 'Key client requests or feedback...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {isAr ? 'معوقات أو طلبات من الإدارة (اختياري)' : 'Blockers or Notes for Management'}
            </label>
            <input
              value={rptNotes}
              onChange={(e) => setRptNotes(e.target.value)}
              placeholder={isAr ? 'أي مشكلة أو ملاحظة تحتاج تدخل الإدارة...' : 'Any issues or requests...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={rptBusy}
            className="w-full py-2.5 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition disabled:opacity-60"
          >
            <Send className="w-4 h-4 text-[#E8C983]" />
            {rptBusy ? (isAr ? 'جاري الإرسال...' : 'Submitting...') : isAr ? 'إرسال التقرير للإدارة' : 'Submit Report to Admin'}
          </button>
        </form>

        {/* Staff Reports Inbox & Individual PDF Printing */}
        <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#0B2D4D]">
                {isSuperAdmin
                  ? isAr ? 'صندوق تقارير الموظفين اليومية' : 'All Staff Daily Reports Inbox'
                  : isAr ? 'تقاريري اليومية المرسلة' : 'My Submitted Daily Reports'}
              </h3>
              <p className="text-xs text-slate-500">
                {isAr
                  ? 'يمكنك تصدير أي تقرير موظف بشكل مستقل كملف PDF معتمد أو اعتماد التقرير والرد عليه.'
                  : 'Export any individual employee report as an official A4 PDF or post management approval.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && uniqueReportEmployees.length > 0 && (
                <select
                  value={rptEmployeeFilter}
                  onChange={(e) => setRptEmployeeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
                >
                  <option value="all">{isAr ? 'كل الموظفين' : 'All Employees'}</option>
                  {uniqueReportEmployees.map((emp) => (
                    <option key={emp} value={emp}>
                      {emp}
                    </option>
                  ))}
                </select>
              )}
              <select
                value={rptStatusFilter}
                onChange={(e) => setRptStatusFilter(e.target.value as typeof rptStatusFilter)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 text-xs font-semibold bg-white"
              >
                <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
                <option value="submitted">{isAr ? 'جديد (بانتظار المراجعة)' : 'Submitted'}</option>
                <option value="reviewed">{isAr ? 'تمت المراجعة' : 'Reviewed'}</option>
                <option value="approved">{isAr ? 'معتمد' : 'Approved'}</option>
              </select>
            </div>
          </div>

          <div className="p-5 space-y-4 max-h-[760px] overflow-y-auto">
            {filteredReports.map((rpt) => (
              <div
                key={rpt.id}
                className="border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 hover:border-[#0B2D4D]/40 transition"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-extrabold text-[#B68A35] bg-[#B68A35]/10 px-2.5 py-0.5 rounded-lg">
                        {rpt.reportCode}
                      </span>
                      <span className="text-sm font-extrabold text-[#0B2D4D]">{rpt.staffName}</span>
                      <span className="text-xs text-slate-500">· {rpt.branchName}</span>
                      <span className="text-xs font-mono-num text-slate-400">· {rpt.date}</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1.5">{rpt.title}</h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg ${
                        rpt.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : rpt.status === 'reviewed'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {rpt.status === 'approved'
                        ? isAr ? 'معتمد ✓' : 'Approved ✓'
                        : rpt.status === 'reviewed'
                        ? isAr ? 'تمت المراجعة' : 'Reviewed'
                        : isAr ? 'بانتظار المراجعة' : 'Pending Review'}
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setPdfPayload({
                          kind: 'single_staff_report',
                          titleAr: `تقرير عمل موظف معتمد — ${rpt.staffName}`,
                          titleEn: `Official Staff Daily Report — ${rpt.staffName}`,
                          subtitleAr: `رقم التقرير: ${rpt.reportCode} · التاريخ: ${rpt.date}`,
                          subtitleEn: `Report Code: ${rpt.reportCode} · Date: ${rpt.date}`,
                          generatedBy: actorName,
                          singleStaffReport: rpt,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#0B2D4D] text-white text-xs font-bold hover:bg-[#071E35] transition"
                    >
                      <Printer className="w-3.5 h-3.5 text-[#E8C983]" />
                      {isAr ? 'تصدير PDF' : 'Export PDF'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold">
                    {isAr ? `الطلبات المنجزة: ${rpt.ordersHandled || 0}` : `Orders Handled: ${rpt.ordersHandled || 0}`}
                  </span>
                  {rpt.shiftStatus && (
                    <span
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        rpt.locationVerified === false
                          ? 'bg-red-100 text-red-800'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {rpt.shiftStatus}
                    </span>
                  )}
                </div>

                <div className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-xl p-3.5 border border-slate-100">
                  {rpt.completedTasks}
                </div>

                {rpt.clientUpdates && (
                  <div className="text-xs text-slate-700">
                    <span className="font-extrabold text-[#0B2D4D]">{isAr ? 'تحديثات العملاء: ' : 'Client Updates: '}</span>
                    {rpt.clientUpdates}
                  </div>
                )}

                {rpt.issuesOrNotes && (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    <span className="font-extrabold">{isAr ? 'ملاحظات للإدارة: ' : 'Notes: '}</span>
                    {rpt.issuesOrNotes}
                  </div>
                )}

                {rpt.adminReply && (
                  <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl p-3">
                    <span className="font-extrabold">{isAr ? 'رد واعتماد الإدارة: ' : 'Management Reply: '}</span>
                    {rpt.adminReply}
                    {rpt.reviewedBy && (
                      <span className="text-[11px] text-emerald-700 ms-2">({rpt.reviewedBy})</span>
                    )}
                  </div>
                )}

                {isSuperAdmin && (
                  <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input
                      value={replyDrafts[rpt.id] ?? rpt.adminReply ?? ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [rpt.id]: e.target.value }))}
                      placeholder={isAr ? 'أضف توجيه أو ملاحظة المدير العام للموظف...' : 'Add Super Admin reply or feedback...'}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={reviewBusyId === rpt.id}
                        onClick={() => handleReviewStaffReport(rpt, 'reviewed')}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-50"
                      >
                        {isAr ? 'تمت المراجعة' : 'Mark Reviewed'}
                      </button>
                      <button
                        type="button"
                        disabled={reviewBusyId === rpt.id}
                        onClick={() => handleReviewStaffReport(rpt, 'approved')}
                        className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold"
                      >
                        {isAr ? 'اعتماد التقرير' : 'Approve'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}

            {filteredReports.length === 0 && (
              <div className="py-12 text-center text-sm text-slate-400">
                {isAr
                  ? 'لا توجد تقارير موظفين مطابقة حتى الآن. ابدأ برفع أول تقرير يومي من النموذج.'
                  : 'No staff daily reports found yet.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {pdfPayload && (
        <AdminPdfReportModal
          lang={lang}
          company={company}
          payload={pdfPayload}
          onClose={() => setPdfPayload(null)}
        />
      )}

      {/* Super Admin JSON Backup Restore Preview & Confirmation Modal */}
      {restorePreview && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !restoreBusy && setRestorePreview(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-dropdown-pop bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 bg-[#071E35] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Database className="w-5 h-5 text-[#E8C983]" />
                <div>
                  <h3 className="text-sm font-extrabold">
                    {isAr ? 'معاينة وتأكيد استعادة النسخة الاحتياطية' : 'Preview & Confirm JSON Restore'}
                  </h3>
                  <div className="text-[11px] font-mono-num text-slate-300">{restorePreview.fileName}</div>
                </div>
              </div>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => setRestorePreview(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-amber-900 font-semibold leading-relaxed">
                {isAr
                  ? 'سيتم استبدال الأقسام التالية ببيانات ملف النسخة الاحتياطية المختار، مع تسجيل العملية تلقائياً في سجل التدقيق المحمي.'
                  : 'The following collections will be replaced with the backup file contents and recorded in the Audit Trail.'}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {restorePreview.summary.map((item) => (
                  <div key={item.key} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[11px] text-slate-500 font-semibold">{isAr ? item.labelAr : item.labelEn}</div>
                    <div className="text-lg font-black font-mono-num text-[#0B2D4D] mt-0.5">{item.count}</div>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={restoreBusy}
                  onClick={() => setRestorePreview(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-bold text-slate-600 hover:bg-slate-50"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="button"
                  disabled={restoreBusy}
                  onClick={handleConfirmRestore}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B2D4D] hover:bg-[#071E35] text-white font-extrabold disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 text-[#E8C983]" />
                  {restoreBusy
                    ? isAr ? 'جاري الاستعادة...' : 'Restoring...'
                    : isAr ? 'تأكيد الاستعادة الآن' : 'Confirm Restore'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const KpiBox: React.FC<{ label: string; value: string; tone?: 'emerald' | 'red' | 'amber' }> = ({
  label,
  value,
  tone,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
    <div className="text-xs font-semibold text-slate-500">{label}</div>
    <div
      className={`text-2xl font-extrabold font-mono-num mt-1 ${
        tone === 'emerald'
          ? 'text-emerald-700'
          : tone === 'red'
          ? 'text-red-700'
          : tone === 'amber'
          ? 'text-amber-700'
          : 'text-[#0B2D4D]'
      }`}
    >
      {value}
    </div>
  </div>
);
