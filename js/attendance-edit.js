"use strict";
// Điểm danh: (1) sửa trực tiếp ô NGÀY SINH (Quản lý + Giáo viên); (2) hàng BÀI DẠY chọn, kéo, điền, sao chép như Excel (chỉ Quản lý; HỌ TÊN GV tự cập nhật)

// ================= 1) Ngày sinh =================
function gDobNorm(v){
  v = String(v || "").trim().replace(/\s+/g, "");
  var m = /^(\d{2})(\d{2})(\d{4})$/.exec(v);
  return m ? m[1] + "/" + m[2] + "/" + m[3] : v; // gõ liền 25032015 -> 25/03/2015
}
function gDobTd(r){ return qs("attTable").querySelector("td.dob[data-r='" + r + "']"); }
function gDobEdit(td){
  var r = +td.dataset.r, s = G.students[r]; if (!s) return;
  var old = s.dob || "", inp = document.createElement("input"), done = false;
  inp.className = "cell-edit dob-edit"; inp.value = old; inp.maxLength = 20; inp.placeholder = "dd/mm/yyyy";
  td.textContent = ""; td.appendChild(inp); inp.focus(); inp.select();
  function end(save, dr){
    if (done) return; done = true;
    var v = gDobNorm(inp.value);
    if (save && v !== old && !/^[0-9\/.\-]*$/.test(v)) { uiAlert("Ngày sinh chỉ gồm số và dấu / . -  (vd: 25/03/2015)."); save = false; }
    if (td.isConnected) td.textContent = save ? v : old;
    if (save && v !== old) gDobSave(r, v, old);
    if (dr) { var nx = gDobTd(r + dr); if (nx) gDobEdit(nx); }
  }
  inp.addEventListener("blur", function(){ end(true); });
  inp.addEventListener("keydown", function(e){
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); end(true, e.shiftKey ? -1 : 1); }
    else if (e.key === "Tab") { e.preventDefault(); end(true, e.shiftKey ? -1 : 1); }
    else if (e.key === "Escape") { e.preventDefault(); end(false); }
  });
}
function gDobSave(r, v, old){
  var g = G, s = g.students[r], id = s.id;
  function put(val){
    s.dob = val;
    try { var o = SD[g.school] && SD[g.school].byClass && SD[g.school].byClass[g.cls]; if (o && o.students) o.students.forEach(function(x){ if (x.id === id) x.dob = val; }); } catch (e) {}
    if (G === g) { var td = gDobTd(r); if (td && !td.querySelector("input")) td.textContent = val; }
  }
  put(v); gSay("Đang lưu ngày sinh…");
  apiPost({ action:"appDobSave", school:g.school, cls:g.cls, id:id, name:s.name, dob:v }).then(function(res){
    if (!res || res.status !== "ok") {
      put(old);
      var m = (res && res.message) || "không lưu được";
      if (/không hợp lệ|không có quyền thực hiện/.test(m)) m = "Apps Script chưa hỗ trợ sửa ngày sinh — cần dán Code.gs v1.0.19 và Deploy → New version.";
      if (G === g) gSay(""); uiAlert(m); return;
    }
    if (G === g) gSay("Đã lưu ngày sinh của " + s.name + ".");
  }).catch(function(e){ put(old); if (G === g) gSay(""); uiAlert("Không gọi được API: " + (e.message || e)); });
}
qs("attTable").addEventListener("click", function(e){
  var td = e.target.closest ? e.target.closest("td.dob") : null;
  if (td && G && G.d && !td.querySelector("input")) gDobEdit(td);
});

