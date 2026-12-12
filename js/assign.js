"use strict";
// Phân công giáo viên (tích chọn trường/lớp)
qs("btnSaveTeacher").addEventListener("click", function(){
  if (!state.school || !state.cls) return;
  apiPost({ action:"appTeacherSave", school:state.school, cls:state.cls, teacher: qs("inpTeacher").value.trim() })
    .then(function(res){
      if (res.status !== "ok") { alert("Lỗi: " + res.message); return; }
      loadClassData(true);
    });
});

// ---------------- Phân công giáo viên (tích chọn trường / lớp) ----------------
var AS = { schools: [], teachers: [], sel: {}, loaded: false };
function foldT(s){ return fold(String(s||"").replace(/\s+/g," ")).trim(); }
function splitT(cell){ return String(cell||"").split(/[,;\/\n]+/).map(foldT).filter(Boolean); }
function asKey(school, cls){ return school + "|" + cls; }

// Tích sẵn các lớp mà giáo viên đang gõ đã được phân công
function asSyncSel(){
  var t = foldT(qs("asTeacher").value);
  AS.sel = {};
  if (!t || qs("asSubOn").checked) return; // dạy thay: chỉ tích lớp cần cấp quyền
  AS.schools.forEach(function(sc){ sc.classes.forEach(function(c){
    if (c.canAssign && splitT(c.teacher).indexOf(t) > -1) AS.sel[asKey(sc.name, c.cls)] = true;
  }); });
}

function asRender(){
  asHideConfirm();
  var q = foldT(qs("asSearch").value), box = qs("asTree");
  var html = "", shown = 0;
  AS.schools.forEach(function(sc, si){
    var schoolHit = !q || foldT(sc.name).indexOf(q) > -1;
    var cls = sc.classes.filter(function(c){ return schoolHit || foldT(c.cls).indexOf(q) > -1; });
    if (!cls.length) return;
    shown++;
    var able = cls.filter(function(c){ return c.canAssign; });
    var on = able.filter(function(c){ return AS.sel[asKey(sc.name, c.cls)]; }).length;
    html += "<div class='as-school'><label class='as-head'><input type='checkbox' data-school='" + si + "'" +
      (on && on === able.length ? " checked" : "") + (able.length ? "" : " disabled") + " data-ind='" + (on && on < able.length ? 1 : 0) + "'/> " +
      "<span>" + escapeHtml(sc.name) + "</span><span class='cnt'>" + on + "/" + able.length + " lớp</span></label><div class='as-classes'>";
    cls.forEach(function(c){
      var k = asKey(sc.name, c.cls), ck = !!AS.sel[k];
      var others = rawOthers(c.teacher);
      html += "<label class='as-cls" + (ck ? " on" : "") + (c.canAssign ? "" : " off") + "'><input type='checkbox' data-k='" + escapeAttr(k) + "'" +
        (ck ? " checked" : "") + (c.canAssign ? "" : " disabled") + "/><span>Lớp " + escapeHtml(c.cls) +
        "<small>" + (c.count ? c.count + " học sinh" : "chưa có học sinh") +
        (others ? " · GV: " + escapeHtml(others) : "") + "</small></span></label>";
    });
    html += "</div></div>";
  });
  box.innerHTML = html || "<div class='empty'>" + (AS.loaded ? "Không có trường/lớp nào." : "Đang tải...") + "</div>";
  Array.prototype.forEach.call(box.querySelectorAll("input[data-ind='1']"), function(i){ i.indeterminate = true; });
  Array.prototype.forEach.call(box.querySelectorAll("input[data-k]"), function(i){
    i.addEventListener("change", function(){
      var k = i.getAttribute("data-k");
      if (i.checked) AS.sel[k] = true; else delete AS.sel[k];
      asRender();
    });
  });
  Array.prototype.forEach.call(box.querySelectorAll("input[data-school]"), function(i){
    i.addEventListener("change", function(){
      var sc = AS.schools[+i.getAttribute("data-school")];
      sc.classes.forEach(function(c){
        if (!c.canAssign) return;
        if (q && !(foldT(sc.name).indexOf(q) > -1 || foldT(c.cls).indexOf(q) > -1)) return;
        if (i.checked) AS.sel[asKey(sc.name, c.cls)] = true; else delete AS.sel[asKey(sc.name, c.cls)];
      });
      asRender();
    });
  });
}
// Hiện các giáo viên khác của lớp (không kể giáo viên đang chọn)
function rawOthers(cell){
  var t = foldT(qs("asTeacher").value);
  return String(cell||"").split(/[,;\/\n]+/).map(function(x){ return x.trim(); })
    .filter(function(x){ return x && foldT(x) !== t; }).join(", ");
}

