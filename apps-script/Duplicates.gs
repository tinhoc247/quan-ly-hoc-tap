// ########################################################################
// ##  v8: DỌN DÒNG TRÙNG + DÒNG TRẮNG TRONG BẢNG ĐIỂM HIỆN CÓ (chạy tay)  ##
// ########################################################################
// Cách dùng (Apps Script editor, chọn hàm cạnh nút ▶ Run):
//   0) File > Make a copy của bảng tính để sao lưu (khuyến nghị).
//   1) Chạy "previewDuplicateRows"  -> CHỈ XEM, không sửa gì; xem kết quả ở Execution log.
//   2) Thấy đúng rồi thì chạy "removeDuplicateRows" -> xóa thật.
// Quy tắc: 2 dòng là TRÙNG khi cùng ID, Họ tên, Trường, Lớp, Loại bài, Chủ đề, Điểm
// VÀ cùng "Thời gian bắt đầu làm bài" (cột K). Giữ dòng ĐẦU TIÊN, xóa các dòng sau.
// Dòng không có thời gian bắt đầu (dữ liệu rất cũ) thì KHÔNG bao giờ bị xóa.
// Sau khi xóa, cột "Số lần làm" được đánh số lại 1,2,3... chỉ cho những nhóm
// (học sinh + bài) có dòng bị xóa. Dòng trắng (cột A và B đều rỗng) cũng được dồn gọn.
function previewDuplicateRows() { cleanDuplicateRows_(true); }
function removeDuplicateRows() { cleanDuplicateRows_(false); }

function attemptGroupKey_(r) {
  var who = String(r[0]).trim()
    ? "id:" + normalizeText(r[0])
    : "ten:" + normalizeText(r[1]) + "|" + normalizeText(r[2]);
  return [who, normalizeText(r[3]), normalizeText(r[4]), normalizeText(r[5])].join("|");
}

function cleanDuplicateRows_(dryRun) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000); // không chạy chồng với lúc học sinh đang nộp bài
  } catch (e) {
    console.warn("Hệ thống đang bận, hãy chạy lại sau ít phút.");
    return;
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var totalDup = 0, totalBlank = 0;
    var tag = dryRun ? "[XEM TRƯỚC - chưa sửa gì] " : "[ĐÃ XÓA] ";

    ss.getSheets().forEach(function (sh) {
      var lastRow = sh.getLastRow();
      if (lastRow < 2 || sh.getLastColumn() < 11) return;
      var hdr = sh.getRange(1, 1, 1, 11).getValues()[0];
      if (String(hdr[3]).trim() !== "Lớp" || String(hdr[8]).trim() !== "Kết quả") return;

      var total = lastRow - 1;
      var rng = sh.getRange(2, 1, total, 11);
      var vals = rng.getDisplayValues(); // đúng chữ đang hiển thị (lớp "4/6" không thành ngày)
      var bgs = rng.getBackgrounds();

      var seen = {}, affected = {}, kept = [], keptBg = [], dupInfo = [], blanks = 0;
      for (var i = 0; i < total; i++) {
        var r = vals[i];
        if (String(r[0]).trim() === "" && String(r[1]).trim() === "") { blanks++; continue; }
        var start = String(r[10]).trim();
        if (start) {
          var key = [r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[10]].map(normalizeText).join("|");
          if (seen[key]) {
            affected[attemptGroupKey_(r)] = true;
            dupInfo.push("dòng " + (i + 2) + " (" + r[1] + ", " + r[6] + ", " + r[10] + ")");
            continue;
          }
          seen[key] = true;
        }
        kept.push(r.slice());
        keptBg.push(bgs[i]);
      }

      if (!dupInfo.length && !blanks) return;
      totalDup += dupInfo.length;
      totalBlank += blanks;

      // Đánh số lại "Số lần làm" cho các nhóm có dòng bị xóa
      var groups = {};
      for (var k = 0; k < kept.length; k++) {
        var gk = attemptGroupKey_(kept[k]);
        if (!affected[gk]) continue;
        (groups[gk] = groups[gk] || []).push(k);
      }
      Object.keys(groups).forEach(function (gk) {
        var idxs = groups[gk];
        idxs.sort(function (a, b) {
          return (parseInt(kept[a][9], 10) || 0) - (parseInt(kept[b][9], 10) || 0) || a - b;
        });
        for (var n = 0; n < idxs.length; n++) kept[idxs[n]][9] = String(n + 1);
      });

      console.log(tag + "Sheet \"" + sh.getName() + "\": " + dupInfo.length + " dòng trùng, " + blanks + " dòng trắng."
        + (dupInfo.length ? "\n   Trùng: " + dupInfo.join("; ") : ""));

      if (dryRun || !kept.length) return;

      var out = kept.map(function (r) {
        var row = r.slice();
        var num = parseInt(row[9], 10);
        row[9] = isNaN(num) ? "" : num;
        return row;
      });
      var fmt = [];
      for (var f = 0; f < out.length; f++) fmt.push(["@", "@", "@", "@", "@", "@", "@", "@", "@", "0", "@"]);
      var dst = sh.getRange(2, 1, out.length, 11);
      dst.setNumberFormats(fmt);
      dst.setValues(out);
      dst.setBackgrounds(keptBg);
      var removed = total - out.length;
      if (removed > 0) {
        var tail = sh.getRange(2 + out.length, 1, removed, 11);
        tail.clearContent();
        tail.setBackground(null);
      }
    });

    SpreadsheetApp.flush();
    console.log(tag + "TỔNG: " + totalDup + " dòng trùng, " + totalBlank + " dòng trắng."
      + (dryRun ? " Nếu đúng, hãy chạy removeDuplicateRows." : ""));
  } finally {
    lock.releaseLock();
  }
}


