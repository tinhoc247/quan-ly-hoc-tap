// ======================================================
// v9: NHẬN BÀI KIỂU "GOOGLE FORM" — nhận nhanh vào hàng đợi, ghi sổ sau
//  - doPost CHỈ kiểm tra + ghi 1 dòng vào sheet ẩn "_INBOX" (~0,3 giây) rồi trả "ok".
//    Không còn đọc cả sheet điểm / ghi 2 sổ SID / tô màu trong lúc học sinh đang chờ,
//    nên nộp cùng lúc cả lớp cũng không bị quá thời gian chờ.
//  - processInbox() (trigger mỗi 1 phút) lấy từng dòng trong _INBOX ra ghi vào sheet
//    trường như v8 (đếm số lần làm, chống trùng, tô màu).
// ======================================================
var INBOX_SHEET = "_INBOX";           // A = sid, B = thời gian nhận, C = JSON bài nộp, D = trạng thái, E = ghi chú/số lần lỗi
var INBOX_NEXT_PROP = "INBOX_NEXT";   // số dòng đầu tiên chưa xử lý
var INBOX_BUDGET_MS = 240000;         // mỗi lần chạy tối đa 4 phút

function jsonOut(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getInboxSheet_(ss, createIfMissing) {
  var sh = ss.getSheetByName(INBOX_SHEET);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(INBOX_SHEET);
    sh.getRange("A:E").setNumberFormat("@");
    sh.hideSheet();
  }
  return sh;
}

function findSidInInbox_(ss, sid) {
  var sh = getInboxSheet_(ss, false);
  if (!sh || sh.getLastRow() < 1) return null;
  var found = sh.getRange(1, 1, sh.getLastRow(), 1)
    .createTextFinder(sid).matchEntireCell(true).matchCase(true).findNext();
  return found ? { status: "ok", queued: true } : null;
}

// Tách + chuẩn hoá dữ liệu bài nộp, tạo khóa chống trùng (dùng chung cho nhận bài và xử lý hàng đợi)
function parseIncoming_(d) {
  var sid = String(d.sid || d.submissionId || "").trim();
  var studentId = String(d.id || "").trim();
  var studentName = String(d.name || "").trim();
  if (!studentId && !studentName) return { error: "Thiếu ID hoặc họ tên học sinh" };
  var p = {
    studentId: studentId,
    studentName: studentName,
    schoolName: String(d.school || "").trim() || "Chưa rõ trường",
    className: String(d.class || "").trim(),
    quizTitle: String(d.quizTitle || "").trim(),
    score: String(d.score || "").trim(),
    classification: String(d.xepLoai || d.classification || "").trim(),
    startTime: String(d.startTime || "").trim()
  };
  p.resultText = computeResultText(d.passed, p.score);
  p.quizLoai = String(d.mode || "").trim() || inferModeFromScore(p.score);
  p.quizChuDe = p.quizTitle;
  var contentKey = "auto:" + [p.studentId, p.studentName, p.schoolName, p.className, p.quizLoai, p.quizTitle, p.score, p.startTime]
    .map(normalizeText).join("|");
  if (!sid) sid = contentKey;
  contentKey = shortKey_(contentKey);
  if (sid.indexOf("auto:") === 0) sid = contentKey;
  p.sid = sid;
  p.contentKey = contentKey;
  p.dedupeKeys = sid === contentKey ? [sid] : [sid, contentKey];
  return p;
}

