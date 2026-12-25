"use strict";
// Hằng số, trạng thái dùng chung
// Danh sách user (cột Tên + Link Apps Script). Sheet cần chia sẻ "Bất kỳ ai có đường liên kết - Người xem".
var USERS_SHEET_ID = "1LFj0N0SXjWMfWGZbJFYgVyM89vaXuR3RZV9I97cVUwM";
var USERS_SHEET_GID = "0";
var WEB_VERSION = "1.0.100"; // phiên bản giao diện web (khác với GS_VERSION của Apps Script); đổi mỗi lần cập nhật web
var LS_AUTH = "ketqua_auth"; // sessionStorage: đóng tab là phải đăng nhập lại
var AUTH = null; // { ten, role, workspaces:[{label, link, role}], ws:<chỉ số> }
var POLL_MS = 20000;      // Apps Script cũ (chưa có appPing): tải đầy đủ mỗi 20 giây
var PING_MS = 5000;       // Apps Script v1.0.10+: hỏi "có dữ liệu mới không?" (rất nhẹ) mỗi 5 giây
var MIN_FULL_MS = 10000;  // hai lần tự tải đầy đủ cách nhau ít nhất 10 giây
var FULL_REFRESH_MS = 60000; // ...và vẫn tải đầy đủ ít nhất mỗi 60 giây (bắt cả trường hợp sửa tay trực tiếp trong sheet)
var state = { school:"", cls:"", data:null, timer:null, editingId:"", fLoai:"", fChuDe:"", page:1, q:"", ps:"10", autoSize:15, sig:"", busy:false, pingSig:"", lastFull:0, noPing:false };

var SD = {}, noSD = false; // SD[trường] = { classes:[], byClass:{lớp: dữ liệu} }
