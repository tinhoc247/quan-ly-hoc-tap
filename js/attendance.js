"use strict";
// Điểm danh kiểu bảng tính: chọn vùng, sao chép / dán, hoàn tác, chèn cột, dạy thay
var ATT_CYCLE = ["", "x", "V", "NL", "Mới"];
var ATT_MIN_TIET = 20;
var G = null; // { school, cls, students, N, d:{sess,cells,notes,cols,extra}, base, undo, redo, sel, subs, canCols }
var gDrag = false, gBuf = "";

function gCopyObj(o){ return JSON.parse(JSON.stringify(o)); }
function gEmpty(){ return { sess:{}, cells:{}, notes:{}, cols:{}, extra:{} }; }
function gSess(t){ return G.d.sess[t] || { ngay:"", gv:"", bai:"", done:false }; }
function gEditSess(t){ return G.d.sess[t] || (G.d.sess[t] = gSess(t)); }
function gClass(v){ return v === "x" ? "v-x" : v === "V" ? "v-V" : v === "NL" ? "v-NL" : v === "Mới" ? "v-new" : ""; }
function gNorm(v){ var m = { "":"", x:"x", v:"V", n:"NL", nl:"NL", m:"Mới", "mới":"Mới", moi:"Mới" }; var k = String(v).trim().toLowerCase(); return m.hasOwnProperty(k) ? m[k] : null; }
// Hiệu ứng chuyển lớp / mở bảng: mờ dần thay vì nháy trắng
(function(){
  var st = document.createElement("style");
  st.textContent = "#attBg{animation:attIn .18s ease-out}" +
    "@keyframes attIn{from{opacity:0}to{opacity:1}}" +
    "#attScroll{transition:opacity .15s ease}" +
    "#attScroll.att-busy{opacity:.45;pointer-events:none}" +
    "#attTable.att-in{animation:attTbl .24s ease-out}" +
    "@keyframes attTbl{from{opacity:0}to{opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){#attBg,#attTable.att-in{animation:none}#attScroll{transition:none}}";
  document.head.appendChild(st);
})();
function gBusy(on){ qs("attScroll").classList.toggle("att-busy", !!on); }
function gSay(t, color){ qs("attMsg").textContent = t; qs("attMsg").style.color = color || ""; }

// Chỉ gửi phần khác với bản đã lưu
function gDiff(a, b){
  var p = { sessions:[], cells:[], notes:[], cols:[], extra:[] };
  function keys(x, y){ return Object.keys(Object.assign({}, x, y)); }
  function sk(s){ return s ? [s.ngay, s.gv, s.bai, s.done ? 1 : ""].join("|") : "|||"; }
  keys(a.sess, b.sess).forEach(function(t){ if (sk(a.sess[t]) !== sk(b.sess[t])) { var s = b.sess[t] || { ngay:"", gv:"", bai:"", done:false }; p.sessions.push({ tiet:+t, ngay:s.ngay, gv:s.gv, bai:s.bai, done:s.done }); } });
  function two(x, y, fn){ keys(x, y).forEach(function(id){ var i = x[id] || {}, j = y[id] || {}; keys(i, j).forEach(function(k){ if ((i[k] || "") !== (j[k] || "")) fn(id, k, j[k] || ""); }); }); }
  two(a.cells, b.cells, function(id, t, v){ p.cells.push({ id:id, tiet:+t, val:v }); });
  two(a.extra, b.extra, function(id, c, v){ p.extra.push({ id:id, col:c, val:v }); });
  keys(a.notes, b.notes).forEach(function(id){ if ((a.notes[id] || "") !== (b.notes[id] || "")) p.notes.push({ id:id, note:b.notes[id] || "" }); });
  keys(a.cols, b.cols).forEach(function(c){ if ((a.cols[c] || "") !== (b.cols[c] || "")) p.cols.push({ col:c, name:b.cols[c] || "" }); });
  return p;
}
function gDirtyCount(){ var p = gDiff(G.base, G.d); return Object.keys(p).reduce(function(n, k){ return n + p[k].length; }, 0); }
function gMark(){
  var n = gDirtyCount();
  qs("attSave").disabled = !n;
  gSay(n ? "● " + n + " thay đổi chưa lưu" : (G.savedAt ? "Đã lưu lúc " + G.savedAt : ""), n ? "#ffd166" : "");
}
// Mọi thao tác sửa đi qua đây để hoàn tác được
function gDo(fn){
  var before = gCopyObj(G.d);
  G.denied = false;
  fn();
  if (JSON.stringify(before) === JSON.stringify(G.d)) { if (G.denied) gSay("Lưu ý: " + G_DENY, "#ffd166"); return; }
  G.undo.push(before); if (G.undo.length > 60) G.undo.shift();
  G.redo = [];
  gRender(); gMark();
}
function gHistory(from, to){ if (!G || !from.length) return; to.push(G.d); G.d = from.pop(); gRender(); gMark(); }
function gDateParts(iso){
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return null;
  var d = new Date(+m[1], +m[2] - 1, +m[3]), w = d.getDay();
  return { dm: m[3] + "." + m[2], thu: w === 0 ? "CN" : "Thứ " + (w + 1), full: m[3] + "/" + m[2] + "/" + m[1] };
}
function gSubOn(date){ return date ? G.subs.filter(function(s){ return s.from <= date && date <= s.to; }) : []; }
function gToday(){ var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
// Giáo viên: không chọn ngày tương lai; dạy thay chỉ trong khoảng được cấp; GV phụ trách trừ những ngày người khác dạy thay
function gMine(date){
  if (isManager() || !date) return true;
  if (date > gToday()) return false;
  var me = fold(AUTH.ten), main = String((G.cd && G.cd.teacher) || "").split(/[,;\/\n]+/).some(function(n){ return fold(n) === me; });
  var on = gSubOn(date), mine = on.some(function(s){ return fold(s.teacher) === me; });
  return main ? (mine || !on.length) : mine;
}
var G_DENY = "Bạn chưa được cấp quyền.";
function gDenyMsg(){ return G_DENY; }
// Hộp thông báo trong trang (thay cho alert của trình duyệt, tiêu đề "Lưu ý")
function gNotice(text){
  var bg = document.createElement("div");
  bg.style.cssText = "position:fixed;inset:0;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center;z-index:99999;padding:16px";
  bg.innerHTML = "<div role='alertdialog' aria-modal='true' style='background:#fff;color:#1f2937;border-radius:14px;padding:20px 22px;max-width:380px;width:100%;box-shadow:0 12px 40px rgba(0,0,0,.25);font-family:inherit'>" +
    "<div style='font-size:18px;font-weight:700;margin-bottom:8px'>Lưu ý</div>" +
    "<div style='font-size:15px;line-height:1.5'>" + escapeHtml(text) + "</div>" +
    "<div style='text-align:right;margin-top:16px'><button type='button' style='padding:8px 22px;border:0;border-radius:10px;background:#2563eb;color:#fff;font-size:15px;cursor:pointer'>OK</button></div></div>";
  function close(){ if (bg.parentNode) bg.remove(); document.removeEventListener("keydown", key, true); }
  function key(e){ if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); close(); } }
  bg.addEventListener("mousedown", function(e){ if (e.target === bg) close(); });
  bg.querySelector("button").addEventListener("click", close);
  document.addEventListener("keydown", key, true);
  document.body.appendChild(bg);
  bg.querySelector("button").focus();
}
function gGvDefault(date){
  var t = String((G.cd && G.cd.teacher) || "").trim();
  if (!isManager()) return AUTH.ten;
  var sb = gSubOn(date);
  return sb.length ? sb[0].teacher : (t || AUTH.ten);
}
function gHasNL(id, beforeT){
  var c = G.d.cells[id]; if (!c) return false;
  return Object.keys(c).some(function(t){ return c[t] === "NL" && (beforeT == null || +t < beforeT); });
}

