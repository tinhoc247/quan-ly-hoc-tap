"use strict";
// Quản lý học sinh: nhập danh sách từ file Excel (.xlsx) / CSV — tải file mẫu, xem trước (kiểm tra trên máy chủ, chưa ghi), rồi xác nhận mới ghi.
// Cần: xlsx-lite.js (đọc / ghi Excel), manage.js, schools.js. Backend: appStudentImport (Code.gs v1.0.25 trở lên).
var IMP = { items: [], file: "", busy: false, last: null, mode: "update", defs: 0, allowDup: false };
var IMP_MAX = 2000;
var IMP_HEAD = [
  { k: "id",     names: ["ma so hs", "ma hs", "ma so", "ma hoc sinh", "mshs", "id", "ma so hoc sinh"] },
  { k: "name",   names: ["ho ten", "ho va ten", "ho & ten", "ten hoc sinh", "ten"] },
  { k: "dob",    names: ["ngay sinh", "ngay thang nam sinh", "ns", "sinh nhat"] },
  { k: "school", names: ["truong", "ten truong"] },
  { k: "cls",    names: ["lop", "ten lop"] }
];

function impMsg(t, bad){ var m = qs("impMsg"); m.textContent = t || ""; m.style.color = bad ? "#b3261e" : ""; }

// ---------- File mẫu ----------
function impTemplate(){
  var sel = qs("selSchool"), schools = [], i;
  for (i = 0; i < sel.options.length; i++) if (sel.options[i].value) schools.push(sel.options[i].value);
  var sc = state.school || "", cl = state.cls || "";
  var head = [{ v: "Mã số HS", s: XL_STYLE.head }, { v: "Họ tên", s: XL_STYLE.head }, { v: "Ngày sinh", s: XL_STYLE.head }, { v: "Trường", s: XL_STYLE.head }, { v: "Lớp", s: XL_STYLE.head }];
  head.ht = 26;
  var rows = [head];
  if (sc || cl) for (i = 0; i < 60; i++) rows.push([{ v: "", s: XL_STYLE.text }, { v: "", s: XL_STYLE.text }, { v: "", s: XL_STYLE.text }, { v: sc, s: XL_STYLE.text }, { v: cl, s: XL_STYLE.text }]);
  var g = function(t, s){ return [{ v: t, s: s || XL_STYLE.wrap }]; };
  var guide = [
    [{ v: "HƯỚNG DẪN NHẬP DANH SÁCH HỌC SINH", s: XL_STYLE.title }],
    g(""),
    g("1. Điền danh sách ở sheet “Học sinh”: mỗi dòng là một học sinh. Giữ nguyên 5 cột và thứ tự cột (Mã số HS · Họ tên · Ngày sinh · Trường · Lớp); không chèn thêm cột.", XL_STYLE.wrap),
    g("2. Mã số HS và Họ tên là bắt buộc. Mã số HS chỉ cần không trùng trong cùng một lớp (mỗi lớp có thể đánh số lại từ IC3 - 1). Học sinh đã có sẵn (trùng Mã số HS + Trường + Lớp) sẽ được cập nhật tên / ngày sinh / lớp, hoặc bỏ qua tuỳ lựa chọn khi nhập. Dòng có cùng Trường + Lớp + Họ tên với học sinh đã có nhưng khác Mã số sẽ bị đánh dấu “Nghi trùng” và không được nhập, trừ khi bạn tick cho phép."),
    g("3. Ngày sinh theo dạng ngày/tháng/năm, ví dụ 18/01/2017. Có thể để trống (khi cập nhật, để trống nghĩa là giữ ngày sinh cũ). Các cột đã đặt định dạng Văn bản để Excel không tự đổi ngày."),
    g("4. Trường, Lớp: gõ đúng tên như hệ thống đang dùng (xem sheet “Danh mục”) để vào đúng trường / lớp có sẵn. Tên mới sẽ tạo trường / lớp mới. Để trống Trường hoặc Lớp = dùng trường / lớp đang chọn ở trang Quản lý học sinh lúc nhập."),
    g("5. Giáo viên phụ trách không nhập ở đây: học sinh mới vào lớp đã có giáo viên sẽ tự thuộc giáo viên đó. Việc giao lớp làm ở trang Bàn giao lớp."),
    g("6. Mỗi lần nhập tối đa " + IMP_MAX + " dòng. Có thể lưu file dạng .xlsx hoặc .csv (UTF-8). Hệ thống chỉ thêm / cập nhật học sinh, không xóa ai và không đụng tới điểm."),
    g(""),
    g("Ví dụ một dòng:", XL_STYLE.bold),
    [{ v: "IC3 - 3   |   Đỗ Hà Anh   |   18/01/2017   |   TH Nguyễn Thái Học   |   5B", s: XL_STYLE.mute }]
  ];
  var cat = [[{ v: "Trường (gõ đúng như bên dưới)", s: XL_STYLE.head }, { v: "Các lớp đã biết của trường", s: XL_STYLE.head }]];
  cat[0].ht = 26;
  schools.forEach(function(s){ var cs = SD[s] && SD[s].classes ? SD[s].classes.join(", ") : ""; cat.push([{ v: s, s: XL_STYLE.cell }, { v: cs || "(mở trường này ở trang để xem lớp)", s: XL_STYLE.cell }]); });
  if (!schools.length) cat.push([{ v: "(chưa có trường nào)", s: XL_STYLE.cell }, { v: "", s: XL_STYLE.cell }]);
  var blob = xlWrite({ sheets: [
    { name: "Học sinh", freeze: 1, cols: [{ w: 16, text: true }, { w: 32, text: true }, { w: 14, text: true }, { w: 30, text: true }, { w: 10, text: true }], rows: rows },
    { name: "Hướng dẫn", cols: [{ w: 120 }], rows: guide },
    { name: "Danh mục", cols: [{ w: 36 }, { w: 80 }], rows: cat }
  ] });
  var url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = "Mau-nhap-hoc-sinh.xlsx"; document.body.appendChild(a); a.click();
  setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 1500);
  impMsg("Đã tải file mẫu “Mau-nhap-hoc-sinh.xlsx”." + (sc ? " Cột Trường / Lớp đã điền sẵn theo " + sc + (cl ? " — Lớp " + cl : "") + "." : ""));
}

