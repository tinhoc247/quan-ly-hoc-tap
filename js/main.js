"use strict";
// Khởi động trang (nạp cuối cùng). Chưa đăng nhập -> về index.html.
loadAuth();
if (AUTH && AUTH.ten && AUTH.workspaces) enterApp();
else location.replace("index.html?next=" + encodeURIComponent(curPageFile()));