function gTotalCols(){
  var mx = Math.max(ATT_MIN_TIET, G.N);
  Object.keys(G.d.sess).forEach(function(t){ mx = Math.max(mx, +t); });
  Object.keys(G.d.cells).forEach(function(id){ Object.keys(G.d.cells[id]).forEach(function(t){ mx = Math.max(mx, +t); }); });
  return mx;
}
// Các cột sửa được: Ghi chú, các tiết, rồi cột tự thêm (luôn nằm cuối bảng)
function gColumns(){
  var out = [{ k:"note", name:"GHI CHÚ" }], t, N = gTotalCols();
  for (t = 1; t <= N; t++) out.push({ k:"t", t:t });
  Object.keys(G.d.cols).sort().forEach(function(id){ out.push({ k:"col", id:id, name:G.d.cols[id] }); });
  return out;
}
function gGet(r, c){
  var id = G.students[r].id, col = G.columns[c];
  if (col.k === "t" && !gMine(gSess(col.t).ngay)) { G.denied = true; return false; }
  if (col.k === "note") return G.d.notes[id] || "";
  var m = col.k === "t" ? G.d.cells[id] : G.d.extra[id];
  return (m && m[col.k === "t" ? col.t : col.id]) || "";
}
function gPut(r, c, v){
  var id = G.students[r].id, col = G.columns[c];
  if (col.k === "note") { if (v) G.d.notes[id] = v.slice(0, 500); else delete G.d.notes[id]; return true; }
  if (col.k === "t") { v = gNorm(v); if (v === null) return false; }
  var root = col.k === "t" ? G.d.cells : G.d.extra, key = col.k === "t" ? col.t : col.id;
  var m = root[id] || (root[id] = {});
  if (v) m[key] = v.slice(0, 500); else delete m[key];
  if (!Object.keys(m).length) delete root[id];
  return true;
}

