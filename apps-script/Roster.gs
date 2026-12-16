// ########################################################################
// ##  APP "KẾT QUẢ HỌC SINH" (mới) — xem theo trường/lớp/học sinh,       ##
// ##  quản lý danh sách học sinh + giáo viên phụ trách.                 ##
// ##  Không đụng tới logic nhận bài / xử lý hàng đợi phía trên.         ##
// ########################################################################

// Quyền truy cập: xem phần ĐĂNG NHẬP & PHÂN QUYỀN ở cuối file (xác thực bằng tên, đối chiếu sheet Danh sách user).

var ROSTER_SHEET = "_HOC_SINH"; // A=ID, B=Họ tên, C=Ngày sinh, D=Trường, E=Lớp, F=Giáo viên phụ trách

function getRosterSheet_(createIfMissing) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ROSTER_SHEET);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(ROSTER_SHEET);
    sh.getRange(1, 1, 1, 6).setValues([[
      "Mã số HS", "Họ tên", "Ngày sinh", "Trường", "Lớp", "Giáo viên phụ trách"
    ]]);
    sh.getRange(1, 1, 1, 6).setFontWeight("bold");
    sh.getRange("A:A").setNumberFormat("@");
    sh.setFrozenRows(1);
  }
  return sh;
}

// v1.0.10: đọc sheet 1 lần cho mỗi request (trước đây phân quyền + xử lý đọc 2-3 lần). Mọi hàm GHI vào _HOC_SINH
// phải gọi rosterInvalidate_() để lần đọc kế tiếp lấy dữ liệu mới.
var ROSTER_CACHE_ = null;
function rosterInvalidate_() { ROSTER_CACHE_ = null; }
// v1.0.34: so khớp "mềm" — trường / lớp / mã số khác nhau chút ít về hoa-thường, khoảng trắng, dấu gạch, dạng Unicode vẫn là CÙNG một thứ
function nkey_(x) { var t = normalizeText(x); try { t = t.normalize("NFC"); } catch (e) {} return t; }
function idKey_(x) { return nkey_(x).replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, ""); } // "IC3 - 41" = "ic3-41" = "IC3 – 41"
function appRosterRows_() {
  if (ROSTER_CACHE_) return ROSTER_CACHE_.slice();
  var sh = getRosterSheet_(true);
  var last = sh.getLastRow(), out = [];
  if (last >= 2) {
    out = sh.getRange(2, 1, last - 1, 6).getDisplayValues()
      .filter(function (r) { return String(r[0]).trim() || String(r[1]).trim(); })
      .map(function (r) {
        return {
          id: String(r[0]).trim(), name: String(r[1]).trim(), dob: String(r[2]).trim(),
          school: String(r[3]).trim(), cls: String(r[4]).trim(), teacher: String(r[5]).trim()
        };
      });
  }
  ROSTER_CACHE_ = out;
  return out.slice();
}

// Các sheet kết quả của trường (sheet có tiêu đề "Loại bài" ở cột E và "Chủ đề" ở cột F)
function appResultSheetNames_() {
  var names = [];
  SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function (sh) {
    if (sh.getLastColumn() < 11 || sh.getLastRow() < 1) return;
    var h = sh.getRange(1, 1, 1, 11).getValues()[0];
    if (String(h[4]).trim() === "Loại bài" && String(h[5]).trim() === "Chủ đề") names.push(sh.getName());
  });
  return names;
}

// Các dòng kết quả (11 cột) của 1 trường; [] nếu chưa có sheet
function appResultRows_(school) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sanitizeSheetName(school));
  if (!sh || sh.getLastRow() < 2 || sh.getLastColumn() < 11) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 11).getDisplayValues();
}

function appSchools_() {
  var seen = {}, out = [];
  function add(n) { var k = nkey_(n); if (!k || seen[k]) return; seen[k] = true; out.push(n); }
  // Tên sheet kết quả đi trước: đó là tên dùng để tìm sheet điểm (phân biệt hoa/thường); tên trường trong _HOC_SINH chỉ thêm khi chưa trùng
  appResultSheetNames_().forEach(add);
  appRosterRows_().forEach(function (r) { if (r.school) add(r.school); });
  return out.sort(function (a, b) { return a.localeCompare(b, "vi"); });
}

function appClasses_(school) {
  var seen = {}, out = [], ks = nkey_(school);
  function add(c) { var k = nkey_(c); if (!k || seen[k]) return; seen[k] = true; out.push(c); }
  appRosterRows_().forEach(function (r) { if (nkey_(r.school) === ks) add(r.cls); });
  appResultRows_(school).forEach(function (r) { add(String(r[3]).trim()); });
  return out.sort(function (a, b) { return a.localeCompare(b, "vi", { numeric: true }); });
}

