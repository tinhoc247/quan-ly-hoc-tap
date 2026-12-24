"use strict";
// Hiệu ứng đang tải giữa màn hình: hiện khi vào trang, tắt khi trang đã nạp xong và các lần gọi Apps Script ban đầu đã trả về.
// Chỉ áp dụng cho lần nạp trang đầu; các lần tự cập nhật nền về sau không hiện lại.
var PL = { pending: 0, done: false, tm: null, el: null };
(function pageLoader(){
  var el = document.createElement("div");
  el.className = "page-loader"; el.setAttribute("role", "status"); el.setAttribute("aria-live", "polite");
  el.innerHTML = "<div class='pl-box'><div class='pl-spin'></div><div class='pl-txt'>Đang tải...</div></div>";
  (document.body || document.documentElement).appendChild(el); PL.el = el;
  function finish(){
    if (PL.done) return; PL.done = true; clearTimeout(PL.tm);
    el.classList.add("pl-hide"); setTimeout(function(){ if (el.parentNode) el.parentNode.removeChild(el); }, 150);
  }
  PL.finish = finish; // trang đã có dữ liệu để hiện (vd từ bộ nhớ tạm) thì gọi để tắt sớm
  PL.check = function(){
    if (PL.done) return; clearTimeout(PL.tm);
    if (document.readyState === "complete" && PL.pending <= 0) PL.tm = setTimeout(function(){ if (PL.pending <= 0) finish(); }, 60);
  };
  window.addEventListener("load", PL.check);
  setTimeout(finish, 20000); // dự phòng: không bao giờ treo màn hình tải
})();
// Gọi Apps Script
// Gọi trực tiếp Apps Script; Apps Script tự kiểm tra "ten" và vai trò.
// Các lệnh chỉ ĐỌC: nếu mất kết nối thoáng qua (Apps Script khởi động chậm, mạng chập chờn) thì tự thử lại 1 lần cho đỡ phải bấm lại.
var API_READ_RE = /^app(Schools|Classes|SchoolData|ClassData|StudentData|AttendGet|GridGet|HandoverGet|Ping|SubGet|DocsGet|NotesGet|DocsNotesGet|AssignGet|WhoAmI|SessionCheck)$/;
// Đang rời trang (chuyển trang / đăng xuất): các lệnh đang chờ bị trình duyệt hủy và báo "Failed to fetch" -> đó không phải lỗi thật, không hiện thông báo.
var PAGE_LEAVING = false;
window.addEventListener("pagehide", function(){ PAGE_LEAVING = true; });
window.addEventListener("pageshow", function(){ PAGE_LEAVING = false; });
function netErr(e, action, link){
  var m = String(link || "").match(/\/s\/([^\/]+)\/exec/), id = m ? "…" + m[1].slice(-8) : String(link || "").slice(0, 30);
  var det = " [lệnh: " + (action || "?") + " · Apps Script " + id + (typeof navigator !== "undefined" && navigator.onLine === false ? " · máy đang offline" : "") + " · " + (e && e.name || "Error") + "]";
  if (e && e.name === "AbortError") return new Error("Apps Script trả lời quá lâu (quá thời gian chờ). Hãy thử lại sau vài giây." + det);
  return new Error("Không kết nối được tới Apps Script (mạng chập chờn hoặc Apps Script đang bận / lỗi). Hãy thử lại sau vài giây." + det);
}
// opts.bg: lệnh chạy nền, KHÔNG giữ màn hình "Đang tải..."; opts.noRetry: không tự thử lại (dò đăng nhập: link chết đỡ chờ gấp đôi)
function scriptCall(link, ten, params, ms, opts){
  opts = opts || {};
  var body = new URLSearchParams(params); body.set("ten", ten);
  if (/^app(WhoAmI|SessionStart)$/.test(body.get("action"))) body.set("idToken", sessionStorage.getItem("qlht_token") || "");
  var counted = !opts.bg && !PL.done;
  if (counted) PL.pending++;
  var plEnd = function(){ if (counted && !PL.done) { PL.pending--; PL.check(); } };
  function once(){
    var ctrl = new AbortController(), tm = setTimeout(function(){ ctrl.abort(); }, ms || 30000);
    return fetch(link, { method:"POST", body: body, signal: ctrl.signal })
      .then(function(r){ return r.json(); })
      .then(function(j){ clearTimeout(tm); return j; }, function(e){ clearTimeout(tm); throw e; });
  }
  var canRetry = !opts.noRetry && API_READ_RE.test(String(params && params.action || ""));
  return once().catch(function(e){
    if (!canRetry) throw e;
    return new Promise(function(ok){ setTimeout(ok, 900); }).then(once);
  }).then(function(j){
    plEnd();
    // v1.0.92: đang đăng nhập mà bị quản lý chặn -> báo, đếm ngược rồi tự đăng xuất; không trả kết quả về để các trang khỏi hiện thêm lỗi
    if (j && j.status === "error" && j.blocked && typeof AUTH !== "undefined" && AUTH) { blockedOut(j.message); return new Promise(function(){}); }
    return j;
  }, function(e){
    plEnd();
    return new Promise(function(ok, bad){
      setTimeout(function(){
        if (PAGE_LEAVING || (typeof loggingOut !== "undefined" && loggingOut)) return; // trang đang đóng: bỏ qua lặng lẽ (không resolve, không báo lỗi)
        bad(netErr(e, params && params.action, link));
      }, 350);
    });
  });
}
// Mọi dữ liệu gọi thẳng Apps Script của workspace đang chọn; Apps Script kiểm tra quyền theo tên.
// ---- v1.0.57: GIÁO VIÊN CÓ NHIỀU QUẢN LÝ -> GỘP TẤT CẢ, KHÔNG PHẢI CHỌN TỪNG QUẢN LÝ ----
// Giáo viên có từ 2 workspace (mỗi quản lý = 1 Apps Script) thì: danh sách Trường / Lớp là phần gộp của mọi workspace,
// và mỗi lệnh có kèm trường (+ lớp) được tự gửi đúng Apps Script đang giữ lớp đó. Quản lý và giáo viên 1 workspace: như cũ.
var TM = null; // { sig, school:{trường:[link]}, cls:{"trường|lớp": link} }
function tmWs(){ return (AUTH && AUTH.workspaces || []).filter(function(w){ return w.role === "teacher"; }); }
function tmOn(){ return !!AUTH && !(typeof isManager === "function" && isManager()) && tmWs().length > 1; }
function tmKey(){ return "ketqua_tm:" + fold(AUTH && AUTH.ten); }
function tmLoad(){
  var sig = tmWs().map(function(w){ return w.link; }).join("|");
  if (TM && TM.sig === sig) return TM;
  var o = null; try { o = JSON.parse(sessionStorage.getItem(tmKey()) || "null"); } catch (e) {}
  TM = o && o.sig === sig ? o : { sig: sig, school: {}, cls: {} };
  return TM;
}
function tmSave(){ try { sessionStorage.setItem(tmKey(), JSON.stringify(TM)); } catch (e) {} }
function tmReset(){ TM = null; try { sessionStorage.removeItem(tmKey()); } catch (e) {} }
function tmKeyPart(){ return tmOn() ? "*gop" : (curWs() ? curWs().link : ""); } // khóa bộ nhớ tạm: bản gộp dùng chung 1 khóa
function tmCall(w, params){
  var p = {}; Object.keys(params).forEach(function(k){ if (k !== "key" && k !== "ten") p[k] = params[k]; });
  if (w.sid) p.sess = w.sid;
  return scriptCall(w.link, AUTH.ten, p).then(function(res){
    if (res && res.status === "error" && res.code === "session") logout("kicked");
    return res;
  });
}
function tmRoute(params){
  var T = tmLoad(), ws = tmWs(), act = params.action, school = String(params.school || "").trim(), cls = String(params.cls || "").trim();
  function byLink(l){ return ws.filter(function(w){ return w.link === l; })[0]; }
  function numSort(a, b){ return a.localeCompare(b, "vi", { numeric: true }); }
  if (act === "appSchools") {
    return Promise.all(ws.map(function(w){ return tmCall(w, params).catch(function(){ return null; }); })).then(function(rs){
      var any = false, map = {}, names = [];
      rs.forEach(function(r, i){
        if (r && r.status === "ok" && Array.isArray(r.schools)) { any = true; r.schools.forEach(function(sc){ if (!map[sc]) { map[sc] = []; names.push(sc); } map[sc].push(ws[i].link); }); }
      });
      if (!any) return rs.filter(Boolean)[0] || { status: "error", message: "Không kết nối được tới Apps Script nào." };
      T.school = map; tmSave();
      names.sort(function(a, b){ return a.localeCompare(b, "vi"); });
      return { status: "ok", schools: names };
    });
  }
  if (act === "appDocsNotesGet" || act === "appDocsGet" || act === "appNotesGet") { // Tài liệu / Ghi chú: gộp của mọi quản lý (giáo viên chỉ đọc)
    return Promise.all(ws.map(function(w){ return tmCall(w, params).catch(function(){ return null; }); })).then(function(rs){
      var ok = rs.filter(function(r){ return r && r.status === "ok"; });
      if (!ok.length) return rs.filter(Boolean)[0] || { status: "error", message: "Không kết nối được tới Apps Script." };
      var out = { status: "ok" }, docs = [], notes = [];
      rs.forEach(function(r, i){
        if (!r || r.status !== "ok") return;
        var mgr = String(ws[i].label || "").split(" - ")[0]; // dòng cũ chưa có tên người gửi -> dùng tên quản lý của workspace đó
        (r.docs || []).forEach(function(d){ if (!d.by) d.by = mgr; docs.push(d); });
        (r.notes || []).forEach(function(n){ if (!n.by) n.by = mgr; notes.push(n); });
      });
      notes.sort(function(a, b){ return a.at < b.at ? 1 : (a.at > b.at ? -1 : 0); });
      docs.sort(function(a, b){ return a.at < b.at ? 1 : (a.at > b.at ? -1 : 0); });
      if (act !== "appNotesGet") out.docs = docs;
      if (act !== "appDocsGet") out.notes = notes;
      return out;
    });
  }
  if (!school) return callApiOne(params); // lệnh không gắn trường (tài liệu, ghi chú...): workspace đang chọn
  var links = (T.school[school] || ws.map(function(w){ return w.link; })).slice();
  if (act === "appSchoolData" || act === "appClasses") {
    return Promise.all(links.map(function(l){ var w = byLink(l); return w ? tmCall(w, params).catch(function(){ return null; }) : Promise.resolve(null); })).then(function(rs){
      var ok = [];
      rs.forEach(function(r, i){ if (r && r.status === "ok") ok.push({ r: r, l: links[i] }); });
      if (!ok.length) return rs.filter(Boolean)[0] || { status: "error", message: "Không kết nối được tới Apps Script." };
      var classes = [], seen = {}, by = {}, hasBy = false;
      ok.forEach(function(x){
        if (x.r.byClass) hasBy = true;
        (x.r.classes || []).forEach(function(c){
          if (seen[c]) return; seen[c] = 1; classes.push(c); T.cls[school + "|" + c] = x.l;
          if (x.r.byClass && x.r.byClass[c]) by[c] = x.r.byClass[c];
        });
      });
      classes.sort(numSort); tmSave();
      var out = { status: "ok", classes: classes }; if (hasBy) out.byClass = by;
      return out;
    });
  }
  // Lệnh theo lớp / học sinh: thử Apps Script đã biết giữ lớp trước, không được thì lần lượt các nơi còn lại (nơi không phụ trách báo lỗi trước khi ghi gì)
  var first = cls && T.cls[school + "|" + cls];
  if (first) links = [first].concat(links.filter(function(l){ return l !== first; }));
  var i = 0, last = null, netErr0 = null;
  function next(){
    if (i >= links.length) return netErr0 && !last ? Promise.reject(netErr0) : Promise.resolve(last || { status: "error", message: "Bạn không phụ trách lớp này." });
    var w = byLink(links[i++]); if (!w) return next();
    return tmCall(w, params).then(function(r){
      if (r && r.status === "ok") { if (cls) { T.cls[school + "|" + cls] = w.link; tmSave(); } return r; }
      last = r; return next();
    }, function(e){ netErr0 = e; return next(); });
  }
  return next();
}
function callApi(params){
  if (AUTH && tmOn()) return tmRoute(params);
  return callApiOne(params);
}
function callApiOne(params){
  var w = curWs();
  if (!w) return Promise.reject(new Error("Chưa đăng nhập"));
  var p = {}; Object.keys(params).forEach(function(k){ if (k !== "key" && k !== "ten") p[k] = params[k]; });
  if (w.sid) p.sess = w.sid; // (tên tham số "sess", không dùng "sid" vì "sid" là mã nộp bài của luồng khác) mã phiên: đăng nhập nơi khác thì mã này không còn hợp lệ
  return scriptCall(w.link, AUTH.ten, p).then(function(res){
    if (res && res.status === "error" && res.code === "session") { logout("kicked"); }
    if (res && res.status === "error" && /không có quyền với dữ liệu/.test(res.message || "")) { logout(true); }
    return res;
  });
}
function apiGet(params){ return callApi(params); }
function apiPost(params){ return callApi(params); }

