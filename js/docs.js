"use strict";
// Tài liệu: quản lý thêm / sửa / xóa link; mọi người bấm "Xem" để mở ngay trong hệ thống (Code.gs v1.0.18+)
var DOCS = [];
function docsMsg(t, bad){ var m = qs("docsMsg"); m.textContent = t || ""; m.style.color = bad ? "#b42318" : ""; }
function docsHost(u){ var m = String(u).match(/^https?:\/\/([^\/?#]+)/i); return m ? m[1].replace(/^www\./, "") : ""; }
function docsErr(res){
  var msg = (res && res.message) || "Lỗi không xác định.";
  if (/không hợp lệ|không có quyền thực hiện/.test(msg)) msg = "Apps Script chưa có mục Tài liệu — cần dán Code.gs v1.0.18 và Deploy → New version.";
  return msg;
}
function docsRender(){
  var mgr = isManager(), html = ""; if (typeof dnLayout === "function") dnLayout();
  qs("docsAdd").style.display = mgr ? "flex" : "none";
  if (!DOCS.length) { qs("docsList").innerHTML = "<div class='empty'>" + (mgr ? "Chưa có tài liệu nào. Nhập tiêu đề và link ở trên rồi bấm Thêm." : "Chưa có tài liệu nào.") + "</div>"; return; }
  DOCS.forEach(function(d){
    var who = mgr ? "<small class='doc-who'>" + docsWhoText(d.viewers || []) + "</small>" : "";
    var from = (d.by || d.at) ? "<small class='doc-from'>" + (d.by ? "Gửi bởi <b>" + escapeHtml(d.by) + "</b>" : "") + (d.at && typeof noteDate === "function" ? (d.by ? " · " : "") + escapeHtml(noteDate(d.at)) : "") + "</small>" : "";
    html += "<div class='doc-item'><div class='doc-main'><b>" + escapeHtml(d.title) + "</b><small>" + escapeHtml(docsHost(d.url)) + "</small>" + from + who + "</div><div class='doc-btns'>" +
      "<button type='button' data-a='view' data-id='" + escapeAttr(d.id) + "'>👁 Xem</button>" +
      (mgr ? "<button type='button' class='secondary' data-a='who' data-id='" + escapeAttr(d.id) + "' title='Chọn giáo viên được xem'>👥</button>" +
             "<button type='button' class='secondary' data-a='edit' data-id='" + escapeAttr(d.id) + "' title='Sửa'>✎</button>" +
             "<button type='button' class='danger' data-a='del' data-id='" + escapeAttr(d.id) + "' title='Xóa'>🗑</button>" : "") +
      "</div></div>";
  });
  qs("docsList").innerHTML = html;
}
function docsLoad(){ if (typeof dnLoad === "function") dnLoad(); } // tải chung cùng ghi chú (notes.js)
function docsSave(p, okMsg){
  docsMsg("Đang lưu…");
  p.action = "appDocsSave";
  return apiPost(p).then(function(res){
    if (res.status !== "ok") { docsMsg(docsErr(res), true); return false; }
    docsMsg(okMsg); docsLoad(); setTimeout(function(){ if (qs("docsMsg").textContent === okMsg) docsMsg(""); }, 2500); return true;
  }).catch(function(e){ docsMsg("Không gọi được API: " + (e.message || e), true); return false; });
}
function docsAdd(){
  var t = qs("docTitle").value.trim(), u = qs("docUrl").value.trim();
  if (!t) { docsMsg("Nhập tiêu đề tài liệu.", true); qs("docTitle").focus(); return; }
  if (!/^https:\/\/\S+\.\S+$/i.test(u)) { docsMsg("Link phải bắt đầu bằng https:// và không có khoảng trắng.", true); qs("docUrl").focus(); return; }
  qs("docAddBtn").disabled = true;
  docsSave({ op: "add", title: t, url: u, viewers: DOC_NEW_WHO.join(";") }, "Đã thêm tài liệu.").then(function(ok){
    qs("docAddBtn").disabled = false;
    if (ok) { qs("docTitle").value = ""; qs("docUrl").value = ""; DOC_NEW_WHO = []; docsWhoBtn(); }
  });
}
// Mở trang (main.js gọi sau khi đăng nhập hợp lệ)
function pageInit(){ DOCS = []; docsRender(); notesInit(); }
qs("docAddBtn").onclick = docsAdd;
["docTitle", "docUrl"].forEach(function(id){ qs(id).addEventListener("keydown", function(e){ if (e.key === "Enter") { e.preventDefault(); docsAdd(); } }); });
qs("docsList").addEventListener("click", function(e){
  var b = e.target.closest ? e.target.closest("button[data-a]") : null; if (!b) return;
  var id = b.getAttribute("data-id"), a = b.getAttribute("data-a"), d = DOCS.filter(function(x){ return x.id === id; })[0];
  if (!d) return;
  if (a === "view") { window.open(d.url, "_blank", "noopener,noreferrer"); return; }
  if (!isManager()) return;
  if (a === "who") { docsPickViewers(d.title, d.viewers || [], function(v){ docsSave({ op: "viewers", id: id, viewers: v.join(";") }, "Đã cập nhật người xem."); }); return; }
  if (a === "del") uiConfirm("Xóa tài liệu “" + d.title + "”? Giáo viên sẽ không còn thấy tài liệu này.", function(){ docsSave({ op: "delete", id: id }, "Đã xóa tài liệu."); });
  else if (a === "edit") uiPrompt("Tiêu đề tài liệu:", d.title, function(t){
    if (t === null) return;
    uiPrompt("Link (https://…):", d.url, function(u){ if (u !== null) docsSave({ op: "edit", id: id, title: t.trim(), url: u.trim() }, "Đã cập nhật tài liệu."); });
  });
});

// ---- Khung xem tài liệu ngay trong hệ thống (toàn màn hình) ----
// Đổi link thường sang link nhúng được: Google Sheets / Docs / Slides / Forms / Drive, YouTube. Link khác dùng nguyên.
function embedUrl(u){
  u = String(u || ""); var m, g;
  if ((m = u.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/))) {
    g = u.match(/[?#&]gid=(\d+)/);
    return "https://docs.google.com/spreadsheets/d/" + m[1] + "/edit?rm=minimal" + (g ? "&gid=" + g[1] : "");
  }
  if ((m = u.match(/^https:\/\/docs\.google\.com\/(document|presentation)\/d\/([\w-]+)/))) return "https://docs.google.com/" + m[1] + "/d/" + m[2] + "/preview";
  if ((m = u.match(/^https:\/\/docs\.google\.com\/forms\/d\/(e\/)?([\w-]+)/))) return "https://docs.google.com/forms/d/" + (m[1] || "") + m[2] + "/viewform?embedded=true";
  if ((m = u.match(/^https:\/\/drive\.google\.com\/file\/d\/([\w-]+)/))) return "https://drive.google.com/file/d/" + m[1] + "/preview";
  if ((m = u.match(/^https:\/\/drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/))) return "https://drive.google.com/embeddedfolderview?id=" + m[1] + "#list";
  if ((m = u.match(/^https:\/\/(?:www\.)?youtube\.com\/watch\?(?:.*&)?v=([\w-]{6,})/)) || (m = u.match(/^https:\/\/youtu\.be\/([\w-]{6,})/))) return "https://www.youtube.com/embed/" + m[1];
  return u;
}
function embedOpen(title, url){
  qs("embedTitle").textContent = title || "Tài liệu";
  qs("embedOpen").href = url;
  qs("embedFrame").src = embedUrl(url);
  qs("embedBg").style.display = "flex";
}
function embedClose(){ qs("embedBg").style.display = "none"; qs("embedFrame").src = "about:blank"; }
qs("embedClose").onclick = embedClose;
document.addEventListener("keydown", function(e){
  if (e.key === "Escape" && qs("embedBg").style.display !== "none" && !document.querySelector(".ui-dlg-bg")) embedClose();
});


// ---- Chọn giáo viên được xem (Quản lý). Không chọn ai = mọi giáo viên đều xem ----
var DOC_NEW_WHO = [], DOC_TEACHERS = null;
function docsWhoText(v){
  if (!v.length) return "👥 Mọi giáo viên";
  return "👥 Chỉ: " + escapeHtml(v.slice(0, 3).join(", ")) + (v.length > 3 ? " (+" + (v.length - 3) + ")" : "");
}
function docsWhoBtn(){ qs("docWho").textContent = DOC_NEW_WHO.length ? "👥 " + DOC_NEW_WHO.length + " giáo viên" : "👥 Chọn giáo viên"; }
function docsTeachers(done){
  if (DOC_TEACHERS) { done(DOC_TEACHERS); return; }
  apiGet({ action: "appAssignGet" }).then(function(res){
    DOC_TEACHERS = (res && res.status === "ok" && res.teachers) || [];
    done(DOC_TEACHERS);
  }).catch(function(){ done([]); });
}
function docsPickViewers(title, current, onSave, okLabel){
  docsTeachers(function(list){
    var seen = {}, names = [];
    list.concat(current).forEach(function(n){ var k = fold(n); if (n && !seen[k]) { seen[k] = true; names.push(n); } });
    names.sort(function(a, b){ return a.localeCompare(b, "vi"); });
    var chosen = {}; current.forEach(function(n){ chosen[fold(n)] = true; });
    var bg = document.createElement("div"); bg.className = "ui-dlg-bg";
    bg.innerHTML = "<div class='ui-dlg doc-who-dlg' role='dialog' aria-modal='true'><h3>Ai được xem tài liệu</h3>" +
      "<div class='ui-dlg-msg'><b>" + escapeHtml(title || "") + "</b></div>" +
      "<label class='doc-who-all'><input type='checkbox' id='dwAll'> Tất cả giáo viên</label>" +
      "<input type='search' id='dwQ' class='ui-dlg-in' placeholder='Tìm giáo viên…' autocomplete='off'>" +
      "<div class='doc-who-list' id='dwList'></div><div class='hint' id='dwCount'></div>" +
      "<div class='ui-dlg-btns'><button type='button' class='secondary' id='dwNo'>Hủy</button><button type='button' id='dwOk'>" + escapeHtml(okLabel || "Lưu") + "</button></div></div>";
    document.body.appendChild(bg);
    var listEl = bg.querySelector("#dwList"), all = bg.querySelector("#dwAll"), q = bg.querySelector("#dwQ");
    function count(){ return names.filter(function(n){ return chosen[fold(n)]; }).length; }
    function paint(){
      var k = fold(q.value), c = count();
      all.checked = !c;
      listEl.innerHTML = names.filter(function(n){ return !k || fold(n).indexOf(k) > -1; }).map(function(n){
        return "<label><input type='checkbox' data-n='" + escapeAttr(n) + "'" + (chosen[fold(n)] ? " checked" : "") + "> " + escapeHtml(n) + "</label>";
      }).join("") || "<div class='empty'>" + (names.length ? "Không có tên khớp." : "Chưa có giáo viên nào được phân công.") + "</div>";
      bg.querySelector("#dwCount").textContent = c ? "Chỉ " + c + " giáo viên được chọn xem." : "Mọi giáo viên đều xem được.";
    }
    function close(){ document.removeEventListener("keydown", onKey, true); bg.remove(); }
    function onKey(e){ if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } }
    document.addEventListener("keydown", onKey, true);
    listEl.addEventListener("change", function(e){ var n = e.target.getAttribute("data-n"); if (n == null) return; if (e.target.checked) chosen[fold(n)] = true; else delete chosen[fold(n)]; paint(); });
    all.addEventListener("change", function(){ if (all.checked) chosen = {}; paint(); });
    q.addEventListener("input", paint);
    bg.querySelector("#dwNo").onclick = close;
    bg.querySelector("#dwOk").onclick = function(){ var v = names.filter(function(n){ return chosen[fold(n)]; }); close(); onSave(v); };
    bg.addEventListener("click", function(e){ if (e.target === bg) close(); });
    paint(); q.focus();
  });
}
qs("docWho").onclick = function(){ docsPickViewers("Tài liệu sắp thêm", DOC_NEW_WHO, function(v){ DOC_NEW_WHO = v; docsWhoBtn(); }, "Chọn xong"); };
