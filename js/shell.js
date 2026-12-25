"use strict";
// Khung chung của mọi trang chức năng: tiêu đề, thanh điều hướng giữa các trang, trợ lý trợ giúp.
// Mỗi trang khai báo trong <body>: data-page="<mã trang>"  [data-mgr="1": chỉ Quản lý]  [data-poll="1": tự cập nhật bảng điểm]
var NAV_PAGES = [
  { id:"assign",   href:"ban-giao-lop.html",     label:"🧑‍🏫 Bàn giao lớp",       mgr:true },
  { id:"manage",   href:"quan-ly-hoc-sinh.html", label:"👩‍🎓 Quản lý học sinh", mgr:true },
  { id:"docs",     href:"tai-lieu.html",         label:"📚 Bàn giao tài liệu" },
  { id:"handover", href:"nhat-ky-nhan-lop.html", label:"📒 Nhật ký nhận lớp" },
  { id:"attend",   href:"diem-danh.html",        label:"📋 Điểm danh" },
  { id:"scores",   href:"ket-qua.html",          label:"📊 Xem điểm" }
];
var PAGE = { id: document.body.getAttribute("data-page") || "", mgr: document.body.getAttribute("data-mgr") === "1", poll: document.body.getAttribute("data-poll") === "1" };
document.body.classList.add("pg-" + PAGE.id);

(function buildShell(){
  var nav = NAV_PAGES.map(function(p){
    return "<a class='nav-btn" + (p.id === PAGE.id ? " active' aria-current='page" : "") + "' href='" + p.href + "' data-nav" + (p.mgr ? " data-mgr" : "") + ">" + p.label + "</a>";
  }).join("");
  var live = PAGE.id === "scores" ? "<div class='res-head nav-live' id='liveBox' style='display:none'><button type='button' id='btnRefresh' class='secondary' title='Tải lại bảng điểm để xem bài học sinh vừa nộp'>↻ Cập nhật</button><button type='button' id='btnExportXlsx' class='secondary' title='Tải bảng điểm đang xem (theo bộ lọc) về máy dạng Excel'>⬇ Xuất Excel</button><button type='button' id='btnExportCsv' class='secondary' title='Tải bảng điểm đang xem (theo bộ lọc) về máy dạng CSV'>⬇ CSV</button><span class='hint' id='updatedAt'></span></div>" : "";
  document.body.insertAdjacentHTML("afterbegin",
    "<header class='topbar'><div class='brand'><h1>📊 Hệ thống quản lý học tập</h1><span class='ver' id='verTag' title='Phiên bản giao diện web · phiên bản Code.gs (Apps Script)'></span></div>" +
    "<div class='who' id='connectedBar' style='display:none'><span class='hello'>Xin chào! <b id='connectedAs'></b> <span class='role-tag' id='roleTag'></span></span>" +
    "<button type='button' class='logout' id='btnLogout'>🚪 Đăng xuất</button><select id='selWs' style='display:none'></select></div></header>" +
    "<nav class='navbar' id='navBar' style='display:none'>" + nav + live + "</nav>");
  document.body.insertAdjacentHTML("beforeend",
    "<button type='button' class='ch-launcher' id='chLauncher' style='display:none' aria-expanded='false' aria-controls='chPanel' aria-label='Trợ giúp (kéo để di chuyển)' title='Trợ giúp — kéo để di chuyển'>💬</button>" +
    "<div class='ch-panel' id='chPanel' style='display:none' role='dialog' aria-label='Trợ lý hướng dẫn'>" +
    "<div class='ch-head'><b>💬 Trợ lý hướng dẫn</b><button type='button' id='chClear' title='Xóa hội thoại'>Xóa</button><button type='button' id='chClose' aria-label='Đóng'>✕</button></div>" +
    "<div class='ch-log' id='chLog' role='log' aria-live='polite'></div>" +
    "<form class='ch-form' id='chForm' autocomplete='off'><input id='chInput' maxlength='300' placeholder='Nhập câu hỏi về cách sử dụng...' aria-label='Câu hỏi' /><button type='submit'>Gửi</button></form></div>");
})();

