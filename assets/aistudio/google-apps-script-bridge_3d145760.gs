/**
 * =========================================================================
 * EVEREST Enterprise Translation OS v6.0 — Gmail + Google Sheets + Drive Bridge
 * =========================================================================
 * طريقة التفعيل في دقيقتين بحسابك الـ Gmail مجاناً للأبد:
 * 1. افتح https://script.google.com وسجّل بحساب Gmail الخاص بك.
 * 2. اضغط "New Project" وامسح الكود الموجود والصق هذا الكود بالكامل.
 * 3. اضغط "Deploy" -> "New deployment" -> اختر "Web app".
 * 4. اجعل:
 *      Execute as: Me (حسابك الـ Gmail)
 *      Who has access: Anyone
 * 5. اضغط Deploy ووافق على الصلاحيات، ثم انسخ رابط Web App (ينتهي بـ /exec).
 * 6. الصق الرابط داخل لوحة EVEREST -> قسم "☁️ ربط Gmail و Google Drive" واضغط حفظ واختبار!
 *
 * ماذا يفعل هذا الجسر تلقائياً؟
 * - ينشئ جدول Google Sheets باسم (EVEREST_Live_Database) يحفظ الطلبات والعملاء والمدفوعات والموافقات.
 * - ينشئ مجلد Google Drive باسم (EVEREST_Uploads_And_Photos) يحفظ أي صورة أو مستند يُرفع على النظام تلقائياً.
 * - يرسل لك تنبيهاً فورياً على Gmail عند تأكيد أي دفعة مالية أو رفع ملف جديد!
 */

function getOrCreateSheet_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('EVEREST_SS_ID');
  var ss = null;
  if (ssId) {
    try { ss = SpreadsheetApp.openById(ssId); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('EVEREST_Live_Database');
    props.setProperty('EVEREST_SS_ID', ss.getId());
  }
  ['Events_Log', 'Orders', 'Payments', 'Uploaded_Files'].forEach(function(name) {
    if (!ss.getSheetByName(name)) ss.insertSheet(name);
  });
  return ss;
}

function getOrCreateFolder_() {
  var it = DriveApp.getFoldersByName('EVEREST_Uploads_And_Photos');
  if (it.hasNext()) return it.next();
  return DriveApp.createFolder('EVEREST_Uploads_And_Photos');
}

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents || '{}');
    var eventType = payload.eventType || 'EVENT';
    var data = payload.data || {};
    var ss = getOrCreateSheet_();
    var now = new Date();

    // 1. Save uploaded photos / PDFs / receipts directly to Google Drive!
    var driveUrl = '';
    if (eventType === 'FILE_UPLOAD' && data.base64 && data.name) {
      var folder = getOrCreateFolder_();
      var bytes = Utilities.base64Decode(data.base64);
      var blob = Utilities.newBlob(bytes, data.mimeType || 'application/octet-stream', data.name);
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      driveUrl = file.getUrl();
      ss.getSheetByName('Uploaded_Files').appendRow([now, data.id || '', data.name, data.mimeType || '', data.size || 0, driveUrl]);
    }

    // 2. Save verified payments + send instant Gmail alert
    if (eventType === 'PAYMENT_VERIFIED') {
      ss.getSheetByName('Payments').appendRow([
        now, data.orderCode || '', data.payerName || '', data.amount || 0,
        data.provider || '', data.gatewayRef || '', data.verificationCode || ''
      ]);
      var targetEmail = payload.gmailEmail || Session.getActiveUser().getEmail();
      if (targetEmail) {
        MailApp.sendEmail(
          targetEmail,
          '✅ EVEREST: تم التحقق التلقائي من دفعة مالية (' + (data.orderCode || '') + ')',
          'تم التحقق تلقائياً من سداد ' + data.amount + ' ج.م عبر ' + data.provider +
          '\nالعميل: ' + (data.payerName || '') +
          '\nالمرجع: ' + (data.gatewayRef || '') +
          '\nكود التحقق: ' + (data.verificationCode || '')
        );
      }
    }

    // 3. Sync Orders snapshot
    if ((eventType === 'STATE_SYNC' || eventType === 'MANUAL_SYNC') && Array.isArray(data.latestOrders || data.orders)) {
      var list = data.orders || data.latestOrders || [];
      var ordSheet = ss.getSheetByName('Orders');
      ordSheet.clearContents();
      ordSheet.appendRow(['TrackingCode', 'Client', 'Phone', 'Title', 'Service', 'Stage', 'Total', 'Paid', 'Remaining', 'DueDate']);
      list.forEach(function(o) {
        ordSheet.appendRow([o.trackingCode, o.clientName, o.clientPhone, o.title, o.serviceType, o.stage, o.totalAmount, o.paidAmount, o.remainingAmount, o.dueDate]);
      });
    }

    // 4. General Events Log
    ss.getSheetByName('Events_Log').appendRow([now, eventType, JSON.stringify(data).slice(0, 1200), driveUrl]);

    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      eventType: eventType,
      sheetUrl: ss.getUrl(),
      driveUrl: driveUrl,
      syncedAt: now.toISOString()
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  var ss = getOrCreateSheet_();
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    service: 'EVEREST Gmail/Sheets/Drive Bridge v6.0',
    sheetUrl: ss.getUrl()
  })).setMimeType(ContentService.MimeType.JSON);
}
