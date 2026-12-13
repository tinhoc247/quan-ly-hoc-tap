// ---- ĐĂNG NHẬP & PHÂN QUYỀN (không cần mã bí mật, không cần máy chủ riêng) ----
// Mọi request gửi kèm "ten" (tên đăng nhập). Apps Script tự xác định vai trò:
//   manager = tên có trong sheet "Danh sách user" ở dòng mà cột Link chính là link Apps Script NÀY
//   teacher = tên có trong cột "Giáo viên phụ trách" của _HOC_SINH, hoặc trong sheet _PHAN_CONG
// Sai tên => không đọc/ghi được gì.
var USERS_SHEET_ID = "1LFj0N0SXjWMfWGZbJFYgVyM89vaXuR3RZV9I97cVUwM"; // sheet "Danh sách user"
var USERS_SHEET_GID = 0;                                              // tab chứa cột Tên + Link
// Chỉ điền nếu ScriptApp.getService().getUrl() không khớp link trong sheet (ID giữa /s/ và /exec):
var APP_SELF_DEPLOYMENT_ID = "";

// CHẠY 1 LẦN trong trình soạn Apps Script (chọn hàm authorizeApp -> Run -> Review permissions -> Allow)
// để cấp quyền đọc sheet "Danh sách user". Sau đó Deploy -> New version. Xem Execution log để biết kết quả.
function authorizeApp() {
  // Mở thẳng sheet Danh sách user: bước này làm Google hiện hộp xin quyền (Review permissions -> Allow).
  var ss = SpreadsheetApp.openById(USERS_SHEET_ID);
  Logger.log("Đã mở được sheet: " + ss.getName());
  Logger.log("Phiên bản Code.gs: " + GS_VERSION);
  // Trong trình soạn, ScriptApp.getService().getUrl() thường rỗng — không sao, app sẽ báo ID thật khi đăng nhập.
  Logger.log("ID deploy (trong trình soạn): " + (selfDeploymentId_() || "(rỗng - bình thường)"));
}

// Bỏ dấu + thường + gộp khoảng trắng: "Nguyễn Văn A" == "nguyen van a"
function foldName_(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D").trim().toLowerCase().replace(/\s+/g, " ");
}
// Ô "Giáo viên phụ trách" có thể ghi nhiều người, cách nhau bởi , ; / hoặc xuống dòng
function splitTeachers_(cell) {
  return String(cell || "").split(/[,;\/\n]+/).map(foldName_).filter(Boolean);
}
function deploymentId_(url) {
  var m = String(url || "").match(/\/s\/([^\/]+)\/exec/);
  return m ? m[1] : "";
}
function selfDeploymentId_() {
  if (APP_SELF_DEPLOYMENT_ID) return APP_SELF_DEPLOYMENT_ID;
  try { return deploymentId_(ScriptApp.getService().getUrl()); } catch (e) { return ""; }
}
// Tên các user (đã bỏ dấu) sở hữu link Apps Script này
function ownerNames_() {
  var me = selfDeploymentId_();
  if (!me) return [];
  var cache = CacheService.getScriptCache(), key = "owners_" + me, hit = cache.get(key);
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var out = [];
  var sh = SpreadsheetApp.openById(USERS_SHEET_ID).getSheets().filter(function (s) { return s.getSheetId() === USERS_SHEET_GID; })[0];
  if (sh && sh.getLastRow() >= 2) {
    var vals = sh.getDataRange().getDisplayValues();
    var head = vals[0].map(foldName_), iTen = head.indexOf("ten"), iLink = head.indexOf("link");
    if (iTen > -1 && iLink > -1) {
      vals.slice(1).forEach(function (r) {
        if (deploymentId_(String(r[iLink]).trim()) === me && String(r[iTen]).trim()) out.push(foldName_(r[iTen]));
      });
    }
  }
  cache.put(key, JSON.stringify(out), 60);
  return out;
}
// ---- v1.0.10: SỐ PHIÊN BẢN DỮ LIỆU (giúp giao diện biết khi nào cần tải lại, và làm mới bộ nhớ phân quyền) ----
// Mỗi thao tác ghi của app (học sinh, phân công, giáo viên) tăng số này lên 1. Ghi tay trực tiếp vào sheet thì không tăng,
// nhưng giao diện vẫn tự tải đầy đủ định kỳ nên chỉ chậm hơn một chút.
var DATAVER_CACHE_ = null;
function dataVer_() {
  if (DATAVER_CACHE_ !== null) return DATAVER_CACHE_;
  var v = null, cache = null;
  try { cache = CacheService.getScriptCache(); v = cache.get("DATA_VER"); } catch (e) {}
  if (v === null) { // chưa có trong bộ nhớ đệm mới đọc Properties (hạn mức đọc/ghi theo ngày)
    try {
      v = PropertiesService.getScriptProperties().getProperty("DATA_VER") || "0";
      if (cache) cache.put("DATA_VER", v, 600);
    } catch (e2) { v = "0"; }
  }
  DATAVER_CACHE_ = v;
  return v;
}
function bumpDataVer_() {
  var v = String((parseInt(dataVer_(), 10) || 0) + 1);
  try { PropertiesService.getScriptProperties().setProperty("DATA_VER", v); } catch (e) {}
  try { CacheService.getScriptCache().put("DATA_VER", v, 600); } catch (e2) {}
  DATAVER_CACHE_ = v;
  return v;
}

// Nhớ kết quả phân quyền 60 giây (khóa gồm số phiên bản dữ liệu nên đổi phân công là có hiệu lực ngay).
function authCacheGet_(key) {
  try { var h = CacheService.getScriptCache().get(key + ":" + dataVer_()); return h === null ? null : JSON.parse(h); } catch (e) { return null; }
}
function authCachePut_(key, val) {
  try { CacheService.getScriptCache().put(key + ":" + dataVer_(), JSON.stringify(val), 60); } catch (e) {}
}

// Trả về "manager" | "teacher" | ""
function appRoleOf_(ten) {
  var t = foldName_(ten);
  if (!t) return "";
  if (ownerNames_().indexOf(t) > -1) return "manager";
  var hit = authCacheGet_("role:" + t);
  if (hit === "teacher") return "teacher";
  var isT = appRosterRows_().some(function (r) { return splitTeachers_(r.teacher).indexOf(t) > -1; }) ||
    appExtraAssign_().some(function (e) { return splitTeachers_(e.teacher).indexOf(t) > -1; }) || subActive_(t).length > 0;
  if (isT) authCachePut_("role:" + t, "teacher"); // chỉ nhớ kết quả "có quyền"; chưa có quyền thì luôn kiểm tra lại
  return isT ? "teacher" : "";
}
// Các lớp mà giáo viên này phụ trách: { "trường|lớp": true }
function teacherClassSet_(teacher) {
  var t = foldName_(teacher), set = {};
  if (!t) return set;
  var hit = authCacheGet_("cls:" + t);
  if (hit && typeof hit === "object") return hit;
  appRosterRows_().forEach(function (r) {
    if (r.school && r.cls && splitTeachers_(r.teacher).indexOf(t) > -1) set[r.school + "|" + normalizeText(r.cls)] = true;
  });
  appExtraAssign_().forEach(function (e) {
    if (splitTeachers_(e.teacher).indexOf(t) > -1) set[e.school + "|" + normalizeText(e.cls)] = true;
  });
  subActive_(t).forEach(function (s) { set[s.school + "|" + normalizeText(s.cls)] = true; });
  authCachePut_("cls:" + t, set);
  return set;
}

