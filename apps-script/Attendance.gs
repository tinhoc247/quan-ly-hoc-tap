// ---- ĐIỂM DANH ----
var ATT_SHEET = "_DIEM_DANH"; // A=Ngày (yyyy-mm-dd), B=Trường, C=Lớp, D=Mã số HS, E=Trạng thái, F=Ghi chú
var ATT_STATUSES = ["Có mặt", "Vắng có phép", "Vắng không phép", "Đi muộn"];

function getAttSheet_(createIfMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ATT_SHEET);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(ATT_SHEET);
    sh.getRange(1, 1, 1, 6).setValues([["Ngày", "Trường", "Lớp", "Mã số HS", "Trạng thái", "Ghi chú"]]).setFontWeight("bold");
    sh.getRange("A:A").setNumberFormat("@");
    sh.getRange("D:D").setNumberFormat("@");
    sh.setFrozenRows(1);
  }
  return sh;
}

// Điểm danh của 1 lớp trong 1 ngày + thống kê số buổi vắng của cả lớp.
function appAttendGet_(school, cls, date) {
  var out = { records: {}, stats: {}, sessions: 0 };
  var sh = getAttSheet_(false);
  if (!sh || sh.getLastRow() < 2) return out;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getDisplayValues();
  var dates = {};
  rows.forEach(function (r) {
    if (String(r[1]).trim() !== school || normalizeText(r[2]) !== normalizeText(cls)) return;
    var id = String(r[3]).trim(), d = String(r[0]).trim(), st = String(r[4]).trim();
    dates[d] = true;
    var s = out.stats[id] = out.stats[id] || { total: 0, absent: 0, late: 0 };
    s.total++;
    if (st.indexOf("Vắng") === 0) s.absent++;
    if (st === "Đi muộn") s.late++;
    if (d === date) out.records[id] = { status: st, note: String(r[5]).trim() };
  });
  out.sessions = Object.keys(dates).length;
  return out;
}

// Ghi đè điểm danh của lớp trong ngày (xóa dòng cũ cùng ngày/trường/lớp rồi ghi mới).
function appAttendSave_(body) {
  var school = String(body.school || "").trim(), cls = String(body.cls || "").trim(), date = String(body.date || "").trim();
  if (!school || !cls || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { status: "error", message: "Thiếu trường, lớp hoặc ngày không hợp lệ." };
  var list;
  try { list = JSON.parse(body.data || "[]"); } catch (e) { return { status: "error", message: "Dữ liệu điểm danh không hợp lệ." }; }
  var sh = getAttSheet_(true), last = sh.getLastRow();
  var keep = last < 2 ? [] : sh.getRange(2, 1, last - 1, 6).getDisplayValues().filter(function (r) {
    return !(String(r[0]).trim() === date && String(r[1]).trim() === school && normalizeText(r[2]) === normalizeText(cls));
  });
  var add = [];
  list.forEach(function (x) {
    var id = String(x.id || "").trim();
    if (!id) return;
    var st = ATT_STATUSES.indexOf(x.status) > -1 ? x.status : "Có mặt";
    add.push([date, school, cls, id, st, String(x.note || "").trim()]);
  });
  var all = keep.concat(add);
  if (last >= 2) sh.getRange(2, 1, last - 1, 6).clearContent();
  if (all.length) sh.getRange(2, 1, all.length, 6).setValues(all);
  return { status: "ok", saved: add.length };
}

