// ########################################################################
// ##  PHẦN THÊM MỚI: SẮP XẾP KẾT QUẢ THEO LỚP -> SỐ ID -> THỨ TỰ NỘP    ##
// ##  (không sửa gì ở code cũ phía trên)                                ##
// ########################################################################

// Khóa sắp xếp: Lớp -> số cuối của ID (IC3 - 37 => 37)
function sortKey_(id, cls) {
  var s = String(id || "").trim();
  var m = s.match(/(\d+)\s*$/);
  return {
    cls: String(cls || "").trim().replace(/\s+/g, " ").toLowerCase(),
    num: m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER,
    id: s.toLowerCase()
  };
}

function sortCompare_(a, b) {
  if (a.cls !== b.cls) return a.cls.localeCompare(b.cls, "vi", { numeric: true });
  if (a.num !== b.num) return a.num < b.num ? -1 : 1;
  if (a.id !== b.id) return a.id < b.id ? -1 : 1;
  return 0;
}

// Sắp xếp lại mọi sheet trường. Chạy tay: chọn "sortAllSheets" -> Run.
function sortAllSheets() {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(2000); // v8: chỉ chờ rất ngắn, bận thì bỏ qua để KHÔNG chặn học sinh nộp bài
  } catch (e) {
    console.warn("Hệ thống đang bận, bỏ qua lần sắp xếp này.");
    return;
  }
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var done = [];
    ss.getSheets().forEach(function (sh) {
      var lastRow = sh.getLastRow();
      if (lastRow < 3 || sh.getLastColumn() < 11) return;
      var hdr = sh.getRange(1, 1, 1, 11).getValues()[0];
      // Chỉ xử lý sheet đúng cấu trúc 11 cột của hệ thống
      if (String(hdr[3]).trim() !== "Lớp" || String(hdr[8]).trim() !== "Kết quả") return;

      var total = lastRow - 1;
      var allRng = sh.getRange(2, 1, total, 11);
      var allVals = allRng.getValues();
      var allBgs = allRng.getBackgrounds();
      // v8: loại bỏ dòng trắng (cột A và B đều rỗng) -> dồn gọn dữ liệu
      var vals = [], bgs = [];
      for (var q = 0; q < total; q++) {
        if (String(allVals[q][0]).trim() === "" && String(allVals[q][1]).trim() === "") continue;
        vals.push(allVals[q]);
        bgs.push(allBgs[q]);
      }
      var n = vals.length;
      var blanksRemoved = total - n;
      if (n < 1) return;
      var rng = sh.getRange(2, 1, n, 11);

      var idx = [];
      for (var i = 0; i < n; i++) idx.push(i);
      idx.sort(function (a, b) {
        var ra = vals[a], rb = vals[b];
        // 1) Lớp -> số cuối của ID -> ID
        var c = sortCompare_(sortKey_(ra[0], ra[3]), sortKey_(rb[0], rb[3]));
        if (c) return c;
        // 2) Họ tên (gom đúng học sinh khi ID trống)
        c = String(ra[1]).trim().toLowerCase().localeCompare(String(rb[1]).trim().toLowerCase(), "vi");
        if (c) return c;
        // 3) Loại bài (Ôn tập / Kiểm tra), 4) Chủ đề -> các lần làm cùng bài nằm liền nhau
        c = String(ra[4]).trim().localeCompare(String(rb[4]).trim(), "vi");
        if (c) return c;
        c = String(ra[5]).trim().localeCompare(String(rb[5]).trim(), "vi");
        if (c) return c;
        // 5) Số lần làm tăng dần (1, 2, 3...), cuối cùng giữ thứ tự nộp cũ
        return (Number(ra[9]) || 0) - (Number(rb[9]) || 0) || a - b;
      });

      // Bỏ qua nếu đã đúng thứ tự (đỡ ghi lại không cần thiết)
      var changed = blanksRemoved > 0;
      for (var k = 0; k < n && !changed; k++) if (idx[k] !== k) { changed = true; break; }
      if (!changed) return;

      var fmt = [];
      for (var r = 0; r < n; r++) fmt.push(["@", "@", "@", "@", "@", "@", "@", "@", "@", "0", "@"]);
      rng.setNumberFormats(fmt);
      rng.setValues(idx.map(function (k) { return vals[k]; }));
      rng.setBackgrounds(idx.map(function (k) { return bgs[k]; })); // giữ màu từng dòng
      if (blanksRemoved > 0) {
        // xóa phần đuôi còn thừa sau khi dồn dòng (chỉ cột A..K)
        var tail = sh.getRange(2 + n, 1, blanksRemoved, 11);
        tail.clearContent();
        tail.setBackground(null);
      }
      done.push(sh.getName());
    });
    SpreadsheetApp.flush();
    console.log("Đã sắp xếp: " + (done.join(", ") || "(không có sheet nào cần sắp xếp)"));
  } finally {
    lock.releaseLock();
  }
}

// Chạy 1 lần để tự sắp xếp mỗi 5 phút (kết quả mới nộp sẽ tự về đúng chỗ)
function setupAutoSort() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "sortAllSheets") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("sortAllSheets").timeBased().everyMinutes(5).create();
}


