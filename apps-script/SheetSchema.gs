// ======================================================
// SUY LUẬN LOẠI BÀI TỪ ĐỊNH DẠNG ĐIỂM (khi không có d.mode)
// ======================================================
function inferModeFromScore(scoreStr) {
  var s = String(scoreStr || "");
  return s.indexOf("/1000") !== -1 ? "Kiểm tra" : "Ôn tập";
}

// ======================================================
// SUY LUẬN XẾP LOẠI TỪ ĐIỂM (dùng khi nâng cấp sheet cũ, dữ liệu cũ
// không có sẵn cột Xếp loại). Cùng ngưỡng với js/quiz.js:
// <800 (không xếp loại) | 800-899 Khá | 900-999 Giỏi | 1000 Xuất sắc.
// Chỉ áp dụng khi điểm có dạng "X/1000" (bài Kiểm tra); các trường hợp
// khác (Ôn tập, hoặc điểm % kiểu cũ) trả về rỗng.
// ======================================================
function inferClassificationFromScore(scoreStr) {
  var s = String(scoreStr || "").trim();
  var m = s.match(/^(\d+)\s*\/\s*1000$/);
  if (!m) return "";
  var points = parseInt(m[1], 10);
  if (isNaN(points)) return "";
  if (points >= 1000) return "Xuất sắc";
  if (points >= 900) return "Giỏi";
  if (points >= 800) return "Khá";
  return "";
}

// ======================================================
// TÍNH KẾT QUẢ ĐẠT/CHƯA ĐẠT
// Ưu tiên tham số "passed" (true/false) do trang bài làm gửi lên.
// Nếu thiếu (bản HTML rất cũ), suy luận tạm từ điểm dạng "X/1000"
// theo cùng ngưỡng PASS_THRESHOLD_POINTS = 800 trong js/quiz.js và
// js/bai-kiem-tra.js. Không suy luận được (điểm % kiểu cũ) -> để trống.
// ======================================================
function computeResultText(passedRaw, scoreStr) {
  var p = String(passedRaw || "").trim().toLowerCase();
  if (p === "true") return "Đạt";
  if (p === "false") return "Chưa đạt";
  var s = String(scoreStr || "").trim();
  var m = s.match(/^(\d+)\s*\/\s*1000$/);
  if (!m) return "";
  var points = parseInt(m[1], 10);
  if (isNaN(points)) return "";
  return points >= 800 ? "Đạt" : "Chưa đạt";
}

// ======================================================
// TÁCH CHUỖI "Loại - Chủ đề" THÀNH 2 PHẦN (dùng khi nâng cấp sheet cũ)
// ======================================================
function splitLoaiBai(quizTitle) {
  var s = String(quizTitle || "").trim();
  var idx = s.indexOf(" - ");
  if (idx === -1) {
    return { loai: s, chuDe: "" };
  }
  return {
    loai: s.substring(0, idx).trim(),
    chuDe: s.substring(idx + 3).trim()
  };
}

