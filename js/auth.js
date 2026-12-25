"use strict";
// Trạng thái đăng nhập dùng chung cho mọi trang (đọc / ghi sessionStorage, vai trò, đăng xuất)
function loadAuth(){ try { AUTH = JSON.parse(sessionStorage.getItem(LS_AUTH) || "null"); } catch(e){ AUTH = null; } }
function saveAuth(){ try { sessionStorage.setItem(LS_AUTH, JSON.stringify(AUTH)); } catch(e){} }
function curWs(){ return AUTH && AUTH.workspaces[AUTH.ws]; }
function isManager(){ var w = curWs(); return !!w && w.role === "manager"; }

// Tên file trang hiện tại (vd "diem-danh.html"); dùng để quay lại đúng trang sau khi đăng nhập
function curPageFile(){ var m = location.pathname.match(/([^\/]+\.html)$/); return m ? m[1] : "ket-qua.html"; }
function safeNext(n){ return /^[a-z0-9-]+\.html$/i.test(String(n || "")) && n !== "index.html" ? n : "ket-qua.html"; }

var loggingOut = false;
// Xóa phiên và về trang đăng nhập. expired = true: phiên hết hạn / mất quyền; "kicked": tên này vừa đăng nhập ở nơi khác.
function logout(expired){
  if (loggingOut) return; loggingOut = true;
  AUTH = null;
  try { sessionStorage.removeItem(LS_AUTH); ["qlht_token","qlht_admin","qlht_users"].forEach(function(k){ sessionStorage.removeItem(k); }); } catch(e){}
  location.replace("index.html" + (expired === "blocked" ? "?blocked=1" : expired === "kicked" ? "?kicked=1&next=" + encodeURIComponent(curPageFile()) : expired ? "?expired=1&next=" + encodeURIComponent(curPageFile()) : ""));
}

// v1.0.92: TÀI KHOẢN BỊ QUẢN LÝ CHẶN: hộp thông báo đếm ngược 5 giây rồi tự đăng xuất (bấm nút để thoát ngay).
var blockedShown = false;
function blockedOut(msg){
  if (blockedShown || loggingOut) return; blockedShown = true;
  if (typeof busyHide === "function") busyHide();
  Array.prototype.forEach.call(document.querySelectorAll(".ui-dlg-bg"), function(el){ el.parentNode.removeChild(el); });
  var bg = document.createElement("div");
  bg.className = "ui-dlg-bg"; bg.style.zIndex = "99999";
  bg.innerHTML = "<div class='ui-dlg' role='alertdialog' aria-modal='true' aria-labelledby='blkT' aria-describedby='blkM'>" +
    "<h3 id='blkT'>Chú ý</h3><div class='ui-dlg-msg' id='blkM'></div><div class='ui-dlg-msg'>Tự động đăng xuất sau <b id='blkS'>5</b> giây.</div>" +
    "<div class='ui-dlg-btns'><button type='button'>Đăng xuất ngay</button></div></div>";
  bg.querySelector("#blkM").textContent = msg || "Tài khoản này đã bị quản lý chặn. Vui lòng liên hệ quản lý.";
  document.body.appendChild(bg);
  var end = Date.now() + 5000, timer = setInterval(tick, 250);
  function out(){
    clearInterval(timer);
    window.gLeaving = true; // bỏ qua câu hỏi "còn thay đổi chưa lưu" (tài khoản bị chặn thì không lưu được nữa)
    logout("blocked");
  }
  function tick(){
    var s = Math.ceil((end - Date.now()) / 1000);
    if (s <= 0) out(); else bg.querySelector("#blkS").textContent = s;
  }
  var btn = bg.querySelector("button");
  btn.addEventListener("click", out);
  btn.focus();
}

