"use strict";
// Trang đăng nhập (index.html): kiểm tra tên trong Danh sách user rồi hỏi Apps Script xem là quản lý hay giáo viên
if (qs("webVer")) qs("webVer").textContent = "Phiên bản web v" + WEB_VERSION;
var nextPage = safeNext(new URLSearchParams(location.search).get("next"));
loadAuth();
if (AUTH && AUTH.ten && AUTH.workspaces && !/[?&](expired|kicked|blocked)=1/.test(location.search)) location.replace(nextPage);

function showLogin(msg){
  qs("loginMsg").textContent = msg || "";
  qs("loginBtn").disabled = false; qs("loginBtn").textContent = "Vào hệ thống";
  setTimeout(function(){ qs("loginName").focus(); }, 50);
}
if (/[?&]blocked=1/.test(location.search)) showLogin("Tài khoản này đã bị quản lý chặn. Vui lòng liên hệ quản lý.");
else if (/[?&]kicked=1/.test(location.search)) showLogin("Tài khoản này vừa được đăng nhập ở nơi khác (thiết bị hoặc tab khác) nên phiên này đã bị đăng xuất. Mỗi tài khoản chỉ dùng được ở 1 nơi tại một thời điểm.");
else if (/[?&]expired=1/.test(location.search)) showLogin("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");

// v1.0.69: ĐĂNG NHẬP NHANH. Trước đây giáo viên (tên không có trong Danh sách user) phải hỏi TẤT CẢ Apps Script rồi mới mở phiên,
// mỗi link chết còn bị chờ 15 giây x2 (tự thử lại). Nay: (1) nhớ Danh sách user + các workspace lần trước của giáo viên trong máy,
// hỏi thẳng các link đó; (2) mở phiên ngay khi từng link trả lời (không đợi link chậm nhất); (3) link chết chờ tối đa 10 giây, không thử lại.
// Workspace mới được quản lý khác phân công vẫn tự thêm sau khi vào (refreshWorkspaces chạy nền).
var UC_KEY = "ketqua_users_cache", WC_PREFIX = "ketqua_wscache:";
function ucGet(){ try { var j = JSON.parse(localStorage.getItem(UC_KEY) || "null"); return j && Array.isArray(j.users) && j.users.length ? j.users : null; } catch (e) { return null; } }
function ucSet(){}
function wcGet(t){ try { var a = JSON.parse(localStorage.getItem(WC_PREFIX + t) || "null"); return Array.isArray(a) ? a.filter(function(w){ return w && validLink(w.link) && w.role === "teacher"; }) : []; } catch (e) { return []; } }
function wcSet(t, list){ try { localStorage.setItem(WC_PREFIX + t, JSON.stringify(list.filter(function(w){ return w.role === "teacher"; }).map(function(w){ return { label: w.label, link: w.link, role: w.role, ver: w.ver }; }))); } catch (e) {} }

// v1.0.94: đọc sẵn Danh sách user ngay khi mở trang (chỉ cho máy chưa từng đăng nhập giáo viên), bấm nút là có ngay
var usersEarly = null;
try { if (!Object.keys(localStorage).some(function(k){ return k.indexOf(WC_PREFIX) === 0; })) usersEarly = readUsers().catch(function(){ return null; }); } catch (e) {}

// v1.0.100: KHÔNG ĐỢI LINK CHẬM NHẤT. Khi đã có ít nhất 1 workspace giáo viên, chỉ chờ các link còn lại thêm GRACE_MS rồi vào luôn;
// link trả lời muộn được trang kế tiếp tự thêm ở nền (refreshWorkspaces). Đăng nhập quản lý vẫn đợi đủ.
var GRACE_MS = 2500;
function gather(tasks, first){
  return new Promise(function(resolve){
    var out = [], left = tasks.length, timer = null, done = false;
    function end(){
      if (done) return; done = true; clearTimeout(timer);
      var list = (first ? [first] : []).concat(out.filter(Boolean));
      resolve({ list: list, partial: left > 0 });
    }
    function arm(){
      var found = (first ? [first] : []).concat(out.filter(Boolean));
      if (timer || window.QLHT_FB || !found.length || !found.every(function(w){ return w.role === "teacher"; })) return;
      timer = setTimeout(end, GRACE_MS);
    }
    if (!left) return end();
    tasks.forEach(function(p, i){ p.then(function(x){ out[i] = x; left--; if (!left) end(); else arm(); }); });
    arm();
  });
}