// ======================================================
// TẠO / KIỂM TRA SHEET TRƯỜNG
// ======================================================
function getOrCreateSchoolSheet(ss, schoolName) {
  var sheetName = sanitizeSheetName(schoolName);
  var sh = ss.getSheetByName(sheetName);
  if (!sh) {
    sh = ss.insertSheet(sheetName);
  }
  //--------------------------------------------------------------
  // Nếu Sheet hoàn toàn mới
  //--------------------------------------------------------------
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, 11).setValues([[
      "ID",
      "Họ tên",
      "Trường",
      "Lớp",
      "Loại bài",
      "Chủ đề",
      "Điểm",
      "Xếp loại",
      "Kết quả",
      "Số lần làm",
      "Thời gian bắt đầu làm bài"
    ]]);
    sh.getRange(1, 1, 1, 11).setFontWeight("bold");
    sh.setFrozenRows(1);
    return sh;
  }
  //--------------------------------------------------------------
  // ĐƯỜNG TẮT: sheet đã đúng cấu trúc 11 cột mới -> không cần chạy các
  // bước nâng cấp bên dưới (các bước đó đọc cả cột E,F,G của toàn bộ
  // dòng ở MỖI lần nộp bài, rất chậm khi sheet có nhiều dòng).
  //--------------------------------------------------------------
  var hdr = sh.getRange(1, 1, 1, Math.min(11, sh.getLastColumn())).getValues()[0];
  if (
    String(hdr[4] || "").trim() === "Loại bài" &&
    String(hdr[5] || "").trim() === "Chủ đề" &&
    isScoreHeader(hdr[6]) &&
    String(hdr[7] || "").trim() === "Xếp loại" &&
    String(hdr[8] || "").trim() === "Kết quả"
  ) {
    return sh;
  }
  //--------------------------------------------------------------
  // Nếu Sheet cũ đang dùng STT ở cột A
  // thì sửa lại thành ID
  //--------------------------------------------------------------
  var header8 = sh.getRange(1, 1, 1, Math.min(8, sh.getLastColumn())).getValues()[0];
  if (
    String(header8[0] || "").trim().toLowerCase() === "stt"
  ) {
    sh.getRange(1, 1, 1, 8).setValues([[
      "ID",
      "Họ tên",
      "Trường",
      "Lớp",
      "Loại bài",
      "Điểm",
      "Số lần làm",
      "Thời gian bắt đầu làm bài"
    ]]);
    sh.getRange(1, 1, 1, 8).setFontWeight("bold");
  }
  //--------------------------------------------------------------
  // NÂNG CẤP SHEET CŨ SANG CẤU TRÚC MỚI
  // (E = Loại bài: Ôn tập/Kiểm tra, F = Chủ đề: cấp độ + chủ đề,
  //  H = Xếp loại: Khá/Giỏi/Xuất sắc)
  //--------------------------------------------------------------
  migrateSheetToModeTopicColumns(sh);
  migrateSheetToClassificationColumn(sh);
  migrateSheetToResultColumn(sh);

  sh.setFrozenRows(1);
  return sh;
}

// ======================================================
// So khớp tiêu đề cột Điểm dù là bản cũ ("Điểm (%)") hay mới ("Điểm")
// ======================================================
function isScoreHeader(text) {
  var t = String(text || "").trim();
  return t === "Điểm (%)" || t === "Điểm";
}