function scoreNum_(s) {
  var m = String(s || "").match(/-?\d+(\.\d+)?/);
  return m ? parseFloat(m[0]) : -Infinity;
}

// Đọc sheet kết quả của 1 trường (do luồng nhận bài ghi vào), gộp theo
// học sinh -> chủ đề: điểm cao nhất, điểm mới nhất, lần làm cuối, số lần,
// xếp loại (của điểm cao nhất), kết quả (của lần làm mới nhất).
function appResultsForSchool_(school, rowsIn) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(sanitizeSheetName(school));
  var byStudent = {};
  if (!sh) return byStudent;
  var last = sh.getLastRow();
  if (last < 2) return byStudent;
  var rows = rowsIn || sh.getRange(2, 1, last - 1, 11).getDisplayValues();
  // v1.0.29: gộp theo LỚP của từng dòng rồi mới theo mã số: cùng mã số nhưng khác lớp (vd "IC3 - 1" ở 2 lớp) là 2 học sinh khác nhau,
  // trước đây điểm của lớp này bị hiện sang lớp kia. Dạng trả về: agg[lớp chuẩn hóa][mã số][chủ đề].
  rows.forEach(function (r) {
    var id = String(r[0]).trim();
    var loai = String(r[4]).trim();
    var chuDe = String(r[5]).trim();
    if (!id || !chuDe) return;
    var ck = normalizeText(r[3]);
    var topic = loai ? (loai + " - " + chuDe) : chuDe; // gộp theo cả Loại bài + Chủ đề
    var bs = byStudent[ck] = byStudent[ck] || {};
    var ik = idKey_(id);
    bs[ik] = bs[ik] || {};
    (bs[ik][topic] = bs[ik][topic] || []).push({
      score: String(r[6]).trim(),
      classification: String(r[7]).trim(),
      ketqua: String(r[8]).trim(),
      attempt: Number(r[9]) || 0,
      time: String(r[10]).trim()
    });
  });
  var agg = {};
  Object.keys(byStudent).forEach(function (ck) {
    agg[ck] = {};
    Object.keys(byStudent[ck]).forEach(function (id) {
      agg[ck][id] = {};
      Object.keys(byStudent[ck][id]).forEach(function (topic) {
        var arr = byStudent[ck][id][topic];
        var best = arr[0], latest = arr[0];
        arr.forEach(function (a) {
          if (scoreNum_(a.score) > scoreNum_(best.score)) best = a;
          if ((a.attempt || 0) >= (latest.attempt || 0)) latest = a;
        });
        agg[ck][id][topic] = {
          diemCaoNhat: best.score,
          diemMoiNhat: latest.score,
          thoiGianCuoi: latest.time,
          soLanLam: latest.attempt || arr.length,
          xepLoai: best.classification,
          ketQua: latest.ketqua
        };
      });
    });
  });
  return agg;
}

// Kết quả của 1 học sinh trong ĐÚNG lớp của em. Dòng điểm cũ để trống cột Lớp thì dùng làm dự phòng.
function resultsOf_(results, cls, id) {
  var ik = idKey_(id);
  return ((results || {})[normalizeText(cls)] || {})[ik] || ((results || {})[""] || {})[ik] || {};
}

// Dữ liệu cho 1 lớp: danh sách học sinh (có sẵn, kể cả chưa làm bài nào)
// + bảng kết quả theo từng chủ đề đã gặp trong lớp đó (đúng bố cục Template.xlsx).
// v1.0.17: bài đã nhận nhưng chưa ghi vào sheet trường (còn nằm trong _INBOX). Chỉ ĐỌC, không đụng luồng nhận bài.
function appPendingRows_(school) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(INBOX_SHEET);
  if (!sh || sh.getLastRow() < 1) return [];
  var last = sh.getLastRow(), n = Math.min(last, 300);
  var sheetName = sanitizeSheetName(school), out = [];
  sh.getRange(last - n + 1, 1, n, 4).getValues().forEach(function (r) {
    var st = String(r[3] || "");
    if (st === "done" || st === "error") return;
    try {
      var p = parseIncoming_(JSON.parse(String(r[2])));
      if (!p.error && sanitizeSheetName(p.schoolName) === sheetName) out.push(p);
    } catch (e) {} // dòng hỏng: bỏ qua, processInbox sẽ ghi nhận lỗi
  });
  return out;
}