function gRender(fresh){
  var box = qs("attScroll"), x = box.scrollLeft, y = box.scrollTop, mgr = isManager();
  var cols = G.columns = gColumns(), sess = cols.filter(function(c){ return c.k === "t"; }), extra = cols.filter(function(c){ return c.k === "col"; });
  var h = "<thead>";
  [["TIẾT","r-tiet"],["THỨ","r-thu"],["NGÀY","r-ngay"],["HỌ TÊN GV","r-gv"],["BÀI DẠY","r-bai"],["ĐÃ HOÀN THÀNH","r-done"]].forEach(function(row, i){
    h += "<tr class='" + row[1] + "'>";
    if (!i) h += "<th class='stk c1 pick' rowspan='6' colspan='2'>" + gPicker() + "</th>";
    h += "<th class='lab' colspan='2'>" + row[0] + "</th>";
    sess.forEach(function(c){
      var t = c.t, s = gSess(t), p = gDateParts(s.ngay), a = " data-t='" + t + "'" + (gMine(s.ngay) ? "" : " data-lock='1'");
      if (i === 0) h += "<th class='gt'" + a + " title='Bấm: chọn cả cột · Chuột phải: chèn / xóa cột'>" + t + "</th>";
      else if (i === 1) h += "<th" + a + ">" + (p ? p.thu : "") + "</th>";
      else if (i === 2) h += "<th class='gdate'" + a + ">" + (p ? p.dm : "chọn") + "</th>";
      else if (i === 3) { var isSub = gSubOn(s.ngay).some(function(q){ return fold(q.teacher) === fold(s.gv); }); h += "<th class='ggv" + (isSub ? " sub" : "") + "'" + a + " title='" + (isSub ? "Giáo viên dạy thay. " : "") + (mgr ? "Bấm đúp để sửa" : "") + "'>" + escapeHtml(s.gv) + "</th>"; }
      else if (i === 4) h += "<th class='gbai'" + a + (mgr ? " title='Bấm đúp để sửa'" : "") + ">" + escapeHtml(s.bai) + "</th>";
      else h += "<th class='gdone" + (s.done ? " on" : "") + "'><input type='checkbox'" + a + (s.done ? " checked" : "") + "/><button class='gfill'" + a + " title='Điền x cho ô còn trống'>x</button></th>";
    });
    if (!i && extra.length) h += "<th class='pad' rowspan='6' colspan='" + extra.length + "'></th>";
    h += "</tr>";
  });
  h += "<tr class='r-name'><th class='stk c1'>MÃ SỐ HS</th><th class='stk c2'>HỌ &amp; TÊN</th><th>NGÀY SINH</th>";
  cols.forEach(function(c){ h += c.k === "col" ? "<th class='gcol' data-col='" + c.id + "' title='Bấm để đổi tên / xóa cột'>" + escapeHtml(c.name) + " ▾</th>" : "<th>" + (c.k === "note" ? c.name : "") + "</th>"; });
  h += "</tr></thead><tbody>";
  G.students.forEach(function(s, r){
    h += "<tr><td class='stk c1'>" + escapeHtml(s.id) + "</td><td class='stk c2'>" + escapeHtml(s.name) + "</td><td class='dob'>" + escapeHtml(s.dob || "") + "</td>";
    cols.forEach(function(c, i){ var v = gGet(r, i); h += "<td tabindex='-1' class='cell " + (c.k === "t" ? "ac " + gClass(v) + (gMine(gSess(c.t).ngay) ? "" : " lock") : "txt") + "' data-r='" + r + "' data-c='" + i + "'>" + escapeHtml(v) + "</td>"; });
    h += "</tr>";
  });
  h += "</tbody><tfoot>";
  [["Có mặt (x)", ["x","Mới"]], ["Vắng (V)", ["V"]]].forEach(function(f){
    h += "<tr class='foot'><td class='stk c1'></td><td class='stk c2'>" + f[0] + "</td><td colspan='2'></td>";
    sess.forEach(function(c){
      var n = 0, any = false;
      G.students.forEach(function(s){ var v = G.d.cells[s.id] && G.d.cells[s.id][c.t]; if (v) any = true; if (f[1].indexOf(v) > -1) n++; });
      h += "<td>" + (any ? n : "") + "</td>";
    });
    if (extra.length) h += "<td colspan='" + extra.length + "'></td>";
    h += "</tr>";
  });
  qs("attTable").innerHTML = h + "</tfoot>";
  qs("attSiSo").textContent = G.students.filter(function(s){ return !gHasNL(s.id); }).length;
  gFixSticky(); gPaint();
  if (fresh) {
    box.scrollLeft = 0; box.scrollTop = 0;
    var tb = qs("attTable"); tb.classList.remove("att-in"); void tb.offsetWidth; tb.classList.add("att-in");
  } else { box.scrollLeft = x; box.scrollTop = y; }
}

// Hàng tiêu đề dính trên cùng khi cuộn (mỗi hàng cao khác nhau nên tính vị trí bằng JS)
function gFixSticky(){
  var top = 0;
  Array.prototype.forEach.call(qs("attTable").tHead.rows, function(tr){
    Array.prototype.forEach.call(tr.children, function(th){ th.style.top = top + "px"; });
    top += tr.offsetHeight;
  });
}

function gPickDate(th){
  var t = +th.getAttribute("data-t"), old = qs("attDatePop");
  if (!gMine(gSess(t).ngay)) { gSay("Lưu ý: " + G_DENY, "#ffd166"); return; }
  if (old) old.remove();
  var r = th.getBoundingClientRect(), pop = document.createElement("div");
  pop.className = "att-date-pop"; pop.id = "attDatePop";
  pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 200)) + "px"; pop.style.top = (r.bottom + 4) + "px";
  pop.innerHTML = "<input type='date' value='" + escapeAttr(gSess(t).ngay) + "'/>";
  var inp = pop.firstChild;
  if (!isManager()) inp.max = gToday();
  function close(){ if (pop.parentNode) pop.remove(); document.removeEventListener("mousedown", away, true); }
  function away(e){ if (!pop.contains(e.target)) close(); }
  inp.addEventListener("change", function(){
    var v = inp.value, old = gSess(t);
    close();
    if (!gMine(v)) { gNotice(G_DENY); return; }
    gDo(function(){
      var s = gEditSess(t), auto = !old.gv || old.gv === gGvDefault(old.ngay);
      s.ngay = v; if (v && auto) s.gv = gGvDefault(v);
    });
  });
  document.body.appendChild(pop);
  setTimeout(function(){ document.addEventListener("mousedown", away, true); }, 0);
  inp.focus();
  try { if (inp.showPicker) inp.showPicker(); } catch(e){}
}