// Đã đăng nhập từ trang trước -> hiện header + menu NGAY (không đợi nạp xong mọi script), đỡ nháy khi chuyển trang
(function earlyShell(){
  try { loadAuth(); if (AUTH && AUTH.ten && AUTH.workspaces) showConnectedBar(); } catch (e) {}
})();
// v1.0.58: SỐ ĐỎ trên menu "Tài liệu" = số tài liệu + ghi chú MỚI gửi cho giáo viên mà chưa xem (kèm "(n)" trên tên tab trình duyệt).
// Tự kiểm tra lại mỗi 60 giây ở mọi trang; đang ở trang Tài liệu thì danh sách tự làm mới khi có tin mới. Quản lý tự soạn nên không hiện.
// "Đã xem" ghi theo mã từng mục (không theo ngày giờ) nên tài liệu mới thêm cùng ngày vẫn được báo.
var nbRan = false, NB_TITLE = document.title, NB_SEEN = null;
function nbKey(k){ return "ketqua_notes_" + k + ":" + (AUTH ? AUTH.ten + "|" + tmKeyPart() : ""); }
function nbSeen(){ try { return localStorage.getItem(nbKey("seen")) || ""; } catch (e) { return ""; } } // mốc thời gian cũ (bản trước v1.0.58)
function nbIds(docs, notes){
  var out = [];
  (notes || []).forEach(function(n){ out.push({ k:"n:" + n.id + "@" + (n.by || ""), at:String(n.at || "") }); });
  (docs || []).forEach(function(d){ out.push({ k:"d:" + d.id + "@" + (d.by || ""), at:String(d.at || "") }); });
  return out;
}
function nbSeenSet(){
  if (NB_SEEN) return NB_SEEN;
  var arr = null; try { arr = JSON.parse(localStorage.getItem(nbKey("seenids")) || "null"); } catch (e) {}
  NB_SEEN = { ids: {}, legacy: nbSeen(), init: Array.isArray(arr) };
  (arr || []).forEach(function(k){ NB_SEEN.ids[k] = 1; });
  return NB_SEEN;
}
function nbIsNew(it){
  var S = nbSeenSet();
  if (S.ids[it.k]) return false;
  if (!S.init && S.legacy && it.at && it.at.slice(0, S.legacy.length >= 10 ? 10 : S.legacy.length) <= S.legacy.slice(0, 10) && (it.k.charAt(0) === "d" || it.at <= S.legacy)) return false; // bản cũ đã xem tới mốc này
  return true;
}
function nbPaint(n){
  var a = document.querySelector("a.nav-btn[href='tai-lieu.html']");
  n = n > 0 ? n : 0;
  document.title = (n ? "(" + n + ") " : "") + NB_TITLE;
  if (!a) return;
  var old = a.querySelector(".nav-count"); if (old) old.parentNode.removeChild(old);
  a.classList.toggle("has-new", !!n);
  if (n) {
    var sp = document.createElement("span"); sp.className = "nav-count"; sp.textContent = n > 99 ? "99+" : String(n); a.appendChild(sp);
    a.title = "Có " + n + " tài liệu / ghi chú mới"; a.setAttribute("aria-label", "Bàn giao tài liệu — có " + n + " mục mới");
  } else { a.removeAttribute("title"); a.removeAttribute("aria-label"); }
}
function nbMarkSeenAll(docs, notes){ // trang Tài liệu gọi sau khi giáo viên đã thấy danh sách
  var S = nbSeenSet(), items = nbIds(docs, notes);
  items.forEach(function(it){ S.ids[it.k] = 1; });
  S.init = true;
  try { localStorage.setItem(nbKey("seenids"), JSON.stringify(Object.keys(S.ids).slice(-600))); } catch (e) {}
  nbPaint(0);
}
function nbMarkSeen(at){ nbPaint(0); } // tương thích bản cũ
function nbCount(res){ return nbIds(res.docs, res.notes).filter(nbIsNew).length; }
function nbFetch(){
  if (!AUTH || isManager()) return Promise.resolve();
  return apiGet({ action:"appDocsNotesGet" }).then(function(res){
    if (res && res.status === "ok") return res;
    return Promise.all([apiGet({ action:"appDocsGet" }).catch(function(){ return null; }), apiGet({ action:"appNotesGet" }).catch(function(){ return null; })]).then(function(r){
      var d = r[0] && r[0].status === "ok" ? r[0].docs : [], n = r[1] && r[1].status === "ok" ? r[1].notes : null;
      return n === null && !(r[0] && r[0].status === "ok") ? null : { docs:d, notes:n || [] };
    });
  }).then(function(res){
    if (!res) return;
    var cnt = nbCount(res);
    try { sessionStorage.setItem(nbKey("latest"), JSON.stringify({ t:Date.now(), ids:nbIds(res.docs, res.notes) })); } catch (e) {}
    if (PAGE.id === "docs") { if (cnt && typeof dnLoad === "function") dnLoad(); else nbPaint(0); } // đang xem: làm mới danh sách (và tự đánh dấu đã xem)
    else nbPaint(cnt);
  }).catch(function(){});
}
function notesBadgeCheck(){
  if (nbRan || !AUTH || isManager()) return; nbRan = true;
  var c = null; try { c = JSON.parse(sessionStorage.getItem(nbKey("latest")) || "null"); } catch (e) {}
  if (c && c.ids && PAGE.id !== "docs") nbPaint(c.ids.filter(nbIsNew).length); // hiện ngay theo lần kiểm tra trước, rồi làm mới nếu đã quá 60 giây
  if (!(c && Date.now() - c.t < 60000)) nbFetch();
  setInterval(function(){ if (!document.hidden) nbFetch(); }, 60000);
  document.addEventListener("visibilitychange", function(){ if (!document.hidden) nbFetch(); });
}
(function(){ try { notesBadgeCheck(); } catch (e) {} })();

