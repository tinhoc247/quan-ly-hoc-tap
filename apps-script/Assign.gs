// ---- PHÂN CÔNG GIÁO VIÊN (tích chọn trường / lớp) ----
// Nơi lưu: lớp có học sinh trong _HOC_SINH -> cột F "Giáo viên phụ trách".
//          lớp CHƯA có học sinh trong _HOC_SINH (chỉ có trong sheet kết quả) -> sheet _PHAN_CONG.
var ASSIGN_SHEET = "_PHAN_CONG"; // A=Trường, B=Lớp, C=Giáo viên (nhiều người cách nhau bằng dấu phẩy)
var ASSIGN_CACHE_ = null;

function getAssignSheet_(createIfMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ASSIGN_SHEET);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(ASSIGN_SHEET);
    sh.getRange(1, 1, 1, 3).setValues([["Trường", "Lớp", "Giáo viên"]]).setFontWeight("bold");
    sh.getRange("A:C").setNumberFormat("@");
    sh.setFrozenRows(1);
  }
  return sh;
}

// [{school, cls, teacher}] từ sheet _PHAN_CONG (đọc 1 lần mỗi lần chạy)
function appExtraAssign_() {
  if (ASSIGN_CACHE_) return ASSIGN_CACHE_;
  var sh = getAssignSheet_(false), out = [];
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 3).getDisplayValues().forEach(function (r) {
      var s = String(r[0]).trim(), c = String(r[1]).trim(), t = String(r[2]).trim();
      if (s && c && t) out.push({ school: s, cls: c, teacher: t });
    });
  }
  ASSIGN_CACHE_ = out;
  return out;
}

function writeExtraAssign_(list) {
  var sh = getAssignSheet_(true), last = sh.getLastRow();
  if (last >= 2) sh.getRange(2, 1, last - 1, 3).clearContent();
  if (list.length) {
    sh.getRange(2, 1, list.length, 3).setNumberFormat("@");
    sh.getRange(2, 1, list.length, 3).setValues(list.map(function (e) { return [e.school, e.cls, e.teacher]; }));
  }
  ASSIGN_CACHE_ = null;
}