function asLoad(){
  qs("asMsg").textContent = ""; qs("asTree").innerHTML = "<div class='empty'>Đang tải...</div>";
  apiGet({ action:"appAssignGet" }).then(function(res){
    if (!res || res.status !== "ok") {
      qs("asTree").innerHTML = "<div class='empty'>" + escapeHtml((res && res.message) || "Không tải được.") +
        (res && /Action không hợp lệ/.test(res.message||"") ? "<br>Cần dán Code.gs mới (v1.0.7) và Deploy phiên bản mới." : "") + "</div>";
      return;
    }
    AS.schools = res.schools || []; AS.teachers = res.teachers || []; AS.loaded = true;
    asSyncSel(); asRender(); asRenderList();
  }).catch(function(e){ qs("asTree").innerHTML = "<div class='empty'>Lỗi kết nối: " + escapeHtml(e.message||e) + "</div>"; });
}

qs("btnAssign").addEventListener("click", function(){
  qs("asTeacher").value = ""; qs("asSearch").value = ""; qs("asSubOn").checked = false; qs("asSubDates").style.display = "none"; qs("asSubFrom").value = ""; qs("asSubTo").value = ""; qs("asListSearch").value = ""; AS.sel = {}; AS.loaded = false;
  qs("asListMsg").textContent = ""; qs("asList").innerHTML = "<div class='empty'>Đang tải...</div>";
  asTab("assign");
  qs("assignBg").style.display = "flex";
  asLoad();
  setTimeout(function(){ qs("asTeacher").focus(); }, 50);
});
function closeAssign(){ qs("assignBg").style.display = "none"; if (state.school && state.cls) loadClassData(true); }
qs("assignClose").onclick = closeAssign;
qs("assignBg").addEventListener("click", function(e){ if (e.target === qs("assignBg")) closeAssign(); });
qs("asTeacher").addEventListener("input", function(){ asSyncSel(); asRender(); });
qs("asTeacher").addEventListener("change", function(){ asSyncSel(); asRender(); });
qs("asSearch").addEventListener("input", asRender);
function asSetAll(on){
  var q = foldT(qs("asSearch").value);
  AS.schools.forEach(function(sc){ sc.classes.forEach(function(c){
    if (!c.canAssign) return;
    if (q && !(foldT(sc.name).indexOf(q) > -1 || foldT(c.cls).indexOf(q) > -1)) return;
    if (on) AS.sel[asKey(sc.name, c.cls)] = true; else delete AS.sel[asKey(sc.name, c.cls)];
  }); });
  asRender();
}
qs("asAll").onclick = function(){ asSetAll(true); };
qs("asNone").onclick = function(){ asSetAll(false); };

// Tên chuẩn: nếu đã có giáo viên trùng tên (không phân biệt hoa/thường/dấu) thì dùng đúng cách viết đã có
function asCanon(t){
  var k = foldT(t);
  for (var i = 0; i < AS.teachers.length; i++) if (foldT(AS.teachers[i]) === k) return AS.teachers[i];
  return String(t || "").replace(/\s+/g, " ").trim();
}
function asBadName(t){ return /[,;\/]/.test(t); }
function verGE(v, min){
  var a = String(v || "").split(".").map(Number), b = min.split(".").map(Number);
  for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; }
  return true;
}
function asHideConfirm(){ var b = qs("asConfirm"); b.style.display = "none"; b.innerHTML = ""; }

