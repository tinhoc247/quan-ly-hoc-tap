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

// v1.0.26: Mã số HS chỉ cần không trùng TRONG CÙNG MỘT LỚP (mỗi lớp được đánh lại từ 1).
// Khóa học sinh = Mã số HS + Trường + Lớp; khóa điểm trong sheet kết quả = Mã số HS + Lớp (cột A + cột D).
var KEY_SEP_ = "\u0001";
function resKey_(id, cls) { return String(id == null ? "" : id).trim() + KEY_SEP_ + normalizeText(cls); }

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
  var set = {};
  appRosterRows_().forEach(function (r) { if (r.school) set[r.school] = true; });
  // Không cần nhập danh sách học sinh trước: lấy luôn tên trường từ các sheet kết quả
  appResultSheetNames_().forEach(function (n) { set[n] = true; });
  return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, "vi"); });
}

function appClasses_(school) {
  var set = {};
  appRosterRows_().forEach(function (r) { if (r.school === school && r.cls) set[r.cls] = true; });
  appResultRows_(school).forEach(function (r) { var cl = String(r[3]).trim(); if (cl) set[cl] = true; });
  return Object.keys(set).sort(function (a, b) { return a.localeCompare(b, "vi", { numeric: true }); });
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
  rows.forEach(function (r) {
    var id = String(r[0]).trim();
    var loai = String(r[4]).trim();
    var chuDe = String(r[5]).trim();
    if (!id || !chuDe) return;
    var topic = loai ? (loai + " - " + chuDe) : chuDe; // gộp theo cả Loại bài + Chủ đề
    var rk = resKey_(id, r[3]);
    byStudent[rk] = byStudent[rk] || {};
    (byStudent[rk][topic] = byStudent[rk][topic] || []).push({
      score: String(r[6]).trim(),
      classification: String(r[7]).trim(),
      ketqua: String(r[8]).trim(),
      attempt: Number(r[9]) || 0,
      time: String(r[10]).trim()
    });
  });
  var agg = {};
  Object.keys(byStudent).forEach(function (id) { // id ở đây là khóa "Mã số HS + Lớp" (resKey_)
    agg[id] = {};
    Object.keys(byStudent[id]).forEach(function (topic) {
      var arr = byStudent[id][topic];
      var best = arr[0], latest = arr[0];
      arr.forEach(function (a) {
        if (scoreNum_(a.score) > scoreNum_(best.score)) best = a;
        if ((a.attempt || 0) >= (latest.attempt || 0)) latest = a;
      });
      agg[id][topic] = {
        diemCaoNhat: best.score,
        diemMoiNhat: latest.score,
        thoiGianCuoi: latest.time,
        soLanLam: latest.attempt || arr.length,
        xepLoai: best.classification,
        ketQua: latest.ketqua
      };
    });
  });
  return agg;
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
      return p.studentId ? s.id === p.studentId : normalizeText(s.name) === normalizeText(p.studentName);
    })[0];
    if (!st) {
      st = { id: p.studentId || ("tam-" + normalizeText(p.studentName)), name: p.studentName, dob: "" };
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
  var students = (roster0 || appRosterRows_()).filter(function (r) { return r.school === school && r.cls === cls; });
  // Học sinh đã nộp bài nhưng chưa có trong _HOC_SINH -> vẫn hiện (lấy từ sheet kết quả)
  var have = {};
  students.forEach(function (s) { have[s.id] = true; });
  var extra = [];
  rows.forEach(function (r) {
    var id = String(r[0]).trim();
    if (!id || have[id] || normalizeText(r[3]) !== normalizeText(cls)) return;
    have[id] = true;
    extra.push({ id: id, name: String(r[1]).trim(), dob: "", school: school, cls: cls, teacher: "" });
  });
  extra.sort(function (a, b) { return sortCompare_(sortKey_(a.id, cls), sortKey_(b.id, cls)); });
  var rosterTeacher = students.length ? students[0].teacher : "";
  students = students.concat(extra);
  var results = results0 || appResultsForSchool_(school, rows);
  var topicSet = {};
  students.forEach(function (s) {
    var r = results[resKey_(s.id, cls)];
    if (r) Object.keys(r).forEach(function (t) { topicSet[t] = true; });
  });
  var byId = {};
  students.forEach(function (s) { byId[s.id] = results[resKey_(s.id, cls)] || {}; });
  var data = {
    teacher: classTeacherText_(school, cls, rosterTeacher),
    students: students.map(function (s) { return { id: s.id, name: s.name, dob: s.dob }; }),
    topics: Object.keys(topicSet).sort(function (a, b) { return a.localeCompare(b, "vi"); }),
    results: byId
  };
  return appOverlayPending_(cls, data, rows, pending);
}