// ================= 2) Hàng BÀI DẠY (Quản lý) — Họ tên GV tự cập nhật theo ngày / dạy thay =================
var gHDrag = null, H_KEY = ["bai"];
function gHTiets(){ return G.columns.filter(function(c){ return c.k === "t"; }).map(function(c){ return c.t; }); }
function gHRect(){
  var s = G && G.hsel, n = G && G.columns ? gHTiets().length : 0; if (!s || !n) return null;
  return { r0:Math.min(s.ar, s.r), r1:Math.max(s.ar, s.r), c0:Math.min(s.ac, s.c, n - 1), c1:Math.min(Math.max(s.ac, s.c), n - 1) };
}
function gHTh(ri, ci){ var t = gHTiets()[ci]; return t == null ? null : qs("attTable").querySelector("th.gbai[data-t='" + t + "']"); }
function gHGet(ri, ci){ return gSess(gHTiets()[ci])[H_KEY[ri]] || ""; }
function gHPut(ri, ci, v){
  var t = gHTiets()[ci]; v = String(v == null ? "" : v).replace(/[\t\n]/g, " ").trim().slice(0, 200);
  if (!v && !G.d.sess[t]) return;
  var s = gEditSess(t); s[H_KEY[ri]] = v;
  if (v && s.ngay && !s.gv) s.gv = gGvDefault(s.ngay); // có bài dạy mà chưa có tên GV -> tự điền GV phụ trách / dạy thay của ngày đó
}
function gHPaint(){
  var tb = qs("attTable"); if (!tb) return;
  Array.prototype.forEach.call(tb.querySelectorAll("th.gbai"), function(th){ th.classList.remove("hsel", "hcur"); });
  var old = tb.querySelector(".hfill-h"); if (old) old.remove();
  var q = gHRect(); if (!q) return;
  for (var r = q.r0; r <= q.r1; r++) for (var c = q.c0; c <= q.c1; c++) { var th = gHTh(r, c); if (th) th.classList.add("hsel"); }
  var cur = gHTh(G.hsel.r, G.hsel.c); if (cur) cur.classList.add("hcur");
  var last = gHTh(q.r1, q.c1);
  if (last && !last.querySelector("input")) { var f = document.createElement("span"); f.className = "hfill-h"; f.title = "Kéo để điền tiếp"; last.appendChild(f); }
}
function gHSelect(ri, ci, extend, noFocus){
  var n = gHTiets().length; if (!n) return;
  ri = 0; ci = Math.max(0, Math.min(ci, n - 1));
  G.hsel = extend && G.hsel ? { ar:G.hsel.ar, ac:G.hsel.ac, r:ri, c:ci } : { ar:ri, ac:ci, r:ri, c:ci };
  G.sel = null; gPaint();
  if (!noFocus) { var th = gHTh(ri, ci); if (th) try { th.focus({ preventScroll:true }); } catch (e) {} }
}
function gHEach(fn){ var q = gHRect(), r, c; if (!q) return; for (r = q.r0; r <= q.r1; r++) for (c = q.c0; c <= q.c1; c++) fn(r, c); }
function gHFill(v){ gDo(function(){ gHEach(function(r, c){ gHPut(r, c, v); }); }); gPaint(); }
function gHText(){
  var q = gHRect(), out = [], r, c, line; if (!q) return "";
  for (r = q.r0; r <= q.r1; r++) { line = []; for (c = q.c0; c <= q.c1; c++) line.push(gHGet(r, c).replace(/[\t\n]/g, " ")); out.push(line.join("\t")); }
  return out.join("\n");
}
// Dán từ Excel / Google Sheets; 1 giá trị hoặc 1 khối sẽ lặp kín vùng đang chọn
function gHPaste(text){
  var q = gHRect(); if (!q) return;
  var rows = String(text).replace(/\r/g, "").replace(/\n$/, "").split("\n").map(function(l){ return l.split("\t"); });
  var n = gHTiets().length, h = Math.max(rows.length, q.r1 - q.r0 + 1), w = Math.max(rows[0].length, q.c1 - q.c0 + 1);
  h = Math.min(h, 1 - q.r0); w = Math.min(w, n - q.c0);
  gDo(function(){
    for (var i = 0; i < h; i++) for (var j = 0; j < w; j++) { var line = rows[i % rows.length]; gHPut(q.r0 + i, q.c0 + j, line[j % line.length] || ""); }
  });
  G.hsel = { ar:q.r0, ac:q.c0, r:q.r0 + h - 1, c:q.c0 + w - 1 }; gPaint();
}
function gHDrop(d, to, copy){
  var q = d.src, h = q.r1 - q.r0 + 1, w = q.c1 - q.c0 + 1, vals = [], i, j;
  for (i = 0; i < h; i++) { vals.push([]); for (j = 0; j < w; j++) vals[i].push(gHGet(q.r0 + i, q.c0 + j)); }
  function val(r, c){ return vals[((r - q.r0) % h + h) % h][((c - q.c0) % w + w) % w]; }
  gDo(function(){
    var r, c;
    if (d.mode === "move" && !copy) for (i = 0; i < h; i++) for (j = 0; j < w; j++) gHPut(q.r0 + i, q.c0 + j, "");
    for (r = to.r0; r <= to.r1; r++) for (c = to.c0; c <= to.c1; c++) gHPut(r, c, d.mode === "move" ? vals[r - to.r0][c - to.c0] : val(r, c));
  });
  G.hsel = { ar:to.r0, ac:to.c0, r:to.r1, c:to.c1 }; gPaint();
}
// Ctrl+D: điền xuống từ hàng đầu vùng chọn; Ctrl+R: điền sang phải từ cột đầu
function gHFillDir(down){
  var q = gHRect(); if (!q) return;
  gHDrop({ mode:"fill", src: down ? { r0:q.r0, r1:q.r0, c0:q.c0, c1:q.c1 } : { r0:q.r0, r1:q.r1, c0:q.c0, c1:q.c0 } }, q);
}
function gHPasteButton(){
  var p = navigator.clipboard && navigator.clipboard.readText ? navigator.clipboard.readText() : Promise.reject();
  p.then(gHPaste, function(){ gHPaste(gBuf); });
}
function gHEdit(th, first){
  var ri = 0, t = +th.dataset.t, ci = gHTiets().indexOf(t), done = false;
  var inp = document.createElement("input");
  inp.className = "cell-edit"; inp.value = first != null ? first : gHGet(ri, ci);
  var old = inp.value;
  th.textContent = ""; th.appendChild(inp); inp.focus();
  function end(save, dr, dc){
    if (done) return; done = true;
    var v = inp.value.trim();
    if (save && v !== gHGet(ri, ci)) gDo(function(){ gHPut(ri, ci, v); });
    if (th.isConnected) th.textContent = gHGet(ri, ci);
    if (dr != null) gHSelect(ri + dr, ci + dc);
  }
  inp.addEventListener("blur", function(){ end(true); });
  inp.addEventListener("keydown", function(e){
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === "Enter") { e.preventDefault(); end(true, 1, 0); }
    else if (e.key === "Tab") { e.preventDefault(); end(true, 0, e.shiftKey ? -1 : 1); }
    else if (e.key === "Escape") { e.preventDefault(); end(false, 0, 0); }
  });
}
function gHMark(q){
  Array.prototype.forEach.call(qs("attTable").querySelectorAll("th.gbai"), function(th){ th.classList.remove("hdrop"); });
  if (!q) return;
  for (var r = q.r0; r <= q.r1; r++) for (var c = q.c0; c <= q.c1; c++) { var th = gHTh(r, c); if (th) th.classList.add("hdrop"); }
}
function gHTarget(ri, ci){ // vùng đích khi đang kéo
  var q = gHDrag.src, n = gHTiets().length;
  if (gHDrag.mode === "move") {
    var r0 = Math.max(0, Math.min(q.r0 + ri - gHDrag.r, 0 - (q.r1 - q.r0)));
    var c0 = Math.max(0, Math.min(q.c0 + ci - gHDrag.c, n - 1 - (q.c1 - q.c0)));
    return { r0:r0, r1:r0 + q.r1 - q.r0, c0:c0, c1:c0 + q.c1 - q.c0 };
  }
  var down = Math.max(ri - q.r1, q.r0 - ri, 0), side = Math.max(ci - q.c1, q.c0 - ci, 0);
  return down > side ? { r0:Math.min(q.r0, ri), r1:Math.max(q.r1, ri), c0:q.c0, c1:q.c1 }
                     : { r0:q.r0, r1:q.r1, c0:Math.min(q.c0, ci), c1:Math.max(q.c1, ci) };
}
(function(){
  var tb = qs("attTable"), SEL = "th.gbai";
  function cellOf(th){ return { r: 0, c: gHTiets().indexOf(+th.dataset.t) }; }
  tb.addEventListener("mousedown", function(e){
    if (!G || !G.d || e.button !== 0 || !isManager() || e.target.className === "cell-edit") return;
    var th = e.target.closest(SEL); if (!th) return;
    e.preventDefault();
    if (document.activeElement && document.activeElement.className === "cell-edit") document.activeElement.blur();
    var p = cellOf(th), q = gHRect(), fill = e.target.className === "hfill-h";
    var inside = q && p.r >= q.r0 && p.r <= q.r1 && p.c >= q.c0 && p.c <= q.c1;
    var one = q && q.r0 === q.r1 && q.c0 === q.c1;
    if (fill) gHDrag = { mode:"fill", src:q };
    else if (inside && !e.shiftKey && (!one || gHGet(p.r, p.c))) { gHDrag = { mode:"move", src:q, r:p.r, c:p.c }; try { th.focus({ preventScroll:true }); } catch (x) {} }
    else { gHSelect(p.r, p.c, e.shiftKey); gHDrag = { mode:"sel" }; }
  });
  tb.addEventListener("mouseover", function(e){
    var th = gHDrag && G && e.target.closest(SEL); if (!th) return;
    var p = cellOf(th);
    if (gHDrag.mode === "sel") { gHSelect(p.r, p.c, true, true); return; }
    if (gHDrag.mode === "move" && p.r === gHDrag.r && p.c === gHDrag.c && !gHDrag.to) return;
    gHDrag.to = gHTarget(p.r, p.c); gHMark(gHDrag.to);
  });
  document.addEventListener("mouseup", function(e){
    var d = gHDrag; gHDrag = null;
    if (!d || !G || !G.d || d.mode === "sel") return;
    gHMark(null);
    if (d.to) gHDrop(d, d.to, e.ctrlKey || e.metaKey);
    else if (d.mode === "move") gHSelect(d.r, d.c); // chỉ bấm, không kéo: chọn riêng ô đó
  });
  tb.addEventListener("dblclick", function(e){
    if (!G || !G.d || !isManager()) return;
    var th = e.target.closest(SEL); if (th) gHEdit(th);
  });
  tb.addEventListener("contextmenu", function(e){
    if (!G || !G.d || !isManager()) return;
    var th = e.target.closest(SEL); if (!th) return;
    e.preventDefault();
    var p = cellOf(th), q = gHRect();
    if (!(q && p.r >= q.r0 && p.r <= q.r1 && p.c >= q.c0 && p.c <= q.c1)) gHSelect(p.r, p.c);
    gMenu(e.clientX, e.clientY, [["Sao chép (Ctrl+C)", function(){ gCopy(); }], ["Cắt (Ctrl+X)", function(){ gCopy(true); }], ["Dán (Ctrl+V)", gHPasteButton], ["Xóa nội dung (Delete)", function(){ gHFill(""); }]]);
  });
  tb.addEventListener("keydown", function(e){
    if (!G || !G.hsel || !e.target.matches || !e.target.matches(SEL) || e.ctrlKey || e.metaKey) return;
    var k = e.key, s = G.hsel, mv = { ArrowUp:[-1,0], ArrowDown:[1,0], ArrowLeft:[0,-1], ArrowRight:[0,1] }[k];
    if (mv) gHSelect(s.r + mv[0], s.c + mv[1], e.shiftKey);
    else if (k === "Tab") gHSelect(s.r, s.c + (e.shiftKey ? -1 : 1));
    else if (k === "Delete" || k === "Backspace") gHFill("");
    else if (k === "Enter" || k === "F2") gHEdit(e.target);
    else if (k.length === 1) gHEdit(e.target, k);
    else return;
    e.preventDefault();
  });
})();