// ======================================================
// NÂNG CẤP SHEET CŨ -> CẤU TRÚC MỚI (E=Loại bài, F=Chủ đề)
// Xử lý cả 2 trường hợp:
//  a) Sheet rất cũ, 8 cột, cột E="Loại bài" chứa "Cấp độ - Chủ đề" gộp chung.
//  b) Sheet đã qua 1 lần nâng cấp trước đó (9 cột: E="Loại bài" chỉ chứa
//     cấp độ, F="Chủ đề" chỉ chứa chủ đề) -> cần gộp lại E+F thành cột F,
//     và suy luận lại cột E theo Ôn tập/Kiểm tra.
// ======================================================
function migrateSheetToModeTopicColumns(sh) {
  var lastCol = sh.getLastColumn();
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var col5 = String(header[4] || "").trim(); // E
  var col6 = String(header[5] || "").trim(); // F
  var lastRow = sh.getLastRow();

  // Trường hợp (a): sheet cũ 8 cột, chưa có cột "Chủ đề"
  if (col5 === "Loại bài" && isScoreHeader(col6)) {
    sh.insertColumnBefore(6);
    sh.getRange(1, 1, 1, 9).setValues([[
      "ID", "Họ tên", "Trường", "Lớp",
      "Loại bài", "Chủ đề", "Điểm", "Số lần làm", "Thời gian bắt đầu làm bài"
    ]]);
    sh.getRange(1, 1, 1, 9).setFontWeight("bold");

    if (lastRow > 1) {
      var oldLoaiRange = sh.getRange(2, 5, lastRow - 1, 1).getValues(); // E cũ (trước khi chèn cột đã dịch, nhưng insertColumnBefore(6) không đụng cột E)
      var scoreRange = sh.getRange(2, 7, lastRow - 1, 1).getValues();   // G (Điểm, sau khi chèn cột)
      var loaiCol = [];
      var chuDeCol = [];
      for (var i = 0; i < oldLoaiRange.length; i++) {
        var oldVal = String(oldLoaiRange[i][0] || "");
        chuDeCol.push([oldVal]);
        loaiCol.push([inferModeFromScore(scoreRange[i][0])]);
      }
      sh.getRange(2, 5, loaiCol.length, 1).setValues(loaiCol);   // E - Loại bài
      sh.getRange(2, 6, chuDeCol.length, 1).setValues(chuDeCol); // F - Chủ đề
    }
    return;
  }

  // Trường hợp (b): sheet đã có 9 cột kiểu cũ (E=cấp độ, F=chủ đề tách rời)
  // nhưng E chưa phải là "Ôn tập"/"Kiểm tra" -> gộp lại và suy luận lại.
  if (col6 === "Chủ đề" && col5 === "Loại bài") {
    if (lastRow > 1) {
      var eVals = sh.getRange(2, 5, lastRow - 1, 1).getValues(); // E hiện tại (cấp độ)
      var fVals = sh.getRange(2, 6, lastRow - 1, 1).getValues(); // F hiện tại (chủ đề)
      var gVals = sh.getRange(2, 7, lastRow - 1, 1).getValues(); // G (Điểm)

      var needsMigration = false;
      for (var j = 0; j < eVals.length; j++) {
        var v = String(eVals[j][0] || "").trim();
        if (v && v !== "Ôn tập" && v !== "Kiểm tra") { needsMigration = true; break; }
      }
      if (!needsMigration) return; // đã đúng chuẩn rồi, không cần làm gì thêm

      var newLoai = [];
      var newChuDe = [];
      for (var k = 0; k < eVals.length; k++) {
        var eStr = String(eVals[k][0] || "").trim();
        var fStr = String(fVals[k][0] || "").trim();
        newChuDe.push([fStr ? (eStr + " - " + fStr) : eStr]);
        newLoai.push([inferModeFromScore(gVals[k][0])]);
      }
      sh.getRange(2, 5, newLoai.length, 1).setValues(newLoai);
      sh.getRange(2, 6, newChuDe.length, 1).setValues(newChuDe);
    }
  }
}

// ======================================================
// NÂNG CẤP SHEET CŨ -> THÊM CỘT "Xếp loại" (H)
// Áp dụng khi sheet đã đúng cấu trúc 9 cột (E=Loại bài, F=Chủ đề,
// G=Điểm, H=Số lần làm, I=Thời gian) nhưng chưa có cột Xếp loại.
// Dữ liệu cũ không có sẵn xếp loại nên suy luận best-effort từ điểm
// (chỉ khả thi với điểm dạng "X/1000"); các dòng không suy luận được
// để trống.
// ======================================================
function migrateSheetToClassificationColumn(sh) {
  var lastCol = sh.getLastColumn();
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var col5 = String(header[4] || "").trim(); // E
  var col6 = String(header[5] || "").trim(); // F
  var col7 = String(header[6] || "").trim(); // G
  var col8 = String(header[7] || "").trim(); // H
  var lastRow = sh.getLastRow();

  // Đã có cột Xếp loại rồi -> không làm gì thêm
  if (col8 === "Xếp loại") return;

  // Chỉ nâng cấp khi sheet đã đúng cấu trúc 9 cột chuẩn
  // (E=Loại bài, F=Chủ đề, G=Điểm) và H hiện là "Số lần làm"
  if (col5 !== "Loại bài" || col6 !== "Chủ đề" || !isScoreHeader(col7) || col8 !== "Số lần làm") {
    return;
  }

  sh.insertColumnBefore(8);
  sh.getRange(1, 1, 1, 10).setValues([[
    "ID", "Họ tên", "Trường", "Lớp",
    "Loại bài", "Chủ đề", "Điểm", "Xếp loại", "Số lần làm", "Thời gian bắt đầu làm bài"
  ]]);
  sh.getRange(1, 1, 1, 10).setFontWeight("bold");

  if (lastRow > 1) {
    var scoreVals = sh.getRange(2, 7, lastRow - 1, 1).getValues(); // G - Điểm
    var classVals = [];
    for (var i = 0; i < scoreVals.length; i++) {
      classVals.push([inferClassificationFromScore(scoreVals[i][0])]);
    }
    sh.getRange(2, 8, classVals.length, 1).setValues(classVals); // H - Xếp loại
  }
}