// ---------- Đọc file ----------
function impNormDob(s){
  s = String(s || "").trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?.*$/, ""); // bỏ phần giờ nếu có
  var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s), p = function(x){ return ("0" + x).slice(-2); };
  if (m) return p(m[1]) + "/" + p(m[2]) + "/" + m[3];
  m = /^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/.exec(s);
  if (m) return p(m[3]) + "/" + p(m[2]) + "/" + m[1];
  return s;
}
function impPickSheet(sheets){
  var best = null;
  sheets.forEach(function(s){ if (!best && fold(s.name) === "hoc sinh" && s.rows.length) best = s; });
  if (!best) sheets.forEach(function(s){ if (!best && s.rows.some(function(r){ return r && r.some(function(c){ return String(c).trim(); }); }) && fold(s.name) !== "huong dan" && fold(s.name) !== "danh muc") best = s; });
  return best;
}
function impParse(rows){ // -> { items, skipped, defs } hoặc ném lỗi
  var hi = -1, map = {}, r, c;
  for (r = 0; r < Math.min(rows.length, 15) && hi < 0; r++) {
    var cur = {}, hit = 0;
    (rows[r] || []).forEach(function(cell, ci){
      var f = fold(cell);
      IMP_HEAD.forEach(function(h){ if (cur[h.k] === undefined && h.names.indexOf(f) > -1) { cur[h.k] = ci; hit++; } });
    });
    if (hit >= 2 && cur.id !== undefined && cur.name !== undefined) { hi = r; map = cur; }
  }
  if (hi < 0) throw new Error("Không thấy hàng tiêu đề (Mã số HS, Họ tên, Ngày sinh, Trường, Lớp). Hãy dùng “Tải file mẫu” và điền vào đó.");
  var items = [], defs = 0, empty = 0;
  for (r = hi + 1; r < rows.length; r++) {
    var row = rows[r] || [], get = function(k){ return map[k] === undefined ? "" : String(row[map[k]] == null ? "" : row[map[k]]).replace(/\s+/g, " ").trim(); };
    var id = get("id"), name = get("name");
    if (!id && !name) { empty++; continue; } // dòng trống hoặc chỉ có Trường / Lớp điền sẵn
    var school = get("school"), cls = get("cls");
    if (!school && state.school) { school = state.school; defs++; }
    if (!cls && state.cls) { cls = state.cls; defs++; }
    items.push({ line: r + 1, id: id, name: name, dob: impNormDob(get("dob")), school: school, cls: cls });
  }
  return { items: items, defs: defs };
}
function impLoadFile(file){
  if (!file || IMP.busy) return;
  var ext = (file.name.split(".").pop() || "").toLowerCase();
  impMsg("Đang đọc file…"); qs("impBox").style.display = "none";
  var p;
  if (ext === "xlsx" || ext === "xlsm") p = xlRead(file).then(function(sheets){ var sh = impPickSheet(sheets); if (!sh) throw new Error("File không có dữ liệu."); return sh.rows; });
  else if (ext === "csv" || ext === "txt") p = file.text().then(csvRead);
  else p = Promise.reject(new Error(ext === "xls" ? "File .xls (Excel cũ) chưa đọc được. Mở file bằng Excel → Lưu thành → “Excel Workbook (.xlsx)” rồi chọn lại." : "Chỉ nhận file .xlsx hoặc .csv."));
  p.then(function(rows){
    var res = impParse(rows);
    if (!res.items.length) throw new Error("Không thấy dòng học sinh nào (cần có Mã số HS hoặc Họ tên).");
    if (res.items.length > IMP_MAX) throw new Error("File có " + res.items.length + " dòng, vượt giới hạn " + IMP_MAX + " dòng mỗi lần. Hãy tách thành nhiều file.");
    IMP.items = res.items; IMP.defs = res.defs; IMP.file = file.name;
    qs("impFileName").textContent = file.name + " — " + res.items.length + " dòng";
    impCheck();
  }).catch(function(e){ impMsg(e.message || String(e), true); });
}

