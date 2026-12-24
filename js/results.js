"use strict";
// Bảng kết quả, bộ lọc, chi tiết học sinh
function scoreCellClass(classification, ketqua){
  if (classification === "Xuất sắc") return "background:#FFE699";
  if (classification === "Giỏi") return "background:#C6E0B4";
  if (classification === "Khá") return "background:#BDD7EE";
  if (ketqua === "Chưa đạt") return "background:#F4CCCC";
  if (ketqua === "Đạt") return "background:#E2EFDA";
  return "";
}

// Tách "Loại bài - Chủ đề"; chỉ coi là Loại bài khi là "Ôn tập" / "Kiểm tra"
function splitTopic(t){
  var m = String(t).match(/^(Ôn tập|Kiểm tra) - ([\s\S]*)$/);
  return m ? { loai:m[1], chuDe:m[2] } : { loai:"", chuDe:String(t) };
}
function topicPasses(t){
  var sp = splitTopic(t);
  if (state.fLoai && sp.loai !== state.fLoai) return false;
  if (state.fChuDe && sp.chuDe !== state.fChuDe) return false;
  return true;
}

// Cập nhật danh sách Chủ đề theo Loại bài đang chọn (giữ lựa chọn cũ nếu còn)
function refreshTopicFilter(allTopics){
  var seen = {}, list = [];
  (allTopics || []).forEach(function(t){
    var sp = splitTopic(t);
    if (state.fLoai && sp.loai !== state.fLoai) return;
    if (!seen[sp.chuDe]) { seen[sp.chuDe] = true; list.push(sp.chuDe); }
  });
  list.sort(function(a,b){ return a.localeCompare(b,"vi",{numeric:true}); });
  if (state.fChuDe && !seen[state.fChuDe]) state.fChuDe = "";
  var sel = qs("selChuDe");
  sel.innerHTML = "";
  var o0 = document.createElement("option"); o0.value = ""; o0.textContent = "Tất cả chủ đề"; sel.appendChild(o0);
  list.forEach(function(v){ var o = document.createElement("option"); o.value = v; o.textContent = v; sel.appendChild(o); });
  sel.value = state.fChuDe;
  qs("selLoai").value = state.fLoai;
}

function fixSticky(table){
  var h1 = table.querySelector("th.sc1");
  if (!h1) return;
  var w = h1.offsetWidth;
  table.style.setProperty("--h1", h1.parentNode.offsetHeight + "px");
  Array.prototype.forEach.call(table.querySelectorAll(".sc1"), function(c){ c.style.left = "0px"; });
  Array.prototype.forEach.call(table.querySelectorAll(".sc2"), function(c){ c.style.left = w + "px"; });
}

// Chỉ hiện điểm: bỏ phần "/1000" (vd "726/1000" -> "726")
function scoreOnly(v){ return String(v == null ? "" : v).replace(/\s*\/\s*1000\s*$/, ""); }

