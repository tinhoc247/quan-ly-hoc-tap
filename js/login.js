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

// v1.0.69: ĐĂNG NHẬP NHANH. Trước đây giáo viên (tên không có trong Danh sách user) phải hỏi TẤT CẢ Apps Script rồi mới mở phiên,
// mỗi link chết còn bị chờ 15 giây x2 (tự thử lại). Nay: (1) nhớ Danh sách user + các workspace lần trước của giáo viên trong máy,
// hỏi thẳng các link đó; (2) mở phiên ngay khi từng link trả lời (không đợi link chậm nhất); (3) link chết chờ tối đa 10 giây, không thử lại.
// Workspace mới được quản lý khác phân công vẫn tự thêm sau khi vào (refreshWorkspaces chạy nền).
var UC_KEY = "ketqua_users_cache", WC_PREFIX = "ketqua_wscache:";
function ucGet(){ try { var j = JSON.parse(localStorage.getItem(UC_KEY) || "null"); return j && Array.isArray(j.users) && j.users.length ? j.users : null; } catch (e) { return null; } }
function ucSet(u){ try { localStorage.setItem(UC_KEY, JSON.stringify({ t: Date.now(), users: u })); } catch (e) {} }
function wcGet(t){ try { var a = JSON.parse(localStorage.getItem(WC_PREFIX + t) || "null"); return Array.isArray(a) ? a.filter(function(w){ return w && validLink(w.link) && w.role === "teacher"; }) : []; } catch (e) { return []; } }
function wcSet(t, list){ try { localStorage.setItem(WC_PREFIX + t, JSON.stringify(list.filter(function(w){ return w.role === "teacher"; }).map(function(w){ return { label: w.label, link: w.link, role: w.role }; }))); } catch (e) {} }