// Chống dùng 1 tài khoản ở 2 nơi: hỏi Apps Script định kỳ (rất nhẹ) để biết phiên này có bị đá bởi lần đăng nhập mới không.
// Nếu bị đá, callApi tự đăng xuất (logout("kicked")). Chỉ chạy khi Apps Script đã cấp mã phiên (Code.gs v1.0.23+).
(function sessionWatch(){
  function chk(force){
    try { var w = AUTH && curWs(); if (w && w.sid && (force === true || !document.hidden)) apiGet({ action:"appSessionCheck" }).catch(function(){}); } catch (e) {}
  }
  setInterval(chk, 20000);
  document.addEventListener("visibilitychange", function(){ if (!document.hidden) chk(); });
  // Tab khác của cùng trình duyệt vừa đăng nhập: kiểm tra NGAY (không đợi chu kỳ 20 giây)
  window.addEventListener("storage", function(e){
    try { if (e.key === "ketqua_login_evt" && AUTH && e.newValue && fold(JSON.parse(e.newValue).ten) === fold(AUTH.ten)) chk(true); } catch (x) {}
  });
})();

// Nạp sẵn (prefetch) các trang menu khi rê chuột / chạm vào, bấm là vào gần như tức thì
(function prefetchNav(){
  try {
    if (!(window.HTMLScriptElement && HTMLScriptElement.supports && HTMLScriptElement.supports("speculationrules"))) return;
    var mgr = typeof isManager === "function" && isManager();
    var urls = NAV_PAGES.filter(function(p){ return p.id !== PAGE.id && (!p.mgr || mgr); }).map(function(p){ return p.href; });
    var sr = document.createElement("script"); sr.type = "speculationrules";
    sr.textContent = JSON.stringify({ prefetch: [{ source:"list", urls:urls, eagerness:"eager" }] });
    document.head.appendChild(sr);
  } catch (e) {}
})();