// Chồng các bài đang chờ lên dữ liệu 1 lớp. Bài đã kịp có trong sheet (rows) thì bỏ qua để không hiện 2 lần.
function appOverlayPending_(cls, data, rows, pending) {
  var nCls = normalizeText(cls);
  function sameRow(r, p) {
    return normalizeText(r[1]) === normalizeText(p.studentName) && normalizeText(r[3]) === nCls &&
      normalizeText(r[4]) === normalizeText(p.quizLoai) && normalizeText(r[5]) === normalizeText(p.quizChuDe) &&
      String(r[6]).trim() === p.score && String(r[10]).trim() === p.startTime;
  }
  pending.forEach(function (p) {
    if (normalizeText(p.className) !== nCls || !p.quizChuDe) return;
    if (rows.some(function (r) { return sameRow(r, p); })) return;
    var st = data.students.filter(function (s) {
      return p.studentId ? idKey_(s.id) === idKey_(p.studentId) : normalizeText(s.name) === normalizeText(p.studentName);
    })[0];
    if (!st) {
      st = { id: p.studentId || ("tam-" + normalizeText(p.studentName)), name: p.studentName, dob: "", extra: 1 };
      data.students.push(st);
    }
    var topic = p.quizLoai ? (p.quizLoai + " - " + p.quizChuDe) : p.quizChuDe;
    if (data.topics.indexOf(topic) === -1) data.topics.push(topic);
    var res = {}, old = data.results[st.id] || {};
    Object.keys(old).forEach(function (k) { res[k] = old[k]; }); // sao chép, không sửa bảng dùng chung
    var cur = res[topic];
    var better = !cur || scoreNum_(p.score) > scoreNum_(cur.diemCaoNhat);
    res[topic] = {
      diemCaoNhat: better ? p.score : cur.diemCaoNhat,
      diemMoiNhat: p.score,
      thoiGianCuoi: p.startTime,
      soLanLam: "", // chưa tính, có sau khi ghi vào sheet
      xepLoai: better ? p.classification : cur.xepLoai,
      ketQua: p.resultText,
      dangGhi: true
    };
    data.results[st.id] = res;
  });
  data.topics.sort(function (a, b) { return a.localeCompare(b, "vi"); });
  return data;
}

function appClassData_(school, cls, roster0, rows0, results0, pending0) {
  var pending = pending0 || appPendingRows_(school); // đọc hàng đợi TRƯỚC sheet điểm để không sót bài
  var rows = rows0 || appResultRows_(school);
  var students = (roster0 || appRosterRows_()).filter(function (r) { return nkey_(r.school) === nkey_(school) && nkey_(r.cls) === nkey_(cls); });
  // Học sinh đã nộp bài nhưng chưa có trong _HOC_SINH -> vẫn hiện (lấy từ sheet kết quả)
  var have = {};
  students.forEach(function (s) { have[idKey_(s.id)] = true; });
  var extra = [];
  rows.forEach(function (r) {
    var id = String(r[0]).trim();
    if (!id || have[idKey_(id)] || normalizeText(r[3]) !== normalizeText(cls)) return;
    have[idKey_(id)] = true;
    extra.push({ id: id, name: String(r[1]).trim(), dob: "", school: school, cls: cls, teacher: "", extra: true });
  });
  extra.sort(function (a, b) { return sortCompare_(sortKey_(a.id, cls), sortKey_(b.id, cls)); });
  var rosterTeacher = students.length ? students[0].teacher : "";
  students = students.concat(extra);
  var results = results0 || appResultsForSchool_(school, rows);
  var topicSet = {};
  students.forEach(function (s) {
    var r = resultsOf_(results, cls, s.id);
    if (r) Object.keys(r).forEach(function (t) { topicSet[t] = true; });
  });
  var byId = {};
  students.forEach(function (s) { byId[s.id] = resultsOf_(results, cls, s.id); });
  var data = {
    teacher: classTeacherText_(school, cls, rosterTeacher),
    students: students.map(function (s) { var o = { id: s.id, name: s.name, dob: s.dob }; if (s.extra) o.extra = 1; return o; }), // extra = 1: chỉ có trong dữ liệu bài đã nộp, chưa có dòng nào trong _HOC_SINH
    topics: Object.keys(topicSet).sort(function (a, b) { return a.localeCompare(b, "vi"); }),
    results: byId
  };
  return appOverlayPending_(cls, data, rows, pending);
}

