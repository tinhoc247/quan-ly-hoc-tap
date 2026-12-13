// ---- v1.0.23: MỖI TÊN ĐĂNG NHẬP CHỈ CÓ 1 PHIÊN: đăng nhập mới đá phiên cũ ----
// appSessionStart (khi đăng nhập) cấp mã phiên "sid" mới và ghi đè mã cũ; mọi request sau đó gửi kèm sid.
// Phiên cũ có sid không khớp -> nhận code "session" và giao diện tự đăng xuất. Chưa từng có phiên nào -> cho qua (tương thích bản cũ).
function sessKey_(ten) { return "SESS_" + foldName_(ten); }
function sessStored_(ten) {
  var key = sessKey_(ten), cache = null, v = null;
  try { cache = CacheService.getScriptCache(); v = cache.get(key); } catch (e) {}
  if (v) return v === "-" ? "" : v; // "-" = đã kiểm tra: tên này chưa có phiên (đỡ đọc Properties mỗi request)
  try {
    v = PropertiesService.getScriptProperties().getProperty(key);
    if (cache) cache.put(key, v || "-", v ? 21600 : 300);
  } catch (e2) {}
  return v || "";
}
function appSessionStart_(ten) {
  var sid = Utilities.getUuid().replace(/-/g, ""), key = sessKey_(ten);
  try { PropertiesService.getScriptProperties().setProperty(key, sid); }
  catch (e0) { return { status: "error", message: "Không ghi được phiên: " + String(e0 && e0.message || e0) }; } // trả lỗi JSON, không để văng ngoại lệ
  try { CacheService.getScriptCache().put(key, sid, 21600); } catch (e) {}
  return { status: "ok", sid: sid };
}
// Trả về đối tượng lỗi nếu phiên này đã bị đá; null nếu hợp lệ. Lỗi hệ thống (hạn mức...) -> cho qua, không khóa nhầm người dùng.
function sessionCheck_(ten, sid) {
  try {
    var cur = sessStored_(ten);
    if (!cur || String(sid || "") === cur) return null;
    return { status: "error", code: "session", message: "Tài khoản này vừa được đăng nhập ở nơi khác nên phiên này đã bị đăng xuất." };
  } catch (e) { return null; }
}