// ---------- Vùng chọn ----------
function gTd(r, c){ return qs("attTable").querySelector("td[data-r='" + r + "'][data-c='" + c + "']"); }
function gRect(){ var s = G.sel; return s && { r0:Math.min(s.ar, s.r), r1:Math.max(s.ar, s.r), c0:Math.min(s.ac, s.c), c1:Math.min(Math.max(s.ac, s.c), G.columns.length - 1) }; }
function gPaint(focus){
  var q = gRect();
  Array.prototype.forEach.call(qs("attTable").querySelectorAll("td.cell"), function(td){
    var r = +td.dataset.r, c = +td.dataset.c;
    td.classList.toggle("sel", !!q && r >= q.r0 && r <= q.r1 && c >= q.c0 && c <= q.c1);
    td.classList.toggle("cur", !!q && r === G.sel.r && c === G.sel.c);
  });
  var old = qs("attTable").querySelector(".fill-h"); if (old) old.remove();
  var last = q && gTd(q.r1, q.c1);
  if (last) { var f = document.createElement("span"); f.className = "fill-h"; f.title = "Kéo để điền tiếp"; last.appendChild(f); }
  if (focus && q) { var t = gTd(G.sel.r, G.sel.c); if (t) t.focus(); }
}
function gSelect(r, c, extend){
  r = Math.max(0, Math.min(r, G.students.length - 1)); c = Math.max(0, Math.min(c, G.columns.length - 1));
  G.sel = extend && G.sel ? { ar:G.sel.ar, ac:G.sel.ac, r:r, c:c } : { ar:r, ac:c, r:r, c:c };
  gPaint(true);
}
function gEach(fn){ var q = gRect(), r, c; if (!q) return; for (r = q.r0; r <= q.r1; r++) for (c = q.c0; c <= q.c1; c++) fn(r, c); }
function gFill(v){ gDo(function(){ gEach(function(r, c){ gPut(r, c, v); }); }); gPaint(true); }
function gText(){
  var q = gRect(), out = [], r, c, line;
  if (!q) return "";
  for (r = q.r0; r <= q.r1; r++) { line = []; for (c = q.c0; c <= q.c1; c++) line.push(gGet(r, c).replace(/[\t\n]/g, " ")); out.push(line.join("\t")); }
  return out.join("\n");
}
// Dán được từ Excel / Google Sheets; 1 giá trị hoặc 1 khối sẽ lặp kín vùng đang chọn
function gPaste(text){
  var q = gRect(); if (!q) return;
  var rows = String(text).replace(/\r/g, "").replace(/\n$/, "").split("\n").map(function(l){ return l.split("\t"); });
  var h = Math.max(rows.length, q.r1 - q.r0 + 1), w = Math.max(rows[0].length, q.c1 - q.c0 + 1), bad = 0;
  gDo(function(){
    for (var i = 0; i < h && q.r0 + i < G.students.length; i++) for (var j = 0; j < w && q.c0 + j < G.columns.length; j++) {
      var line = rows[i % rows.length];
      if (!gPut(q.r0 + i, q.c0 + j, line[j % line.length] || "")) bad++;
    }
  });
  if (bad) gSay("Bỏ qua " + bad + " ô: cột tiết chỉ nhận x, V, NL, Mới", "#ffd166");
  gPaint(true);
}
function gDrop(d, to, copy){
  var q = d.src, h = q.r1 - q.r0 + 1, w = q.c1 - q.c0 + 1, vals = [], i, j, bad = 0;
  for (i = 0; i < h; i++) { vals.push([]); for (j = 0; j < w; j++) vals[i].push(gGet(q.r0 + i, q.c0 + j)); }
  function val(r, c){ return vals[((r - q.r0) % h + h) % h][((c - q.c0) % w + w) % w]; }
  if (d.mode === "move") {
    for (i = 0; i < h; i++) for (j = 0; j < w; j++) if (G.columns[to.c0 + j].k === "t" && gNorm(vals[i][j]) === null) {
      gSay("Không thả được: cột tiết chỉ nhận x, V, NL, Mới", "#ffd166"); return;
    }
  }
  var c2, locked = function(c){ return G.columns[c].k === "t" && !gMine(gSess(G.columns[c].t).ngay); };
  for (c2 = to.c0; c2 <= to.c1; c2++) if (locked(c2)) { gSay("Lưu ý: " + G_DENY, "#ffd166"); return; }
  if (d.mode === "move" && !copy) for (c2 = q.c0; c2 <= q.c1; c2++) if (locked(c2)) { gSay("Lưu ý: " + G_DENY, "#ffd166"); return; }
  gDo(function(){
    var r, c;
    if (d.mode === "move" && !copy) for (i = 0; i < h; i++) for (j = 0; j < w; j++) gPut(q.r0 + i, q.c0 + j, "");
    for (r = to.r0; r <= to.r1; r++) for (c = to.c0; c <= to.c1; c++) {
      if (d.mode === "move") gPut(r, c, vals[r - to.r0][c - to.c0]);
      else if (!gPut(r, c, val(r, c))) bad++;
    }
  });
  G.sel = { ar:to.r0, ac:to.c0, r:to.r1, c:to.c1 }; gPaint(true);
  if (bad) gSay("Bỏ qua " + bad + " ô không hợp lệ cho cột tiết", "#ffd166");
}
// Ctrl+D: điền xuống từ hàng đầu vùng chọn; Ctrl+R: điền sang phải từ cột đầu
function gFillDir(down){
  var q = gRect(); if (!q) return;
  gDrop({ mode:"fill", src: down ? { r0:q.r0, r1:q.r0, c0:q.c0, c1:q.c1 } : { r0:q.r0, r1:q.r1, c0:q.c0, c1:q.c0 } }, q);
}
function gCopy(cut){
  gBuf = gText();
  if (navigator.clipboard) navigator.clipboard.writeText(gBuf).catch(function(){});
  if (cut) gFill("");
}
function gPasteButton(){
  var p = navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject();
  p.then(gPaste, function(){ gPaste(gBuf); });
}
function gEdit(td, first){
  var r = +td.dataset.r, c = +td.dataset.c, inp = document.createElement("input"), done = false;
  inp.className = "cell-edit"; inp.value = first != null ? first : gGet(r, c);
  td.textContent = ""; td.appendChild(inp); inp.focus();
  function end(save, dr, dc){
    if (done) return; done = true;
    var v = inp.value.trim();
    if (save) gDo(function(){ gPut(r, c, v); });
    if (td.isConnected) td.textContent = gGet(r, c);
    if (dr != null) gSelect(r + dr, c + dc);
  }
  inp.addEventListener("blur", function(){ end(true); });
  inp.addEventListener("keydown", function(e){
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); end(true, 1, 0); }
    else if (e.key === "Tab") { e.preventDefault(); end(true, 0, e.shiftKey ? -1 : 1); }
    else if (e.key === "Escape") end(false, 0, 0);
  });
}