// v1.0.56: LÀM MỚI DANH SÁCH WORKSPACE (không cần đăng nhập lại).
// Trước đây danh sách workspace (mỗi quản lý = 1 Apps Script) chỉ dò MỘT LẦN lúc đăng nhập. Nếu giáo viên đã đăng nhập rồi mới
// được quản lý khác phân công, workspace đó không có trong phiên -> giáo viên không thấy lớp. Hàm này dò lại các Apps Script,
// THÊM workspace mới (mở phiên riêng cho workspace đó, không đá phiên các workspace cũ) và bỏ workspace đã mất quyền.
// force = true: bỏ qua giới hạn 3 phút (nút "Cập nhật lớp"). Trả về Promise<{added:[nhãn], removed:n}>.
var WS_REFRESHING = false;
function refreshWorkspaces(force){
  loadAuth();
  if (!AUTH || !AUTH.ten || !AUTH.workspaces || WS_REFRESHING) return Promise.resolve({ added: [], removed: 0 });
  if (AUTH.workspaces.some(function(w){ return w.role === "manager"; })) return Promise.resolve({ added: [], removed: 0 }); // quản lý không cần
  var ck = "ketqua_wsck:" + fold(AUTH.ten), last = 0;
  try { last = parseInt(sessionStorage.getItem(ck) || "0", 10) || 0; } catch (e) {}
  if (!force && Date.now() - last < 180000) return Promise.resolve({ added: [], removed: 0 });
  WS_REFRESHING = true;
  try { sessionStorage.setItem(ck, String(Date.now())); } catch (e) {}
  var ten = AUTH.ten, curLink = curWs() && curWs().link;
  return readUsers().then(function(users){
    var links = {}, uniq = users.filter(function(u){ if (links[u.link]) return false; links[u.link] = true; return true; });
    return Promise.all(uniq.map(function(u){
      return scriptCall(u.link, ten, { action:"appWhoAmI" }, 15000, { bg:true }).then(function(r){
        if (r && r.status === "ok" && r.role) return { label: u.ten + (u.team ? " - " + u.team : ""), link: u.link, role: r.role, ver: r.version || "cũ" };
        return { link: u.link, none: true, ok: !!(r && r.status === "ok") };
      }).catch(function(){ return { link: u.link, none: true, ok: false }; }); // lỗi mạng: KHÔNG coi là mất quyền
    }));
  }).then(function(res){
    loadAuth(); if (!AUTH) return { added: [], removed: 0 };
    var byLink = {}; res.forEach(function(x){ byLink[x.link] = x; });
    // v1.0.94: cập nhật số phiên bản Code.gs (đăng nhập nhanh dùng bản đã nhớ, có thể cũ)
    AUTH.workspaces.forEach(function(w){ var x = byLink[w.link]; if (x && x.ver) w.ver = x.ver; });
    saveAuth();
    function remember(){ try { localStorage.setItem("ketqua_wscache:" + fold(ten), JSON.stringify(AUTH.workspaces.filter(function(w){ return w.role === "teacher"; }).map(function(w){ return { label: w.label, link: w.link, role: w.role, ver: w.ver }; }))); } catch (e) {} }
    var have = {}; AUTH.workspaces.forEach(function(w){ have[w.link] = true; });
    var added = res.filter(function(x){ return !x.none && !have[x.link]; });
    // bỏ workspace mà Apps Script trả lời rõ ràng là không còn quyền (không bỏ workspace đang dùng, tránh văng giữa chừng)
    var keep = AUTH.workspaces.filter(function(w){ var x = byLink[w.link]; return !(x && x.none && x.ok) || w.link === curLink; });
    var removed = AUTH.workspaces.length - keep.length;
    if (!added.length && !removed) remember();
    if (!added.length && !removed) return { added: [], removed: 0 };
    return Promise.all(added.map(function(w){
      return scriptCall(w.link, ten, { action:"appSessionStart" }, 15000, { bg:true }).then(function(r){ if (r && r.status === "ok" && r.sid) w.sid = r.sid; }).catch(function(){});
    })).then(function(){
      loadAuth(); if (!AUTH) return { added: [], removed: 0 };
      var cur = curWs() && curWs().link;
      var cur2 = AUTH.workspaces.filter(function(w){ return keep.some(function(k){ return k.link === w.link; }); });
      added.forEach(function(w){ cur2.push(w); });
      AUTH.workspaces = cur2;
      var i = cur2.map(function(w){ return w.link; }).indexOf(cur);
      AUTH.ws = i > -1 ? i : 0;
      saveAuth();
      remember();
      if (typeof tmReset === "function") tmReset(); // danh sách workspace đổi -> bản đồ trường/lớp gộp phải dò lại
      return { added: added.map(function(w){ return w.label; }), removed: removed };
    });
  }).then(function(out){ WS_REFRESHING = false; return out; }, function(e){ WS_REFRESHING = false; return { added: [], removed: 0, error: String(e && e.message || e) }; });
}
