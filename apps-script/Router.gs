// ======================================================
// DO GET
// ======================================================
function doGet(e) {
  var p = e && e.parameter ? e.parameter : {};
  // App "Kết quả học sinh" (mới): mọi request có tham số "action" được xử lý
  // riêng ở handleAppAction_, không đụng gì tới luồng ?check bên dưới.
  if (p.action) return handleAppAction_(e);
  // v8: trang bài làm hỏi "mã nộp này đã được ghi vào Sheet chưa?" (?check=<sid>)
  // -> tránh báo "chưa nộp" giả khi bài thực ra đã ghi, và tránh gửi lại gây trùng.
  if (p.check) {
    try {
      var sidC = String(p.check).trim();
      var cacheC = CacheService.getScriptCache();
      var cachedC = cacheC.get("sid:" + sidC) || cacheC.get("q:" + sidC);
      var foundC = null;
      if (cachedC) {
        try { foundC = JSON.parse(cachedC); } catch (x) { foundC = { status: "ok" }; }
      } else {
        var ssC = SpreadsheetApp.getActiveSpreadsheet();
        foundC = findSidInInbox_(ssC, sidC) || findSidInLog(ssC, sidC);
      }
      return jsonOut({ status: "ok", found: !!foundC, result: foundC || null });
    } catch (errC) {
      return jsonOut({ status: "busy", found: false, message: "Lỗi tạm thời: " + errC.message });
    }
  }
  return ContentService
    .createTextOutput(JSON.stringify({
      status: "ok",
      message: "Web app đang hoạt động."
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