// ================= 3) Thêm hàng (học sinh) — chỉ Quản lý =================
function gAddRow(){
  if (!G || !G.d || !isManager()) return;
  var g = G;
  uiPrompt("Họ và tên học sinh mới:", "", function(name){
    name = (name || "").trim(); if (!name || G !== g) return;
    uiPrompt("Mã số HS:", "", function(id){
      id = (id || "").trim(); if (!id || G !== g) return;
      if (g.students.some(function(s){ return String(s.id).trim() === id; })) { uiAlert("Mã số HS \"" + id + "\" đã có trong lớp này."); return; }
      uiPrompt("Ngày sinh (dd/mm/yyyy, có thể để trống):", "", function(dob){
        if (dob === null || G !== g) return;
        dob = gDobNorm(dob);
        if (!/^[0-9\/.\-]*$/.test(dob)) { uiAlert("Ngày sinh chỉ gồm số và dấu / . -  (vd: 25/03/2015)."); return; }
        gSay("Đang thêm học sinh…");
        apiPost({ action:"appStudentSave", id:id, oldId:id, name:name, dob:dob, school:g.school, oldSchool:g.school, cls:g.cls,
          teacher:(g.cd && g.cd.teacher) || "" }).then(function(res){
          if (!res || res.status !== "ok") { if (G === g) gSay(""); uiAlert("Lỗi: " + ((res && res.message) || "không thêm được")); return; }
          g.students.push({ id:id, name:name, dob:dob });
          if (G === g) { gRender(); gSay("Đã thêm " + name + "."); var sc = qs("attScroll"); sc.scrollTop = sc.scrollHeight; }
          if (typeof loadClassData === "function") loadClassData(true);
        }).catch(function(e){ if (G === g) gSay(""); uiAlert("Không gọi được API: " + (e.message || e)); });
      });
    });
  });
}
qs("attAddRow").addEventListener("click", gAddRow);