// ---------- Xem trước (kiểm tra trên máy chủ, chưa ghi) ----------
function impCall(dry){
  return apiPost({ action: "appStudentImport", rows: JSON.stringify(IMP.items), mode: IMP.mode, allowDup: IMP.allowDup ? "1" : "", dry: dry ? "1" : "" });
}
function impBadMsg(res){
  var m = (res && res.message) || "không rõ lỗi";
  return /Action không hợp lệ/.test(m) ? "Apps Script đang chạy bản cũ chưa có chức năng nhập Excel. Hãy dán Code.gs mới (v1.0.25 trở lên) vào Apps Script rồi Deploy → New version, sau đó thử lại." : "Lỗi: " + m;
}
function impCheck(){
  IMP.busy = true; impMsg("Đang kiểm tra dữ liệu…");
  impCall(true).then(function(res){
    IMP.busy = false;
    if (!res || res.status !== "ok") { impMsg(impBadMsg(res), true); return; }
    IMP.last = res; impMsg(""); impRender();
  }).catch(function(e){ IMP.busy = false; impMsg("Không gọi được API: " + (e.message || e), true); });
}
var IMP_BADGE = {
  "new": ["Mới", "#e6f6ec", "#146c2e"], update: ["Cập nhật", "#fff4d6", "#8a5a00"], same: ["Không đổi", "#eef2fb", "#41507a"],
  skip: ["Bỏ qua", "#eef2fb", "#41507a"], dup: ["Nghi trùng", "#ffe9d6", "#b45309"], error: ["Lỗi", "#fde8e6", "#b3261e"]
};
function impRender(){
  var res = IMP.last, sum = res.summary, ok = sum["new"] + sum.update;
  qs("impBox").style.display = "block";
  var chips = ["new", "update", "same", "skip", "dup", "error"].filter(function(k){ return sum[k]; }).map(function(k){
    var b = IMP_BADGE[k]; return "<span class='imp-chip' style='background:" + b[1] + ";color:" + b[2] + "'>" + b[0] + ": <b>" + sum[k] + "</b></span>";
  }).join("");
  var warn = "";
  if (res.newSchools.length) warn += "<div class='imp-warn'>⚠ Trường chưa có trong hệ thống (sẽ được tạo mới): <b>" + res.newSchools.map(escapeHtml).join(", ") + "</b>. Kiểm tra lại chính tả nếu bạn định nhập vào trường có sẵn.</div>";
  if (res.newClasses.length) warn += "<div class='imp-warn'>ℹ Lớp mới (sẽ được tạo): " + res.newClasses.map(escapeHtml).join("; ") + ".</div>";
  if (IMP.defs) warn += "<div class='imp-warn'>ℹ " + IMP.defs + " ô Trường / Lớp để trống đã lấy theo trường / lớp đang chọn.</div>";
  if (sum.dup || IMP.allowDup) warn += "<div class='imp-warn'>⚠ " + (sum.dup ? "<b>" + sum.dup + " dòng nghi trùng</b>: cùng trường, lớp và họ tên với học sinh đã có nhưng KHÁC mã số — dễ là cùng một bạn nhập 2 lần. Các dòng này mặc định <b>không được nhập</b>. " : "") +
    "<label style='display:block;margin-top:4px'><input type='checkbox' id='impAllowDup'" + (IMP.allowDup ? " checked" : "") + "> Vẫn nhập cả các dòng nghi trùng (chỉ khi chắc là các bạn khác nhau, vd: trùng tên)</label></div>";
  qs("impSummary").innerHTML = "<div>" + chips + "</div>" + warn;
  var cb = qs("impAllowDup");
  if (cb) cb.addEventListener("change", function(){ if (IMP.busy) return; IMP.allowDup = cb.checked; impCheck(); });
  var order = { error: 0, dup: 1, update: 2, "new": 3, skip: 4, same: 5 };
  var rows = res.rows.map(function(r, i){ return { r: r, it: IMP.items[i] }; });
  rows.sort(function(a, b){ return (order[a.r[1]] - order[b.r[1]]) || (a.r[0] - b.r[0]); });
  var LIM = 300, html = "<thead><tr><th>Dòng</th><th>Mã số HS</th><th>Họ tên</th><th>Ngày sinh</th><th>Trường</th><th>Lớp</th><th>Kết quả</th></tr></thead><tbody>";
  rows.slice(0, LIM).forEach(function(x){
    var b = IMP_BADGE[x.r[1]], it = x.it;
    html += "<tr><td>" + x.r[0] + "</td><td>" + escapeHtml(it.id) + "</td><td style='text-align:left'>" + escapeHtml(it.name) + "</td><td>" + escapeHtml(it.dob) + "</td><td style='text-align:left'>" + escapeHtml(it.school) + "</td><td>" + escapeHtml(it.cls) + "</td>" +
      "<td style='text-align:left'><span class='imp-chip' style='background:" + b[1] + ";color:" + b[2] + "'>" + b[0] + "</span> " + (x.r[2] ? "<small>" + escapeHtml(x.r[2]) + "</small>" : "") + "</td></tr>";
  });
  html += "</tbody>";
  qs("impTable").innerHTML = html;
  qs("impMore").textContent = rows.length > LIM ? "Chỉ hiện " + LIM + " dòng đầu (lỗi xếp trước). Còn " + (rows.length - LIM) + " dòng nữa." : "";
  var btn = qs("btnImport");
  btn.disabled = !ok; btn.textContent = ok ? "✅ Xác nhận nhập " + ok + " học sinh" + (sum.error ? " (bỏ qua " + sum.error + " dòng lỗi)" : "") : "Không có dòng nào để nhập";
  Array.prototype.forEach.call(document.getElementsByName("impMode"), function(r){ r.checked = r.value === IMP.mode; });
}