// ---------- Cột ----------
function gDeleteTiet(at){ // xóa cột tiết, các tiết sau dồn sang trái
  function move(m){
    var out = {};
    Object.keys(m).forEach(function(t){ var n = +t; if (n !== at) out[n > at ? n - 1 : n] = m[t]; });
    return out;
  }
  var N = gTotalCols();
  gDo(function(){
    G.d.sess = move(G.d.sess);
    Object.keys(G.d.cells).forEach(function(id){ G.d.cells[id] = move(G.d.cells[id]); });
    G.N = N - 1;
  });
}
function gAddCol(){
  if (!G) return;
  if (!G.canCols) { gNotice("Cần dán Code.gs v1.0.11 và Deploy → New version để thêm cột."); return; }
  var name = (prompt("Tên cột mới (vd: Điểm miệng, SĐT phụ huynh):") || "").trim();
  if (!name) return;
  gDo(function(){ G.d.cols["k" + Date.now().toString(36)] = name.slice(0, 60); });
  qs("attScroll").scrollLeft = qs("attScroll").scrollWidth; // cuộn tới cột vừa thêm ở cuối
}
function gMenu(x, y, items){
  gCloseMenu();
  var m = document.createElement("div"); m.id = "attMenu"; m.className = "att-menu";
  items.forEach(function(it){
    var b = document.createElement("button"); b.type = "button"; b.textContent = it[0];
    b.onclick = function(){ gCloseMenu(); it[1](); };
    m.appendChild(b);
  });
  document.body.appendChild(m);
  m.style.left = Math.max(4, Math.min(x, window.innerWidth - m.offsetWidth - 4)) + "px";
  m.style.top = Math.max(4, Math.min(y, window.innerHeight - m.offsetHeight - 4)) + "px";
}
function gCloseMenu(){ var m = qs("attMenu"); if (m) m.remove(); }
function gSelectCol(t){
  var c = G.columns.findIndex(function(o){ return o.t === t; });
  G.sel = { ar:G.students.length - 1, ac:c, r:0, c:c }; gPaint(true);
}
function gCellItems(){ return [["Sao chép (Ctrl+C)", function(){ gCopy(); }], ["Cắt (Ctrl+X)", function(){ gCopy(true); }], ["Dán (Ctrl+V)", gPasteButton], ["Xóa nội dung (Delete)", function(){ gFill(""); }]]; }

// ---------- Dạy thay ----------
function gSubRender(){
  var mgr = isManager(), d = new Date(), today = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  qs("subForm").style.display = mgr ? "" : "none";
  qs("subList").innerHTML = G.subs.map(function(s){
    var st = today < s.from ? "Sắp tới" : today > s.to ? "Đã hết" : "Đang dạy thay";
    return "<div class='sub-item'><b>" + escapeHtml(s.teacher) + "</b><span>" + gDateParts(s.from).full + " → " + gDateParts(s.to).full + " · " + st + (s.note ? " · " + escapeHtml(s.note) : "") + "</span>" + (mgr ? "<button type='button' class='danger' data-id='" + escapeAttr(s.id) + "'>Xóa</button>" : "") + "</div>";
  }).join("") || "<p class='muted'>Lớp này chưa có lịch dạy thay.</p>";
}
function gSubLoad(){
  var g = G;
  return apiGet({ action:"appSubGet", school:g.school, cls:g.cls }).then(function(res){
    if (G !== g) return;
    if (!res || res.status !== "ok") { qs("subMsg").textContent = "Cần Code.gs v1.0.11 (Deploy → New version) để dùng dạy thay."; return; }
    g.subs = res.entries || []; qs("subMsg").textContent = ""; gSubRender(); gRender();
  }).catch(function(e){ qs("subMsg").textContent = "Lỗi kết nối: " + (e.message || e); });
}
function gSubSave(params){
  qs("subMsg").textContent = "Đang lưu…";
  apiPost(Object.assign({ action:"appSubSave", school:G.school, cls:G.cls }, params)).then(function(res){
    if (!res || res.status !== "ok") { qs("subMsg").textContent = "Lỗi: " + ((res && res.message) || "không lưu được"); return; }
    if (G) gSubLoad();
  }).catch(function(e){ qs("subMsg").textContent = "Lỗi kết nối: " + (e.message || e); });
}