qs("loginForm").addEventListener("submit", function(ev){
  ev.preventDefault();
  var ten = qs("loginName").value.trim();
  if (!ten) { qs("loginMsg").textContent = "Vui lòng nhập tên."; return; }
  qs("loginBtn").disabled = true; qs("loginBtn").textContent = "⏳ Đang kiểm tra...";
  qs("loginMsg").textContent = "";
  var t = fold(ten), hint = "", scanned = false;

  function login(users, useCache){
    var mine = users.filter(function(u){ return fold(u.ten) === t; })[0];
    function idOf(l){ var m = String(l||"").match(/\/s\/([^\/]+)\/exec/); return m ? m[1] : ""; }
    var infos = [], sidBy = {}; // cùng 1 link Apps Script chỉ mở phiên 1 lần (tránh 2 mã phiên ghi đè nhau)
    function startSid(w){
      if (!sidBy[w.link]) sidBy[w.link] = scriptCall(w.link, ten, { action:"appSessionStart" }, 15000).then(function(r){ return r && r.status === "ok" && r.sid ? r.sid : ""; }).catch(function(){ return ""; });
    }
    function ask(u, diag, ms){
      return scriptCall(u.link, ten, { action:"appWhoAmI" }, ms || 15000, { noRetry:true })
        .then(function(r){
          if (r && r.status === "ok" && r.role) { var w = { label: u.ten + (u.team ? " - " + u.team : ""), link: u.link, role: r.role, ver: r.version || "cũ" }; startSid(w); return w; } // mở phiên ngay, không đợi các link khác
          if (diag) {
            if (!r || r.status !== "ok") infos.push(/permission/i.test((r && r.message) || "") ? "Apps Script chưa được cấp quyền đọc sheet Danh sách user. Trong trình soạn Apps Script: chọn hàm authorizeApp → Run → Review permissions → Allow, rồi Deploy → New version." : "Apps Script báo: " + ((r && r.message) || "không rõ") + " (thường do chưa dán Code.gs mới và Deploy New version).");
            else if (r.error) infos.push(/permission/i.test(r.error) ? "Code.gs v" + (r.version||"?") + " chưa được cấp quyền đọc sheet Danh sách user. Trong trình soạn Apps Script: chọn hàm authorizeApp → Run → Review permissions → Allow, rồi Deploy → New version." : "Code.gs v" + (r.version||"?") + " lỗi khi đọc sheet Danh sách user: " + r.error + " (hãy chạy thử hàm appWhoAmI/doGet trong trình soạn Apps Script để cấp quyền).");
            else infos.push("Code.gs v" + (r.version||"?") + " không nhận ra bạn là chủ link này: script thấy ID \"" + (r.self||"") + "\", sheet ghi ID \"" + idOf(u.link) + "\" (khác nhau -> điền ID đúng vào APP_SELF_DEPLOYMENT_ID).");
          }
          return null;
        })
        .catch(function(e){ if (diag) infos.push("Không gọi được Apps Script (" + (e.message || e) + "). Kiểm tra Deploy: Execute as Me, Who has access: Anyone."); return null; });
    }
    function scan(arr, ms, w0){
      return Promise.all(arr.map(function(u){ return ask(u, false, ms); })).then(function(list){ list = list.filter(Boolean); if (w0) list.unshift(w0); return list; });
    }
    // 1) Tên có trong Danh sách user -> thử link của chính tên đó trước
    var first = mine ? ask(mine, true, 12000) : Promise.resolve(null);
    return first.then(function(w){
      if (w && w.role === "manager") return [w];
      if (mine && !w) hint = "Tên có trong danh sách nhưng đăng nhập quản lý thất bại: " + infos.join(" ") + " ";
      var others = users.filter(function(u){ return !mine || u.link !== mine.link; });
      // 2) Giáo viên đã vào máy này trước đó: chỉ hỏi các link đã biết (nhanh); các quản lý mới được thêm ở bước làm mới nền
      var known = {}; if (useCache) wcGet(t).forEach(function(c){ known[c.link] = 1; });
      var cachedUsers = others.filter(function(u){ return known[u.link]; });
      if (cachedUsers.length) return scan(cachedUsers, 10000, w).then(function(list){
        if (list.length) return list;
        scanned = true; return scan(others, 10000, w); // link nhớ không còn dùng được -> dò đầy đủ
      });
      // 3) Chưa có gì được nhớ: dò Apps Script của các user khác
      scanned = true; return scan(others, 10000, w);
    }).then(function(list){
      if (!list.length) return { list: list, hint: hint, mine: mine };
      return Promise.all(list.map(function(w){ return sidBy[w.link].then(function(sid){ if (sid) w.sid = sid; }); })).then(function(){ return { list: list, hint: hint, mine: mine }; });
    });
  }

  var cache = ucGet(), live = false;
  var usersP = cache ? Promise.resolve(cache) : readUsers().then(function(u){ live = true; ucSet(u); return u; });
  usersP.then(function(users){
    var inList = users.some(function(u){ return fold(u.ten) === t; });
    // Danh sách nhớ trong máy chưa có tên này (vd vừa thêm quản lý mới) -> đọc lại danh sách thật trước khi kết luận
    if (cache && !inList && wcGet(t).length === 0) return readUsers().then(function(u){ live = true; ucSet(u); return login(u, false); });
    return login(users, true).then(function(res){
      if (res.list.length || live) return res;
      return readUsers().then(function(u){ live = true; ucSet(u); return login(u, false); }); // danh sách nhớ có thể cũ -> thử lại với danh sách thật
    });
  }).then(function(res){
    var list = res.list;
    if (!list.length) { qs("loginMsg").textContent = "❌ " + (res.hint || ("Không tìm thấy tên \"" + ten + "\" trong danh sách. Kiểm tra lại chính tả.")); return; }
    AUTH = { ten: ten, workspaces: list, ws: 0 };
    saveAuth();
    wcSet(t, list);
    // Vừa dò đầy đủ rồi thì khỏi làm mới nền ngay; còn đi đường tắt thì để trang kế tiếp tự dò thêm workspace mới ở nền
    if (scanned) { try { sessionStorage.setItem("ketqua_wsck:" + t, String(Date.now())); } catch (e) {} }
    try { localStorage.setItem("ketqua_login_evt", JSON.stringify({ ten: ten, t: Date.now() })); } catch (e) {} // báo cho các tab khác của trình duyệt này biết để tự kiểm tra phiên
    location.href = nextPage;
  }).catch(function(err){ qs("loginMsg").textContent = "⚠️ " + (err.message || err); })
    .then(function(){ qs("loginBtn").disabled = false; qs("loginBtn").textContent = "✅ Vào hệ thống"; });
});
