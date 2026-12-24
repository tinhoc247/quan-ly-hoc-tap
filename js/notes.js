"use strict";
// Ghi chú / thông báo (trang Tài liệu): Quản lý soạn văn bản có định dạng (dán từ Word / Google Docs / web đều được)
// và chọn giáo viên nhận; giáo viên chỉ thấy ghi chú gửi cho mình. Cần Code.gs v1.0.21+.
var NOTES = [], NOTE_MAX = 45000, NOTE_EDIT = { id:"", viewers:[], dirty:false }, noteSel = null;

// ---------- Lọc HTML: chỉ giữ thẻ / thuộc tính an toàn (dùng cả khi dán, khi lưu và khi hiển thị) ----------
var NOTE_OK = { p:1, br:1, div:1, span:1, b:1, strong:1, i:1, em:1, u:1, s:1, strike:1, a:1, ul:1, ol:1, li:1, h1:1, h2:1, h3:1, h4:1,
  table:1, thead:1, tbody:1, tfoot:1, tr:1, td:1, th:1, blockquote:1, hr:1, sub:1, sup:1, pre:1, code:1, small:1, font:1 };
var NOTE_DROP = { script:1, style:1, iframe:1, object:1, embed:1, link:1, meta:1, noscript:1, template:1, svg:1, math:1, form:1, input:1, button:1,
  textarea:1, select:1, option:1, img:1, video:1, audio:1, canvas:1, head:1, title:1, base:1, frame:1, frameset:1, applet:1, picture:1, source:1, track:1 };
var NOTE_CSS = { "color":1, "background-color":1, "background":1, "font-size":1, "font-weight":1, "font-style":1, "font-family":1, "text-decoration":1,
  "text-decoration-line":1, "text-align":1, "vertical-align":1, "line-height":1, "border":1, "border-top":1, "border-right":1, "border-bottom":1,
  "border-left":1, "border-collapse":1, "border-color":1, "border-style":1, "border-width":1, "border-radius":1, "padding":1, "padding-top":1,
  "padding-right":1, "padding-bottom":1, "padding-left":1, "margin":1, "margin-top":1, "margin-bottom":1, "margin-left":1, "width":1, "max-width":1,
  "white-space":1, "list-style-type":1, "text-indent":1 };