// ---------- Tải / lưu ----------
function gLoad(pre){
  gSay("Đang tải…"); qs("attSave").disabled = true; gBusy(true);
  var g = G, none = function(){ return null; };
  // Tải bảng điểm danh và lịch dạy thay song song, vẽ một lần cho đỡ giật
  var grid = (pre && pre.grid) || apiGet({ action:"appGridGet", school:g.school, cls:g.cls });
  var subs = ((pre && pre.subs) || apiGet({ action:"appSubGet", school:g.school, cls:g.cls })).catch(none);
  Promise.all([grid, subs]).then(function(rs){
    var res = rs[0], sr = rs[1];
    if (G !== g) return;
    gBusy(false);
    if (!res || res.status !== "ok") { qs("attTable").innerHTML = ""; gSay("Lỗi: " + ((res && res.message) || "không tải được"), "#ffb4ab"); return; }
    var x = res.grid || {}, d = gEmpty();
    d.cells = x.cells || {}; d.notes = x.notes || {}; d.extra = x.extra || {};
    (x.columns || []).forEach(function(c){ d.cols[c.id] = c.name; });
    (x.sessions || []).forEach(function(s){ d.sess[s.tiet] = { ngay:s.ngay || "", gv:s.gv || "", bai:s.bai || "", done:!!s.done }; });
    g.canCols = !!x.columns; g.d = d; g.base = gCopyObj(d); g.undo = []; g.redo = []; g.sel = null;
    g.cd = (state.school === g.school && state.cls === g.cls && state.data) || g.cd;
    g.students = (g.cd && g.cd.students) || [];
    g.savedAt = "";
    if (sr && sr.status === "ok") { g.subs = sr.entries || []; qs("subMsg").textContent = ""; }
    else qs("subMsg").textContent = sr ? "Cần Code.gs v1.0.11 (Deploy → New version) để dùng dạy thay." : "Lỗi kết nối khi tải lịch dạy thay.";
    gSubRender(); gRender(true); gMark();
  }).catch(function(e){ if (G !== g) return; gBusy(false); qs("attTable").innerHTML = ""; gSay("Không gọi được API: " + (e.message || e), "#ffb4ab"); });
}
function gSave(){
  if (!G || !G.d || !gDirtyCount()) return;
  var g = G, sent = gCopyObj(g.d), payload = gDiff(g.base, sent);
  qs("attSave").disabled = true; gSay("Đang lưu…");
  apiPost({ action:"appGridSave", school:g.school, cls:g.cls, data:JSON.stringify(payload) }).then(function(res){
    if (G !== g) return;
    if (!res || res.status !== "ok") { gSay("Lỗi: " + ((res && res.message) || "không lưu được"), "#ffb4ab"); qs("attSave").disabled = false; return; }
    g.base = sent; g.savedAt = new Date().toLocaleTimeString("vi-VN"); gMark();
  }).catch(function(e){ gSay("Không gọi được API: " + (e.message || e), "#ffb4ab"); qs("attSave").disabled = false; });
}
function gClose(){
  if (G && G.d && gDirtyCount() && !confirm("Còn thay đổi chưa lưu. Đóng và bỏ các thay đổi này?")) return;
  gCloseMenu(); gBusy(false); qs("attBg").style.display = "none"; G = null;
}

function gOpen(school, cls, cd, keep, pre){ // keep: giữ bảng cũ (mờ) tới khi bảng mới tải xong
  G = { school:school, cls:cls, cd:cd, students:[], N:ATT_MIN_TIET, d:null, subs:[], sel:null, undo:[], redo:[] };
  qs("attLabel").textContent = school + " — Lớp " + cls;
  if (!keep) { qs("attSiSo").textContent = ""; qs("attTable").innerHTML = ""; }
  qs("subPanel").hidden = true; qs("subList").innerHTML = ""; qs("subMsg").textContent = "";
  qs("attBg").style.display = "flex";
  gLoad(pre);
}
qs("btnAttend").addEventListener("click", function(){
  if (state.school && state.cls) gOpen(state.school, state.cls, state.data);
  else gNotice("Chọn trường và lớp trước, rồi bấm Điểm danh.");
});

// ---------- Trường / lớp được phân công (giáo viên chỉ nhận về lớp của mình) ----------
function gSorted(list){ return list.slice().sort(function(a, b){ return a.localeCompare(b, "vi", { numeric:true }); }); }
function gPicker(){
  function opts(list, cur){ return gSorted(list).map(function(v){ return "<option value=\"" + escapeAttr(v) + "\"" + (v === cur ? " selected" : "") + ">" + escapeHtml(v) + "</option>"; }).join(""); }
  var schools = Array.prototype.map.call(qs("selSchool").options, function(o){ return o.value; }).filter(Boolean);
  if (schools.indexOf(G.school) < 0) schools.push(G.school);
  var classes = (SD[G.school] && SD[G.school].classes) || [G.cls];
  var d = new Date(), today = d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  var mine = gSubOn(today).filter(function(s){ return fold(s.teacher) === fold(AUTH.ten); })[0];
  return "<div class='att-pick'><label>Trường<select id='attPickSchool'>" + opts(schools, G.school) + "</select></label>" +
    "<label>Lớp<select id='attPickCls'>" + opts(classes, G.cls) + "</select></label>" +
    "<span>GV phụ trách: " + escapeHtml((G.cd && G.cd.teacher) || "chưa có") + "</span>" +
    (mine ? "<span class='sub-now'>Bạn dạy thay đến " + gDateParts(mine.to).full + "</span>" : "") + "</div>";
}
// Đổi trường / lớp ngay trong điểm danh; màn Xem điểm cũng chuyển theo
function gSwitch(school, cls){
  if (gDirtyCount() && !confirm("Còn thay đổi chưa lưu. Chuyển lớp và bỏ các thay đổi này?")) { gRender(); return; }
  var g = G;
  gSay("Đang mở lớp…"); gBusy(true);
  Promise.resolve(SD[school] || fetchSchool(school)).then(function(o){
    SD[school] = o;
    var list = gSorted(o.classes), c = list.indexOf(cls) > -1 ? cls : list[0];
    if (!c) throw new Error("Trường này chưa có lớp được phân công.");
    // Bắt đầu tải bảng điểm danh ngay, song song với dữ liệu lớp
    var pre = { grid: apiGet({ action:"appGridGet", school:school, cls:c }), subs: apiGet({ action:"appSubGet", school:school, cls:c }) };
    pre.grid.catch(function(){}); pre.subs.catch(function(){});
    return Promise.resolve(o.byClass[c] || apiGet({ action:"appClassData", school:school, cls:c }).then(function(r){
      if (r.status !== "ok") throw new Error(r.message);
      return r.data;
    })).then(function(cd){
      if (G !== g) return;
      o.byClass[c] = cd;
      state.school = school; state.data = null; state.cls = "";
      qs("selSchool").value = school;
      fillSelect(qs("selClass"), o.classes, "— Chọn lớp —"); qs("selClass").disabled = false; qs("selClass").value = c;
      selectClass(c);
      gOpen(school, c, cd, true, pre);
    });
  }).catch(function(e){ if (G === g) { gBusy(false); gRender(); gSay("Lỗi: " + (e.message || e), "#ffb4ab"); } });
}
qs("attClose").onclick = gClose;
qs("attSave").onclick = gSave;
qs("attReload").onclick = function(){ if (G && (!G.d || !gDirtyCount() || confirm("Tải lại sẽ bỏ các thay đổi chưa lưu. Tiếp tục?"))) gLoad(); };
qs("attMore").onclick = function(){ if (G && G.d) { G.N = Math.min(300, gTotalCols() + 5); gRender(); } };
qs("attAddCol").onclick = function(){ if (G && G.d) gAddCol(); };
qs("attUndo").onclick = function(){ if (G) gHistory(G.undo, G.redo); };
qs("attRedo").onclick = function(){ if (G) gHistory(G.redo, G.undo); };
qs("attCopy").onclick = function(){ if (G && G.sel) gCopy(); };
qs("attPaste").onclick = function(){ if (G && G.sel) gPasteButton(); };
qs("attClear").onclick = function(){ if (G && G.sel) gFill(""); };
qs("attSub").onclick = function(){
  var p = qs("subPanel"); p.hidden = !p.hidden;
  if (!p.hidden && isManager()) apiGet({ action:"appAssignGet" }).then(function(res){
    qs("subTeachers").innerHTML = ((res && res.teachers) || []).map(function(n){ return "<option value=\"" + escapeAttr(n) + "\">"; }).join("");
  }).catch(function(){});
};
qs("subClose").onclick = function(){ qs("subPanel").hidden = true; };
qs("subAdd").onclick = function(){
  var t = qs("subName").value.trim(), a = qs("subFrom").value, b = qs("subTo").value || a;
  if (!t || !a) { qs("subMsg").textContent = "Nhập tên giáo viên và ngày bắt đầu."; return; }
  gSubSave({ op:"add", teacher:t, from:a, to:b, note:qs("subNote").value.trim() });
};
qs("subList").onclick = function(e){
  var id = e.target.getAttribute("data-id");
  if (id && confirm("Xóa lịch dạy thay này? Giáo viên đó sẽ mất quyền vào lớp.")) gSubSave({ op:"delete", id:id });
};