// Lớp đang được tích mà đã có giáo viên KHÁC
function asConflicts(){
  var out = [];
  AS.schools.forEach(function(sc){ sc.classes.forEach(function(c){
    if (!AS.sel[asKey(sc.name, c.cls)]) return;
    var others = rawOthers(c.teacher);
    if (others) out.push({ school: sc.name, cls: c.cls, others: others });
  }); });
  return out;
}
function asAskConflict(t, list){
  var box = qs("asConfirm"), canReplace = verGE(curWs() && curWs().ver, "1.0.7");
  box.innerHTML = "<b>⚠️ " + list.length + " lớp đã có giáo viên khác</b><ul>" +
    list.slice(0, 8).map(function(x){ return "<li>" + escapeHtml(x.school) + " — Lớp " + escapeHtml(x.cls) + ": <b>" + escapeHtml(x.others) + "</b></li>"; }).join("") +
    (list.length > 8 ? "<li>… và " + (list.length - 8) + " lớp nữa</li>" : "") + "</ul>" +
    "<div class='as-confirm-btns'>" +
    (canReplace ? "<button type='button' data-m='replace'>🔁 Thay thế giáo viên cũ bằng " + escapeHtml(t) + "</button>" : "") +
    "<button type='button' class='secondary' data-m='add'>➕ Thêm " + escapeHtml(t) + " (lớp có nhiều giáo viên)</button>" +
    "<button type='button' class='secondary' data-m='cancel'>Hủy</button></div>" +
    (canReplace ? "" : "<div style='margin-top:6px'>" + tipHtml("Muốn dùng “Thay thế” cần dán Code.gs v1.0.7 trở lên và Deploy New version.") + "</div>");
  box.style.display = "block";
  Array.prototype.forEach.call(box.querySelectorAll("button"), function(b){
    b.onclick = function(){ var m = b.getAttribute("data-m"); asHideConfirm(); if (m !== "cancel") asDoSave(t, m); };
  });
  box.scrollIntoView({ block: "nearest" });
}

qs("asSave").addEventListener("click", function(){
  var t = asCanon(qs("asTeacher").value);
  if (!t) { qs("asMsg").textContent = "Cần nhập tên giáo viên."; qs("asTeacher").focus(); return; }
  if (asBadName(t)) { qs("asMsg").textContent = "Mỗi lần chỉ nhập 1 giáo viên (không dùng dấu , ; /)."; qs("asTeacher").focus(); return; }
  qs("asTeacher").value = t;
  if (qs("asSubOn").checked) { asSaveSub(t); return; }
  var conflicts = asConflicts();
  if (conflicts.length) { qs("asMsg").textContent = ""; asAskConflict(t, conflicts); return; }
  asDoSave(t, "add");
});

