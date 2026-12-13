// ---- TÀI LIỆU (v1.0.18, v1.0.20): quản lý thêm / sửa / xóa link và chọn giáo viên được xem ----
// _TAI_LIEU: A=Mã, B=Tiêu đề, C=Link, D=Người thêm, E=Ngày thêm (yyyy-mm-dd), F=Người xem (tên giáo viên cách nhau bằng ";"; để trống = mọi giáo viên)
var DOCS_SHEET = "_TAI_LIEU";

function docsViewers_(s) {
  var seen = {}, out = [];
  String(s || "").split(/[;\n]+/).forEach(function (n) {
    n = n.replace(/\s+/g, " ").trim(); var k = foldName_(n);
    if (n && !seen[k]) { seen[k] = true; out.push(n); }
  });
  return out.slice(0, 200);
}
function docsRows_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DOCS_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: String(r[0]).trim(), title: String(r[1]).trim(), url: String(r[2]).trim(), by: String(r[3]).trim(), at: String(r[4]).trim(), viewers: docsViewers_(r[5]) };
  }).filter(function (r) { return r.id && r.url; });
}
// Quản lý thấy tất cả (kèm danh sách người xem). Giáo viên chỉ nhận tài liệu để trống người xem hoặc có tên mình; link tài liệu khác không bao giờ gửi cho họ.
function appDocsGet_(role, ten) {
  var me = foldName_(ten), teacher = role === "teacher", out = [];
  docsRows_().forEach(function (r) {
    if (teacher && r.viewers.length && !r.viewers.some(function (n) { return foldName_(n) === me; })) return;
    var o = { id: r.id, title: r.title, url: r.url, by: r.by, at: r.at };
    if (!teacher) o.viewers = r.viewers;
    out.push(o);
  });
  return { status: "ok", docs: out };
}
// Chỉ quản lý. op = "add" (title, url, viewers) | "edit" (id, title, url, viewers?) | "viewers" (id, viewers) | "delete" (id)
function appDocsSave_(p) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), op = String(p.op || "add");
  var sh0 = ss.getSheetByName(DOCS_SHEET);
  if (sh0 && !String(sh0.getRange(1, 6).getValue() || "").trim()) sh0.getRange(1, 6).setValue("Người xem");
  var hasV = p.viewers !== undefined && p.viewers !== null, vtext = docsViewers_(p.viewers).join("; ");
  if (op === "delete") {
    var hit = docsRows_().filter(function (r) { return r.id === String(p.id || ""); })[0];
    if (!hit) return { status: "error", message: "Không tìm thấy tài liệu." };
    ss.getSheetByName(DOCS_SHEET).deleteRow(hit.row);
    return { status: "ok" };
  }
  if (op === "viewers") {
    var cv = docsRows_().filter(function (r) { return r.id === String(p.id || ""); })[0];
    if (!cv) return { status: "error", message: "Không tìm thấy tài liệu." };
    ss.getSheetByName(DOCS_SHEET).getRange(cv.row, 6).setNumberFormat("@").setValue(vtext);
    return { status: "ok" };
  }
  var title = String(p.title || "").replace(/\s+/g, " ").trim().slice(0, 120);
  var url = String(p.url || "").trim();
  if (!title) return { status: "error", message: "Nhập tiêu đề tài liệu." };
  if (!/^https:\/\/[^\s]+\.[^\s]+$/i.test(url) || url.length > 1000) return { status: "error", message: "Link phải bắt đầu bằng https:// và không có khoảng trắng." };
  if (op === "edit") {
    var cur = docsRows_().filter(function (r) { return r.id === String(p.id || ""); })[0];
    if (!cur) return { status: "error", message: "Không tìm thấy tài liệu." };
    var sheet = ss.getSheetByName(DOCS_SHEET);
    sheet.getRange(cur.row, 2, 1, 2).setNumberFormat("@").setValues([[title, url]]);
    if (hasV) sheet.getRange(cur.row, 6).setNumberFormat("@").setValue(vtext);
    return { status: "ok" };
  }
  if (docsRows_().some(function (r) { return r.url === url; })) return { status: "error", message: "Link này đã có trong danh sách." };
  var sh = ss.getSheetByName(DOCS_SHEET);
  if (!sh) { sh = ss.insertSheet(DOCS_SHEET); sh.appendRow(["Mã", "Tiêu đề", "Link", "Người thêm", "Ngày thêm", "Người xem"]); sh.setFrozenRows(1); }
  var row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, 6).setNumberFormat("@").setValues([[Utilities.getUuid().replace(/-/g, "").slice(0, 8), title, url, String(p.ten || ""), Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyyy-MM-dd"), vtext]]);
  return { status: "ok" };
}