// Một lần gọi trả về cả trường: danh sách lớp + dữ liệu từng lớp (chỉ đọc mỗi sheet 1 lần).
function appSchoolData_(school) {
  var pending = appPendingRows_(school);
  var roster = appRosterRows_(), rows = appResultRows_(school), results = appResultsForSchool_(school, rows);
  var set = {}, seenC = {}, ks = nkey_(school);
  function addC(c) { var k = nkey_(c); if (!k || seenC[k]) return; seenC[k] = true; set[c] = true; }
  roster.forEach(function (r) { if (nkey_(r.school) === ks) addC(r.cls); });
  rows.forEach(function (r) { addC(String(r[3]).trim()); });
  pending.forEach(function (p) { addC(p.className); });
  var classes = Object.keys(set).sort(function (a, b) { return a.localeCompare(b, "vi", { numeric: true }); });
  var byClass = {};
  classes.forEach(function (c) { byClass[c] = appClassData_(school, c, roster, rows, results, pending); });
  return { classes: classes, byClass: byClass };
}

function appStudentData_(school, id, cls) {
  var nc = normalizeText(cls); // v1.0.30: cùng mã số có ở nhiều lớp -> tìm theo cả lớp (không có lớp thì lấy dòng đầu như trước)
  var row = appRosterRows_().filter(function (r) { return nkey_(r.school) === nkey_(school) && idKey_(r.id) === idKey_(id) && (!nc || normalizeText(r.cls) === nc); })[0];
  if (!row) {
    var found = appResultRows_(school).filter(function (r) { return idKey_(r[0]) === idKey_(id) && (!nc || normalizeText(r[3]) === nc); })[0];
    if (found) row = { id: id, name: String(found[1]).trim(), dob: "", school: school, cls: String(found[3]).trim(), teacher: "" };
  }
  if (!row) return null;
  var results = appResultsForSchool_(school);
  return { student: row, results: resultsOf_(results, row.cls, id) };
}

// Gộp tên để so sánh: bỏ dấu, bỏ hoa/thường, bỏ khoảng trắng thừa ("Nguyễn  Văn A" = "nguyen van a")
// So tên trường: bỏ khoảng trắng thừa, không phân biệt hoa/thường, gộp dạng Unicode (có dấu dựng sẵn / tổ hợp)
function schoolEq_(a, b) {
  function n(x) { var t = normalizeText(x); try { t = t.normalize("NFC"); } catch (e) {} return t; }
  return n(a) === n(b);
}
function foldVi_(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
}
// Hai dòng có thể là CÙNG một học sinh nhập 2 lần với mã khác nhau? (cùng trường + lớp + họ tên; ngày sinh khác nhau rõ ràng thì coi là 2 bạn khác)
function dobConflict_(a, b) { a = String(a || "").trim(); b = String(b || "").trim(); return !!a && !!b && a !== b; }

function appSaveStudent_(body) {
  var id = String(body.id || "").trim();
  var school = String(body.school || "").trim();
  var oldId = String(body.oldId || "").trim() || id;
  var oldSchool = String(body.oldSchool || "").trim() || school;
  var oldCls = String(body.oldCls || "").trim() || String(body.cls || "").trim(); // v1.0.30: khóa gồm cả lớp
  var isNew = String(body.isNew || "") === "1", force = String(body.force || "") === "1";
  var name = String(body.name || "").trim(), dob = String(body.dob || "").trim(), cls = String(body.cls || "").trim();
  if (!id || !school) return { status: "error", message: "Thiếu mã số HS hoặc trường." };

  var sh = getRosterSheet_(true);
  var last = sh.getLastRow();
  var rowIdx = -1, vals = [];
  if (last >= 2) {
    vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues(); // A id, B tên, C ngày sinh, D trường, E lớp
    if (!isNew) {
      for (var i = 0; i < vals.length; i++) {
        if (String(vals[i][0]).trim() === oldId && String(vals[i][3]).trim() === oldSchool && normalizeText(vals[i][4]) === normalizeText(oldCls)) { rowIdx = i + 2; break; }
      }
    }
  }
  // 1) Chặn trùng MÃ SỐ: thêm mới mà mã đã có, hoặc sửa sang mã của người khác -> trước đây sẽ ghi đè / sinh 2 dòng cùng mã
  var fn = foldVi_(name), nc = normalizeText(cls), suspects = [];
  for (var j = 0; j < vals.length; j++) {
    if (String(vals[j][3]).trim() !== school || (j + 2) === rowIdx) continue;
    if (normalizeText(vals[j][4]) !== nc) continue; // mã số chỉ cần khác nhau TRONG CÙNG LỚP (mỗi lớp được đánh số lại từ 1)
    var rid = String(vals[j][0]).trim();
    if (rid === id) return { status: "error", message: "Mã số \"" + id + "\" đã có trong lớp " + String(vals[j][4]).trim() + ": " + String(vals[j][1]).trim() + ". Hãy dùng mã khác hoặc bấm Sửa học sinh đó." };
    // 2) Nghi trùng NGƯỜI: cùng lớp + cùng họ tên nhưng mã khác
    if (fn && foldVi_(vals[j][1]) === fn && !dobConflict_(vals[j][2], dob)) suspects.push(rid);
  }
  if (suspects.length && !force) {
    return { status: "dup", message: "Lớp " + cls + " đã có học sinh tên \"" + name + "\" với mã " + suspects.join(", ") + ". Có thể đây là cùng một bạn nhập 2 lần." };
  }
  var rowVals = [[id, name, dob, school, cls, String(body.teacher || "").trim()]];
  if (rowIdx === -1) {
    sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setNumberFormat("@").setValues(rowVals);
  } else {
    sh.getRange(rowIdx, 1, 1, 6).setValues(rowVals);
  }
  rosterInvalidate_();
  return { status: "ok" };
}