qs("asSubOn").addEventListener("change", function(){
  qs("asSubDates").style.display = this.checked ? "" : "none";
  asSyncSel(); asRender();
});
// Dạy thay: không đổi giáo viên chính, chỉ cấp quyền trong khoảng ngày
function asSaveSub(t){
  var from = qs("asSubFrom").value, to = qs("asSubTo").value || from, msg = qs("asMsg");
  var list = Object.keys(AS.sel).map(function(k){ var i = k.lastIndexOf("|"); return { school:k.slice(0, i), cls:k.slice(i + 1) }; });
  if (!verGE(curWs() && curWs().ver, "1.0.12")) { msg.textContent = "Cần Code.gs v1.0.12: dán code mới, Deploy → New version, rồi đăng nhập lại."; return; }
  if (!from || to < from) { msg.textContent = "Chọn khoảng ngày dạy thay hợp lệ."; return; }
  if (!list.length) { msg.textContent = "Tích ít nhất 1 lớp cần dạy thay."; return; }
  var btn = qs("asSave"); btn.disabled = true; msg.textContent = "Đang kiểm tra lịch dạy thay…";
  // Tìm trước những lớp giáo viên này đã có lịch dạy thay trùng ngày, để người dùng quyết định thay vì chỉ báo lỗi
  apiGet({ action:"appSubGet" }).then(function(res){
    btn.disabled = false;
    var keys = {}; list.forEach(function(x){ keys[asKey(x.school, x.cls)] = true; });
    var dup = ((res && res.status === "ok" && res.entries) || []).filter(function(e){
      return foldT(e.teacher) === foldT(t) && keys[asKey(e.school, e.cls)] && e.from <= to && from <= e.to;
    });
    if (!dup.length) { asDoSaveSub(t, list, from, to); return; }
    msg.textContent = "";
    asAskSubDup(t, list, from, to, dup);
  }).catch(function(){ btn.disabled = false; asDoSaveSub(t, list, from, to); });
}
function asAskSubDup(t, list, from, to, dup){
  var box = qs("asConfirm"), day = function(x){ return String(x).split("-").reverse().join("/"); };
  box.innerHTML = "<b>⚠️ " + escapeHtml(t) + " đã có lịch dạy thay trùng ngày ở " + dup.length + " lớp</b><ul>" +
    dup.slice(0, 8).map(function(x){ return "<li>" + escapeHtml(x.school) + " — Lớp " + escapeHtml(x.cls) + ": " + day(x.from) + " → " + day(x.to) + "</li>"; }).join("") +
    (dup.length > 8 ? "<li>… và " + (dup.length - 8) + " lớp nữa</li>" : "") + "</ul>" +
    "<div class='as-confirm-btns'>" +
    "<button type='button' data-m='replace'>🔁 Xóa lịch cũ trùng, ghi lại theo ngày mới</button>" +
    (dup.length < list.length ? "<button type='button' class='secondary' data-m='skip'>Bỏ qua lớp trùng, lưu " + (list.length - dup.length) + " lớp còn lại</button>" : "") +
    "<button type='button' class='secondary' data-m='cancel'>Hủy</button></div>";
  box.style.display = "block";
  Array.prototype.forEach.call(box.querySelectorAll("button"), function(b){
    b.onclick = function(){
      var m = b.getAttribute("data-m"); asHideConfirm();
      if (m === "cancel") return;
      if (m === "skip") {
        var bad = {}; dup.forEach(function(x){ bad[asKey(x.school, x.cls)] = true; });
        asDoSaveSub(t, list.filter(function(x){ return !bad[asKey(x.school, x.cls)]; }), from, to); return;
      }
      qs("asMsg").textContent = "Đang xóa lịch cũ…"; qs("asSave").disabled = true;
      dup.reduce(function(p, x){ return p.then(function(){ return apiPost({ action:"appSubSave", op:"delete", id:x.id }); }); }, Promise.resolve())
        .then(function(){ qs("asSave").disabled = false; asDoSaveSub(t, list, from, to); })
        .catch(function(e){ qs("asSave").disabled = false; qs("asMsg").textContent = "Lỗi kết nối: " + (e.message || e); });
    };
  });
  box.scrollIntoView({ block: "nearest" });
}
function asDoSaveSub(t, list, from, to){
  var msg = qs("asMsg"), btn = qs("asSave");
  btn.disabled = true; msg.textContent = "Đang lưu...";
  apiPost({ action:"appSubSave", op:"addMany", teacher:t, from:from, to:to, sel:JSON.stringify(list) }).then(function(res){
    btn.disabled = false;
    if (!res || res.status !== "ok") { msg.textContent = "Lỗi: " + ((res && res.message) || "không lưu được"); return; }
    msg.textContent = "Đã cấp quyền dạy thay cho " + t + ": " + res.added + " lớp" + (res.skipped ? " · bỏ qua " + res.skipped + " (" + res.reason + ")" : "") + ".";
    AS.sel = {}; asRender();
  }).catch(function(e){ btn.disabled = false; msg.textContent = "Lỗi kết nối: " + (e.message || e); });
}