// ======================================================
// NÂNG CẤP SHEET CŨ -> THÊM CỘT "Kết quả" (I)
// Áp dụng khi sheet đã đúng cấu trúc 10 cột (E=Loại bài, F=Chủ đề,
// G=Điểm, H=Xếp loại, I=Số lần làm, J=Thời gian) nhưng chưa có cột
// "Kết quả". Dữ liệu cũ không có sẵn tham số "passed" nên suy luận
// best-effort từ điểm (chỉ khả thi với điểm dạng "X/1000"); các dòng
// không suy luận được để trống.
// ======================================================
function migrateSheetToResultColumn(sh) {
  var lastCol = sh.getLastColumn();
  var header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var col5 = String(header[4] || "").trim(); // E
  var col6 = String(header[5] || "").trim(); // F
  var col7 = String(header[6] || "").trim(); // G
  var col8 = String(header[7] || "").trim(); // H
  var col9 = String(header[8] || "").trim(); // I
  var lastRow = sh.getLastRow();

  // Đã có cột Kết quả rồi -> không làm gì thêm
  if (col9 === "Kết quả") return;

  // Chỉ nâng cấp khi sheet đã đúng cấu trúc 10 cột chuẩn
  // (E=Loại bài, F=Chủ đề, G=Điểm, H=Xếp loại) và I hiện là "Số lần làm"
  if (col5 !== "Loại bài" || col6 !== "Chủ đề" || !isScoreHeader(col7) || col8 !== "Xếp loại" || col9 !== "Số lần làm") {
    return;
  }

  sh.insertColumnBefore(9);
  sh.getRange(1, 1, 1, 11).setValues([[
    "ID", "Họ tên", "Trường", "Lớp",
    "Loại bài", "Chủ đề", "Điểm", "Xếp loại", "Kết quả", "Số lần làm", "Thời gian bắt đầu làm bài"
  ]]);
  sh.getRange(1, 1, 1, 11).setFontWeight("bold");

  if (lastRow > 1) {
    var scoreVals = sh.getRange(2, 7, lastRow - 1, 1).getValues(); // G - Điểm
    var resultVals = [];
    for (var i = 0; i < scoreVals.length; i++) {
      resultVals.push([computeResultText("", scoreVals[i][0])]);
    }
    sh.getRange(2, 9, resultVals.length, 1).setValues(resultVals); // I - Kết quả
  }
}

// ======================================================
// XÁC ĐỊNH MÀU TÔ DÒNG THEO XẾP LOẠI / KẾT QUẢ
// Ưu tiên xếp loại cụ thể (chỉ có ở Kiểm tra khi Đạt); nếu không có
// xếp loại thì dựa vào Kết quả Đạt/Chưa đạt (áp dụng cho cả Ôn tập).
// Trả về null nếu không xác định được (không tô màu / bỏ màu cũ).
// ======================================================
function getRowHighlightColor(classification, resultText) {
  var xl = String(classification || "").trim();
  var kq = String(resultText || "").trim();
  if (xl === "Xuất sắc") return "#FFE699"; // vàng gold
  if (xl === "Giỏi") return "#C6E0B4";     // xanh lá
  if (xl === "Khá") return "#BDD7EE";      // xanh dương
  if (kq === "Chưa đạt") return "#F4CCCC"; // đỏ nhạt
  if (kq === "Đạt") return "#E2EFDA";      // xanh lá rất nhạt (Đạt nhưng không có xếp loại cụ thể, VD Ôn tập)
  return null; // không xác định -> không tô màu
}