function doPost(e) {
  // App "Kết quả học sinh" (mới): mọi request có tham số "action" được xử lý
  // riêng ở handleAppAction_, không đụng gì tới luồng nhận bài bên dưới.
  if (e && e.parameter && e.parameter.action) return handleAppAction_(e);

  var lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    var d = e && e.parameter ? e.parameter : {};
    var p = parseIncoming_(d);
    if (p.error) return jsonOut({ status: "error", message: p.error });

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var cache = CacheService.getScriptCache();

    // Gửi lại bài đã nhận: trả lời ngay
    var hit = cache.get("q:" + p.sid) || cache.get("sid:" + p.sid) || cache.get("sid:" + p.contentKey);
    if (hit) {
      var prevHit = JSON.parse(hit);
      prevHit.duplicate = true;
      return jsonOut(prevHit);
    }

    // Khóa CHỈ trong lúc kiểm tra trùng + ghi 1 dòng (rất ngắn)
    try {
      lock.waitLock(30000);
      hasLock = true;
    } catch (lockErr) {
      return jsonOut({ status: "busy", message: "Hệ thống đang bận, sẽ thử lại." });
    }

    var prev = findSidInInbox_(ss, p.sid);
    if (!prev) {
      for (var k = 0; k < p.dedupeKeys.length && !prev; k++) prev = findSidInLog(ss, p.dedupeKeys[k]);
    }
    if (prev) {
      prev.duplicate = true;
      return jsonOut(prev);
    }

    var inbox = getInboxSheet_(ss, true);
    inbox.appendRow([p.sid, new Date().toISOString(), JSON.stringify(d), "pending", ""]);
    SpreadsheetApp.flush(); // đã nằm trong sổ nhận bài rồi mới báo ok

    var queued = {
      status: "ok",
      queued: true,
      id: p.studentId,
      name: p.studentName,
      school: p.schoolName,
      class: p.className,
      quizLoai: p.quizLoai,
      quizChuDe: p.quizChuDe,
      classification: p.classification,
      result: p.resultText
    };
    try { cache.put("q:" + p.sid, JSON.stringify(queued), 21600); } catch (ce) {}
    return jsonOut(queued);

  } catch (err) {
    console.error(err);
    // Lỗi tạm thời -> "busy" để trang bài làm tự gửi lại (cùng sid nên không bị ghi trùng)
    return jsonOut({ status: "busy", message: "Lỗi tạm thời: " + err.message });
  } finally {
    if (hasLock) lock.releaseLock();
  }
}

// ======================================================
// GHI 1 BÀI VÀO SHEET TRƯỜNG (phần ghi sổ của v8). PHẢI gọi khi đang giữ khóa.
// ======================================================
function writeResultRow_(ss, p) {
  var cache = CacheService.getScriptCache();
  var k;
  for (k = 0; k < p.dedupeKeys.length; k++) {
    var cached = cache.get("sid:" + p.dedupeKeys[k]);
    if (cached) { var c = JSON.parse(cached); c.duplicate = true; return c; }
    var persisted = findSidInLog(ss, p.dedupeKeys[k]);
    if (persisted) { persisted.duplicate = true; return persisted; }
  }

  var sh = getOrCreateSchoolSheet(ss, p.schoolName);
  var info = findAttemptInfo(sh, p.studentId, p.studentName, p.schoolName, p.className, p.quizTitle, p.quizLoai);
  var newRowIndex = getLastDataRow_(sh) + 1;
  var newRange = sh.getRange(newRowIndex, 1, 1, 11);
  newRange.setNumberFormats([["@", "@", "@", "@", "@", "@", "@", "@", "@", "0", "@"]]);
  newRange.setValues([[
    info.resolvedId, p.studentName, p.schoolName, p.className, p.quizLoai, p.quizChuDe,
    p.score, p.classification, p.resultText, info.attemptCount, p.startTime
  ]]);

  var result = {
    status: "ok", id: info.resolvedId, name: p.studentName, school: p.schoolName, class: p.className,
    quizLoai: p.quizLoai, quizChuDe: p.quizChuDe, classification: p.classification,
    result: p.resultText, attemptCount: info.attemptCount
  };
  for (k = 0; k < p.dedupeKeys.length; k++) {
    cache.put("sid:" + p.dedupeKeys[k], JSON.stringify(result), 21600);
    try { recordSidInLog(ss, p.dedupeKeys[k], result); } catch (logErr) { console.warn("Không ghi được _SID_LOG: " + logErr.message); }
  }
  try {
    sh.getRange(newRowIndex, 1, 1, 11).setBackground(getRowHighlightColor(p.classification, p.resultText));
  } catch (colorErr) { console.warn("Không tô được màu dòng " + newRowIndex + ": " + colorErr.message); }
  SpreadsheetApp.flush();
  return result;
}

