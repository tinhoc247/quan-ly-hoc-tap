// ---- ĐIỂM DANH DẠNG BẢNG (mỗi cột là 1 tiết; ô ghi x / V / NL / Mới) ----
// _DD_BUOI : A=Trường, B=Lớp, C=Tiết, D=Ngày (yyyy-mm-dd), E=Giáo viên, F=Bài dạy, G=Hoàn thành ("1" hoặc rỗng)
// _DD_O    : A=Trường, B=Lớp, C=Mã số HS, D=Tiết, E=Giá trị (x | V | NL | Mới)
//            dòng có Tiết = "ghichu" thì E là ghi chú của học sinh đó.
var GRID_SESSION_SHEET = "_DD_BUOI";
var GRID_CELL_SHEET = "_DD_O";
var GRID_SESSION_HEAD = ["Trường", "Lớp", "Tiết", "Ngày", "Giáo viên", "Bài dạy", "Hoàn thành"];
var GRID_CELL_HEAD = ["Trường", "Lớp", "Mã số HS", "Tiết", "Giá trị"];
var GRID_VALUES = ["x", "V", "NL", "Mới"];

function getGridSheet_(name, headers, createIfMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
    sh.getRange("A:G").setNumberFormat("@");
    sh.setFrozenRows(1);
  }
  return sh;
}
function gridRows_(sh, ncol) {
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, ncol).getDisplayValues();
}
function gridWrite_(sh, ncol, rows) {
  var last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, ncol).clearContent();
  if (rows.length) {
    // chỉ định dạng văn bản cho phần dòng MỚI thêm (các dòng cũ đã là văn bản) -> bớt 1 lần gọi nặng mỗi lần lưu
    if (rows.length + 1 > last) sh.getRange(Math.max(2, last + 1), 1, rows.length + 1 - Math.max(1, last), ncol).setNumberFormat("@");
    sh.getRange(2, 1, rows.length, ncol).setValues(rows);
  }
}

// Toàn bộ bảng điểm danh của 1 lớp.
function appGridGet_(school, cls) {
  var nc = normalizeText(cls), out = { sessions: [], cells: {}, notes: {}, columns: [], extra: {} };
  gridRows_(getGridSheet_(GRID_SESSION_SHEET, GRID_SESSION_HEAD, false), 7).forEach(function (r) {
    if (String(r[0]).trim() !== school || normalizeText(r[1]) !== nc) return;
    var t = parseInt(r[2], 10);
    if (!t) return;
    out.sessions.push({ tiet: t, ngay: String(r[3]).trim(), gv: String(r[4]).trim(), bai: String(r[5]).trim(), done: String(r[6]).trim() === "1" });
  });
  gridRows_(getGridSheet_(GRID_CELL_SHEET, GRID_CELL_HEAD, false), 5).forEach(function (r) {
    if (String(r[0]).trim() !== school || normalizeText(r[1]) !== nc) return;
    var id = String(r[2]).trim(), t = String(r[3]).trim(), v = String(r[4]).trim();
    if (!id) return;
    if (t.indexOf("c:") === 0) {
      if (!v) return;
      if (id === "_cot") out.columns.push({ id: t.slice(2), name: v });
      else (out.extra[id] = out.extra[id] || {})[t.slice(2)] = v;
    }
    else if (t === "ghichu") { if (v) out.notes[id] = v; }
    else if (GRID_VALUES.indexOf(v) > -1) { (out.cells[id] = out.cells[id] || {})[t] = v; }
  });
  return out;
}

