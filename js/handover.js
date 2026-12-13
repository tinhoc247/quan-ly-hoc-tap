"use strict";
// Nhật ký nhận lớp / trả lớp
var HV = { rows: [], now: "", all: false, editId: "", ready: false, sel: {} };
var HV_MINVER = "1.0.9";

function hvFmt(s){
  var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s || "");
  return m ? m[3] + "/" + m[2] + "/" + m[1] + " " + m[4] + ":" + m[5] : (s || "");
}
function hvDay(s){ var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : (s || ""); }
// Thời lượng theo ngày lịch: cùng ngày = "Trong ngày"
function hvDurDays(a, b){
  var x = hvDate(a), y = hvDate(b);
  if (!x || !y) return "";
  var n = Math.round((new Date(y.getFullYear(), y.getMonth(), y.getDate()) - new Date(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
  return n < 0 ? "" : (n ? n + " ngày" : "Trong ngày");
}
function hvDate(s){
  var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}
function hvDur(a, b){
  var x = hvDate(a), y = hvDate(b);
  if (!x || !y) return "";
  var mins = Math.round((y - x) / 60000);
  if (mins < 0) return "";
  var d = Math.floor(mins / 1440), h = Math.floor(mins % 1440 / 60), m = mins % 60, o = [];
  if (d) o.push(d + " ngày");
  if (h) o.push(h + " giờ");
  if (m || !o.length) o.push(m + " phút");
  return o.join(" ");
}
function hvLocal(s){ return String(s || "").replace(" ", "T"); } // cho ô datetime-local
function hvMsg(t, bad){ var el = qs("hvMsg"); el.textContent = t || ""; el.style.color = bad ? "#b42318" : ""; }
function hvHasClass(){ return !!(state.school && state.cls); }
function hvScoped(){ return hvHasClass() && !HV.all; }

// Mở trang (main.js gọi sau khi đăng nhập hợp lệ). Mặc định: quản lý thấy mọi lớp; giáo viên thấy mọi lượt của riêng mình.
function pageInit(){
  HV.all = true;
  qs("hvTime").value = ""; qs("hvNote").value = "";
  qs("hvTeacher").value = ""; // để trống thì danh sách gợi ý mới hiện đủ mọi giáo viên
  hvScopeSync();
  hvMsg("");
  hvLoad();
}
// Ô "Xem tất cả lớp" và danh sách gợi ý giáo viên theo lớp đang chọn ở thanh phía trên
function hvScopeSync(){
  var names = hvHasClass() && state.data && state.data.teacher ? String(state.data.teacher).split(/[,;\/\n]+/).map(function(x){ return x.trim(); }).filter(Boolean) : [];
  qs("hvTeacherList").innerHTML = names.map(function(n){ return "<option value=\"" + escapeAttr(n) + "\">"; }).join("");
  qs("hvAll").checked = HV.all || !hvHasClass(); qs("hvAll").disabled = !hvHasClass();
  if (!hvHasClass()) HV.all = true;
}
// schools.js gọi khi chọn / đổi / bỏ chọn lớp ở thanh trên: làm mới phạm vi nhật ký (nhận lớp ghi theo lớp đang chọn)
var hvKey = null;
function applyClassData(d){
  state.data = d;
  var key = state.school + "|" + state.cls;
  if (key === hvKey) return; // dữ liệu lớp tự tải lại, cùng lớp -> không tải lại nhật ký
  hvKey = key; hvScopeSync(); hvLoad();
}
function onClassCleared(){ if (hvKey === null && !HV.ready) return; hvKey = ""; hvScopeSync(); hvLoad(); }

// Mọi giáo viên đang phụ trách + dạy thay (kể cả người chưa có lượt nào trong nhật ký)
function hvRoster(){
  var box = qs("hvRoster"), scoped = hvScoped(), mgr = isManager(), school = state.school, cls = state.cls;
  if (!mgr) { box.innerHTML = ""; return; } // giáo viên chỉ xem nhật ký của chính mình
  box.innerHTML = "<div class='hint'>Đang tải danh sách giáo viên…</div>";
  var none = function(){ return null; };
  Promise.all([
    mgr ? apiGet({ action:"appAssignGet" }).catch(none) : Promise.resolve(null),
    apiGet(scoped ? { action:"appSubGet", school:school, cls:cls } : { action:"appSubGet" }).catch(none)
  ]).then(function(res){
    if (scoped !== hvScoped() || school !== state.school || cls !== state.cls) return;
    var rows = [], split = function(x){ return String(x || "").split(/[,;\/\n]+/).map(function(n){ return n.trim(); }).filter(Boolean); };
    function add(s, c, t, role, sub){ rows.push({ school:s, cls:c, teacher:t, role:role, sub:sub || null }); }
    var as = res[0] && res[0].status === "ok" ? res[0] : null;
    if (as) as.schools.forEach(function(sc){ sc.classes.forEach(function(c){
      if (!scoped || (sc.name === school && c.cls === cls)) split(c.teacher).forEach(function(n){ add(sc.name, c.cls, n, "Phụ trách"); });
    }); });
    else split(state.data && state.data.teacher).forEach(function(n){ add(school, cls, n, "Phụ trách"); });
    var day = function(x){ return x.split("-").reverse().join("/"); };
    ((res[1] && res[1].entries) || []).forEach(function(s){ add(s.school, s.cls, s.teacher, "Dạy thay " + day(s.from) + " → " + day(s.to) + (s.to < gToday() ? " (đã hết hạn)" : ""), { id:s.id }); });
    rows.sort(function(a, b){ return (a.school + " " + a.cls).localeCompare(b.school + " " + b.cls, "vi", { numeric:true }); });
    var names = {};
    ((as && as.teachers) || []).concat(rows.map(function(r){ return r.teacher; })).forEach(function(n){ names[n] = 1; });
    qs("hvTeacherList").innerHTML = Object.keys(names).map(function(n){ return "<option value=\"" + escapeAttr(n) + "\">"; }).join("");
    box.innerHTML = "<b>Danh sách giáo viên nhận lớp (" + rows.length + ")</b><div class='scroll'><table class='hv-table'><thead><tr><th>Trường · Lớp</th><th>Giáo viên</th><th>Vai trò</th>" + (mgr ? "<th></th>" : "") + "</tr></thead><tbody>" +
      (rows.map(function(r){ return "<tr><td>" + escapeHtml(r.school) + " · Lớp " + escapeHtml(r.cls) + "</td><td>" + escapeHtml(r.teacher) + "</td><td>" + escapeHtml(r.role) + "</td>" +
        (mgr ? "<td class='hv-act'>" + (r.sub ? "<button type='button' class='secondary' data-subdel='" + escapeAttr(r.sub.id) + "' data-n='" + escapeAttr(r.teacher) + "' title='Xóa lịch dạy thay này'>✕</button>" : "") + "</td>" : "") + "</tr>"; }).join("") || "<tr><td colspan='4'>Chưa phân công giáo viên.</td></tr>") +
      "</tbody></table></div><b style='display:block;margin-top:12px'>Lịch sử nhận / trả lớp</b>";
  });
}

// v1.0.57: GIÁO VIÊN xem "tất cả lớp của tôi" -> gộp nhật ký từ MỌI workspace (mỗi quản lý bàn giao là 1 Apps Script riêng),
// không phải đổi ô chọn workspace. Cột "Người bàn giao" cho biết quản lý nào đã bàn giao từng lớp.
function hvLoadAll(){
  qs("hvForm").style.display = "none"; qs("hvTools").style.display = "none";
  qs("hvScope").textContent = "Tất cả lớp của tôi";
  qs("hvList").innerHTML = "<div class='empty'>Đang tải...</div>";
  return (typeof refreshWorkspaces === "function" ? refreshWorkspaces(false) : Promise.resolve()).catch(function(){}).then(function(){
    loadAuth();
    if (!AUTH) return null;
    var list = (AUTH.workspaces || []).filter(function(w){ return w.role === "teacher"; }), cur = curWs() && curWs().link;
    return Promise.all(list.map(function(w){
      var p = { action: "appHandoverGet" }; if (w.sid) p.sess = w.sid;
      return scriptCall(w.link, AUTH.ten, p, 20000).then(function(r){
        if (r && r.status === "error" && r.code === "session" && w.link === cur) { logout("kicked"); return { w: w, r: null }; }
        return { w: w, r: r };
      }).catch(function(){ return { w: w, r: null }; });
    }));
  }).then(function(res){
    if (!res || hvScoped() || isManager()) return;
    var rows = [], bad = [], now = "";
    res.forEach(function(x){
      var who = String(x.w.label || "").split(" - ")[0];
      if (!x.r || x.r.status !== "ok") { bad.push(x.w.label || who); return; }
      if (!now) now = x.r.now || "";
      (x.r.entries || []).forEach(function(e){ e.by = e.by || who; e.id = x.w.link.slice(-8) + ":" + e.id; rows.push(e); });
    });
    rows.sort(function(a, b){ return a.inT < b.inT ? 1 : (a.inT > b.inT ? -1 : 0); });
    HV.rows = rows; HV.now = now; HV.ready = true; HV.sel = {};
    hvMsg(bad.length ? "Chưa đọc được nhật ký từ: " + bad.join(", ") + " (mạng chậm hoặc Apps Script chưa cập nhật bản mới)." : "", !!bad.length);
    hvRender();
  }).catch(function(e){ hvMsg("Lỗi kết nối: " + (e.message || e), true); qs("hvList").innerHTML = ""; });
}

function hvLoad(){
  if (!isManager() && !hvScoped()) { qs("hvRoster").innerHTML = ""; return hvLoadAll(); }
  hvRoster();
  var wv = curWs() && curWs().ver;
  if (!verGE(wv, HV_MINVER)) {
    qs("hvList").innerHTML = "";
    hvMsg("Apps Script đang chạy bản " + (/^\d/.test(String(wv || "")) ? "v" + wv : "cũ") + ". Nhật ký nhận lớp cần Code.gs v" + HV_MINVER +
      ": dán file Code-gop-1-file.gs.txt vào Apps Script → Deploy → Manage deployments → Edit → New version → Deploy.", true);
    qs("hvForm").style.display = "none";
    return Promise.resolve();
  }
  qs("hvForm").style.display = (isManager() && hvHasClass()) ? "" : "none";
  qs("hvTools").style.display = isManager() ? "" : "none";
  qs("hvScope").textContent = hvScoped() ? state.school + " — Lớp " + state.cls : "Tất cả lớp" + (isManager() ? "" : " của tôi");
  qs("hvList").innerHTML = "<div class='empty'>Đang tải...</div>";
  var p = { action: "appHandoverGet" };
  if (hvScoped()) { p.school = state.school; p.cls = state.cls; }
  return apiGet(p).then(function(res){
    if (!res || res.status !== "ok") { hvMsg("Lỗi: " + ((res && res.message) || "không tải được"), true); qs("hvList").innerHTML = ""; return; }
    HV.rows = res.entries || []; HV.now = res.now || ""; HV.ready = true;
    var ids = {}; HV.rows.forEach(function(r){ ids[r.id] = true; });
    Object.keys(HV.sel).forEach(function(k){ if (!ids[k]) delete HV.sel[k]; });
    hvRender();
  }).catch(function(e){ hvMsg("Lỗi kết nối: " + (e.message || e), true); qs("hvList").innerHTML = ""; });
}

function hvRender(){
  var mgr = isManager(), scoped = hvScoped(), open = 0;
  hvSelUpdate();
  if (!HV.rows.length) { qs("hvList").innerHTML = "<div class='empty'>Chưa có lượt nhận lớp nào." + (mgr ? " Bấm <b>🔄 Đồng bộ từ phân công</b> để tạo từ danh sách giáo viên đã phân công." : "") + "</div>"; return; }
  var allOn = HV.rows.every(function(r){ return HV.sel[r.id]; });
  var h = "<div class='scroll'><table class='hv-table'><thead><tr>" + (mgr ? "<th class='hv-chk'><input type='checkbox' id='hvChkAll' title='Chọn tất cả' " + (allOn ? "checked" : "") + " /></th>" : "") + "<th>Trường · Lớp</th>" +
    "<th>Giáo viên</th><th title='Họ tên quản lý đã bàn giao lớp (người bấm Xác nhận / ghi nhật ký)'>Người bàn giao</th><th title='Ngày quản lý bấm Xác nhận bàn giao (hoặc ngày nhập tay)'>Ngày nhận lớp</th><th title='Ngày trả lớp / gỡ phân công'>Ngày trả lớp</th><th>Thời lượng</th><th>Ghi chú</th><th></th></tr></thead><tbody>";
  HV.rows.forEach(function(r){
    var id = escapeAttr(r.id), cls = "<td>" + escapeHtml(r.school) + " · Lớp " + escapeHtml(r.cls) + "</td>";
    if (HV.editId === r.id) {
      h += "<tr class='hv-edit'>" + (mgr ? "<td></td>" : "") + cls + "<td>" + escapeHtml(r.teacher) + "</td><td>" + escapeHtml(r.by || "—") + "</td>" +
        "<td><input type='datetime-local' id='hvEIn' value='" + escapeAttr(hvLocal(r.inT)) + "' /></td>" +
        "<td><input type='datetime-local' id='hvEOut' value='" + escapeAttr(hvLocal(r.outT)) + "' /></td>" +
        "<td>" + tipHtml("Để trống giờ trả = đang nhận lớp", "up") + "</td><td class='hv-note'><input id='hvENote' value='" + escapeAttr(r.note) + "' maxlength='300' /></td>" +
        "<td class='hv-act'><button type='button' data-a='save' data-id='" + id + "'>Lưu</button> <button type='button' class='secondary' data-a='cancel'>Hủy</button></td></tr>";
      return;
    }
    var isOpen = !r.outT; if (isOpen) open++;
    var dur = isOpen ? (hvDurDays(r.inT, HV.now) ? hvDurDays(r.inT, HV.now) + " (đến nay)" : "") : hvDurDays(r.inT, r.outT);
    var act = "";
    if (isOpen && mgr) act += "<button type='button' data-a='return' data-id='" + id + "'>↩ Trả lớp</button> ";
    if (mgr) act += "<button type='button' class='secondary' data-a='edit' data-id='" + id + "' title='Sửa giờ / ghi chú'>✎</button> " +
      "<button type='button' class='secondary' data-a='del' data-id='" + id + "' title='Xóa lượt này'>✕</button>";
    h += "<tr>" + (mgr ? "<td class='hv-chk'><input type='checkbox' data-sel='" + id + "' " + (HV.sel[r.id] ? "checked" : "") + " /></td>" : "") + cls + "<td>" + escapeHtml(r.teacher) + "</td><td>" + escapeHtml(r.by || "—") + "</td><td>" + escapeHtml(hvDay(r.inT)) + "</td>" +
      "<td>" + (isOpen ? "<span class='hv-open'>Đang nhận lớp</span>" : escapeHtml(hvDay(r.outT))) + "</td>" +
      "<td>" + escapeHtml(dur) + "</td><td class='hv-note'>" + escapeHtml(r.note) + "</td><td class='hv-act'>" + act + "</td></tr>";
  });
  qs("hvList").innerHTML = h + "</tbody></table></div><div class='hint' style='margin-top:8px'>" + HV.rows.length + " lượt · " + open + " đang nhận lớp.</div>";
}

function hvSelCount(){ return Object.keys(HV.sel).length; }
function hvSelUpdate(){
  var n = hvSelCount(), b = qs("hvDelSel");
  b.textContent = "🗑 Xóa đã chọn (" + n + ")"; b.disabled = !n;
  qs("hvDelAll").textContent = hvScoped() ? "🗑 Xóa tất cả của lớp này" : "🗑 Xóa tất cả (mọi lớp)";
  qs("hvDelAll").disabled = !HV.rows.length;
}

function hvCall(params, okText){
  hvMsg("Đang lưu...");
  var body = { action: params._sub ? "appSubSave" : "appHandoverSave" };
  if (params._sub) body.op = "delete";
  Object.keys(params).forEach(function(k){ if (k !== "_sub") body[k] = params[k]; });
  return apiPost(body).then(function(res){
    if (!res || res.status !== "ok") {
      hvMsg("Lỗi: " + ((res && res.message) || "không lưu được") + (res && /Action không hợp lệ/.test(res.message || "") ? " — cần dán Code.gs mới (v" + HV_MINVER + ") và Deploy → New version." : ""), true);
      return false;
    }
    hvMsg(typeof okText === "function" ? okText(res) : okText + (res.time ? " (" + hvDay(res.time) + ")" : ""));
    HV.editId = ""; HV.sel = {};
    return hvLoad().then(function(){ return true; });
  }).catch(function(e){ hvMsg("Lỗi kết nối: " + (e.message || e), true); return false; });
}

qs("hvReceive").addEventListener("click", function(){
  if (!hvHasClass()) return;
  var p = { op: "receive", school: state.school, cls: state.cls, note: qs("hvNote").value.trim() };
  p.teacher = qs("hvTeacher").value.trim(); p.time = qs("hvTime").value;
  if (!p.teacher) { hvMsg("Nhập tên giáo viên nhận lớp.", true); return; }
  if (/[,;\/]/.test(p.teacher)) { hvMsg("Mỗi lần chỉ nhập 1 giáo viên (không dùng dấu , ; /).", true); return; }
  hvCall(p, "Đã ghi nhận nhận lớp").then(function(ok){ if (ok) { qs("hvNote").value = ""; qs("hvTime").value = ""; } });
});

qs("hvList").addEventListener("click", function(ev){
  var b = ev.target.closest ? ev.target.closest("button[data-a]") : null;
  if (!b) return;
  var a = b.getAttribute("data-a"), id = b.getAttribute("data-id");
  var r = HV.rows.filter(function(x){ return x.id === id; })[0];
  if (a === "cancel") { HV.editId = ""; hvRender(); return; }
  if (a === "edit") { HV.editId = id; hvRender(); return; }
  if (!r && a !== "cancel") return;
  if (a === "return") {
    var p = { op: "return", id: id, note: qs("hvNote").value.trim() };
    p.time = qs("hvTime").value;
    hvCall(p, "Đã ghi nhận trả lớp").then(function(ok){ if (ok) { qs("hvNote").value = ""; qs("hvTime").value = ""; } });
  } else if (a === "del") {
    uiConfirm("Xóa lượt nhận lớp của “" + r.teacher + "” (" + hvDay(r.inT) + ")? Không khôi phục được.", function(){
      hvCall({ op: "delete", id: id }, "Đã xóa");
    });
  } else if (a === "save") {
    hvCall({ op: "edit", id: id, inTime: qs("hvEIn").value, outTime: qs("hvEOut").value, note: qs("hvENote").value.trim() }, "Đã cập nhật");
  }
});

qs("hvAll").addEventListener("change", function(){ HV.all = qs("hvAll").checked; HV.editId = ""; hvMsg(""); hvLoad(); });

// ---- Quản lý: xóa nhiều lượt / xóa tất cả / đồng bộ từ phân công ----
qs("hvList").addEventListener("change", function(ev){
  var t = ev.target;
  if (t.id === "hvChkAll") { HV.sel = {}; if (t.checked) HV.rows.forEach(function(r){ HV.sel[r.id] = true; }); hvRender(); return; }
  var id = t.getAttribute && t.getAttribute("data-sel");
  if (id) { if (t.checked) HV.sel[id] = true; else delete HV.sel[id]; hvRender(); }
});
qs("hvDelSel").addEventListener("click", function(){
  var ids = Object.keys(HV.sel);
  if (!isManager() || !ids.length) return;
  uiConfirm("Xóa " + ids.length + " lượt đã chọn? Không khôi phục được.", function(){
    hvCall({ op: "deleteMany", ids: JSON.stringify(ids) }, function(res){ return "Đã xóa " + (res.deleted || 0) + " lượt."; });
  });
});
qs("hvDelAll").addEventListener("click", function(){
  if (!isManager() || !HV.rows.length) return;
  var scoped = hvScoped(), p = { op: "clear" };
  if (scoped) { p.school = state.school; p.cls = state.cls; }
  uiConfirm(scoped ? "Xóa TOÀN BỘ nhật ký của " + state.school + " — Lớp " + state.cls + " (" + HV.rows.length + " lượt)? Không khôi phục được."
                   : "Xóa TOÀN BỘ nhật ký của MỌI LỚP (" + HV.rows.length + " lượt)? Không khôi phục được.", function(){
    hvCall(p, function(res){ return "Đã xóa " + (res.deleted || 0) + " lượt."; });
  });
});
qs("hvSync").addEventListener("click", function(){
  if (!isManager()) return;
  var p = { op: "sync" };
  if (hvScoped()) { p.school = state.school; p.cls = state.cls; }
  hvCall(p, function(res){ return res.opened ? "Đã tạo " + res.opened + " lượt “đang nhận lớp” từ phân công (ngày " + hvDay(res.time) + ")." : "Nhật ký đã khớp với phân công, không cần tạo thêm."; });
});

// Quản lý: xóa lịch dạy thay (kể cả đã hết hạn) ngay trong bảng "Danh sách giáo viên nhận lớp"
qs("hvRoster").addEventListener("click", function(ev){
  var b = ev.target.closest ? ev.target.closest("button[data-subdel]") : null;
  if (!b || !isManager()) return;
  var subId = b.getAttribute("data-subdel");
  uiConfirm("Xóa lịch dạy thay của “" + b.getAttribute("data-n") + "”? Không khôi phục được.", function(){
    hvCall({ _sub: 1, id: subId }, "Đã xóa lịch dạy thay");
  });
});
