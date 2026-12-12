"use strict";
// Đăng nhập, phân quyền, đăng xuất
function loadAuth(){ try { AUTH = JSON.parse(sessionStorage.getItem(LS_AUTH) || "null"); } catch(e){ AUTH = null; } }
function saveAuth(){ try { sessionStorage.setItem(LS_AUTH, JSON.stringify(AUTH)); } catch(e){} }
function curWs(){ return AUTH && AUTH.workspaces[AUTH.ws]; }
function isManager(){ var w = curWs(); return !!w && w.role === "manager"; }
function showLogin(msg){
  stopPolling();
  qs("loginBg").style.display = "flex";
  qs("loginMsg").textContent = msg || "";
  qs("loginBtn").disabled = false; qs("loginBtn").textContent = "✅ Vào hệ thống";
  qs("loginName").value = "";
  setTimeout(function(){ qs("loginName").focus(); }, 50);
}

function applyRoleUI(){
  var mgr = isManager();
  qs("btnManage").style.display = mgr ? "" : "none";
  qs("btnAssign").style.display = mgr ? "" : "none";
  qs("btnSaveTeacher").style.display = mgr ? "" : "none";
  qs("inpTeacher").readOnly = !mgr;
  qs("inpTeacher").placeholder = mgr ? "Chưa có giáo viên phụ trách" : "";
}

function showConnectedBar(){
  qs("loginBg").style.display = "none";
  qs("connectedBar").style.display = "flex";
  qs("navBar").style.display = "flex";
  qs("emptyCard").style.display = "block";
  qs("connectedAs").textContent = AUTH.ten;
  qs("roleTag").textContent = isManager() ? "Quản lý" : "Giáo viên";
  qs("roleTag").title = isManager() ? "Xem và quản lý học sinh, phân công giáo viên" : "Xem điểm và điểm danh lớp được phân công";
  var ver = String(curWs().ver || "");
  qs("verTag").textContent = /^\d/.test(ver) ? "v" + ver : (ver ? "(bản " + ver + ")" : "");
  setPanel(); // hiện thanh chọn trường, lớp và bộ lọc
  var sel = qs("selWs"), w = AUTH.workspaces || [];
  sel.innerHTML = "";
  w.forEach(function(x, i){ var o = document.createElement("option"); o.value = String(i); o.textContent = x.label + (x.role === "teacher" ? " (giáo viên)" : ""); sel.appendChild(o); });
  sel.value = String(AUTH.ws);
  sel.style.display = w.length > 1 ? "" : "none";
  applyRoleUI();
  if (typeof chSync === "function") chSync();
}

function resetView(){
  SD = {}; noSD = false; state.data = null; state.school = ""; state.cls = ""; state.sig = "";
  stopPolling();
  fillSelect(qs("selSchool"), [], "— Chọn trường —");
  fillSelect(qs("selClass"), [], "— Chọn lớp —"); qs("selClass").disabled = true;
  qs("btnManage").disabled = true;
  qs("resultCard").style.display = "none"; qs("teacherCard").style.display = "none";
  ["modalBg","manageBg","attBg","assignBg","handoverBg"].forEach(function(id){ qs(id).style.display = "none"; });
  if (typeof G !== "undefined") G = null; // bỏ bảng điểm danh đang mở
}

function enterApp(){
  resetView();
  showConnectedBar();
  loadSchools();
}

function logout(expired){
  var tk = AUTH; AUTH = null;
  try { sessionStorage.removeItem(LS_AUTH); } catch(e){}
  resetView();
  qs("connectedBar").style.display = "none";
  qs("navBar").style.display = "none";
  qs("verTag").textContent = "";
  setPanel("");
  qs("emptyCard").style.display = "none";
  if (typeof chSync === "function") chSync();
  showLogin(expired ? "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại." : "");
}

qs("btnLogout").addEventListener("click", function(){ logout(false); });
qs("selWs").addEventListener("change", function(){ AUTH.ws = parseInt(this.value, 10) || 0; saveAuth(); enterApp(); });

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
    AUTH = { ten: ten, workspaces: list, ws: 0 };
    saveAuth();
    enterApp();
  }).catch(function(err){ qs("loginMsg").textContent = "⚠️ " + (err.message || err); })
    .then(function(){ qs("loginBtn").disabled = false; qs("loginBtn").textContent = "✅ Vào hệ thống"; });
});

