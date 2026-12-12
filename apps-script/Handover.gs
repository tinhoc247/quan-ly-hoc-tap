// ---- NHẬT KÝ NHẬN LỚP / TRẢ LỚP ----
// Quản lý ghi lại thời điểm giáo viên NHẬN lớp và TRẢ lớp (giáo viên chỉ xem). Mỗi dòng = 1 lượt (nhận -> trả).
// Sheet _NHAT_KY_LOP: A=Mã, B=Trường, C=Lớp, D=Giáo viên, E=Nhận lớp, F=Trả lớp (trống = đang nhận), G=Ghi chú, H=Người ghi
// Thời gian lưu dạng chữ "yyyy-MM-dd HH:mm" (giờ Việt Nam), so sánh chuỗi = so sánh thời gian.
var HANDOVER_SHEET = "_NHAT_KY_LOP";
var HANDOVER_TZ = "Asia/Ho_Chi_Minh";
var HANDOVER_COLS = 8;

function getHandoverSheet_(createIfMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(HANDOVER_SHEET);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(HANDOVER_SHEET);
    sh.getRange(1, 1, 1, HANDOVER_COLS).setValues([["Mã", "Trường", "Lớp", "Giáo viên", "Nhận lớp", "Trả lớp", "Ghi chú", "Người ghi"]]).setFontWeight("bold");
    sh.getRange("A:H").setNumberFormat("@");
    sh.setFrozenRows(1);
  }
  return sh;
}

function handoverNow_(plusMs) { return Utilities.formatDate(new Date(Date.now() + (plusMs || 0)), HANDOVER_TZ, "yyyy-MM-dd HH:mm"); }

// "" = không nhập; null = sai định dạng. Nhận cả "yyyy-MM-ddTHH:mm" (ô chọn giờ của trình duyệt).
function handoverTime_(v) {
  var s = String(v == null ? "" : v).trim().replace("T", " ");
  if (!s) return "";
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d$/.test(s)) return null;
  return s;
}

function handoverRows_() {
  var sh = getHandoverSheet_(false);
  if (!sh || sh.getLastRow() < 2) return [];
  var out = [];
  sh.getRange(2, 1, sh.getLastRow() - 1, HANDOVER_COLS).getDisplayValues().forEach(function (r, i) {
    var id = String(r[0]).trim();
    if (!id) return;
    out.push({ row: i + 2, id: id, school: String(r[1]).trim(), cls: String(r[2]).trim(), teacher: String(r[3]).trim(),
      inT: String(r[4]).trim(), outT: String(r[5]).trim(), note: String(r[6]), by: String(r[7]).trim() });
  });
  return out;
}

// ---- TỰ GHI NHẬT KÝ TỪ PHÂN CÔNG (v1.0.9) ----
// Phân công / đổi / gỡ giáo viên sẽ tự ghi "nhận lớp" / "trả lớp" vào nhật ký (không cần bấm tay).
// ev = { ins: {khóa: {school, cls, teacher}}, outs: {...} }  (khóa = ckey_ + "#" + tên không dấu)
function newLogEvents_() { return { ins: {}, outs: {} }; }
function logIn_(ev, school, cls, name) { if (name) ev.ins[ckey_(school, cls) + "#" + foldName_(name)] = { school: school, cls: cls, teacher: String(name).trim() }; }
function logOut_(ev, school, cls, name) { if (name) ev.outs[ckey_(school, cls) + "#" + foldName_(name)] = { school: school, cls: cls, teacher: String(name).trim() }; }

// Áp các sự kiện vào sheet nhật ký: outs -> đóng lượt đang mở; ins -> mở lượt mới nếu chưa có lượt đang mở.
// at = giờ ghi (trống = bây giờ). Trả về { opened, closed }.
function handoverApply_(ev, by, note, at) {
  var outK = Object.keys(ev.outs), inK = Object.keys(ev.ins);
  if (!outK.length && !inK.length) return { opened: 0, closed: 0 };
  var sh = getHandoverSheet_(true), now = handoverNow_(), when = at || now, openSet = {}, closed = 0;
  handoverRows_().forEach(function (r) {
    if (r.outT) return;
    var k = ckey_(r.school, r.cls) + "#" + foldName_(r.teacher);
    if (ev.outs[k]) {
      sh.getRange(r.row, 6).setValue(when < r.inT ? r.inT : when);
      closed++;
    } else openSet[k] = true;
  });
  var add = [];
  inK.forEach(function (k) {
    if (openSet[k]) return;
    var e = ev.ins[k];
    add.push([Utilities.getUuid().replace(/-/g, "").slice(0, 10), e.school, e.cls, handoverCanon_(e.school, e.cls, e.teacher), when, "", note || "", by || ""]);
  });
  if (add.length) {
    var start = sh.getLastRow() + 1;
    sh.getRange(start, 1, add.length, HANDOVER_COLS).setNumberFormat("@");
    sh.getRange(start, 1, add.length, HANDOVER_COLS).setValues(add);
  }
  return { opened: add.length, closed: closed };
}