// v1.0.71: XÓA CẢ LỚP khỏi danh sách học sinh (_HOC_SINH). Chỉ quản lý. KHÔNG đụng tới sheet điểm.
// p = { school, cls, dry: "1" | "", confirm: <gõ lại đúng tên lớp> }
//   dry = "1": chỉ đếm số học sinh sẽ bị xóa. Xóa thật bắt buộc phải có confirm trùng tên lớp (chống bấm nhầm / gọi nhầm).
function appDeleteClass_(p) {
  var school = String(p.school || "").trim(), cls = String(p.cls || "").trim();
  if (!school || !cls) return { status: "error", message: "Thiếu trường hoặc lớp." };
  var dry = String(p.dry || "") === "1";
  if (!dry && normalizeText(p.confirm) !== normalizeText(cls)) return { status: "error", message: "Tên lớp xác nhận không khớp, chưa xóa gì." };
  var sh = getRosterSheet_(false);
  if (!sh || sh.getLastRow() < 2) return { status: "ok", dry: dry, count: 0 };
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getDisplayValues(); // A id ... D trường, E lớp
  var nc = normalizeText(cls), rows = [];
  for (var i = 0; i < vals.length; i++) {
    if (schoolEq_(vals[i][3], school) && normalizeText(vals[i][4]) === nc) rows.push(i + 2);
  }
  if (dry || !rows.length) return { status: "ok", dry: dry, count: rows.length };
  // Xóa từ dưới lên, gộp các dòng liền nhau để ít lần gọi nhất
  var end = rows.length - 1;
  while (end >= 0) {
    var start = end;
    while (start > 0 && rows[start - 1] === rows[start] - 1) start--;
    sh.deleteRows(rows[start], end - start + 1);
    end = start - 1;
  }
  rosterInvalidate_();
  return { status: "ok", dry: false, count: rows.length };
}

// v1.0.32: XÓA CẢ TRƯỜNG khỏi danh sách học sinh (_HOC_SINH). Chỉ quản lý. KHÔNG đụng tới sheet điểm, điểm danh, phân công.
// p = { school, dry: "1" | "", confirm: <gõ lại đúng tên trường> }
//   dry = "1": chỉ đếm số học sinh / số lớp sẽ bị xóa. Xóa thật bắt buộc phải có confirm trùng tên trường (chống bấm nhầm / gọi nhầm).
function appDeleteSchool_(p) {
  var school = String(p.school || "").trim();
  if (!school) return { status: "error", message: "Thiếu tên trường." };
  var dry = String(p.dry || "") === "1";
  if (!dry && normalizeText(p.confirm) !== normalizeText(school)) return { status: "error", message: "Tên trường xác nhận không khớp, chưa xóa gì." };
  var sh = getRosterSheet_(false);
  if (!sh || sh.getLastRow() < 2) return { status: "ok", dry: dry, count: 0, classes: 0 };
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getDisplayValues(); // A id ... D trường, E lớp
  var rows = [], cls = {};
  for (var i = 0; i < vals.length; i++) {
    if (schoolEq_(vals[i][3], school)) { rows.push(i + 2); cls[normalizeText(vals[i][4])] = true; }
  }
  var nCls = Object.keys(cls).length;
  if (dry || !rows.length) return { status: "ok", dry: dry, count: rows.length, classes: nCls };
  // Xóa từ dưới lên, gộp các dòng liền nhau để ít lần gọi nhất
  var end = rows.length - 1;
  while (end >= 0) {
    var start = end;
    while (start > 0 && rows[start - 1] === rows[start] - 1) start--;
    sh.deleteRows(rows[start], end - start + 1);
    end = start - 1;
  }
  rosterInvalidate_();
  return { status: "ok", dry: false, count: rows.length, classes: nCls };
}