// body.data = JSON { sessions:[{tiet,ngay,gv,bai,done}], cells:[{id,tiet,val}], notes:[{id,note}] } — chỉ các thay đổi.
// Chỉ quản lý được sửa "Bài dạy"; giáo viên sửa ngày, hoàn thành, ô điểm danh, ghi chú.
function appGridSave_(body, role) {
  var school = String(body.school || "").trim(), cls = String(body.cls || "").trim();
  if (!school || !cls) return { status: "error", message: "Thiếu trường hoặc lớp." };
  var d;
  try { d = JSON.parse(body.data || "{}"); } catch (e) { return { status: "error", message: "Dữ liệu điểm danh không hợp lệ." }; }
  var nc = normalizeText(cls);

  if (role !== "manager") {
    var deny = gridTeacherCheck_(school, cls, String(body.ten || ""), d);
    if (deny) return { status: "error", message: deny };
  }

  // 1) Thông tin từng tiết
  if (d.sessions && d.sessions.length) {
    var shS = getGridSheet_(GRID_SESSION_SHEET, GRID_SESSION_HEAD, true);
    var rowsS = gridRows_(shS, 7), idx = {}, del = {};
    rowsS.forEach(function (r, i) {
      if (String(r[0]).trim() === school && normalizeText(r[1]) === nc) idx[parseInt(r[2], 10)] = i;
    });
    d.sessions.forEach(function (x) {
      var t = parseInt(x.tiet, 10);
      if (!(t >= 1 && t <= 300)) return;
      var ngay = /^\d{4}-\d{2}-\d{2}$/.test(String(x.ngay || "")) ? String(x.ngay) : "";
      var gv = String(x.gv || "").trim(), bai = String(x.bai || "").trim(), done = x.done ? "1" : "";
      var i = idx[t];
      if (role !== "manager") bai = (i !== undefined) ? String(rowsS[i][5]).trim() : "";
      var empty = !ngay && !gv && !bai && !done;
      if (i !== undefined) {
        if (empty) del[i] = true; else rowsS[i] = [school, cls, String(t), ngay, gv, bai, done];
      } else if (!empty) {
        idx[t] = rowsS.length;
        rowsS.push([school, cls, String(t), ngay, gv, bai, done]);
      }
    });
    gridWrite_(shS, 7, rowsS.filter(function (r, i) { return !del[i]; }));
  }

  // 2) Ô điểm danh + ghi chú
  var cells = d.cells || [], notes = d.notes || [], cols = d.cols || [], extra = d.extra || [];
  if (cells.length || notes.length || cols.length || extra.length) {
    var shC = getGridSheet_(GRID_CELL_SHEET, GRID_CELL_HEAD, true);
    var rowsC = gridRows_(shC, 5), ix = {}, delC = {};
    rowsC.forEach(function (r, i) {
      if (String(r[0]).trim() === school && normalizeText(r[1]) === nc) ix[String(r[2]).trim() + "|" + String(r[3]).trim()] = i;
    });
    function put(id, t, val) {
      var k = id + "|" + t, i = ix[k];
      if (i !== undefined) {
        if (!val) delC[i] = true; else { rowsC[i][4] = val; delete delC[i]; }
      } else if (val) {
        ix[k] = rowsC.length;
        rowsC.push([school, cls, id, t, val]);
      }
    }
    cells.forEach(function (x) {
      var id = String(x.id || "").trim(), t = parseInt(x.tiet, 10), v = String(x.val || "").trim();
      if (!id || !(t >= 1 && t <= 300)) return;
      if (v && GRID_VALUES.indexOf(v) < 0) return;
      put(id, String(t), v);
    });
    notes.forEach(function (x) {
      var id = String(x.id || "").trim();
      if (id) put(id, "ghichu", String(x.note || "").trim().slice(0, 500));
    });
    function putCol(id, col, val) {
      if (id && /^k[0-9a-z]+$/.test(String(col))) put(id, "c:" + col, String(val || "").trim().slice(0, 500));
    }
    cols.forEach(function (x) { putCol("_cot", x.col, x.name); });
    extra.forEach(function (x) { putCol(String(x.id || "").trim(), x.col, x.val); });
    gridWrite_(shC, 5, rowsC.filter(function (r, i) { return !delC[i]; }));
  }
  return { status: "ok" };
}


// Giáo viên chỉ được ghi vào tiết của ngày mình dạy (cùng quy tắc với giao diện)
function gridTeacherCheck_(school, cls, ten, d) {
  var me = foldName_(ten), nc = normalizeText(cls);
  var today = Utilities.formatDate(new Date(), "Asia/Ho_Chi_Minh", "yyyy-MM-dd");
  var main = appRosterRows_().some(function (r) { return r.school === school && normalizeText(r.cls) === nc && splitTeachers_(r.teacher).indexOf(me) > -1; }) ||
    splitTeachers_(classTeacherText_(school, cls, "")).indexOf(me) > -1;
  var subs = appSubGet_(school, cls).entries;
  function mine(date) {
    if (!date) return true;
    if (date > today) return false;
    var on = subs.filter(function (s) { return s.from <= date && date <= s.to; });
    var own = on.some(function (s) { return foldName_(s.teacher) === me; });
    return main ? (own || !on.length) : own;
  }
  var dates = {};
  appGridGet_(school, cls).sessions.forEach(function (s) { dates[s.tiet] = s.ngay; });
  var ok = true;
  (d.sessions || []).forEach(function (x) {
    var t = parseInt(x.tiet, 10), ngay = String(x.ngay || "");
    if (!mine(dates[t]) || !mine(ngay)) ok = false;
    dates[t] = ngay;
  });
  (d.cells || []).forEach(function (x) { if (!mine(dates[parseInt(x.tiet, 10)])) ok = false; });
  return ok ? "" : "Bạn chưa được cấp quyền.";
}