// ---------- Xác nhận ghi ----------
function impReset(){ IMP.allowDup = false; IMP.items = []; IMP.last = null; IMP.file = ""; qs("impBox").style.display = "none"; qs("impFileName").textContent = ""; qs("impFile").value = ""; }
function impRefresh(){ // vừa thêm học sinh / lớp / trường mới -> tải lại danh sách và bộ nhớ tạm
  SD = {};
  try { Object.keys(sessionStorage).forEach(function(k){ if (k.indexOf("ketqua_sd:") === 0 || k.indexOf("ketqua_sl:") === 0) sessionStorage.removeItem(k); }); } catch (e) {}
  state.data = null; manageKey = "";
  loadSchools();
}
function impDo(){
  IMP.busy = true; qs("btnImport").disabled = true; impMsg("Đang ghi vào danh sách…");
  impCall(false).then(function(res){
    IMP.busy = false;
    if (!res || res.status !== "ok") { qs("btnImport").disabled = false; impMsg(impBadMsg(res), true); return; }
    var s = res.summary, parts = [];
    if (s["new"]) parts.push(s["new"] + " học sinh mới");
    if (s.update) parts.push(s.update + " cập nhật");
    if (s.same) parts.push(s.same + " không đổi");
    if (s.skip) parts.push(s.skip + " bỏ qua");
    if (s.dup) parts.push(s.dup + " dòng nghi trùng chưa nhập");
    if (s.error) parts.push(s.error + " dòng lỗi chưa nhập");
    impReset(); impMsg("✅ Đã nhập xong: " + parts.join(" · ") + ".");
    impRefresh();
  }).catch(function(e){ IMP.busy = false; qs("btnImport").disabled = false; impMsg("Không gọi được API: " + (e.message || e) + " — kiểm tra lại danh sách trước khi nhập lại.", true); });
}
qs("btnImport").addEventListener("click", function(){
  if (IMP.busy || !IMP.last) return;
  var res = IMP.last, ok = res.summary["new"] + res.summary.update;
  if (!ok) return;
  var msg = "Nhập " + ok + " học sinh (" + res.summary["new"] + " mới, " + res.summary.update + " cập nhật)" + (res.summary.error ? ", bỏ qua " + res.summary.error + " dòng lỗi" : "") + (res.summary.dup ? ", không nhập " + res.summary.dup + " dòng nghi trùng" : "") + "?";
  if (res.newSchools.length) msg += "\n\nSẽ tạo trường mới: " + res.newSchools.join(", ") + ".";
  uiConfirm(msg, impDo);
});

qs("btnTemplate").addEventListener("click", impTemplate);
qs("btnPickFile").addEventListener("click", function(){ qs("impFile").click(); });
qs("impFile").addEventListener("change", function(){ impLoadFile(this.files && this.files[0]); });
qs("btnImpCancel").addEventListener("click", function(){ impReset(); impMsg(""); });
Array.prototype.forEach.call(document.getElementsByName("impMode"), function(r){
  r.addEventListener("change", function(){ if (!r.checked || IMP.busy) return; IMP.mode = r.value; if (IMP.items.length) impCheck(); });
});
(function(){ // kéo thả file vào thẻ
  var card = qs("importCard");
  ["dragover", "dragenter"].forEach(function(ev){ card.addEventListener(ev, function(e){ e.preventDefault(); card.classList.add("imp-drop"); }); });
  ["dragleave", "drop"].forEach(function(ev){ card.addEventListener(ev, function(){ card.classList.remove("imp-drop"); }); });
  card.addEventListener("drop", function(e){ e.preventDefault(); var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) impLoadFile(f); });
})();
