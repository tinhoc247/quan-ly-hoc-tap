// ======================================================
// v8: DÒNG DỮ LIỆU CUỐI THẬT SỰ (cột A hoặc B có chữ).
// getLastRow() tính cả ô có công thức/ArrayFormula trả về rỗng -> bài mới bị ghi
// cách xa, để lại nhiều dòng trắng. Hàm này dò ngược từ getLastRow().
// ======================================================
function shortKey_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text), Utilities.Charset.UTF_8);
  var hex = "";
  for (var i = 0; i < bytes.length; i++) hex += ("0" + (bytes[i] & 0xff).toString(16)).slice(-2);
  return "auto:" + hex.substring(0, 32); // ngắn gọn, đủ duy nhất, nằm trong giới hạn 250 ký tự của cache
}

function getLastDataRow_(sh) {
  var last = sh.getLastRow();
  if (last < 1) return 0;
  var vals = sh.getRange(1, 1, last, 2).getValues();
  for (var i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0]).trim() !== "" || String(vals[i][1]).trim() !== "") return i + 1;
  }
  return 0;
}