(function(){
  var tb = qs("attTable");
  // Kéo thả: kéo từ vùng đang chọn = di chuyển (giữ Ctrl = sao chép); kéo ô vuông nhỏ = điền tiếp
  function tap(r, c){ // bấm lại ô đang chọn: đổi giá trị / sửa chữ
    if (G.columns[c].k === "t") gFill(ATT_CYCLE[(ATT_CYCLE.indexOf(gGet(r, c)) + 1) % ATT_CYCLE.length]);
    else gEdit(gTd(r, c));
  }
  tb.addEventListener("mousedown", function(e){
    if (!G || !G.d || e.button !== 0 || e.target.className === "cell-edit") return;
    var td = e.target.closest("td.cell"); if (!td) return;
    e.preventDefault();
    var r = +td.dataset.r, c = +td.dataset.c, fill = e.target.className === "fill-h";
    if (document.activeElement && document.activeElement.className === "cell-edit") document.activeElement.blur();
    var q = gRect(), inside = q && r >= q.r0 && r <= q.r1 && c >= q.c0 && c <= q.c1;
    var one = q && q.r0 === q.r1 && q.c0 === q.c1;
    if (fill) gDrag = { mode:"fill", src:q };
    else if (inside && !e.shiftKey && (!one || gGet(r, c))) gDrag = { mode:"move", src:q, r:r, c:c };
    else if (inside && one && !e.shiftKey) tap(r, c);
    else { gSelect(r, c, e.shiftKey); gDrag = { mode:"sel" }; }
  });
  function target(r, c){ // vùng đích khi đang kéo
    var q = gDrag.src;
    if (gDrag.mode === "move") {
      var r0 = Math.max(0, Math.min(q.r0 + r - gDrag.r, G.students.length - 1 - (q.r1 - q.r0)));
      var c0 = Math.max(0, Math.min(q.c0 + c - gDrag.c, G.columns.length - 1 - (q.c1 - q.c0)));
      return { r0:r0, r1:r0 + q.r1 - q.r0, c0:c0, c1:c0 + q.c1 - q.c0 };
    }
    var down = Math.max(r - q.r1, q.r0 - r, 0), side = Math.max(c - q.c1, q.c0 - c, 0);
    return down >= side ? { r0:Math.min(q.r0, r), r1:Math.max(q.r1, r), c0:q.c0, c1:q.c1 }
                        : { r0:q.r0, r1:q.r1, c0:Math.min(q.c0, c), c1:Math.max(q.c1, c) };
  }
  function mark(q){
    Array.prototype.forEach.call(tb.querySelectorAll("td.cell"), function(td){
      var r = +td.dataset.r, c = +td.dataset.c;
      td.classList.toggle("drop", !!q && r >= q.r0 && r <= q.r1 && c >= q.c0 && c <= q.c1);
    });
  }
  tb.addEventListener("mouseover", function(e){
    var td = gDrag && G && e.target.closest("td.cell"); if (!td) return;
    var r = +td.dataset.r, c = +td.dataset.c;
    if (gDrag.mode === "sel") { gSelect(r, c, true); return; }
    if (gDrag.mode === "move" && r === gDrag.r && c === gDrag.c && !gDrag.to) return;
    gDrag.to = target(r, c); mark(gDrag.to);
  });
  document.addEventListener("mouseup", function(e){
    var d = gDrag; gDrag = null;
    if (!d || !G || !G.d || d.mode === "sel") return;
    mark(null);
    if (d.to) gDrop(d, d.to, e.ctrlKey || e.metaKey);
    else if (d.mode === "move") { // chỉ bấm, không kéo
      var q = d.src;
      if (q.r0 === q.r1 && q.c0 === q.c1) tap(d.r, d.c); else gSelect(d.r, d.c);
    }
  });
  tb.addEventListener("contextmenu", function(e){
    if (!G || !G.d) return;
    var td = e.target.closest("td.cell"), th = e.target.closest("th.gt");
    if (td) { e.preventDefault(); if (!td.classList.contains("sel")) gSelect(+td.dataset.r, +td.dataset.c); gMenu(e.clientX, e.clientY, gCellItems()); }
    if (th) { e.preventDefault(); colMenu(+th.dataset.t, e.clientX, e.clientY); }
  });
  function colMenu(t, x, y){
    gSelectCol(t);
    var items = gCellItems();
    if (isManager()) items.push(["Xóa cột tiết " + t, function(){ if (confirm("Xóa cột tiết " + t + "? Các tiết sau sẽ dồn sang trái.")) gDeleteTiet(t); }]);
    gMenu(x, y, items);
  }
  tb.addEventListener("click", function(e){
    if (!G || !G.d) return;
    var el = e.target, t = +el.getAttribute("data-t"), id = el.getAttribute("data-col");
    if (el.matches("th.gt")) colMenu(t, e.clientX, e.clientY);
    else if (el.matches("th.gcol")) gMenu(e.clientX, e.clientY, [["Đổi tên cột", function(){ var n = (prompt("Tên cột:", G.d.cols[id]) || "").trim(); if (n) gDo(function(){ G.d.cols[id] = n.slice(0, 60); }); }],
      ["Xóa cột", function(){ if (confirm("Xóa cột “" + G.d.cols[id] + "” và dữ liệu trong cột?")) gDo(function(){ delete G.d.cols[id]; Object.keys(G.d.extra).forEach(function(s){ delete G.d.extra[s][id]; }); }); }]]);
    else if (el.matches("th.gdate")) gPickDate(el);
    else if (el.matches("button.gfill")) gDo(function(){
      G.columns.forEach(function(col, c){ if (col.t !== t) return; G.students.forEach(function(s, r){ if (!gGet(r, c) && !gHasNL(s.id, t)) gPut(r, c, "x"); }); });
    });
  });
  tb.addEventListener("dblclick", function(e){
    if (!G || !G.d) return;
    var el = e.target.closest("th.gbai, th.ggv"); if (!el) return;
    var t = +el.dataset.t, key = el.classList.contains("gbai") ? "bai" : "gv";
    if (!isManager()) return;
    var v = prompt((key === "bai" ? "Bài dạy" : "Giáo viên dạy") + " tiết " + t + ":", gSess(t)[key]);
    if (v !== null) gDo(function(){ gEditSess(t)[key] = v.trim(); });
  });
  tb.addEventListener("change", function(e){
    if (!G) return;
    if (e.target.id === "attPickSchool") { gSwitch(e.target.value, ""); return; }
    if (e.target.id === "attPickCls") { gSwitch(G.school, e.target.value); return; }
    if (!e.target.matches("input[type=checkbox]")) return;
    var t = e.target.dataset.t, on = e.target.checked;
    if (!gMine(gSess(t).ngay)) { gRender(); gSay("Lưu ý: " + G_DENY, "#ffd166"); return; }
    gDo(function(){ var s = gEditSess(t); s.done = on; if (on && !s.gv) s.gv = gGvDefault(s.ngay); });
  });
  tb.addEventListener("keydown", function(e){
    if (!G || !G.sel || !e.target.matches("td.cell")) return;
    var k = e.key, s = G.sel, isT = G.columns[s.c].k === "t", mv = { ArrowUp:[-1,0], ArrowDown:[1,0], ArrowLeft:[0,-1], ArrowRight:[0,1] }[k];
    if (e.ctrlKey || e.metaKey) return;
    if (mv) gSelect(s.r + mv[0], s.c + mv[1], e.shiftKey);
    else if (k === "Tab") gSelect(s.r, s.c + (e.shiftKey ? -1 : 1));
    else if (k === "Delete" || k === "Backspace") gFill("");
    else if (k === "Enter" || k === "F2") { if (isT) gSelect(s.r + 1, s.c); else gEdit(e.target); }
    else if (isT && /^[xvnm]$/i.test(k)) { var one = s.r === s.ar && s.c === s.ac; gFill(gNorm(k)); if (one) gSelect(s.r + 1, s.c); }
    else if (!isT && k.length === 1) gEdit(e.target, k);
    else return;
    e.preventDefault();
  });
})();
function gActive(){ return G && G.d && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName); }
document.addEventListener("copy", function(e){ if (gActive() && G.sel) { gBuf = gText(); e.clipboardData.setData("text/plain", gBuf); e.preventDefault(); } });
document.addEventListener("cut", function(e){ if (gActive() && G.sel) { gBuf = gText(); e.clipboardData.setData("text/plain", gBuf); e.preventDefault(); gFill(""); } });
document.addEventListener("paste", function(e){ if (gActive() && G.sel) { e.preventDefault(); gPaste(e.clipboardData.getData("text/plain")); } });
document.addEventListener("mousedown", function(e){ if (!e.target.closest("#attMenu")) gCloseMenu(); }, true);
document.addEventListener("keydown", function(e){
  if (!G || !(e.ctrlKey || e.metaKey)) return;
  var k = e.key.toLowerCase();
  if (k === "s") { e.preventDefault(); gSave(); }
  else if (gActive() && (k === "d" || k === "r") && G.sel) { e.preventDefault(); gFillDir(k === "d"); }
  else if (gActive() && k === "a" && G.students.length) { e.preventDefault(); G.sel = { ar:0, ac:0, r:G.students.length - 1, c:G.columns.length - 1 }; gPaint(true); }
  else if (gActive() && (k === "z" || k === "y")) { e.preventDefault(); if (k === "y" || e.shiftKey) gHistory(G.redo, G.undo); else gHistory(G.undo, G.redo); }
});
window.addEventListener("beforeunload", function(e){ if (G && G.d && gDirtyCount()) { e.preventDefault(); e.returnValue = ""; } });