function foldLite(s){ return String(s||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d"); }

// Bảng kết quả chia trang: "Tự động" = số dòng vừa khít chiều cao màn hình, không phải cuộn xuống
function renderMainTable(pass){
  var d = state.data; if (!d) return;
  var q = foldLite(state.q.trim());
  var list = (d.students || []).filter(function(s){ return !q || foldLite(s.name + " " + s.id).indexOf(q) > -1; });
  var size = state.ps === "all" ? 1e9 : state.ps === "auto" ? state.autoSize : +state.ps;
  var pages = Math.max(1, Math.ceil(list.length / size));
  state.page = Math.min(Math.max(1, state.page), pages);
  var from = (state.page - 1) * size, part = list.slice(from, from + size), tbl = qs("resultTable");
  tbl.innerHTML = renderResultTable({ topics:d.topics, results:d.results, students:part });
  fixSticky(tbl);
  // Số dòng cố định (10, 15, 20, 30): chia đều chiều cao khung cho từng dòng để bảng tràn kín, không còn khoảng trống bên dưới
  if (state.ps !== "auto" && state.ps !== "all") {
    var wrap = qs("tableWrap"), avail = wrap.clientHeight - tbl.tHead.offsetHeight - 2;
    tbl.style.setProperty("--rh", Math.max(30, Math.min(72, Math.floor(avail / size))) + "px");
  } else tbl.style.removeProperty("--rh");
  if (state.ps === "auto" && !pass && tbl.tBodies[0].rows.length) {
    var rh = tbl.tBodies[0].rows[0].offsetHeight || 34;
    var cap = Math.max(5, Math.floor((qs("tableWrap").clientHeight - tbl.tHead.offsetHeight - 18) / rh));
    if (cap !== state.autoSize) { state.autoSize = cap; return renderMainTable(true); }
  }
  var all = d.topics || [], shown = all.filter(topicPasses).length;
  qs("filterInfo").textContent = "Đang hiển thị " + shown + "/" + all.length + " bài";
  qs("pager").innerHTML = "<span class='hint'>" + (list.length ? (from + 1) + "–" + (from + part.length) : 0) + " / " + list.length + " học sinh</span>" +
    "<span><button class='secondary' id='pgPrev'" + (state.page <= 1 ? " disabled" : "") + ">‹ Trước</button> <span class='hint'>Trang " + state.page + "/" + pages + "</span> <button class='secondary' id='pgNext'" + (state.page >= pages ? " disabled" : "") + ">Sau ›</button></span>";
  qs("pgPrev").onclick = function(){ state.page--; renderMainTable(); };
  qs("pgNext").onclick = function(){ state.page++; renderMainTable(); };
  Array.prototype.forEach.call(tbl.querySelectorAll("td.name"), function(td){
    td.addEventListener("click", function(){ openStudentModal(td.getAttribute("data-id")); });
  });
}

function renderResultTable(data, onlyStudentId, noFilter){
  var topics = (data.topics || []).filter(function(t){ return noFilter || topicPasses(t); });
  var students = (data.students || []).filter(function(s){ return !onlyStudentId || s.id === onlyStudentId; });
  var html = "<thead><tr><th rowspan='2' class='sc1'>Mã số HS</th><th rowspan='2' class='sc2'>Họ tên</th><th rowspan='2'>Ngày sinh</th>";
  topics.forEach(function(t){ html += "<th colspan='6' class='topic-head'>" + escapeHtml(t) + "</th>"; });
  if (!topics.length) html += "<th rowspan='2'>Kết quả</th>";
  html += "</tr><tr>";
  topics.forEach(function(){
    html += "<th class='last-h'>Điểm mới nhất</th><th class='best-h'>Điểm cao nhất</th><th>Xếp loại</th><th>Kết quả</th><th>Số lần làm</th><th>Thời gian làm cuối</th>";
  });
  html += "</tr></thead><tbody>";
  if (!students.length){
    html += "<tr><td colspan='" + (3 + Math.max(topics.length*6,1)) + "'class='muted'>Chưa có học sinh trong lớp này.</td></tr>";
  }
  students.forEach(function(s){
    html += "<tr><td class='sc1'>" + escapeHtml(s.id) + "</td>";
    html += "<td class='name sc2' data-id='" + escapeAttr(s.id) + "'>" + escapeHtml(s.name) + "</td>";
    html += "<td>" + escapeHtml(s.dob||"") + "</td>";
    var r = (data.results && data.results[s.id]) || {};
    if (!topics.length) html += "<td class='muted'>Chưa làm bài</td>";
    topics.forEach(function(t){
      var v = r[t];
      if (!v) { html += "<td class='muted'>—</td><td class='muted'>—</td><td class='muted'>—</td><td class='muted'>—</td><td class='muted'>—</td><td class='muted'>—</td>"; return; }
      var style = scoreCellClass(v.xepLoai, v.ketQua);
      html += "<td class='last-score'>" + escapeHtml(scoreOnly(v.diemMoiNhat)) + (v.dangGhi ? "<br><small style='color:#b45309;font-weight:700'>Đang ghi</small>" : "") + "</td>";
      html += "<td class='best-score'>" + escapeHtml(scoreOnly(v.diemCaoNhat)) + "</td>";
      html += "<td style='" + style + "'>" + escapeHtml(v.xepLoai||"") + "</td>";
      html += "<td style='" + style + "'>" + escapeHtml(v.ketQua||"") + "</td>";
      html += "<td>" + escapeHtml(String(v.soLanLam || "—")) + "</td>";
      html += "<td>" + escapeHtml(v.thoiGianCuoi) + "</td>";
    });
    html += "</tr>";
  });
  html += "</tbody>";
  return html;
}

function applyClassData(d){
  var sig = JSON.stringify(d), same = (sig === state.sig);
  state.sig = sig; state.data = d;
  qs("emptyCard").style.display = "none";
  qs("resultCard").style.display = "flex";
  qs("updatedAt").textContent = "Cập nhật lúc " + new Date().toLocaleTimeString("vi-VN");
  if (same) return; // dữ liệu không đổi -> không vẽ lại bảng
  if (document.activeElement !== qs("selChuDe") && document.activeElement !== qs("selLoai")) refreshTopicFilter(d.topics);
  renderMainTable();
}

function openStudentModal(id){
  apiGet({ action:"appStudentData", school: state.school, cls: state.cls, id: id }).then(function(res){
    if (res.status !== "ok" || !res.data) { uiAlert("Không tìm thấy học sinh."); return; }
    var d = res.data;
    qs("modalTitle").textContent = d.student.name + " (" + d.student.id + ")";
    var fakeData = {
      topics: Object.keys(d.results || {}).sort(function(a,b){return a.localeCompare(b,"vi");}),
      students: [{ id: d.student.id, name: d.student.name, dob: d.student.dob }],
      results: (function(){ var o={}; o[d.student.id]=d.results; return o; })()
    };
    // Danh sách chọn chủ đề: xem tất cả hoặc từng chủ đề riêng của học sinh
    var opts = "<option value=''>Tất cả chủ đề (" + fakeData.topics.length + ")</option>";
    fakeData.topics.forEach(function(t, i){ opts += "<option value='" + i + "'>" + escapeHtml(t) + "</option>"; });
    qs("modalBody").innerHTML = "<div class='stu-filter'><label for='stuTopic'>Chủ đề</label><select id='stuTopic'>" + opts + "</select></div>" +
      "<div class='scroll' id='stuTableWrap'></div>" +
      "<p class='hint' style='margin-top:10px'>Lớp: " + escapeHtml(d.student.cls) + " · Giáo viên phụ trách: " + escapeHtml(d.student.teacher || "(chưa có)") + "</p>";
    function drawStu(){
      var v = qs("stuTopic").value;
      var shown = { topics: v === "" ? fakeData.topics : [fakeData.topics[+v]], students: fakeData.students, results: fakeData.results };
      qs("stuTableWrap").innerHTML = "<table>" + renderResultTable(shown, null, true) + "</table>";
    }
    qs("stuTopic").addEventListener("change", drawStu);
    drawStu();
    qs("modalBg").style.display = "flex";
  });
}
qs("modalClose").onclick = function(){ qs("modalBg").style.display = "none"; };
qs("modalBg").addEventListener("click", function(e){ if (e.target === qs("modalBg")) qs("modalBg").style.display="none"; });

qs("selLoai").addEventListener("change", function(){
  state.fLoai = this.value;
  if (state.data) refreshTopicFilter(state.data.topics);
  renderMainTable();
});
qs("selChuDe").addEventListener("change", function(){
  state.fChuDe = this.value;
  renderMainTable();
});
qs("btnResetFilter").addEventListener("click", function(){
  state.fLoai = ""; state.fChuDe = "";
  if (state.data) refreshTopicFilter(state.data.topics);
  renderMainTable();
});
qs("inpSearch").addEventListener("input", function(){ state.q = this.value; state.page = 1; renderMainTable(); });
qs("selPageSize").addEventListener("change", function(){ state.ps = this.value; state.page = 1; renderMainTable(); });
var rzT; window.addEventListener("resize", function(){
  clearTimeout(rzT);
  rzT = setTimeout(function(){ renderMainTable(); }, 150);
});


// Trạng thái "đang tự động cập nhật" ở thanh trên: chỉ hiện khi đang xem bảng điểm của một lớp
(function(){
  var card = qs("resultCard"), box = qs("liveBox");
  function sync(){ box.style.display = card.style.display === "none" ? "none" : "flex"; }
  new MutationObserver(sync).observe(card, { attributes:true, attributeFilter:["style"] });
  sync();
})();

// Nút "Cập nhật": tải lại dữ liệu lớp theo yêu cầu
(function(){
  var b = qs("btnRefresh"); if (!b) return;
  b.addEventListener("click", function(){
    if (state.busy || !state.school || !state.cls) return;
    var t = b.textContent; b.disabled = true; b.textContent = "Đang tải…";
    Promise.resolve(loadClassData(false)).then(function(){ b.disabled = false; b.textContent = t; });
  });
})();