// Câu báo kết quả tự ghi nhật ký nhận lớp / trả lớp (do Apps Script v1.0.9 trả về)
function asLogText(res){
  if (!res) return "";
  if (res.logError) return " ⚠ Chưa ghi được nhật ký: " + res.logError;
  if (res.logOpened === undefined) return " (Apps Script chưa lên v1.0.9 nên nhật ký chưa tự ghi.)";
  var a = [];
  if (res.logOpened) a.push("nhận lớp " + res.logOpened);
  if (res.logClosed) a.push("trả lớp " + res.logClosed);
  return a.length ? " Đã ghi nhật ký: " + a.join(", ") + "." : "";
}

function asDoSave(t, mode){
  var list = [];
  AS.schools.forEach(function(sc){ sc.classes.forEach(function(c){
    if (AS.sel[asKey(sc.name, c.cls)]) list.push({ school: sc.name, cls: c.cls });
  }); });
  var btn = qs("asSave"); btn.disabled = true; qs("asMsg").textContent = "Đang lưu...";
  apiPost({ action:"appAssignSave", teacher:t, mode:mode, sel: JSON.stringify(list) }).then(function(res){
    btn.disabled = false;
    if (!res || res.status !== "ok") { qs("asMsg").textContent = "Lỗi: " + ((res && res.message) || "không lưu được"); return; }
    qs("asMsg").textContent = ((!res.added && !res.removed) ? "Không có thay đổi phân công (các lớp này đã được phân công từ trước)."
      : "Đã lưu cho " + t + ": " + list.length + " lớp" + (res.added ? " · thêm mới " + res.added : "") + (res.removed ? " · gỡ khỏi " + res.removed : "") + ".") + asLogText(res);
    asReload();
  }).catch(function(e){ btn.disabled = false; qs("asMsg").textContent = "Lỗi kết nối: " + (e.message||e); });
}

// Tải lại dữ liệu nhưng giữ nguyên tên giáo viên đang gõ + thông báo
function asReload(){
  return apiGet({ action:"appAssignGet" }).then(function(res){
    if (!res || res.status !== "ok") return;
    AS.schools = res.schools || []; AS.teachers = res.teachers || []; AS.loaded = true;
    asSyncSel(); asRender(); asRenderList();
  });
}

// ---------------- Tab "Đã phân công": sửa / xóa ----------------
function asTab(name){
  qs("asPaneAssign").style.display = name === "assign" ? "" : "none";
  qs("asPaneList").style.display = name === "list" ? "" : "none";
  Array.prototype.forEach.call(document.querySelectorAll(".as-tab"), function(b){ b.classList.toggle("active", b.getAttribute("data-tab") === name); });
  if (name === "list") asRenderList();
}
Array.prototype.forEach.call(document.querySelectorAll(".as-tab"), function(b){
  b.addEventListener("click", function(){ asTab(b.getAttribute("data-tab")); });
});

function rawT(cell){ return String(cell||"").split(/[,;\/\n]+/).map(function(x){ return x.trim(); }).filter(Boolean); }
// [{label, items:[{school, cls, count}]}] theo từng giáo viên
function asTeacherMap(){
  var m = {}, order = [];
  AS.schools.forEach(function(sc){ sc.classes.forEach(function(c){
    rawT(c.teacher).forEach(function(n){
      var k = foldT(n); if (!k) return;
      if (!m[k]) { m[k] = { label: n, items: [] }; order.push(k); }
      m[k].items.push({ school: sc.name, cls: c.cls, count: c.count });
    });
  }); });
  return order.map(function(k){ return m[k]; }).sort(function(a, b){ return a.label.localeCompare(b.label, "vi"); });
}