// Danh sách trường đầy đủ về sau bảng (bảng có thể đã hiện tạm với 1 trường) -> vẽ lại ô chọn trường và thanh lớp
function onSchoolsLoaded(){
  if (!G || !G.d) return;
  var a = document.activeElement;
  if (a && a.className && /cell-edit/.test(a.className)) return; // đang gõ trong ô: không vẽ lại
  gRender();
}


// ================= 4) Quản lý toàn quyền dữ liệu: sửa tay HỌ TÊN GV, sửa họ tên / xóa học sinh ngay trong bảng =================
function gGvEdit(th){
  var t = +th.dataset.t, old = gSess(t).gv || "", done = false, inp = document.createElement("input");
  inp.className = "cell-edit"; inp.value = old; inp.maxLength = 100; inp.placeholder = "Họ tên GV";
  th.textContent = ""; th.appendChild(inp); inp.focus(); inp.select();
  function end(save){
    if (done) return; done = true;
    var v = inp.value.trim().slice(0, 100);
    if (save && v !== old) gDo(function(){ gEditSess(t).gv = v; });
    if (th.isConnected) th.textContent = gSess(t).gv || "";
  }
  inp.addEventListener("blur", function(){ end(true); });
  inp.addEventListener("keydown", function(e){
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); end(true); }
    else if (e.key === "Escape") { e.preventDefault(); end(false); }
  });
}
function gNameTd(r){ return qs("attTable").querySelector("td.sname[data-r='" + r + "']"); }
function gNameEdit(td){
  var r = +td.dataset.r, s = G.students[r]; if (!s) return;
  var old = s.name || "", done = false, inp = document.createElement("input");
  inp.className = "cell-edit"; inp.value = old; inp.maxLength = 100;
  td.textContent = ""; td.appendChild(inp); inp.focus(); inp.select();
  function end(save){
    if (done) return; done = true;
    var v = inp.value.replace(/\s+/g, " ").trim();
    if (td.isConnected) td.textContent = save && v ? v : old;
    if (save && v && v !== old) gNameSave(r, v, old);
  }
  inp.addEventListener("blur", function(){ end(true); });
  inp.addEventListener("keydown", function(e){
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); end(true); }
    else if (e.key === "Escape") { e.preventDefault(); end(false); }
  });
}
function gNameSave(r, v, old){
  var g = G, s = g.students[r], id = s.id;
  function put(val){
    s.name = val;
    try { var o = SD[g.school] && SD[g.school].byClass && SD[g.school].byClass[g.cls]; if (o && o.students) o.students.forEach(function(x){ if (x.id === id) x.name = val; }); } catch (e) {}
    if (G === g) { var td = gNameTd(r); if (td && !td.querySelector("input")) td.textContent = val; }
  }
  put(v); gSay("Đang lưu họ tên…");
  apiPost({ action:"appStudentSave", id:id, oldId:id, name:v, dob:s.dob || "", school:g.school, oldSchool:g.school, cls:g.cls, oldCls:g.cls, teacher:(g.cd && g.cd.teacher) || "" }).then(function(res){
    if (!res || res.status !== "ok") { put(old); if (G === g) gSay(""); uiAlert("Lỗi: " + ((res && res.message) || "không lưu được")); return; }
    if (G === g) gSay("Đã lưu họ tên: " + v + ".");
  }).catch(function(e){ put(old); if (G === g) gSay(""); uiAlert("Không gọi được API: " + (e.message || e)); });
}
// Xóa học sinh khỏi lớp (danh sách học sinh) và dọn luôn dữ liệu điểm danh của em đó (được ghi ở lần Lưu kế tiếp, Ctrl+Z hoàn tác được phần này)
function gStudentDelete(r){
  var g = G, s = g.students[r]; if (!s) return;
  uiConfirm("Xóa học sinh “" + s.name + "” (" + s.id + ") khỏi lớp " + g.cls + "? Dữ liệu điểm danh của em cũng bị xóa. Việc xóa học sinh không hoàn tác được.", function(){
    if (G !== g) return;
    gSay("Đang xóa học sinh…");
    apiPost({ action:"appStudentDelete", id:s.id, school:g.school, cls:g.cls }).then(function(res){
      if (!res || res.status !== "ok") { if (G === g) gSay(""); uiAlert("Lỗi: " + ((res && res.message) || "không xóa được")); return; }
      var id = s.id;
      function drop(list){ if (!list) return; for (var i = list.length - 1; i >= 0; i--) if (list[i].id === id) list.splice(i, 1); }
      drop(g.students);
      try { var o = SD[g.school] && SD[g.school].byClass && SD[g.school].byClass[g.cls]; if (o) drop(o.students); } catch (e) {}
      if (G === g) {
        g.sel = null; g.hsel = null;
        gDo(function(){ delete g.d.cells[id]; delete g.d.notes[id]; delete g.d.extra[id]; }); // lệch với bản đã lưu -> Lưu sẽ dọn dữ liệu điểm danh trên Google Sheet
        gRender(); gSay("Đã xóa " + s.name + " khỏi lớp.");
      }
      if (typeof loadClassData === "function") loadClassData(true);
    }).catch(function(e){ if (G === g) gSay(""); uiAlert("Không gọi được API: " + (e.message || e)); });
  });
}
(function(){
  var tb = qs("attTable");
  tb.addEventListener("dblclick", function(e){
    if (!G || !G.d || !isManager()) return;
    var th = e.target.closest ? e.target.closest("th.ggv") : null;
    if (th && !th.querySelector("input")) { gGvEdit(th); return; }
    var td = e.target.closest ? e.target.closest("td.sname") : null;
    if (td && !td.querySelector("input")) gNameEdit(td);
  });
  tb.addEventListener("contextmenu", function(e){
    if (!G || !G.d || !isManager()) return;
    var td = e.target.closest ? e.target.closest("td.sname") : null; if (!td) return;
    e.preventDefault();
    var r = +td.dataset.r;
    gMenu(e.clientX, e.clientY, [["Sửa họ tên", function(){ var t = gNameTd(r); if (t) gNameEdit(t); }], ["Xóa học sinh khỏi lớp", function(){ gStudentDelete(r); }]]);
  });
})();