// Một lần gọi trả về cả trường: danh sách lớp + dữ liệu từng lớp (chỉ đọc mỗi sheet 1 lần).
function appSchoolData_(school) {
  var pending = appPendingRows_(school);
  var roster = appRosterRows_(), rows = appResultRows_(school), results = appResultsForSchool_(school, rows);
  var set = {};
  roster.forEach(function (r) { if (r.school === school && r.cls) set[r.cls] = true; });
  rows.forEach(function (r) { var cl = String(r[3]).trim(); if (cl) set[cl] = true; });
  pending.forEach(function (p) { if (p.className) set[p.className] = true; });
  var classes = Object.keys(set).sort(function (a, b) { return a.localeCompare(b, "vi", { numeric: true }); });
  var byClass = {};
  classes.forEach(function (c) { byClass[c] = appClassData_(school, c, roster, rows, results, pending); });
  return { classes: classes, byClass: byClass };
}

function appStudentData_(school, id, cls) {
  var nc = cls ? normalizeText(cls) : "";
  var row = appRosterRows_().filter(function (r) { return r.school === school && r.id === id && (!nc || normalizeText(r.cls) === nc); })[0];
  if (!row) {
    var found = appResultRows_(school).filter(function (r) { return String(r[0]).trim() === id && (!nc || normalizeText(r[3]) === nc); })[0];
    if (found) row = { id: id, name: String(found[1]).trim(), dob: "", school: school, cls: String(found[3]).trim(), teacher: "" };
  }
  if (!row) return null;
  var results = appResultsForSchool_(school);
  return { student: row, results: results[resKey_(id, row.cls)] || {} };
}

function appSaveStudent_(body) {
  var id = String(body.id || "").trim();
  var school = String(body.school || "").trim();
  var oldId = String(body.oldId || "").trim() || id;
  var oldSchool = String(body.oldSchool || "").trim() || school;
  var oldCls = String(body.oldCls || "").trim() || String(body.cls || "").trim(); // v1.0.26: khóa gồm cả lớp
  if (!id || !school) return { status: "error", message: "Thiếu mã số HS hoặc trường." };

  var sh = getRosterSheet_(true);
  var last = sh.getLastRow();
  var rowIdx = -1;
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues(); // A id, D school, E lớp
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).trim() === oldId && String(vals[i][3]).trim() === oldSchool &&
          normalizeText(vals[i][4]) === normalizeText(oldCls)) { rowIdx = i + 2; break; }
    }
  }
  var rowVals = [[
    id, String(body.name || "").trim(), String(body.dob || "").trim(),
    school, String(body.cls || "").trim(), String(body.teacher || "").trim()
  ]];
  if (rowIdx === -1) {
    sh.getRange(sh.getLastRow() + 1, 1, 1, 6).setValues(rowVals);
  } else {
    sh.getRange(rowIdx, 1, 1, 6).setValues(rowVals);
  }
  rosterInvalidate_();
  return { status: "ok" };
}

function appDeleteStudent_(body) {
  var sh = getRosterSheet_(false);
  if (!sh) return { status: "ok" };
  var id = String(body.id || "").trim();
  var school = String(body.school || "").trim();
  var cls = String(body.cls || "").trim();
  var last = sh.getLastRow();
  if (last >= 2) {
    var vals = sh.getRange(2, 1, last - 1, 5).getDisplayValues();
    var hit = [];
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]).trim() === id && String(vals[i][3]).trim() === school &&
          (!cls || normalizeText(vals[i][4]) === normalizeText(cls))) hit.push(i + 2);
    }
    // v1.0.26: mã số chỉ duy nhất trong lớp -> thiếu lớp mà có nhiều học sinh trùng mã thì KHÔNG xóa (tránh xóa nhầm lớp khác)
    if (!cls && hit.length > 1) return { status: "error", message: "Mã số " + id + " có ở nhiều lớp, cần chỉ rõ lớp để xóa." };
    for (var j = hit.length - 1; j >= 0; j--) sh.deleteRow(hit[j]);
  }
  rosterInvalidate_();
  return { status: "ok" };
}