function noteStyle(v){
  var out = [];
  String(v || "").split(";").forEach(function(d){
    var i = d.indexOf(":"); if (i < 1) return;
    var p = d.slice(0, i).trim().toLowerCase(), val = d.slice(i + 1).trim();
    if (!NOTE_CSS[p] || !val || val.length > 160) return;
    if (/url\s*\(|expression|javascript|@import|\\|<|>/i.test(val)) return;
    out.push(p + ":" + val);
  });
  return out.join(";");
}
function noteWalk(node){
  Array.prototype.slice.call(node.childNodes).forEach(function(ch){
    if (ch.nodeType === 3) return;
    if (ch.nodeType !== 1) { node.removeChild(ch); return; }
    var t = ch.tagName.toLowerCase();
    if (NOTE_DROP[t]) { node.removeChild(ch); return; }
    noteWalk(ch);
    if (!NOTE_OK[t]) { while (ch.firstChild) node.insertBefore(ch.firstChild, ch); node.removeChild(ch); return; }
    var fontColor = t === "font" ? ch.getAttribute("color") : "";
    Array.prototype.slice.call(ch.attributes).forEach(function(a){
      var n = a.name.toLowerCase();
      if (n === "style") { var st = noteStyle(a.value); if (st) ch.setAttribute("style", st); else ch.removeAttribute("style"); }
      else if (t === "a" && n === "href") { if (!/^(https?:|mailto:)/i.test(a.value.trim())) ch.removeAttribute("href"); }
      else if ((n === "colspan" || n === "rowspan") && /^\d{1,2}$/.test(a.value)) { /* giữ */ }
      else ch.removeAttribute(a.name);
    });
    if (fontColor && /^#?[0-9a-z]{3,20}$/i.test(fontColor)) ch.style.color = fontColor;
    if (t === "a") {
      if (ch.getAttribute("href")) { ch.setAttribute("target", "_blank"); ch.setAttribute("rel", "noopener noreferrer"); }
    }
  });
}
function noteClean(html){
  html = String(html || "");
  var m = html.match(/<!--StartFragment-->([\s\S]*?)<!--EndFragment-->/i); if (m) html = m[1]; // dán từ Word / trình duyệt
  var doc = new DOMParser().parseFromString("<!DOCTYPE html><body>" + html, "text/html");
  noteWalk(doc.body);
  return doc.body.innerHTML.trim();
}

// ---------- Danh sách ----------
function notesMsg(t, bad){ var m = qs("notesMsg"); m.textContent = t || ""; m.style.color = bad ? "#b42318" : ""; }
function notesErr(res){
  var msg = (res && res.message) || "Lỗi không xác định.";
  if (/không hợp lệ|không có quyền thực hiện/.test(msg)) msg = "Apps Script chưa có mục Ghi chú — cần dán Code.gs v1.0.21 và Deploy → New version.";
  return msg;
}
function noteDate(at){ var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}:\d{2}))?/.exec(at || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] + (m[4] ? " " + m[4] : "") : (at || ""); }
function notesRender(){
  var mgr = isManager(), h = ""; if (typeof dnLayout === "function") dnLayout();
  qs("noteNew").style.display = mgr ? "" : "none";
  if (!NOTES.length) { qs("notesList").innerHTML = "<div class='empty'>" + (mgr ? "Chưa có ghi chú nào. Bấm “＋ Soạn ghi chú” để gửi thông báo cho giáo viên." : "Chưa có ghi chú nào dành cho bạn.") + "</div>"; return; }
  NOTES.forEach(function(n){
    h += "<article class='note-item'><header><div class='note-ttl'><b>" + escapeHtml(n.title) + "</b><small>" + escapeHtml(noteDate(n.at)) + (n.by ? " · Gửi bởi <b>" + escapeHtml(n.by) + "</b>" : "") + "</small>" +
      (mgr ? "<small class='doc-who'>" + docsWhoText(n.viewers || []) + "</small>" : "") + "</div>" +
      (mgr ? "<div class='doc-btns'><button type='button' class='secondary' data-a='who' data-id='" + escapeAttr(n.id) + "' title='Chọn giáo viên nhận'>👥</button>" +
             "<button type='button' class='secondary' data-a='edit' data-id='" + escapeAttr(n.id) + "' title='Sửa'>✎</button>" +
             "<button type='button' class='danger' data-a='del' data-id='" + escapeAttr(n.id) + "' title='Xóa'>🗑</button></div>" : "") +
      "</header><div class='note-body'>" + noteClean(n.html) + "</div></article>";
  });
  qs("notesList").innerHTML = h;
}
// Tải Tài liệu + Ghi chú trong 1 lần gọi (appDocsNotesGet, Code.gs v1.0.22+); Apps Script cũ thì tự quay về 2 lần gọi như trước.
// Có bộ nhớ tạm (localStorage) -> hiện NGAY dữ liệu lần trước, rồi cập nhật ngầm.
var DN_OLD = false;
function dnKey(){ return "ketqua_dn:" + (AUTH ? AUTH.ten + "|" + tmKeyPart() : ""); }
// Giáo viên: khung Tài liệu / Ghi chú nào trống thì ẩn để khung còn lại trải kín trang (cả hai trống thì giữ nguyên hai khung báo "chưa có")
function dnLayout(){
  var on = !isManager() && (DOCS.length > 0) !== (NOTES.length > 0);
  document.body.classList.toggle("dn-no-docs", on && !DOCS.length);
  document.body.classList.toggle("dn-no-notes", on && !NOTES.length);
}
function dnApply(docs, notes){
  DOCS = docs || []; NOTES = notes || [];
  docsMsg(""); notesMsg(""); docsRender(); notesRender();
  if (!isManager() && typeof nbMarkSeenAll === "function") nbMarkSeenAll(DOCS, NOTES); // đã xem -> tắt số đỏ
}
function dnCacheLoad(){ try { return JSON.parse(localStorage.getItem(dnKey()) || "null"); } catch (e) { return null; } }
function dnCacheSave(docs, notes){ try { localStorage.setItem(dnKey(), JSON.stringify({ docs:docs, notes:notes })); } catch (e) {} }
function dnLoadOld(){
  function one(p){ return apiGet(p).catch(function(e){ return { status:"error", message:"Không gọi được API: " + (e.message || e) }; }); }
  return Promise.all([one({ action:"appDocsGet" }), one({ action:"appNotesGet" })]).then(function(r){
    var d = r[0], n = r[1];
    if (d.status === "ok") { DOCS = d.docs || []; docsMsg(""); docsRender(); } else docsMsg(docsErr(d), true);
    if (n && n.status === "ok") { NOTES = n.notes || []; notesMsg(""); notesRender(); if (!isManager() && typeof nbMarkSeenAll === "function") nbMarkSeenAll(DOCS, NOTES); } else notesMsg(notesErr(n), true);
    if (d.status === "ok" && n && n.status === "ok") dnCacheSave(DOCS, NOTES);
  });
}
function dnLoad(){
  if (DN_OLD) return dnLoadOld();
  return apiGet({ action:"appDocsNotesGet" }).then(function(res){
    if (res && res.status === "ok") { dnApply(res.docs, res.notes); dnCacheSave(res.docs || [], res.notes || []); return; }
    if (res && /không hợp lệ|không có quyền thực hiện/.test(res.message || "")) { DN_OLD = true; return dnLoadOld(); } // Apps Script chưa có v1.0.22
    docsMsg(docsErr(res), true); notesMsg(notesErr(res), true);
  }).catch(function(e){ var m = "Không gọi được API: " + (e.message || e); docsMsg(m, true); notesMsg(m, true); });
}
function notesLoad(){ dnLoad(); }
function notesInit(){
  var c = dnCacheLoad();
  if (c && c.docs && c.notes) { dnApply(c.docs, c.notes); if (window.PL && PL.finish) PL.finish(); } // có dữ liệu cũ: hiện ngay, tắt vòng xoay sớm
  else { DOCS = []; NOTES = []; docsRender(); notesRender(); docsMsg("Đang tải…"); notesMsg("Đang tải…"); }
  dnLoad();
}
function notesSave(p, okMsg){
  notesMsg("Đang lưu…"); p.action = "appNotesSave";
  return apiPost(p).then(function(res){
    if (!res || res.status !== "ok") { notesMsg(notesErr(res), true); return false; }
    notesMsg(okMsg); notesLoad(); setTimeout(function(){ if (qs("notesMsg").textContent === okMsg) notesMsg(""); }, 2500); return true;
  }).catch(function(e){ notesMsg("Không gọi được API: " + (e.message || e), true); return false; });
}
qs("notesList").addEventListener("click", function(e){
  var b = e.target.closest ? e.target.closest("button[data-a]") : null; if (!b || !isManager()) return;
  var id = b.getAttribute("data-id"), a = b.getAttribute("data-a"), n = NOTES.filter(function(x){ return x.id === id; })[0]; if (!n) return;
  if (a === "who") docsPickViewers(n.title, n.viewers || [], function(v){ notesSave({ op:"viewers", id:id, viewers:v.join(";") }, "Đã cập nhật người nhận."); });
  else if (a === "edit") noteOpen(n);
  else if (a === "del") uiConfirm("Xóa ghi chú “" + n.title + "”? Giáo viên sẽ không còn thấy ghi chú này.", function(){ notesSave({ op:"delete", id:id }, "Đã xóa ghi chú."); });
});

