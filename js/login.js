"use strict";
// Trang đăng nhập (index.html): kiểm tra tên trong Danh sách user rồi hỏi Apps Script xem là quản lý hay giáo viên
if (qs("webVer")) qs("webVer").textContent = "Phiên bản web v" + WEB_VERSION;
var nextPage = safeNext(new URLSearchParams(location.search).get("next"));
loadAuth();
if (AUTH && AUTH.ten && AUTH.workspaces && !/[?&](expired|kicked)=1/.test(location.search)) location.replace(nextPage);

function showLogin(msg){
  qs("loginMsg").textContent = msg || "";
  qs("loginBtn").disabled = false; qs("loginBtn").textContent = "✅ Vào hệ thống";
  setTimeout(function(){ qs("loginName").focus(); }, 50);
}
if (/[?&]kicked=1/.test(location.search)) showLogin("Tài khoản này vừa được đăng nhập ở nơi khác (thiết bị hoặc tab khác) nên phiên này đã bị đăng xuất. Mỗi tài khoản chỉ dùng được ở 1 nơi tại một thời điểm.");
else if (/[?&]expired=1/.test(location.search)) showLogin("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");

qs("loginForm").addEventListener("submit", function(ev){
  ev.preventDefault();
  var ten = qs("loginName").value.trim();
  if (!ten) { qs("loginMsg").textContent = "Vui lòng nhập tên."; return; }
  qs("loginBtn").disabled = true; qs("loginBtn").textContent = "⏳ Đang kiểm tra...";
  qs("loginMsg").textContent = "";
  var t = fold(ten), hint = "";
  readUsers().then(function(users){
    var mine = users.filter(function(u){ return fold(u.ten) === t; })[0];
    function idOf(l){ var m = String(l||"").match(/\/s\/([^\/]+)\/exec/); return m ? m[1] : ""; }
    var infos = [];
    function ask(u, diag){
      return scriptCall(u.link, ten, { action:"appWhoAmI" }, 15000)
        .then(function(r){
          if (r && r.status === "ok" && r.role) return { label: u.ten + (u.team ? " - " + u.team : ""), link: u.link, role: r.role, ver: r.version || "cũ" };
          if (diag) {
            if (!r || r.status !== "ok") infos.push(/permission/i.test((r && r.message) || "") ? "Apps Script chưa được cấp quyền đọc sheet Danh sách user. Trong trình soạn Apps Script: chọn hàm authorizeApp → Run → Review permissions → Allow, rồi Deploy → New version." : "Apps Script báo: " + ((r && r.message) || "không rõ") + " (thường do chưa dán Code.gs mới và Deploy New version).");
            else if (r.error) infos.push(/permission/i.test(r.error) ? "Code.gs v" + (r.version||"?") + " chưa được cấp quyền đọc sheet Danh sách user. Trong trình soạn Apps Script: chọn hàm authorizeApp → Run → Review permissions → Allow, rồi Deploy → New version." : "Code.gs v" + (r.version||"?") + " lỗi khi đọc sheet Danh sách user: " + r.error + " (hãy chạy thử hàm appWhoAmI/doGet trong trình soạn Apps Script để cấp quyền).");
            else infos.push("Code.gs v" + (r.version||"?") + " không nhận ra bạn là chủ link này: script thấy ID \"" + (r.self||"") + "\", sheet ghi ID \"" + idOf(u.link) + "\" (khác nhau -> điền ID đúng vào APP_SELF_DEPLOYMENT_ID).");
          }
          return null;
        })
        .catch(function(e){ if (diag) infos.push("Không gọi được Apps Script (" + (e.message || e) + "). Kiểm tra Deploy: Execute as Me, Who has access: Anyone."); return null; });
    }
    // 1) Tên có trong Danh sách user -> thử link của chính tên đó trước
    var first = mine ? ask(mine, true) : Promise.resolve(null);
    return first.then(function(w){
      if (w && w.role === "manager") return [w];
      if (mine && !w) hint = "Tên có trong danh sách nhưng đăng nhập quản lý thất bại: " + infos.join(" ") + " ";
      // 2) Tìm tên giáo viên trong Apps Script của các user khác
      return Promise.all(users.filter(function(u){ return !mine || u.link !== mine.link; }).map(function(u){ return ask(u, false); })).then(function(list){
        list = list.filter(Boolean); if (w) list.unshift(w); return list;
      });
    });
  }).then(function(list){
    if (!list.length) { qs("loginMsg").textContent = "❌ " + (hint || ("Không tìm thấy tên \"" + ten + "\" trong danh sách. Kiểm tra lại chính tả.")); return; }
    // Mở phiên mới ở từng Apps Script: phiên đang dùng ở nơi khác (nếu có) sẽ bị đăng xuất. Apps Script bản cũ không có -> bỏ qua.
    var sidBy = {}; // cùng 1 link Apps Script chỉ mở phiên 1 lần (tránh 2 mã phiên ghi đè nhau)
    list.forEach(function(w){
      if (!sidBy[w.link]) sidBy[w.link] = scriptCall(w.link, ten, { action:"appSessionStart" }, 15000).then(function(r){ return r && r.status === "ok" && r.sid ? r.sid : ""; }).catch(function(){ return ""; });
    });
    return Promise.all(list.map(function(w){
      return sidBy[w.link].then(function(sid){ if (sid) w.sid = sid; });
    })).then(function(){
      AUTH = { ten: ten, workspaces: list, ws: 0 };
      saveAuth();
      try { localStorage.setItem("ketqua_login_evt", JSON.stringify({ ten: ten, t: Date.now() })); } catch (e) {} // báo cho các tab khác của trình duyệt này biết để tự kiểm tra phiên
      location.href = nextPage;
    });
  }).catch(function(err){ qs("loginMsg").textContent = "⚠️ " + (err.message || err); })
    .then(function(){ qs("loginBtn").disabled = false; qs("loginBtn").textContent = "✅ Vào hệ thống"; });
});