function appDeleteStudent_(body) {
  var sh = getRosterSheet_(false);
  if (!sh) return { status: "ok" };
  var id = String(body.id || "").trim();
  var school = String(body.school || "").trim();
  var cls = String(body.cls || "").trim(), hasCls = cls !== "";
  var last = sh.getLastRow(), hit = [];
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      if (String(vals[i][0]).trim() === id && String(vals[i][3]).trim() === school && (!hasCls || normalizeText(vals[i][4]) === normalizeText(cls))) hit.push(i + 2);
    }
  }
  // v1.0.30: cùng mã số có thể có ở nhiều lớp -> bắt buộc biết lớp, tránh xóa nhầm học sinh lớp khác
  if (!hasCls && hit.length > 1) return { status: "error", message: "Mã số \"" + id + "\" có ở " + hit.length + " lớp, cần chọn đúng lớp để xóa. Hãy cập nhật giao diện web lên bản mới." };
  hit.forEach(function (row) { sh.deleteRow(row); }); // hit đã sắp xếp từ dưới lên
  rosterInvalidate_();
  return { status: "ok" };
}

// v1.0.25: NHẬP DANH SÁCH HỌC SINH TỪ FILE EXCEL (chỉ quản lý). Giao diện đọc file .xlsx / .csv rồi gửi các dòng lên đây.
// p = { rows: JSON [{line, id, name, dob, school, cls}], mode: "update" | "skip", dry: "1" }
//   - Khóa học sinh = Trường + Lớp + Mã số HS (v1.0.30; cùng mã ở lớp khác là học sinh khác). Trùng khóa: mode "update" cập nhật tên / ngày sinh / lớp
//     (ngày sinh để trống thì GIỮ ngày sinh cũ), mode "skip" bỏ qua.
//   - dry = "1": chỉ kiểm tra và báo kết quả từng dòng, KHÔNG ghi (để xem trước).
//   - Học sinh mới vào lớp đã có giáo viên thì nhận luôn giáo viên của lớp (như thêm tay trong giao diện).
//   - Ghi 1 lượt cho cả file, mọi ô ở dạng văn bản (không bị Google Sheets tự đổi "18/01/2017" thành ngày).
var IMPORT_MAX_ROWS_ = 2000;
function appStudentImport_(p) {
  var list;
  try { list = JSON.parse(String(p.rows || "[]")); } catch (e) { return { status: "error", message: "Dữ liệu nhập không đọc được." }; }
  if (!Array.isArray(list) || !list.length) return { status: "error", message: "Không có dòng học sinh nào để nhập." };
  if (list.length > IMPORT_MAX_ROWS_) return { status: "error", message: "Tối đa " + IMPORT_MAX_ROWS_ + " dòng mỗi lần. Hãy tách file thành nhiều phần." };
  var skipExisting = String(p.mode || "") === "skip", dry = String(p.dry || "") === "1", allowDup = String(p.allowDup || "") === "1";
  function clean(v) { return String(v == null ? "" : v).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim(); }

  var sh = getRosterSheet_(true), last = sh.getLastRow();
  var vals = last >= 2 ? sh.getRange(2, 1, last - 1, 6).getDisplayValues() : [];
  var SEP = "\u0001", index = {}, classTeacher = {}, nameIdx = {};
  function nameKey(sc, cl, nm) { return sc + SEP + normalizeText(cl) + SEP + foldVi_(nm); }
  vals.forEach(function (r, i) {
    if (String(r[1]).trim()) { var nk0 = nameKey(String(r[3]).trim(), String(r[4]).trim(), r[1]); (nameIdx[nk0] = nameIdx[nk0] || []).push({ id: String(r[0]).trim(), dob: String(r[2]).trim(), line: 0 }); }
    var id = String(r[0]).trim(), sc = String(r[3]).trim();
    // v1.0.30: khóa học sinh = Trường + Lớp + Mã số (mã "IC3 - 1" lặp lại ở mỗi lớp là các học sinh khác nhau)
    var rk = sc + SEP + normalizeText(r[4]) + SEP + id;
    if ((id || String(r[1]).trim()) && index[rk] === undefined) index[rk] = i;
    var ck = sc + SEP + String(r[4]).trim(), t = String(r[5]).trim();
    if (t && !classTeacher[ck]) classTeacher[ck] = t;
  });
  function teacherOf(school, cls) {
    var ck = school + SEP + cls;
    if (!classTeacher[ck]) classTeacher[ck] = classTeacherText_(school, cls, "");
    return classTeacher[ck];
  }

  var seen = {}, out = [], sum = { "new": 0, update: 0, same: 0, skip: 0, dup: 0, error: 0 };
  var toAdd = [], toUpdate = [];
  list.forEach(function (it, n) {
    var line = Number(it && it.line) || (n + 2);
    var id = clean(it && it.id), name = clean(it && it.name), dob = clean(it && it.dob), school = clean(it && it.school), cls = clean(it && it.cls);
    var st = "", msg = "";
    if (!id) msg = "Thiếu Mã số HS";
    else if (!name) msg = "Thiếu Họ tên";
    else if (!school) msg = "Thiếu Trường";
    else if (!cls) msg = "Thiếu Lớp";
    else if (id.length > 40) msg = "Mã số HS quá dài (tối đa 40 ký tự)";
    else if (name.length > 100) msg = "Họ tên quá dài (tối đa 100 ký tự)";
    else if (school.length > 100 || cls.length > 40) msg = "Tên trường hoặc lớp quá dài";
    else if (dob && (dob.length > 20 || !/^[0-9\/.\- ]+$/.test(dob))) msg = "Ngày sinh chỉ gồm số và dấu / . - (vd: 25/03/2015)";
    else if (/[\u003C\u003E]/.test(id + name + school + cls)) msg = "Có ký tự < hoặc > không hợp lệ";
    if (msg) { st = "error"; }
    else {
      var key = school + SEP + normalizeText(cls) + SEP + id;
      if (seen[key]) { st = "error"; msg = "Trùng Mã số HS với dòng " + seen[key] + " trong file (cùng lớp)"; }
      else {
        seen[key] = line;
        var idx = index[key];
        if (idx === undefined) {
          // Cùng trường + lớp + họ tên nhưng KHÁC mã số (và ngày sinh không mâu thuẫn) -> nghi cùng một bạn nhập 2 lần
          var nk = nameKey(school, cls, name), hit = (nameIdx[nk] || []).filter(function (e) { return e.id !== id && !dobConflict_(e.dob, dob); })[0];
          if (hit && !allowDup) { st = "dup"; msg = "Nghi trùng: lớp " + cls + " đã có \"" + name + "\" mã " + hit.id + (hit.line ? " (dòng " + hit.line + " trong file)" : ""); }
          else {
            st = "new"; if (hit) msg = "Nghi trùng mã " + hit.id + " (vẫn nhập theo lựa chọn của bạn)";
            toAdd.push([id, name, dob, school, cls, teacherOf(school, cls)]);
            (nameIdx[nk] = nameIdx[nk] || []).push({ id: id, dob: dob, line: line });
          }
        }
        else if (skipExisting) { st = "skip"; msg = "Đã có trong hệ thống"; }
        else {
          var old = vals[idx], diff = [];
          if (String(old[1]).trim() !== name) diff.push("tên");
          if (dob && String(old[2]).trim() !== dob) diff.push("ngày sinh");
          if (String(old[4]).trim() !== cls) diff.push("lớp (" + String(old[4]).trim() + " → " + cls + ")");
          if (!diff.length) { st = "same"; msg = "Không thay đổi"; }
          else {
            st = "update"; msg = "Cập nhật: " + diff.join(", ");
            var moved = String(old[4]).trim() !== cls;
            toUpdate.push({ idx: idx, row: [id, name, dob || String(old[2]).trim(), school, cls, moved ? teacherOf(school, cls) : String(old[5]).trim()] });
          }
        }
      }
    }
    sum[st]++;
    out.push([line, st, msg]);
  });

  var schoolsNew = {}, classesNew = {};
  if (sum["new"] || sum.update) {
    var known = {}; appSchools_().forEach(function (s) { known[s] = true; });
    var bySchool = {};
    list.forEach(function (it, n) { var o = out[n]; if (o[1] === "new" || o[1] === "update") { var s = clean(it.school), c = clean(it.cls); (bySchool[s] = bySchool[s] || {})[c] = true; } });
    Object.keys(bySchool).forEach(function (s) {
      if (!known[s]) { schoolsNew[s] = true; return; }
      var have = {}; appClasses_(s).forEach(function (c) { have[normalizeText(c)] = true; });
      Object.keys(bySchool[s]).forEach(function (c) { if (!have[normalizeText(c)]) classesNew[s + " — Lớp " + c] = true; });
    });
  }

  if (!dry && (toAdd.length || toUpdate.length)) {
    if (toUpdate.length) {
      toUpdate.forEach(function (u) { vals[u.idx] = u.row; });
      var all = vals.concat(toAdd), rng = sh.getRange(2, 1, all.length, 6);
      rng.setNumberFormat("@"); rng.setValues(all);
    } else {
      var rng2 = sh.getRange(Math.max(sh.getLastRow(), 1) + 1, 1, toAdd.length, 6);
      rng2.setNumberFormat("@"); rng2.setValues(toAdd);
    }
    rosterInvalidate_();
  }
  return { status: "ok", dry: dry, summary: sum, rows: out, newSchools: Object.keys(schoolsNew), newClasses: Object.keys(classesNew) };
}