// v1.0.95: trình duyệt chưa hỗ trợ speculationrules (Safari, Firefox): nạp sẵn trang khi rê chuột / chạm vào menu
(function(){
  var done = {};
  function pf(ev){
    var a = ev.target.closest ? ev.target.closest("a[data-nav]") : null; if (!a) return;
    var h = a.getAttribute("href"); if (done[h]) return; done[h] = 1;
    var l = document.createElement("link"); l.rel = "prefetch"; l.href = h; document.head.appendChild(l);
  }
  document.addEventListener("mouseover", pf, { passive:true });
  document.addEventListener("touchstart", pf, { passive:true });
})();

// Rời trang / đổi tài khoản: trang nào có việc dở (vd điểm danh chưa lưu) khai báo window.beforeLeave(tiếpTục)
function leavePage(go){ if (typeof window.beforeLeave === "function") window.beforeLeave(go); else go(); }
document.addEventListener("click", function(ev){
  var a = ev.target.closest ? ev.target.closest("a[data-nav]") : null;
  if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.button > 0 || typeof window.beforeLeave !== "function") return;
  ev.preventDefault(); leavePage(function(){ location.href = a.getAttribute("href"); });
});
qs("btnLogout").addEventListener("click", function(){ leavePage(function(){ logout(false); }); });
qs("selWs").addEventListener("change", function(){
  var sel = this, idx = parseInt(sel.value, 10) || 0, old = AUTH.ws;
  leavePage(function(){ AUTH.ws = idx; saveAuth(); location.reload(); });
  setTimeout(function(){ if (AUTH.ws === old) sel.value = String(old); }, 0); // chưa đổi (đang hỏi xác nhận) -> giữ lựa chọn cũ trên ô chọn
});

function applyRoleUI(){
  var mgr = isManager();
  Array.prototype.forEach.call(document.querySelectorAll("a[data-mgr]"), function(a){ a.style.display = mgr ? "" : "none"; });
}

function showConnectedBar(){
  qs("connectedBar").style.display = "flex";
  qs("navBar").style.display = "flex";
  qs("connectedAs").textContent = AUTH.ten;
  qs("roleTag").textContent = isManager() ? "🗂️ Quản lý" : "👩‍🏫 Giáo viên";
  document.body.classList.toggle("role-manager", isManager());
  document.body.classList.toggle("role-teacher", !isManager());
  qs("roleTag").title = isManager() ? "Xem và quản lý học sinh, bàn giao lớp" : "Xem điểm và điểm danh lớp được phân công";
  var ver = String(curWs().ver || "");
  qs("verTag").textContent = "Web v" + WEB_VERSION + (/^\d/.test(ver) ? " · Code.gs v" + ver : (ver ? " · Code.gs (bản " + ver + ")" : ""));
  var sel = qs("selWs"), w = AUTH.workspaces || [];
  sel.innerHTML = "";
  w.forEach(function(x, i){ var o = document.createElement("option"); o.value = String(i); o.textContent = x.label + (x.role === "teacher" ? " (giáo viên)" : ""); sel.appendChild(o); });
  sel.value = String(AUTH.ws);
  sel.style.display = (w.length > 1 && !(typeof tmOn === "function" && tmOn())) ? "" : "none"; // giáo viên nhiều quản lý: đã gộp hết, không cần chọn
  applyRoleUI();
  if (qs("scoreBar")) qs("scoreBar").style.display = "block"; // thanh chọn trường / lớp (trang nào có thì hiện)
  if (typeof chSync === "function") chSync();
}