// Tách ô "Giáo viên phụ trách" thành danh sách tên gốc (giữ nguyên chữ hoa/dấu để ghi lại)
function rawTeachers_(cell) {
  return String(cell || "").split(/[,;\/\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
}

// Gộp giáo viên của 1 lớp từ _HOC_SINH và _PHAN_CONG (không trùng)
function classTeacherText_(school, cls, rosterTeacher) {
  var seen = {}, out = [];
  function add(cell) {
    rawTeachers_(cell).forEach(function (n) { var k = foldName_(n); if (!seen[k]) { seen[k] = true; out.push(n); } });
  }
  add(rosterTeacher);
  var nc = normalizeText(cls);
  appExtraAssign_().forEach(function (e) { if (e.school === school && normalizeText(e.cls) === nc) add(e.teacher); });
  return out.join(", ");
}

// Trả về mọi trường > lớp (kèm giáo viên hiện tại của lớp) + danh sách giáo viên đã có.
function appAssignGet_() {
  var roster = appRosterRows_();
  var tree = {}, teacherLabel = {};
  function cell(school, cls) {
    var t = tree[school] || (tree[school] = {});
    return t[cls] || (t[cls] = { cls: cls, count: 0, teacher: "", canAssign: true });
  }
  roster.forEach(function (r) {
    if (!r.school || !r.cls) return;
    var c = cell(r.school, r.cls);
    c.count++;
    if (r.teacher && !c.teacher) c.teacher = r.teacher;
  });
  appResultSheetNames_().forEach(function (school) {
    appResultRows_(school).forEach(function (r) {
      var cl = String(r[3]).trim();
      if (cl) cell(school, cl);
    });
  });
  appExtraAssign_().forEach(function (e) { cell(e.school, e.cls); });
  var schools = Object.keys(tree).sort(function (a, b) { return a.localeCompare(b, "vi"); }).map(function (name) {
    var classes = Object.keys(tree[name]).sort(function (a, b) { return a.localeCompare(b, "vi", { numeric: true }); })
      .map(function (k) {
        var c = tree[name][k];
        c.teacher = classTeacherText_(name, c.cls, c.teacher);
        rawTeachers_(c.teacher).forEach(function (n) { var key = foldName_(n); if (!teacherLabel[key]) teacherLabel[key] = n; });
        return c;
      });
    return { name: name, classes: classes };
  });
  var list = Object.keys(teacherLabel).map(function (k) { return teacherLabel[k]; })
    .sort(function (a, b) { return a.localeCompare(b, "vi"); });
  return { status: "ok", schools: schools, teachers: list };
}

// Khóa lớp thống nhất (trường + lớp không phân biệt hoa/thường, dấu cách)
function ckey_(school, cls) { return String(school || "").trim() + "|" + normalizeText(cls); }
function hasTeacher_(parts, key) { return parts.some(function (n) { return foldName_(n) === key; }); }
function withoutTeacher_(parts, key) { return parts.filter(function (n) { return foldName_(n) !== key; }); }
// Bỏ tên trùng (so không phân biệt hoa/thường/dấu), giữ tên xuất hiện trước
function dedupeTeachers_(parts) {
  var seen = {}, out = [];
  parts.forEach(function (n) { var k = foldName_(n); if (k && !seen[k]) { seen[k] = true; out.push(String(n).trim()); } });
  return out;
}
function sameTeachers_(a, b) {
  if (a.length !== b.length) return false;
  for (var i = 0; i < a.length; i++) if (String(a[i]).trim() !== String(b[i]).trim()) return false;
  return true;
}
function badTeacherName_(name) { return /[,;\/\n]/.test(name); }

// Duyệt cột F "Giáo viên phụ trách" của _HOC_SINH. fn(parts, school, cls) trả về danh sách giáo viên MỚI của dòng đó
// (match(school, cls) = false thì bỏ qua; match = null thì xét mọi dòng). Chỉ ghi lại khi có thay đổi.
// Trả về { keys: {lớp có trong _HOC_SINH}, changed: {lớp có thay đổi} } (khóa theo ckey_).
function mapRosterTeachers_(match, fn) {
  var sh = getRosterSheet_(true), last = sh.getLastRow(), keys = {}, changed = {};
  if (last < 2) return { keys: keys, changed: changed };
  var rng = sh.getRange(2, 6, last - 1, 1);
  var kc = sh.getRange(2, 4, last - 1, 2).getDisplayValues(), cur = rng.getDisplayValues(), col = [], dirty = false;
  for (var i = 0; i < cur.length; i++) {
    var school = String(kc[i][0]).trim(), cls = String(kc[i][1]).trim(), txt = String(cur[i][0]), out = txt;
    if (school && cls) {
      var k = ckey_(school, cls);
      keys[k] = true;
      if (!match || match(school, cls)) {
        var parts = rawTeachers_(txt), np = dedupeTeachers_(fn(parts, school, cls));
        if (!sameTeachers_(parts, np)) { out = np.join(", "); changed[k] = true; dirty = true; }
      }
    }
    col.push([out]);
  }
  if (dirty) { rng.setValues(col); rosterInvalidate_(); }
  return { keys: keys, changed: changed };
}

// Giống trên nhưng cho sheet _PHAN_CONG (lớp chưa có học sinh). additions = các dòng mới cần thêm. Trả về { lớp có thay đổi }.
function mapExtraTeachers_(match, fn, additions) {
  var extra = appExtraAssign_().map(function (e) { return { school: e.school, cls: e.cls, teacher: e.teacher }; });
  var changed = {}, any = false;
  extra.forEach(function (e) {
    if (match && !match(e.school, e.cls)) return;
    var parts = rawTeachers_(e.teacher), np = dedupeTeachers_(fn(parts, e));
    if (!sameTeachers_(parts, np)) { e.teacher = np.join(", "); changed[ckey_(e.school, e.cls)] = true; any = true; }
  });
  (additions || []).forEach(function (a) { extra.push(a); changed[ckey_(a.school, a.cls)] = true; any = true; });
  if (any) writeExtraAssign_(extra.filter(function (e) { return String(e.teacher).trim(); }));
  return changed;
}

// body.teacher = tên giáo viên; body.sel = JSON mảng [{school, cls}, ...] các lớp được tích;
// body.mode = "add" (mặc định: thêm vào, lớp có thể có nhiều giáo viên) | "replace" (thay hết giáo viên cũ của các lớp được tích).
// Lớp được tích -> có giáo viên này (không bao giờ ghi trùng 1 người 2 lần). Lớp bỏ tích -> gỡ giáo viên này (giữ người khác).
function appAssignSave_(body) {
  var teacher = String(body.teacher || "").trim();
  if (!teacher) return { status: "error", message: "Chưa nhập tên giáo viên." };
  if (badTeacherName_(teacher)) return { status: "error", message: "Tên giáo viên không được chứa dấu , ; / — mỗi lần chỉ nhập 1 người." };
  var key = foldName_(teacher), mode = body.mode === "replace" ? "replace" : "add";
  var sel;
  try { sel = JSON.parse(String(body.sel || "[]")); } catch (e) { return { status: "error", message: "Dữ liệu phân công không hợp lệ." }; }
  var want = {};
  (sel || []).forEach(function (x) {
    var s = String(x.school || "").trim(), c = String(x.cls || "").trim();
    if (s && c) want[ckey_(s, c)] = { school: s, cls: c };
  });

  var addedK = {}, removedK = {}, ev = newLogEvents_(), by = String(body.ten || "").trim();
  // Mọi lớp được tích đều phải có lượt "đang nhận lớp" của giáo viên này (kể cả lớp đã phân công từ trước mà nhật ký chưa có)
  Object.keys(want).forEach(function (k) { logIn_(ev, want[k].school, want[k].cls, teacher); });
  // 1) Lớp có học sinh trong _HOC_SINH -> cột F
  var r = mapRosterTeachers_(null, function (parts, school, cls) {
    var k = ckey_(school, cls), has = hasTeacher_(parts, key);
    if (want[k]) {
      if (mode === "replace") {
        parts.forEach(function (n) { if (foldName_(n) !== key) logOut_(ev, school, cls, n); });
        if (has && parts.length === 1) return parts; addedK[k] = true; return [teacher];
      }
      if (has) return parts;
      addedK[k] = true; return parts.concat([teacher]);
    }
    if (has) { removedK[k] = true; logOut_(ev, school, cls, teacher); }
    return has ? withoutTeacher_(parts, key) : parts;
  });

  // 2) Lớp chưa có học sinh trong _HOC_SINH -> sheet _PHAN_CONG
  var existing = {};
  appExtraAssign_().forEach(function (e) { existing[ckey_(e.school, e.cls)] = true; });
  var adds = [];
  Object.keys(want).forEach(function (k) {
    if (!r.keys[k] && !existing[k]) adds.push({ school: want[k].school, cls: want[k].cls, teacher: teacher });
  });
  var ex = mapExtraTeachers_(null, function (parts, e) {
    var k = ckey_(e.school, e.cls), has = hasTeacher_(parts, key);
    if (want[k]) {
      if (r.keys[k]) return mode === "replace" ? [] : (has ? withoutTeacher_(parts, key) : parts); // giáo viên đã nằm ở _HOC_SINH
      if (mode === "replace") {
        parts.forEach(function (n) { if (foldName_(n) !== key) logOut_(ev, e.school, e.cls, n); });
        if (has && parts.length === 1) return parts; addedK[k] = true; return [teacher];
      }
      if (has) return parts;
      addedK[k] = true; return parts.concat([teacher]);
    }
    if (has) { removedK[k] = true; logOut_(ev, e.school, e.cls, teacher); }
    return has ? withoutTeacher_(parts, key) : parts;
  }, adds);
  adds.forEach(function (a) { addedK[ckey_(a.school, a.cls)] = true; });

  var lg = handoverApplySafe_(ev, by, "Tự ghi từ phân công");
  return { status: "ok", added: Object.keys(addedK).length, removed: Object.keys(removedK).length, logOpened: lg.opened, logClosed: lg.closed, logError: lg.error || "" };
}

// SỬA / XÓA phân công có sẵn.
//  body.teacher = tên giáo viên hiện tại (bắt buộc)
//  body.newTeacher = tên mới (đổi người / sửa tên); để trống = GỠ giáo viên này
//  body.school + body.cls = chỉ áp dụng cho 1 lớp; bỏ trống = áp dụng cho MỌI lớp của giáo viên đó
function appAssignChange_(body) {
  var oldT = String(body.teacher || "").trim(), newT = String(body.newTeacher || "").trim();
  var school = String(body.school || "").trim(), cls = String(body.cls || "").trim();
  if (!oldT) return { status: "error", message: "Thiếu tên giáo viên." };
  if (badTeacherName_(newT)) return { status: "error", message: "Tên giáo viên không được chứa dấu , ; / — mỗi lần chỉ nhập 1 người." };
  var ko = foldName_(oldT), scoped = !!(school && cls), nc = normalizeText(cls);
  function match(s, c) { return !scoped || (s === school && normalizeText(c) === nc); }
  var ev = newLogEvents_(), by = String(body.ten || "").trim(), rename = !!newT && !scoped;
  function fn(parts, a, b) {
    if (!hasTeacher_(parts, ko)) return parts;
    var sc = b !== undefined ? a : a.school, cl = b !== undefined ? b : a.cls;
    if (!rename) logOut_(ev, sc, cl, oldT);          // gỡ, hoặc đổi sang giáo viên khác ở 1 lớp -> trả lớp cho người cũ
    if (newT && !rename) logIn_(ev, sc, cl, newT);   // ... và người mới nhận lớp
    return newT ? parts.map(function (n) { return foldName_(n) === ko ? newT : n; }) : withoutTeacher_(parts, ko);
  }
  var r = mapRosterTeachers_(match, fn), ex = mapExtraTeachers_(match, fn, []);
  var all = {};
  [r.changed, ex].forEach(function (m) { Object.keys(m).forEach(function (k) { all[k] = true; }); });
  var lg = { opened: 0, closed: 0 };
  try {
    if (rename && Object.keys(all).length) handoverRename_(oldT, newT); // sửa tên = cùng 1 người, đổi tên trong nhật ký
  } catch (err) { lg.error = String(err && err.message || err); }
  var lg2 = handoverApplySafe_(ev, by, "Tự ghi từ phân công");
  return { status: "ok", changed: Object.keys(all).length, logOpened: lg2.opened, logClosed: lg2.closed, logError: lg.error || lg2.error || "" };
}