// v1.0.19: sửa riêng ngày sinh 1 học sinh ngay trong bảng điểm danh (quản lý và giáo viên phụ trách lớp đó).
// p = { school, cls, id, name, dob }. Giáo viên chỉ sửa được học sinh thuộc lớp mình (đã kiểm tra lớp ở ApiRouter).
function appDobSave_(p, role) {
  var school = String(p.school || "").trim(), cls = String(p.cls || "").trim(), id = String(p.id || "").trim();
  var dob = String(p.dob || "").trim();
  if (!school || !cls || !id) return { status: "error", message: "Thiếu trường, lớp hoặc mã số HS." };
  if (dob.length > 20 || (dob && !/^[0-9\/.\- ]+$/.test(dob))) return { status: "error", message: "Ngày sinh chỉ gồm số và dấu / . -  (vd: 25/03/2015)." };
  var sh = getRosterSheet_(true), last = sh.getLastRow(), rowIdx = -1, rowCls = "";
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).trim() === id && String(vals[i][3]).trim() === school && normalizeText(vals[i][4]) === normalizeText(cls)) { rowIdx = i + 2; rowCls = String(vals[i][4]).trim(); break; }
    }
  }
  if (rowIdx > -1) {
    if (role !== "manager" && normalizeText(rowCls) !== normalizeText(cls)) return { status: "error", message: "Học sinh này không thuộc lớp của bạn." };
    sh.getRange(rowIdx, 3).setNumberFormat("@").setValue(dob);
  } else { // học sinh chỉ có trong sheet kết quả, chưa có trong _HOC_SINH -> thêm vào danh sách kèm ngày sinh
    var name = String(p.name || "").trim();
    if (!name) return { status: "error", message: "Không tìm thấy học sinh." };
    var row = sh.getLastRow() + 1;
    sh.getRange(row, 1, 1, 6).setNumberFormat("@").setValues([[id, name, dob, school, cls, ""]]);
  }
  rosterInvalidate_();
  return { status: "ok" };
}

