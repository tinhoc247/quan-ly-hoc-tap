"use strict";
// Xuất bảng điểm đang xem (Trường / Lớp, bộ lọc Loại bài + Chủ đề, ô tìm học sinh) ra Excel (.xlsx) hoặc CSV.
// Xuất TẤT CẢ học sinh khớp bộ lọc (không chỉ trang đang hiển thị). Cần: xlsx-lite.js (xlWrite), results.js.
var RX_COLS = ["Điểm mới nhất", "Điểm cao nhất", "Xếp loại", "Kết quả", "Số lần làm", "Thời gian làm cuối"];

function rxBuild(){
  var d = state.data, q = foldLite(state.q.trim());
  var topics = (d.topics || []).filter(topicPasses);
  var students = (d.students || []).filter(function(s){ return !q || foldLite(s.name + " " + s.id).indexOf(q) > -1; });
  function num(v){ var t = scoreOnly(v); return t !== "" && !isNaN(Number(t)) ? Number(t) : t; }
  var head1 = ["Mã số HS", "Họ tên", "Ngày sinh"], head2 = ["", "", ""];
  topics.forEach(function(t){ head1.push(t); for (var i = 1; i < 6; i++) head1.push(""); RX_COLS.forEach(function(c){ head2.push(c); }); });
  var rows = students.map(function(s){
    var r = [s.id, s.name, s.dob || ""], res = (d.results && d.results[s.id]) || {};
    topics.forEach(function(t){
      var v = res[t];
      if (!v) { r.push("", "", "", "", "", ""); return; }
      r.push(num(v.diemMoiNhat), num(v.diemCaoNhat), v.xepLoai || "", v.ketQua || "", v.soLanLam || "", v.thoiGianCuoi || "");
    });
    return r;
  });
  return { topics: topics, head1: head1, head2: head2, rows: rows };
}
function rxStamp(){
  var n = new Date(), p = function(x){ return ("0" + x).slice(-2); };
  return { show: p(n.getDate()) + "/" + p(n.getMonth() + 1) + "/" + n.getFullYear() + " " + p(n.getHours()) + ":" + p(n.getMinutes()),
           file: n.getFullYear() + p(n.getMonth() + 1) + p(n.getDate()) };
}
function rxName(ext){
  return ("KetQua_" + state.school + "_Lop" + state.cls + "_" + rxStamp().file).replace(/[\\\/:*?"<>|\s]+/g, "_") + "." + ext;
}
function rxDownload(blob, name){
  var url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 1500);
}
function rxXlsx(b){
  var W = b.head1.length, st = rxStamp(), merges = [];
  b.topics.forEach(function(t, i){ merges.push(xlCol(3 + i * 6) + "4:" + xlCol(8 + i * 6) + "4"); });
  for (var c = 0; c < 3; c++) merges.push(xlCol(c) + "4:" + xlCol(c) + "5");
  var cols = [{ w: 13, text: true }, { w: 28 }, { w: 12 }];
  b.topics.forEach(function(){ cols.push({ w: 13 }, { w: 13 }, { w: 12 }, { w: 11 }, { w: 10 }, { w: 20 }); });
  var rows = [
    [{ v: "BẢNG ĐIỂM — " + state.school + " — Lớp " + state.cls, s: XL_STYLE.title }],
    [{ v: "Xuất lúc: " + st.show + "   |   Số học sinh: " + b.rows.length + "   |   Số bài: " + b.topics.length, s: XL_STYLE.mute }],
    [],
    b.head1.map(function(v){ return { v: v, s: XL_STYLE.head }; }),
    b.head2.map(function(v){ return { v: v, s: XL_STYLE.head }; })
  ];
  rows[3].ht = 30;
  b.rows.forEach(function(r){ rows.push(r.map(function(v, i){ return { v: v, s: XL_STYLE.cell }; })); });
  if (!b.rows.length) rows.push([{ v: "Không có học sinh khớp bộ lọc.", s: XL_STYLE.mute }]);
  return xlWrite({ sheets: [{ name: "Bảng điểm", cols: cols, rows: rows, freeze: 5, merges: merges }] });
}
function rxCsv(b){
  function q(v){
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s; // tránh Excel hiểu nhầm là công thức
    return /[",\r\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
  }
  // CSV không gộp ô được: mỗi cột ghi "Chủ đề — Tên cột" trên một hàng tiêu đề
  var head = b.head1.slice(0, 3);
  b.topics.forEach(function(t){ RX_COLS.forEach(function(c){ head.push(t + " — " + c); }); });
  return "\uFEFF" + [head].concat(b.rows).map(function(r){ return r.map(q).join(","); }).join("\r\n");
}
function rxExport(kind){
  if (!state.data || !state.school || !state.cls) { uiAlert("Chọn trường và lớp để xem bảng điểm trước khi xuất file."); return; }
  try {
    var b = rxBuild();
    if (kind === "csv") rxDownload(new Blob([rxCsv(b)], { type: "text/csv;charset=utf-8" }), rxName("csv"));
    else rxDownload(rxXlsx(b), rxName("xlsx"));
  } catch (e) { uiAlert("Không xuất được file: " + (e.message || e)); }
}
qs("btnExportXlsx").addEventListener("click", function(){ rxExport("xlsx"); });
qs("btnExportCsv").addEventListener("click", function(){ rxExport("csv"); });