// Đổi tên giáo viên trong toàn bộ nhật ký (khi quản lý sửa tên ở màn Phân công).
function handoverRename_(oldName, newName) {
  var sh = getHandoverSheet_(false);
  if (!sh) return 0;
  var ko = foldName_(oldName), n = 0;
  handoverRows_().forEach(function (r) {
    if (foldName_(r.teacher) === ko && r.teacher !== newName) { sh.getRange(r.row, 4).setValue(newName); n++; }
  });
  return n;
}

// Gọi sau khi phân công: lỗi nhật ký không được làm hỏng việc phân công.
function handoverApplySafe_(ev, by, note) {
  try { return handoverApply_(ev, by, note); }
  catch (err) { return { opened: 0, closed: 0, error: String(err && err.message || err) }; }
}

// Dùng đúng cách viết tên giáo viên đã có trong phân công của lớp (nếu có)
function handoverCanon_(school, cls, name) {
  var k = foldName_(name), nc = normalizeText(cls), found = "";
  function scan(cell) { rawTeachers_(cell).forEach(function (n) { if (!found && foldName_(n) === k) found = n; }); }
  appRosterRows_().forEach(function (r) { if (r.school === school && normalizeText(r.cls) === nc) scan(r.teacher); });
  appExtraAssign_().forEach(function (e) { if (e.school === school && normalizeText(e.cls) === nc) scan(e.teacher); });
  return found || String(name).replace(/\s+/g, " ").trim();
}

// Xem nhật ký. body.school / body.cls (tùy chọn) để lọc. Giáo viên (own != null) chỉ thấy các lượt của chính mình; quản lý thấy tất cả.
function appHandoverGet_(body, own) {
  var school = String(body.school || "").trim(), cls = String(body.cls || "").trim(), nc = normalizeText(cls);
  var rows = handoverRows_().filter(function (r) {
    if (school && r.school !== school) return false;
    if (cls && normalizeText(r.cls) !== nc) return false;
    if (own && foldName_(r.teacher) !== foldName_(body.ten)) return false; // giáo viên chỉ thấy nhật ký của chính mình
    return true;
  });
  rows.sort(function (a, b) { return a.inT < b.inT ? 1 : (a.inT > b.inT ? -1 : 0); }); // mới nhất trước
  return { status: "ok", now: handoverNow_(), entries: rows.map(function (r) {
    return { id: r.id, school: r.school, cls: r.cls, teacher: r.teacher, inT: r.inT, outT: r.outT, note: r.note, by: r.by };
  }) };
}

