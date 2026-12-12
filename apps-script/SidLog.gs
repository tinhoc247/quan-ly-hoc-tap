// ======================================================
// SỔ SID (chống ghi trùng bền vững) - sheet ẩn "_SID_LOG": A = sid, B = thời gian, C = kết quả JSON
// ======================================================
var SID_LOG_SHEET = "_SID_LOG";

function getSidLogSheet(ss, createIfMissing) {
  var sh = ss.getSheetByName(SID_LOG_SHEET);
  if (!sh && createIfMissing) {
    sh = ss.insertSheet(SID_LOG_SHEET);
    sh.getRange("A:A").setNumberFormat("@");
    sh.hideSheet();
  }
  return sh;
}

function findSidInLog(ss, sid) {
  var sh = getSidLogSheet(ss, false);
  if (!sh || sh.getLastRow() < 1) return null;
  var found = sh
    .getRange(1, 1, sh.getLastRow(), 1)
    .createTextFinder(sid)
    .matchEntireCell(true)
    .matchCase(true)
    .findNext();
  if (!found) return null;
  try {
    return JSON.parse(String(sh.getRange(found.getRow(), 3).getValue()));
  } catch (e) {
    return { status: "ok" }; // đã có sid nhưng không đọc được chi tiết -> vẫn coi là đã ghi
  }
}

function recordSidInLog(ss, sid, result) {
  var sh = getSidLogSheet(ss, true);
  var row = getLastDataRow_(sh) + 1; // an toàn vì đang giữ khóa
  sh.getRange(row, 1, 1, 3).setNumberFormats([["@", "@", "@"]]);
  sh.getRange(row, 1, 1, 3).setValues([[sid, new Date().toISOString(), JSON.stringify(result)]]);
}