// Đặt tên giáo viên phụ trách cho CẢ LỚP (ghi vào mọi học sinh thuộc lớp đó;
// lớp chưa có học sinh trong _HOC_SINH thì ghi vào sheet _PHAN_CONG).
function appSaveTeacher_(body) {
  var sh = getRosterSheet_(true);
  var school = String(body.school || "").trim();
  var cls = String(body.cls || "").trim();
  var teacher = dedupeTeachers_(rawTeachers_(body.teacher)).join(", "); // bỏ tên trùng nhau
  var last = sh.getLastRow(), found = false;
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 6).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][3]).trim() === school && String(vals[i][4]).trim() === cls) {
        sh.getRange(i + 2, 6).setValue(teacher);
        found = true;
      }
    }
  }
  rosterInvalidate_();
  // đồng bộ _PHAN_CONG: có học sinh -> xóa bản ghi thừa; chưa có học sinh -> lưu ở đây
  var extra = appExtraAssign_().filter(function (e) { return !(e.school === school && e.cls === cls); });
  var before = appExtraAssign_().length;
  if (!found && teacher) extra.push({ school: school, cls: cls, teacher: teacher });
  if (extra.length !== before || (!found && teacher)) writeExtraAssign_(extra);
  return { status: "ok" };
}

// v1.0.10: "dấu vân tay" RẤT NHẸ của 1 lớp (không đọc dữ liệu, chỉ hỏi số dòng của các sheet + số phiên bản dữ liệu).
// Giao diện hỏi mỗi vài giây; chỉ khi dấu vân tay đổi mới tải lại dữ liệu lớp -> cập nhật gần như tức thì mà không nặng máy chủ.
// Bài mới nộp (ghi thêm dòng vào sheet kết quả) và mọi thao tác ghi của app đều làm dấu vân tay đổi.
function appPing_(school, cls) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  function rows(name) { var sh = ss.getSheetByName(name); return sh ? sh.getLastRow() : 0; }
  var sc = String(school || "").trim();
  var sig = [rows(sanitizeSheetName(sc)), rows(ROSTER_SHEET), rows(ASSIGN_SHEET), dataVer_(), rows(INBOX_SHEET)].join(".");
  return { status: "ok", sig: sig };
}