// CHỈ QUẢN LÝ ghi nhận (giáo viên chỉ được xem). body.op:
//  "receive": nhận lớp (school, cls, teacher, time*, note)   * time trống = giờ hiện tại
//  "return" : trả lớp   (id, time*, note)
//  "edit"   : sửa lượt  (id, inTime, outTime, note)
//  "delete" : xóa lượt  (id)
//  "deleteMany": xóa nhiều lượt (ids = JSON mảng mã)
//  "clear"  : xóa hết nhật ký (school, cls tùy chọn để giới hạn phạm vi)
//  "sync"   : tạo lượt "đang nhận lớp" cho mọi giáo viên đã được phân công mà nhật ký chưa có (school, cls tùy chọn; time*)
function appHandoverSave_(body, role, ten) {
  if (role !== "manager") return { status: "error", message: "Chỉ quản lý được ghi nhận nhận lớp / trả lớp." };
  var op = String(body.op || "").trim(), now = handoverNow_(), lim = handoverNow_(5 * 60000);
  var note = String(body.note || "").trim().slice(0, 300);
  var t = handoverTime_(body.time);
  if (t === null) return { status: "error", message: "Thời gian không đúng định dạng." };
  if (t && t > lim) return { status: "error", message: "Thời gian không được ở tương lai." };
  var sh = getHandoverSheet_(true), by = String(ten || "").trim();

  if (op === "receive") {
    var school = String(body.school || "").trim(), cls = String(body.cls || "").trim();
    if (!school || !cls) return { status: "error", message: "Chưa chọn trường / lớp." };
    var teacher = String(body.teacher || "").trim();
    if (!teacher) return { status: "error", message: "Chưa nhập tên giáo viên nhận lớp." };
    if (badTeacherName_(teacher)) return { status: "error", message: "Tên giáo viên không được chứa dấu , ; / — mỗi lần chỉ nhập 1 người." };
    teacher = handoverCanon_(school, cls, teacher);
    var k = ckey_(school, cls), fk = foldName_(teacher), dup = null;
    handoverRows_().forEach(function (r) { if (!r.outT && ckey_(r.school, r.cls) === k && foldName_(r.teacher) === fk) dup = r; });
    if (dup) return { status: "error", message: "“" + teacher + "” đang nhận lớp này từ " + dup.inT + " và chưa trả — hãy bấm Trả lớp trước." };
    var id = Utilities.getUuid().replace(/-/g, "").slice(0, 10), at = t || now, row = sh.getLastRow() + 1;
    sh.getRange(row, 1, 1, HANDOVER_COLS).setNumberFormat("@");
    sh.getRange(row, 1, 1, HANDOVER_COLS).setValues([[id, school, cls, teacher, at, "", note, by]]);
    return { status: "ok", id: id, time: at };
  }

  if (op === "sync") {
    var evS = newLogEvents_(), sS = String(body.school || "").trim(), cS = normalizeText(body.cls || "");
    var addS = function (school, cls, cell) {
      if (sS && school !== sS) return;
      if (cS && normalizeText(cls) !== cS) return;
      rawTeachers_(cell).forEach(function (n) { logIn_(evS, school, cls, n); });
    };
    appRosterRows_().forEach(function (r) { if (r.school && r.cls) addS(r.school, r.cls, r.teacher); });
    appExtraAssign_().forEach(function (x) { addS(x.school, x.cls, x.teacher); });
    var resS = handoverApply_(evS, by, note || "Đồng bộ từ phân công", t || "");
    return { status: "ok", opened: resS.opened, time: t || now };
  }
  if (op === "deleteMany" || op === "clear") {
    var all = handoverRows_(), pick = [];
    if (op === "clear") {
      var sc = String(body.school || "").trim(), cc = normalizeText(body.cls || "");
      pick = all.filter(function (r) { return (!sc || r.school === sc) && (!cc || normalizeText(r.cls) === cc); });
    } else {
      var ids = {};
      try { (JSON.parse(String(body.ids || "[]")) || []).forEach(function (x) { ids[String(x).trim()] = true; }); }
      catch (e0) { return { status: "error", message: "Danh sách lượt cần xóa không hợp lệ." }; }
      pick = all.filter(function (r) { return ids[r.id]; });
    }
    pick.sort(function (a, b) { return b.row - a.row; }); // xóa từ dưới lên để số dòng không lệch
    pick.forEach(function (r) { sh.deleteRow(r.row); });
    return { status: "ok", deleted: pick.length };
  }

  var e = handoverRows_().filter(function (r) { return r.id === String(body.id || "").trim(); })[0];
  if (!e) return { status: "error", message: "Không tìm thấy dòng nhật ký (có thể đã bị xóa)." };
  if (op === "return") {
    if (e.outT) return { status: "error", message: "Lượt này đã trả lớp lúc " + e.outT + "." };
    var outAt = t || now;
    if (outAt < e.inT) return { status: "error", message: "Giờ trả lớp không được trước giờ nhận (" + e.inT + ")." };
    sh.getRange(e.row, 6).setValue(outAt);
    if (note) sh.getRange(e.row, 7).setValue(e.note ? e.note + " | " + note : note);
    return { status: "ok", time: outAt };
  }
  if (op === "delete") { sh.deleteRow(e.row); return { status: "ok" }; }
  if (op === "edit") {
    var a = handoverTime_(body.inTime), b = handoverTime_(body.outTime);
    if (a === null || b === null) return { status: "error", message: "Thời gian không đúng định dạng." };
    if (!a) return { status: "error", message: "Giờ nhận lớp không được để trống." };
    if (b && b < a) return { status: "error", message: "Giờ trả lớp không được trước giờ nhận." };
    if (a > lim || (b && b > lim)) return { status: "error", message: "Thời gian không được ở tương lai." };
    sh.getRange(e.row, 5, 1, 3).setValues([[a, b, String(body.note || "").trim().slice(0, 300)]]);
    return { status: "ok" };
  }
  return { status: "error", message: "Thao tác nhật ký không hợp lệ: " + op };
}