// v1.0.94: giáo viên đã vào máy này -> mở phiên thẳng ở các link đã nhớ (1 lượt gọi thay vì 2).
// appSessionStart tự kiểm tra quyền / chặn. Không link nào được thì trả danh sách rỗng để đăng nhập theo cách đầy đủ.
function quickLogin(ten, t){
  var known = window.QLHT_FB ? [] : wcGet(t).filter(function(w){ return w.ver; });
  if (!known.length) return Promise.resolve({ list: [] });
  var blocked = "";
  return gather(known.map(function(w){
    return scriptCall(w.link, ten, { action:"appSessionStart" }, 10000, { noRetry:true }).then(function(r){
      if (r && r.status === "ok" && r.sid) { w.sid = r.sid; return w; }
      if (r && r.blocked) blocked = r.message;
      return null;
    }).catch(function(){ return null; });
  })).then(function(g){ return { list: g.list, partial: g.partial, blocked: blocked }; });
}

qs("loginForm").addEventListener("submit", function(ev){
  ev.preventDefault();
  var ten = qs("loginName").value.trim();
  if (!ten) { qs("loginMsg").textContent = "Vui lòng nhập tên."; return; }
  // v1.0.90: đăng nhập giáo viên (chỉ gõ tên) không được dùng lại token/danh sách còn sót của tài khoản quản lý trong tab này
  if (!window.QLHT_FB) { try { ["qlht_token","qlht_admin","qlht_users"].forEach(function(k){ sessionStorage.removeItem(k); }); } catch (e) {} }
  qs("loginBtn").disabled = true; qs("loginBtn").textContent = "⏳ Đang kiểm tra...";
  qs("loginMsg").textContent = "";
  var t = fold(ten), hint = "", scanned = false, partial = false;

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
            if (r && r.needFb) infos.push(r.message); // v1.0.90: tên này là quản lý -> phải đăng nhập bằng tài khoản
            else if (!r || r.status !== "ok") infos.push(/permission/i.test((r && r.message) || "") ? "Apps Script chưa được cấp quyền đọc sheet Danh sách user. Trong trình soạn Apps Script: chọn hàm authorizeApp → Run → Review permissions → Allow, rồi Deploy → New version." : "Apps Script báo: " + ((r && r.message) || "không rõ") + " (thường do chưa dán Code.gs mới và Deploy New version).");
            else if (r.error) infos.push(/permission/i.test(r.error) ? "Code.gs v" + (r.version||"?") + " chưa được cấp quyền đọc sheet Danh sách user. Trong trình soạn Apps Script: chọn hàm authorizeApp → Run → Review permissions → Allow, rồi Deploy → New version." : "Code.gs v" + (r.version||"?") + " lỗi khi đọc sheet Danh sách user: " + r.error + " (hãy chạy thử hàm appWhoAmI/doGet trong trình soạn Apps Script để cấp quyền).");
            else { // v1.0.96: thông báo ngắn, đúng nguyên nhân, mỗi ý một dòng
              var id = idOf(u.link), cut = function(x){ return x ? x.slice(0,8) + "…" + x.slice(-6) : "(trống)"; };
              infos.push((r.self || "") !== id
                ? "Mã link không khớp (Code.gs v" + (r.version||"?") + ").\n• Apps Script: " + cut(r.self) + "\n• Trong hồ sơ: " + cut(id) + "\nCách sửa: chép mã đúng của link vào APP_SELF_DEPLOYMENT_ID, rồi Deploy → New version."
                : "Apps Script chưa nhận tên này là chủ link.\nCách sửa: trong sheet Danh sách user, kiểm tra dòng của bạn: cột “Tên” đúng với họ tên đăng ký, cột “Link” đúng link /exec đang dùng. Đợi 1 phút rồi đăng nhập lại.");
            }
          }
          return null;
        })
        .catch(function(e){ if (diag) infos.push("Không gọi được Apps Script (" + (e.message || e) + "). Kiểm tra Deploy: Execute as Me, Who has access: Anyone."); return null; });
    }
    function scan(arr, ms, w0){
      return gather(arr.map(function(u){ return ask(u, false, ms); }), w0).then(function(g){ if (g.partial) partial = true; return g.list; });
    }
    // 1) Tên có trong Danh sách user -> thử link của chính tên đó trước
    if (mine && window.QLHT_FB) startSid(mine); // quản lý: mở phiên song song với kiểm tra vai trò
    var first = mine ? ask(mine, true, 12000) : Promise.resolve(null);
    return first.then(function(w){
      // v1.0.98: 1 tên có nhiều link -> quản lý vào được tất cả, đổi bằng ô chọn trên thanh đầu trang
      if (w && w.role === "manager") return scan(users.filter(function(u){ return fold(u.ten) === t && u.link !== mine.link; }), 12000)
        .then(function(l){ return [w].concat(l.filter(function(x){ return x.role === "manager"; })); });
      if (mine && !w) hint = "Chưa đăng nhập được quyền quản lý.\n" + infos.join("\n");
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

  var cache = null, live = false;
  try { localStorage.removeItem(UC_KEY); } catch (e) {}
  function full(){
  var early = window.QLHT_FB ? null : usersEarly; usersEarly = null;
  var usersP = cache ? Promise.resolve(cache) : (early || Promise.resolve(null)).then(function(u){ return u || readUsers(); }).then(function(u){ live = true; ucSet(u); return u; });
  return usersP.then(function(users){
    var inList = users.some(function(u){ return fold(u.ten) === t; });
    // Danh sách nhớ trong máy chưa có tên này (vd vừa thêm quản lý mới) -> đọc lại danh sách thật trước khi kết luận
    if (cache && !inList && wcGet(t).length === 0) return readUsers().then(function(u){ live = true; ucSet(u); return login(u, false); });
    return login(users, true).then(function(res){
      if (res.list.length || live) return res;
      return readUsers().then(function(u){ live = true; ucSet(u); return login(u, false); }); // danh sách nhớ có thể cũ -> thử lại với danh sách thật
    });
  });
  }
  quickLogin(ten, t).then(function(q){
    if (q.list.length) return q;
    if (q.blocked) return { list: [], hint: q.blocked };
    return full();
  }).then(function(res){
    var list = res.list;
    if (res.partial) partial = true;
    if (!list.length) { qs("loginMsg").textContent = "❌ " + (res.hint || ("Không tìm thấy tên \"" + ten + "\" trong danh sách. Kiểm tra lại chính tả.")); return; }
    AUTH = { ten: ten, workspaces: list, ws: 0 };
    saveAuth();
    // Còn link chưa kịp trả lời: giữ lại các link đã nhớ để lần sau vẫn hỏi
    var got = {}; list.forEach(function(w){ got[w.link] = 1; });
    wcSet(t, partial ? list.concat(wcGet(t).filter(function(w){ return !got[w.link]; })) : list);
    // Vừa dò đầy đủ rồi thì khỏi làm mới nền ngay; còn đi đường tắt thì để trang kế tiếp tự dò thêm workspace mới ở nền
    if (partial) { try { sessionStorage.removeItem("ketqua_wsck:" + t); } catch (e) {} }
    else if (scanned) { try { sessionStorage.setItem("ketqua_wsck:" + t, String(Date.now())); } catch (e) {} }
    try { localStorage.setItem("ketqua_login_evt", JSON.stringify({ ten: ten, t: Date.now() })); } catch (e) {} // báo cho các tab khác của trình duyệt này biết để tự kiểm tra phiên
    location.href = nextPage;
  }).catch(function(err){ qs("loginMsg").textContent = "⚠️ " + (err.message || err); })
    .then(function(){ qs("loginBtn").disabled = false; qs("loginBtn").textContent = "Vào hệ thống"; });
});