// ---------- Trình soạn thảo ----------
function noteWhoBtn(){ qs("noteWho").textContent = NOTE_EDIT.viewers.length ? "👥 " + NOTE_EDIT.viewers.length + " giáo viên" : "👥 Chọn giáo viên"; }
function noteCount(){ var n = noteClean(qs("noteEd").innerHTML).length; qs("noteCnt").textContent = n + " / " + NOTE_MAX; qs("noteCnt").style.color = n > NOTE_MAX ? "#b42318" : ""; }
var noteCntT = 0;
function noteOpen(n){
  NOTE_EDIT = { id: n ? n.id : "", viewers: n ? (n.viewers || []).slice() : [], dirty:false };
  qs("noteHd").textContent = n ? "Sửa ghi chú" : "Soạn ghi chú";
  qs("noteTitle").value = n ? n.title : "";
  qs("noteEd").innerHTML = n ? noteClean(n.html) : "";
  noteSel = null; noteWhoBtn(); noteCount();
  qs("noteBg").style.display = "flex";
  try { document.execCommand("styleWithCSS", false, true); } catch (e) {}
  qs(n ? "noteEd" : "noteTitle").focus();
}
function noteClose(force){
  function go(){ qs("noteBg").style.display = "none"; qs("noteEd").innerHTML = ""; }
  if (force || !NOTE_EDIT.dirty) { go(); return; }
  uiConfirm("Bỏ nội dung đang soạn?", go);
}
function noteRestore(){
  var ed = qs("noteEd"); ed.focus();
  if (noteSel) { var s = getSelection(); s.removeAllRanges(); s.addRange(noteSel); }
}
function noteExec(cmd, val){ noteRestore(); try { document.execCommand(cmd, false, val); } catch (e) {} NOTE_EDIT.dirty = true; noteCount(); }
document.addEventListener("selectionchange", function(){
  var ed = qs("noteEd"), s = getSelection();
  if (ed && s.rangeCount && s.anchorNode && ed.contains(s.anchorNode)) noteSel = s.getRangeAt(0).cloneRange();
});
qs("noteTools").addEventListener("mousedown", function(e){ if (e.target.closest && e.target.closest("button")) e.preventDefault(); }); // giữ vùng đang chọn trong khung soạn
qs("noteTools").addEventListener("click", function(e){
  var b = e.target.closest ? e.target.closest("button[data-c]") : null; if (!b) return;
  var c = b.getAttribute("data-c");
  if (c !== "link") { noteExec(c); return; }
  var collapsed = !noteSel || noteSel.collapsed;
  uiPrompt("Địa chỉ link (https://…):", "https://", function(u){
    u = (u || "").trim(); if (!u) return;
    if (!/^https?:\/\/\S+$/i.test(u)) { uiAlert("Link phải bắt đầu bằng http:// hoặc https://"); return; }
    if (collapsed) noteExec("insertHTML", "<a href=\"" + escapeAttr(u) + "\">" + escapeHtml(u) + "</a>"); else noteExec("createLink", u);
  });
});
qs("noteBlock").addEventListener("change", function(){ noteExec("formatBlock", this.value); });
qs("noteFg").addEventListener("input", function(){ noteExec("foreColor", this.value); });
qs("noteHl").addEventListener("input", function(){ noteExec("hiliteColor", this.value); });
qs("noteEd").addEventListener("input", function(){ NOTE_EDIT.dirty = true; clearTimeout(noteCntT); noteCntT = setTimeout(noteCount, 300); });
qs("noteEd").addEventListener("paste", function(e){ // dán: giữ định dạng nhưng lọc bỏ phần không an toàn / rác
  var cd = e.clipboardData; if (!cd) return;
  var html = cd.getData("text/html"); e.preventDefault();
  if (html) document.execCommand("insertHTML", false, noteClean(html));
  else document.execCommand("insertText", false, cd.getData("text/plain"));
});
qs("noteEd").addEventListener("drop", function(e){ e.preventDefault(); }); // không kéo thả nội dung ngoài vào
qs("noteNew").onclick = function(){ noteOpen(null); };
qs("noteCancel").onclick = function(){ noteClose(false); };
qs("noteWho").onclick = function(){ docsPickViewers(qs("noteTitle").value.trim() || "Ghi chú", NOTE_EDIT.viewers, function(v){ NOTE_EDIT.viewers = v; NOTE_EDIT.dirty = true; noteWhoBtn(); }, "Chọn xong"); };
qs("noteTitle").addEventListener("input", function(){ NOTE_EDIT.dirty = true; });
qs("noteSave").onclick = function(){
  var title = qs("noteTitle").value.trim(), ed = qs("noteEd"), html = noteClean(ed.innerHTML);
  if (!title) { uiAlert("Nhập tiêu đề ghi chú.", function(){ qs("noteTitle").focus(); }); return; }
  if (!ed.textContent.trim() && !/<(table|hr)/i.test(html)) { uiAlert("Nội dung ghi chú đang trống."); return; }
  if (html.length > NOTE_MAX) { uiAlert("Nội dung quá dài (" + html.length + " / " + NOTE_MAX + " ký tự). Hãy rút gọn hoặc tách thành 2 ghi chú."); return; }
  var btn = qs("noteSave"); btn.disabled = true;
  notesSave({ op: NOTE_EDIT.id ? "edit" : "add", id: NOTE_EDIT.id, title: title, html: html, viewers: NOTE_EDIT.viewers.join(";") },
    NOTE_EDIT.id ? "Đã cập nhật ghi chú." : "Đã đăng ghi chú.").then(function(ok){ btn.disabled = false; if (ok) noteClose(true); });
};
document.addEventListener("keydown", function(e){
  if (e.key === "Escape" && qs("noteBg").style.display !== "none" && !document.querySelector(".ui-dlg-bg")) noteClose(false);
});
