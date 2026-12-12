"use strict";
// Khởi động app (nạp cuối cùng)
loadAuth();
if (AUTH && AUTH.ten && AUTH.workspaces) enterApp(); else showLogin("");