// v1.0.25: NHẬP DANH SÁCH HỌC SINH TỪ FILE EXCEL (chỉ quản lý). Giao diện đọc file .xlsx / .csv rồi gửi các dòng lên đây.
// p = { rows: JSON [{line, id, name, dob, school, cls}], mode: "update" | "skip", dry: "1" }
//   - v1.0.26: Khóa học sinh = Mã số HS + Trường + LỚP (mã số chỉ cần không trùng trong cùng lớp, mỗi lớp đánh lại từ 1).
//     Trùng khóa: mode "update" cập nhật tên / ngày sinh (ngày sinh để trống thì GIỮ ngày sinh cũ), mode "skip" bỏ qua.
//   - v1.0.26: ĐÁNH SỐ LẠI: dòng không trùng khóa nhưng trong cùng trường + lớp đã có đúng 1 học sinh cùng họ tên (không dấu / hoa thường),
//     học sinh đó không bị dòng nào khác trong file chiếm mã, và ngày sinh (nếu cả hai có) không mâu thuẫn -> coi là ĐỔI MÃ SỐ
//     của học sinh đó (không tạo học sinh trùng). Mode "skip" thì bỏ qua dòng này.
//   - dry = "1": chỉ kiểm tra và báo kết quả từng dòng, KHÔNG ghi (để xem trước).
//   - Học sinh mới vào lớp đã có giáo viên thì nhận luôn giáo viên của lớp (như thêm tay trong giao diện).
//   - Ghi 1 lượt cho cả file, mọi ô ở dạng văn bản (không bị Google Sheets tự đổi "18/01/2017" thành ngày).
var IMPORT_MAX_ROWS_ = 2000;
function appStudentImport_(p) {
  var list;
  try { list = JSON.parse(String(p.rows || "[]")); } catch (e) { return { status: "error", message: "Dữ liệu nhập không đọc được." }; }
  if (!Array.isArray(list) || !list.length) return { status: "error", message: "Không có dòng học sinh nào để nhập." };
  if (list.length > IMPORT_MAX_ROWS_) return { status: "error", message: "Tối đa " + IMPORT_MAX_ROWS_ + " dòng mỗi lần. Hãy tách file thành nhiều phần." };
  var skipExisting = String(p.mode || "") === "skip", dry = String(p.dry || "") === "1";
  function clean(v) { return String(v == null ? "" : v).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim(); }

  var sh = getRosterSheet_(true), last = sh.getLastRow();
  var vals = last >= 2 ? sh.getRange(2, 1, last - 1, 6).getDisplayValues() : [];
  var SEP = KEY_SEP_, index = {}, classTeacher = {}, byName = {};
  vals.forEach(function (r, i) {
    var id = String(r[0]).trim(), sc = String(r[3]).trim(), nm = String(r[1]).trim(), cl = normalizeText(r[4]);
    if ((id || nm) && index[id + SEP + sc + SEP + cl] === undefined) index[id + SEP + sc + SEP + cl] = i;
    if (nm) { var bk = sc + SEP + cl + SEP + normalizeText(nm); (byName[bk] = byName[bk] || []).push(i); }
    var ck = sc + SEP + String(r[4]).trim(), t = String(r[5]).trim();
    if (t && !classTeacher[ck]) classTeacher[ck] = t;
  });
  function teacherOf(school, cls) {
    var ck = school + SEP + cls;
    if (!classTeacher[ck]) classTeacher[ck] = classTeacherText_(school, cls, "");
    return classTeacher[ck];
  }

  // Lượt 1: làm sạch + kiểm tra từng dòng; gom các khóa có trong file (để biết mã nào đã bị dòng khác chiếm)
  var rowsC = [], fileKeys = {}, fileNames = {};
  list.forEach(function (it, n) {
    var line = Number(it && it.line) || (n + 2);
    var id = clean(it && it.id), name = clean(it && it.name), dob = clean(it && it.dob), school = clean(it && it.school), cls = clean(it && it.cls);
    var msg = "";
    if (!id) msg = "Thiếu Mã số HS";
    else if (!name) msg = "Thiếu Họ tên";
    else if (!school) msg = "Thiếu Trường";
    else if (!cls) msg = "Thiếu Lớp";
    else if (id.length > 40) msg = "Mã số HS quá dài (tối đa 40 ký tự)";
    else if (name.length > 100) msg = "Họ tên quá dài (tối đa 100 ký tự)";
    else if (school.length > 100 || cls.length > 40) msg = "Tên trường hoặc lớp quá dài";
    else if (dob && (dob.length > 20 || !/^[0-9\/.\- ]+$/.test(dob))) msg = "Ngày sinh chỉ gồm số và dấu / . - (vd: 25/03/2015)";
    else if (/[\u003C\u003E]/.test(id + name + school + cls)) msg = "Có ký tự < hoặc > không hợp lệ";
    var key = id + SEP + school + SEP + normalizeText(cls), nkey = school + SEP + normalizeText(cls) + SEP + normalizeText(name);
    if (!msg) { fileKeys[key] = true; fileNames[nkey] = (fileNames[nkey] || 0) + 1; }
    rowsC.push({ line: line, id: id, name: name, dob: dob, school: school, cls: cls, msg: msg, key: key, nkey: nkey });
  });

  // Lượt 2: xác định trạng thái từng dòng
  var seen = {}, claimed = {}, out = [], sum = { "new": 0, update: 0, same: 0, skip: 0, error: 0 };
  var toAdd = [], toUpdate = [];
  rowsC.forEach(function (c) {
    var st = "", msg = c.msg, id = c.id, name = c.name, dob = c.dob, school = c.school, cls = c.cls;
    if (msg) { st = "error"; }
    else if (seen[c.key]) { st = "error"; msg = "Trùng Mã số HS với dòng " + seen[c.key] + " trong cùng lớp (mã số chỉ cần duy nhất trong 1 lớp)"; }
    else {
      seen[c.key] = c.line;
      var idx = index[c.key];
      if (idx === undefined) {
        // Không trùng khóa: thử nhận diện "đổi mã số" (cùng trường + lớp + họ tên, chỉ có 1 em như vậy)
        var cand = byName[c.nkey], ci = -1;
        if (cand && cand.length === 1 && fileNames[c.nkey] === 1 && !claimed[cand[0]]) {
          var o = vals[cand[0]], oldKey = String(o[0]).trim() + SEP + String(o[3]).trim() + SEP + normalizeText(o[4]);
          var oldDob = String(o[2]).trim();
          if (!fileKeys[oldKey] && !(dob && oldDob && dob !== oldDob)) ci = cand[0];
        }
        if (ci === -1) { st = "new"; toAdd.push([id, name, dob, school, cls, teacherOf(school, cls)]); }
        else {
          claimed[ci] = true;
          var oc = vals[ci];
          if (skipExisting) { st = "skip"; msg = "Đã có trong hệ thống (mã cũ: " + String(oc[0]).trim() + ")"; }
          else {
            var diffR = ["mã số (" + String(oc[0]).trim() + " → " + id + ")"];
            if (String(oc[1]).trim() !== name) diffR.push("tên");
            if (dob && String(oc[2]).trim() !== dob) diffR.push("ngày sinh");
            if (String(oc[4]).trim() !== cls) diffR.push("lớp (" + String(oc[4]).trim() + " → " + cls + ")");
            st = "update"; msg = "Cập nhật: " + diffR.join(", ");
            toUpdate.push({ idx: ci, row: [id, name, dob || String(oc[2]).trim(), school, cls, String(oc[5]).trim()] });
          }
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
          toUpdate.push({ idx: idx, row: [id, name, dob || String(old[2]).trim(), school, cls, String(old[5]).trim()] });
        }
      }
    }
    sum[st]++;
    out.push([c.line, st, msg]);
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
      if (String(vals[i][0]).trim() === id && String(vals[i][3]).trim() === school && normalizeText(vals[i][4]) === normalizeText(cls)) { rowIdx = i + 2; rowCls = String(vals[i][4]).trim(); break; } // v1.0.26: kèm lớp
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