function asRenderList(){
  var q = foldT(qs("asListSearch").value), html = "";
  asTeacherMap().forEach(function(t){
    var hit = !q || foldT(t.label).indexOf(q) > -1;
    var items = t.items.filter(function(x){ return hit || foldT(x.school + " " + x.cls).indexOf(q) > -1; });
    if (!items.length) return;
    var ta = " data-t='" + escapeAttr(t.label) + "'";
    html += "<div class='as-t'><div class='as-t-head'><b>" + escapeHtml(t.label) + "</b><span class='cnt'>" + t.items.length + " lớp</span>" +
      "<button type='button' class='secondary' data-a='rename' data-n='" + t.items.length + "'" + ta + ">✎ Sửa tên</button>" +
      "<button type='button' class='secondary' data-a='open'" + ta + ">Chọn lớp…</button>" +
      "<button type='button' class='danger' data-a='clear' data-n='" + t.items.length + "'" + ta + ">🗑 Gỡ hết</button></div><div class='as-chips'>";
    items.forEach(function(x){
      var ca = ta + " data-s='" + escapeAttr(x.school) + "' data-c='" + escapeAttr(x.cls) + "'";
      html += "<span class='chip'>" + escapeHtml(x.school) + " · Lớp " + escapeHtml(x.cls) +
        "<button type='button' data-a='swap' title='Đổi sang giáo viên khác'" + ca + ">✎</button>" +
        "<button type='button' class='x' data-a='del' title='Gỡ khỏi lớp này'" + ca + ">✕</button></span>";
    });
    html += "</div></div>";
  });
  qs("asList").innerHTML = html || "<div class='empty'>" + (AS.loaded ? (q ? "Không có kết quả." : "Chưa có phân công nào.") : "Đang tải...") + "</div>";
}
qs("asListSearch").addEventListener("input", asRenderList);

function asChange(params){
  var wv = curWs() && curWs().ver;
  if (!verGE(wv, "1.0.7")) {
    qs("asListMsg").textContent = "Lỗi: Apps Script đang chạy bản " + (/^\d/.test(String(wv||"")) ? "v" + wv : "cũ") +
      ". Sửa/xóa phân công cần Code.gs v1.0.7: dán file Code-gop-1-file.gs.txt vào Apps Script → Deploy → Manage deployments → Edit → New version → Deploy.";
    return;
  }
  qs("asListMsg").textContent = "Đang cập nhật...";
  var body = { action:"appAssignChange" };
  Object.keys(params).forEach(function(k){ body[k] = params[k]; });
  apiPost(body).then(function(res){
    if (!res || res.status !== "ok") {
      qs("asListMsg").textContent = "Lỗi: " + ((res && res.message) || "không cập nhật được") +
        (res && /Action không hợp lệ/.test(res.message||"") ? " — cần dán Code.gs mới (v1.0.7) và Deploy → New version." : "");
      return;
    }
    qs("asListMsg").textContent = (res.changed ? "Đã cập nhật " + res.changed + " lớp." : "Không có thay đổi.") + asLogText(res);
    return asReload();
  }).catch(function(e){ qs("asListMsg").textContent = "Lỗi kết nối: " + (e.message||e); });
}