// ======================================================
// XỬ LÝ HÀNG ĐỢI: chạy bằng trigger mỗi 1 phút (cài bằng setupInboxTrigger) hoặc chạy tay.
// Mỗi dòng giữ khóa riêng nên không chặn việc nhận bài mới.
// ======================================================
function processInbox() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var inbox = getInboxSheet_(ss, false);
  if (!inbox) return;
  var t0 = Date.now();
  var processed = 0;
  while (Date.now() - t0 < INBOX_BUDGET_MS) {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(15000); } catch (e) { break; }
    var finished = false;
    try {
      var next = Number(PropertiesService.getScriptProperties().getProperty(INBOX_NEXT_PROP) || 1);
      if (next < 1) next = 1;
      if (next > inbox.getLastRow()) { finished = true; }
      else {
        var row = inbox.getRange(next, 1, 1, 5).getValues()[0];
        var status = String(row[3] || "");
        if (status === "done" || status === "error") {
          PropertiesService.getScriptProperties().setProperty(INBOX_NEXT_PROP, String(next + 1));
        } else {
          try {
            var d = JSON.parse(String(row[2]));
            var p = parseIncoming_(d);
            if (p.error) throw new Error(p.error);
            writeResultRow_(ss, p);
            inbox.getRange(next, 4, 1, 2).setValues([["done", ""]]);
            PropertiesService.getScriptProperties().setProperty(INBOX_NEXT_PROP, String(next + 1));
            processed++;
          } catch (errRow) {
            var tries = (Number(row[4]) || 0) + 1;
            if (tries >= 3) {
              inbox.getRange(next, 4, 1, 2).setValues([["error", "Lỗi: " + errRow.message]]);
              PropertiesService.getScriptProperties().setProperty(INBOX_NEXT_PROP, String(next + 1)); // bỏ qua dòng hỏng, không chặn các bài sau
            } else {
              inbox.getRange(next, 5).setValue(String(tries));
              finished = true; // để lần chạy sau thử lại
            }
            console.error("processInbox dòng " + next + ": " + errRow.message);
          }
        }
      }
    } finally {
      lock.releaseLock();
    }
    if (finished) break;
  }
  console.log("processInbox: đã ghi " + processed + " bài.");
}

function setupInboxTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "processInbox") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("processInbox").timeBased().everyMinutes(1).create();
}

// Chạy tay (sau buổi thi) để xóa các dòng đã xử lý khỏi _INBOX cho nhẹ
function trimInbox() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var inbox = getInboxSheet_(ss, false);
    if (!inbox) return;
    var next = Number(PropertiesService.getScriptProperties().getProperty(INBOX_NEXT_PROP) || 1);
    if (next > 1) {
      inbox.deleteRows(1, next - 1);
      PropertiesService.getScriptProperties().setProperty(INBOX_NEXT_PROP, "1");
    }
  } finally {
    lock.releaseLock();
  }
}

// ======================================================
// TÌM ID + ĐẾM SỐ LẦN LÀM — đọc 1 lần khối A..F của cả sheet.
// Logic nhận diện "cùng học sinh / cùng bài" giữ nguyên như bản cũ.
// ======================================================
function findAttemptInfo(sh, studentId, studentName, schoolName, className, quizTitle, quizLoai) {
  var nLoai = normalizeText(quizLoai);
  var nName = normalizeText(studentName);
  var nSchool = normalizeText(schoolName);
  var nClass = normalizeText(className);
  var nQuiz = normalizeText(quizTitle);
  var resolvedId = studentId;

  var lastRow = sh.getLastRow();
  if (lastRow < 2) return { resolvedId: resolvedId, attemptCount: 1 };

  // Đọc MỘT lần cả khối A..F (ID, Họ tên, Trường, Lớp, Loại bài, Chủ đề)
  // thay vì gọi getRange từng dòng -> nhanh hơn nhiều khi sheet có nhiều dòng.
  var rows = sh.getRange(2, 1, lastRow - 1, 6).getDisplayValues();

  // Bước 1: request chưa có ID -> thử tìm ID từ kết quả cũ (tên + trường + lớp)
  var i, row, oldId;
  if (!resolvedId) {
    for (i = 0; i < rows.length; i++) {
      row = rows[i];
      if (normalizeText(row[1]) !== nName) continue;
      oldId = String(row[0] || "").trim();
      if (oldId && normalizeText(row[2]) === nSchool && normalizeText(row[3]) === nClass) {
        resolvedId = oldId;
        break;
      }
    }
  }

  // Bước 2: đếm số lần làm cùng bài, chỉ xét dòng có cùng ID hoặc cùng tên
  var attempts = 0;
  for (i = 0; i < rows.length; i++) {
    row = rows[i];
    var idMatch = resolvedId && String(row[0] || "").trim() === resolvedId;
    var nameMatch = normalizeText(row[1]) === nName;
    if (!idMatch && !nameMatch) continue;

    oldId = String(row[0] || "").trim();
    var sameStudent;
    if (resolvedId && oldId) {
      sameStudent = oldId === resolvedId && normalizeText(row[3]) === nClass;
    } else {
      sameStudent =
        normalizeText(row[1]) === nName &&
        normalizeText(row[2]) === nSchool &&
        normalizeText(row[3]) === nClass;
    }
    // v5: đếm riêng theo Loại bài (Ôn tập / Kiểm tra) — cột E
    if (sameStudent && normalizeText(row[5]) === nQuiz && normalizeText(row[4]) === nLoai) attempts++;
  }
  return { resolvedId: resolvedId, attemptCount: attempts + 1 };
}