// ======================================================
// TÔ MÀU LẠI TOÀN BỘ DÒNG DỮ LIỆU CŨ (chạy tay 1 lần)
// Vào Apps Script editor -> chọn hàm "backfillAllRowColors" trong danh
// sách hàm cạnh nút ▶ Run -> bấm Run. Chỉ cần chạy 1 lần cho dữ liệu
// đã có sẵn; các dòng mới sau này tự được tô màu ngay khi ghi.
// ======================================================
function backfillAllRowColors() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  for (var s = 0; s < sheets.length; s++) {
    var sh = sheets[s];
    var lastRow = sh.getLastRow();
    var lastCol = sh.getLastColumn();
    if (lastRow < 2 || lastCol < 9) continue;

    var header = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    var col8 = String(header[7] || "").trim(); // H - Xếp loại
    var col9 = String(header[8] || "").trim(); // I - Kết quả
    // Chỉ áp dụng cho sheet đã đúng cấu trúc mới (có đủ 2 cột này)
    if (col8 !== "Xếp loại" || col9 !== "Kết quả") continue;

    var data = sh.getRange(2, 8, lastRow - 1, 2).getValues(); // H, I
    for (var i = 0; i < data.length; i++) {
      var color = getRowHighlightColor(data[i][0], data[i][1]);
      sh.getRange(2 + i, 1, 1, lastCol).setBackground(color);
    }
  }
}

// ======================================================
// LÀM SẠCH TÊN SHEET
// ======================================================
function sanitizeSheetName(name) {
  var base = String(name || "").trim();
  if (!base) {
    base = "Chưa rõ trường";
  }
  // Các ký tự không được phép trong tên Sheet:
  // : \ / ? * [ ]
  base = base.replace(/[:\\\/?*\[\]]/g, " ");
  base = base
    .replace(/\s+/g, " ")
    .trim();
  if (!base) {
    base = "Chưa rõ trường";
  }
  return base.substring(0, 100);
}

// ======================================================
// CHUẨN HÓA TEXT ĐỂ SO SÁNH
// ======================================================
function normalizeText(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}


// ======================================================
// SỬA DỮ LIỆU CŨ (chạy tay 1 lần): chuyển cột A..F (ID, Họ tên, Trường, Lớp,
// Loại bài, Chủ đề) về dạng VĂN BẢN để lớp như "4/6" không còn là ngày.
// Vào Apps Script editor -> chọn hàm "fixTextColumnsAllSheets" -> Run.
// Hàm chỉ sửa các sheet đã có đủ tiêu đề cấu trúc 11 cột.
// ======================================================
function fixTextColumnsAllSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheets = ss.getSheets();
  var fixed = [];
  for (var s = 0; s < sheets.length; s++) {
    var sh = sheets[s];
    var lastRow = sh.getLastRow();
    if (lastRow < 2 || sh.getLastColumn() < 9) continue;
    var header = sh.getRange(1, 1, 1, 9).getValues()[0];
    if (
      String(header[3] || "").trim() !== "Lớp" ||
      String(header[7] || "").trim() !== "Xếp loại" ||
      String(header[8] || "").trim() !== "Kết quả"
    ) continue;
    var rng = sh.getRange(2, 1, lastRow - 1, 6);
    var shown = rng.getDisplayValues();   // đúng chữ đang hiển thị, ví dụ "4/6"
    rng.setNumberFormat("@");             // đặt định dạng văn bản TRƯỚC
    rng.setValues(shown);                 // rồi ghi lại -> giữ nguyên là chữ
    fixed.push(sh.getName());
  }
  console.log("Đã sửa các sheet: " + fixed.join(", "));
}