qs("asList").addEventListener("click", function(ev){
  var b = ev.target.closest ? ev.target.closest("button[data-a]") : null;
  if (!b) return;
  var a = b.getAttribute("data-a"), t = b.getAttribute("data-t"), s = b.getAttribute("data-s"), c = b.getAttribute("data-c"), n = b.getAttribute("data-n");
  var nw;
  if (a === "open") { // sang tab Phân công với giáo viên này
    qs("asTeacher").value = t; asSyncSel(); asRender(); asTab("assign"); return;
  }
  if (a === "del") {
    if (!confirm("Gỡ giáo viên “" + t + "” khỏi lớp " + c + " (" + s + ")?")) return;
    asChange({ teacher:t, newTeacher:"", school:s, cls:c }); return;
  }
  if (a === "clear") {
    if (!confirm("Gỡ giáo viên “" + t + "” khỏi TẤT CẢ " + n + " lớp?")) return;
    asChange({ teacher:t, newTeacher:"" }); return;
  }
  if (a === "rename") {
    nw = prompt("Sửa tên giáo viên “" + t + "” (áp dụng cho " + n + " lớp) thành:", t);
  } else { // swap
    nw = prompt("Đổi giáo viên của lớp " + c + " (" + s + ") từ “" + t + "” sang:", t);
  }
  if (nw === null) return;
  nw = asCanon(nw);
  if (!nw) { qs("asListMsg").textContent = "Tên mới không được để trống (muốn bỏ thì bấm ✕ / Gỡ hết)."; return; }
  if (asBadName(nw)) { qs("asListMsg").textContent = "Mỗi lần chỉ nhập 1 giáo viên (không dùng dấu , ; /)."; return; }
  if (nw === t) return;
  var p = { teacher:t, newTeacher:nw };
  if (a === "swap") { p.school = s; p.cls = c; }
  asChange(p);
});


// ---------------- Ô chọn giáo viên: mũi tên mở đủ danh sách, nút thêm người mới ----------------
function asMenuOpen(filter){
  var m = qs("asTeacherMenu"), cur = foldT(qs("asTeacher").value), k = filter ? foldT(qs("asTeacher").value) : "";
  var list = AS.teachers.filter(function(n){ return !k || foldT(n).indexOf(k) > -1; });
  m.innerHTML = list.map(function(n){
    return "<button type='button' role='option' data-n='" + escapeAttr(n) + "'" + (foldT(n) === cur ? " class='cur'" : "") + ">" + escapeHtml(n) + "</button>";
  }).join("") || "<div class='none'>" + (AS.teachers.length ? "Không có tên khớp." : "Chưa có giáo viên nào được lưu.") + "</div>";
  m.hidden = false; qs("asTeacher").setAttribute("aria-expanded", "true");
  var c = m.querySelector(".cur"); if (c) m.scrollTop = c.offsetTop - 40;
}
function asMenuClose(){ qs("asTeacherMenu").hidden = true; qs("asTeacher").setAttribute("aria-expanded", "false"); }
function asTeacherChanged(){ asSyncSel(); asRender(); }
qs("asTeacherToggle").addEventListener("click", function(){
  if (qs("asTeacherMenu").hidden) asMenuOpen(false); else asMenuClose();
});
qs("asTeacherNew").addEventListener("click", function(){
  asMenuClose();
  qs("asTeacher").value = ""; asTeacherChanged();
  qs("asMsg").textContent = "Nhập tên giáo viên mới, rồi tích các lớp và bấm Lưu phân công.";
  qs("asTeacher").focus();
});
qs("asTeacherMenu").addEventListener("mousedown", function(e){ e.preventDefault(); }); // giữ focus ở ô nhập
qs("asTeacherMenu").addEventListener("click", function(e){
  var b = e.target.closest("button[data-n]"); if (!b) return;
  qs("asTeacher").value = b.getAttribute("data-n"); asMenuClose(); asTeacherChanged(); qs("asMsg").textContent = "";
});
qs("asTeacher").addEventListener("input", function(){ if (!qs("asTeacherMenu").hidden) asMenuOpen(true); });
qs("asTeacher").addEventListener("keydown", function(e){
  if (e.key === "Escape") asMenuClose();
  else if (e.key === "ArrowDown" && qs("asTeacherMenu").hidden) { e.preventDefault(); asMenuOpen(false); }
});
document.addEventListener("mousedown", function(e){ if (!e.target.closest(".as-combo")) asMenuClose(); });
qs("assignClose").addEventListener("click", asMenuClose);