// Trang chỉ dành cho Quản lý mà giáo viên mở (gõ thẳng địa chỉ): báo rõ thay vì hiện trang trống
function denyPage(){
  Array.prototype.forEach.call(document.querySelectorAll("main, #scoreBar"), function(el){ el.style.display = "none"; });
  qs("navBar").insertAdjacentHTML("afterend", "<main><section class='content'><div class='card'><div class='empty'>Trang này chỉ dành cho tài khoản <b>Quản lý</b>. <a href='ket-qua.html'>← Về Xem điểm</a></div></div></section></main>");
}

function enterApp(){
  SD = {}; noSD = false; state.data = null; state.school = ""; state.cls = ""; state.sig = "";
  showConnectedBar();
  if (PAGE.mgr && !isManager()) { denyPage(); return; }
  if (qs("selSchool") && typeof loadSchools === "function") loadSchools();
  if (typeof pageInit === "function") pageInit();
  wsAutoRefresh();
}

// v1.0.56: giáo viên đã đăng nhập mà được quản lý KHÁC phân công lớp mới -> tự dò lại workspace (tối đa 3 phút/lần) + nút làm mới tay.
function wsNotice(msg, good){
  var b = qs("wsNotice");
  if (!b) {
    var nav = qs("navBar"); if (!nav) return;
    nav.insertAdjacentHTML("afterend", "<div id='wsNotice' role='status' style='display:none;margin:8px 16px;padding:8px 12px;border-radius:8px;font-size:14px'></div>");
    b = qs("wsNotice");
  }
  b.style.background = good ? "#e7f6ec" : "#eef2fb"; b.style.color = good ? "#146c2e" : "#24408e";
  b.textContent = msg; b.style.display = msg ? "block" : "none";
}
function wsDone(res, manual){
  if (res.added && res.added.length) {
    showConnectedBar(); // vẽ lại ô chọn workspace (hiện ra khi có từ 2 workspace)
    if (!state.school && qs("selSchool") && typeof loadSchools === "function") loadSchools(); // v1.0.100: chưa chọn trường thì nạp lại danh sách luôn
    wsNotice("🎉 Bạn vừa được phân công lớp mới từ: " + res.added.join(", ") + ". Bấm F5 (tải lại trang) để thấy trường / lớp mới trong danh sách.", true);
  } else if (res.removed) { showConnectedBar(); wsNotice("Danh sách workspace đã được cập nhật.", false); }
  else if (manual) wsNotice(res.error ? "Không kiểm tra được lúc này, thử lại sau." : "Chưa có lớp mới nào được phân công cho bạn.", false);
}
function wsAutoRefresh(){
  if (typeof refreshWorkspaces !== "function" || isManager()) return;
  var who = document.querySelector(".who");
  if (who && !qs("btnWsRefresh")) {
    who.insertAdjacentHTML("beforeend", "<button type='button' class='logout' id='btnWsRefresh' title='Kiểm tra xem có quản lý nào vừa phân công lớp mới cho bạn không'>🔄 Cập nhật lớp</button>");
    qs("btnWsRefresh").addEventListener("click", function(){
      var b = this; b.disabled = true; b.textContent = "⏳ Đang kiểm tra...";
      refreshWorkspaces(true).then(function(r){ wsDone(r, true); }).then(function(){ b.disabled = false; b.textContent = "🔄 Cập nhật lớp"; });
    });
  }
  refreshWorkspaces(false).then(function(r){ wsDone(r, false); });
  document.addEventListener("visibilitychange", function(){ if (!document.hidden) refreshWorkspaces(false).then(function(r){ wsDone(r, false); }); });
}

// v1.0.81: nút Quản trị tài khoản (chỉ hiện với tài khoản Firebase có role = admin)
(function(){
  var bar = document.getElementById("connectedBar");
  if (!bar || sessionStorage.getItem("qlht_admin") !== "1") return;
  bar.insertAdjacentHTML("afterbegin", "<a href='admin.html' target='_blank' style='color:#fff;font-weight:600;margin-right:12px'>⚙️ Quản trị</a>");
})();
