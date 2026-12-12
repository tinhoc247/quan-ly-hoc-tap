// ---- GIÁO VIÊN DẠY THAY (theo khoảng ngày) ----
// _DAY_THAY: A=Mã, B=Trường, C=Lớp, D=Giáo viên, E=Từ ngày, F=Đến ngày (yyyy-mm-dd), G=Ghi chú, H=Người ghi
// Trong khoảng ngày này (giờ Việt Nam) giáo viên dạy thay có quyền như giáo viên của lớp; hết hạn tự mất quyền.
var SUB_SHEET = "_DAY_THAY";

function subRows_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SUB_SHEET);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 8).getDisplayValues().map(function (r, i) {
    return { row: i + 2, id: r[0], school: String(r[1]).trim(), cls: String(r[2]).trim(), teacher: String(r[3]).trim(), from: r[4], to: r[5], note: r[6] };
  }).filter(function (r) { return r.id; });
}
function subActive_(teacherKey) {
  var today = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  return subRows_().filter(function (r) { return foldName_(r.teacher) === teacherKey && r.from <= today && today <= r.to; });
}
function appSubGet_(school, cls) {
  var k = ckey_(school, cls);
  return { status: "ok", entries: subRows_().filter(function (r) { return (!school && !cls) || ckey_(r.school, r.cls) === k; })
    .sort(function (a, b) { return a.from < b.from ? 1 : -1; }) };
}

// ---- Ghi dạy thay vào Nhật ký nhận lớp (v1.0.15) ----
// Ngày nhận lớp = lúc quản lý bấm lưu; ngày trả lớp = hết ngày cuối của khoảng dạy thay (hoặc lúc xóa lịch sớm).
function subLogNote_(from, to) { var d = function (x) { return String(x).split("-").reverse().join("/"); }; return "Dạy thay " + d(from) + " → " + d(to); }
function subLogOpen_(school, cls, t, from, to, by) {
  try {
    var sh = getHandoverSheet_(true), now = handoverNow_(), end = to + " 23:59";
    if (end < now) end = now;
    var row = sh.getLastRow() + 1;
    sh.getRange(row, 1, 1, HANDOVER_COLS).setNumberFormat("@");
    sh.getRange(row, 1, 1, HANDOVER_COLS).setValues([[Utilities.getUuid().replace(/-/g, "").slice(0, 10), school, cls, handoverCanon_(school, cls, t), now, end, subLogNote_(from, to), by || ""]]);
  } catch (err) { /* lỗi nhật ký không được làm hỏng việc cấp quyền */ }
}
function subLogClose_(hit) {
  try {
    var sh = getHandoverSheet_(false); if (!sh) return;
    var now = handoverNow_(), note = subLogNote_(hit.from, hit.to), k = ckey_(hit.school, hit.cls), fk = foldName_(hit.teacher);
    handoverRows_().forEach(function (r) {
      if (ckey_(r.school, r.cls) === k && foldName_(r.teacher) === fk && r.note === note && r.outT > now) sh.getRange(r.row, 6).setValue(r.inT > now ? r.inT : now);
    });
  } catch (err) {}
}

// Chỉ quản lý. op = "add" (teacher, from, to, note) | "delete" (id) | "addMany" (teacher, from, to, sel = JSON [{school, cls}])
function appSubSave_(p) {
  if (p.op === "addMany") {
    var list;
    try { list = JSON.parse(p.sel || "[]"); } catch (e) { return { status: "error", message: "Danh sách lớp không hợp lệ." }; }
    var added = 0, skipped = 0, reason = "";
    list.forEach(function (x) {
      var r = appSubSave_({ op: "add", school: x.school, cls: x.cls, teacher: p.teacher, from: p.from, to: p.to, note: p.note, ten: p.ten });
      if (r.status === "ok") added++; else { skipped++; reason = r.message; }
    });
    if (!added) return { status: "error", message: reason || "Chưa chọn lớp." };
    return { status: "ok", added: added, skipped: skipped, reason: reason };
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (p.op === "delete") {
    var hit = subRows_().filter(function (r) { return r.id === p.id; })[0];
    if (!hit) return { status: "error", message: "Không tìm thấy lịch dạy thay." };
    ss.getSheetByName(SUB_SHEET).deleteRow(hit.row);
    subLogClose_(hit);
    return { status: "ok" };
  }
  var school = String(p.school || "").trim(), cls = String(p.cls || "").trim(), t = String(p.teacher || "").trim();
  var from = String(p.from || ""), to = String(p.to || ""), re = /^\d{4}-\d{2}-\d{2}$/;
  if (!school || !cls || !t || badTeacherName_(t)) return { status: "error", message: "Nhập lớp và tên 1 giáo viên." };
  if (!re.test(from) || !re.test(to) || to < from) return { status: "error", message: "Khoảng ngày không hợp lệ." };
  var dup = subRows_().some(function (r) { return ckey_(r.school, r.cls) === ckey_(school, cls) && foldName_(r.teacher) === foldName_(t) && r.from <= to && from <= r.to; });
  if (dup) return { status: "error", message: "Giáo viên này đã có lịch dạy thay trùng ngày ở lớp này." };
  var sh = ss.getSheetByName(SUB_SHEET);
  if (!sh) { sh = ss.insertSheet(SUB_SHEET); sh.appendRow(["Mã", "Trường", "Lớp", "Giáo viên", "Từ ngày", "Đến ngày", "Ghi chú", "Người ghi"]); sh.setFrozenRows(1); }
  var row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, 8).setNumberFormat("@").setValues([[Utilities.getUuid().slice(0, 8), school, cls, t, from, to, String(p.note || "").trim().slice(0, 300), String(p.ten || "")]]);
  subLogOpen_(school, cls, t, from, to, String(p.ten || ""));
  return { status: "ok" };
}
