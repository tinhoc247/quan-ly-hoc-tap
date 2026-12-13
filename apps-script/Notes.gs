// ---- GHI CHÚ / THÔNG BÁO (v1.0.21): quản lý soạn văn bản có định dạng, chọn giáo viên nhận ----
// _GHI_CHU: A=Mã, B=Tiêu đề, C=Nội dung (HTML đã lọc ở trình duyệt), D=Người xem (tên giáo viên cách nhau bằng ";"; để trống = mọi giáo viên), E=Người đăng, F=Ngày đăng / sửa (yyyy-MM-dd HH:mm)
var NOTES_SHEET = "_GHI_CHU";
var NOTE_MAX_ = 45000; // 1 ô Google Sheets tối đa 50.000 ký tự

function notesRows_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(NOTES_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: String(r[0]).trim(), title: String(r[1]).trim(), html: String(r[2]), viewers: docsViewers_(r[3]), by: String(r[4]).trim(), at: String(r[5]).trim() };
  }).filter(function (r) { return r.id; });
}
// Quản lý thấy tất cả (kèm người xem). Giáo viên chỉ nhận ghi chú để trống người xem hoặc có tên mình. Mới nhất ở trên.
function appNotesGet_(role, ten) {
  var me = foldName_(ten), teacher = role === "teacher", rows = notesRows_();
  rows.sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : b.row - a.row; });
  var out = [];
  rows.forEach(function (r) {
    if (teacher && r.viewers.length && !r.viewers.some(function (n) { return foldName_(n) === me; })) return;
    var o = { id: r.id, title: r.title, html: r.html, by: r.by, at: r.at };
    if (!teacher) o.viewers = r.viewers;
    out.push(o);
  });
  return { status: "ok", notes: out };
}
// Chỉ quản lý. op = "add" (title, html, viewers) | "edit" (id, title, html, viewers) | "viewers" (id, viewers) | "delete" (id)
function appNotesSave_(p) {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), op = String(p.op || "add");
  var sh = ss.getSheetByName(NOTES_SHEET);
  var vtext = docsViewers_(p.viewers).join("; "), now = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyyy-MM-dd HH:mm");
  function find() { return notesRows_().filter(function (r) { return r.id === String(p.id || ""); })[0]; }
  if (op === "delete") {
    var d = find(); if (!d) return { status: "error", message: "Không tìm thấy ghi chú." };
    sh.deleteRow(d.row); return { status: "ok" };
  }
  if (op === "viewers") {
    var v = find(); if (!v) return { status: "error", message: "Không tìm thấy ghi chú." };
    sh.getRange(v.row, 4).setNumberFormat("@").setValue(vtext); return { status: "ok" };
  }
  var title = String(p.title || "").replace(/\s+/g, " ").trim().slice(0, 120);
  var html = String(p.html || "");
  if (!title) return { status: "error", message: "Nhập tiêu đề ghi chú." };
  if (!html.trim()) return { status: "error", message: "Nội dung ghi chú đang trống." };
  if (html.length > NOTE_MAX_) return { status: "error", message: "Nội dung quá dài (" + html.length + " / " + NOTE_MAX_ + " ký tự). Hãy rút gọn hoặc tách thành 2 ghi chú." };
  if (/<\s*script|javascript:/i.test(html)) return { status: "error", message: "Nội dung chứa mã không được phép." };
  if (op === "edit") {
    var cur = find(); if (!cur) return { status: "error", message: "Không tìm thấy ghi chú." };
    sh.getRange(cur.row, 2, 1, 2).setNumberFormat("@").setValues([[title, html]]);
    if (p.viewers !== undefined && p.viewers !== null) sh.getRange(cur.row, 4).setNumberFormat("@").setValue(vtext);
    sh.getRange(cur.row, 6).setNumberFormat("@").setValue(now);
    return { status: "ok", id: cur.id };
  }
  if (!sh) { sh = ss.insertSheet(NOTES_SHEET); sh.appendRow(["Mã", "Tiêu đề", "Nội dung", "Người xem", "Người đăng", "Ngày"]); sh.setFrozenRows(1); }
  var id = Utilities.getUuid().replace(/-/g, "").slice(0, 8), row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, 6).setNumberFormat("@").setValues([[id, title, html, vtext, String(p.ten || ""), now]]);
  return { status: "ok", id: id };
}

// v1.0.22: gộp tài liệu + ghi chú vào 1 lần gọi (trang Tài liệu tải nhanh hơn)
function appDocsNotesGet_(role, ten) {
  var d = appDocsGet_(role, ten); if (d.status !== "ok") return d;
  var n = appNotesGet_(role, ten); if (n.status !== "ok") return n;
  return { status: "ok", docs: d.docs, notes: n.notes };
}
