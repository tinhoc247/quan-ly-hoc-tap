"use strict";
// Trang Quản lý học sinh (chỉ Quản lý): thêm / sửa / xóa học sinh của lớp đang chọn
var manageKey = ""; // "trường|lớp" đang hiện trên form, để không xóa chữ đang gõ khi dữ liệu lớp tự tải lại

// schools.js gọi khi có dữ liệu lớp
function applyClassData(d){
  state.data = d;
  qs("emptyCard").style.display = "none";
  qs("resultCard").style.display = "block";
  var key = state.school + "|" + state.cls;
  if (key !== manageKey) {
    manageKey = key;
    qs("manageClassLabel").textContent = state.school + " — Lớp " + state.cls;
    qs("fCls").value = state.cls;
    qs("fId").value = ""; qs("fName").value = ""; qs("fDob").value = "";
    state.editingId = "";
    qs("manageMsg").textContent = "";
  }
  renderManageTable();
}
function onClassCleared(){ manageKey = ""; }

function renderManageTable(){
  var students = (state.data && state.data.students) || [];
  var html = "<thead><tr><th>Mã số HS</th><th>Họ tên</th><th>Ngày sinh</th><th></th></tr></thead><tbody>";
  if (!students.length) html += "<tr><td colspan='4' class='muted'>Chưa có học sinh.</td></tr>";
  var nExtra = 0;
  students.forEach(function(s){
    if (s.extra) nExtra++;
    html += "<tr><td>" + escapeHtml(s.id) + "</td><td style='text-align:left'>" + escapeHtml(s.name) + (s.extra ? "<span class='extra-tag'>chỉ có trong điểm</span>" : "") + "</td><td>" + escapeHtml(s.dob||"") + "</td>" +
      "<td><button class='secondary' data-edit='" + escapeAttr(s.id) + "' style='margin-right:6px'>" + (s.extra ? "Thêm vào DS" : "Sửa") + "</button>" +
      (s.extra ? "<button class='danger' disabled title='Bạn này chưa có trong danh sách (chỉ có trong dữ liệu bài đã nộp) nên không có gì để xóa. Điểm luôn được giữ.'>Xóa</button>"
               : "<button class='danger' data-del='" + escapeAttr(s.id) + "'>Xóa</button>") + "</td></tr>";
  });
  var eh = qs("manageExtraHint");
  if (nExtra) {
    eh.style.display = "block";
    eh.innerHTML = "ℹ️ <b>" + nExtra + " bạn</b> (có nhãn “chỉ có trong điểm”) đang hiện vì đã nộp bài, <b>chưa có trong danh sách học sinh</b> nên không xóa được và không có ngày sinh. Điểm của các bạn này luôn được giữ. Muốn đưa vào danh sách: bấm <b>Thêm vào DS</b> rồi lưu, hoặc nhập danh sách bằng Excel với đúng mã số.";
  } else { eh.style.display = "none"; eh.innerHTML = ""; }
  html += "</tbody>";
  qs("manageTable").innerHTML = html;
  Array.prototype.forEach.call(qs("manageTable").querySelectorAll("[data-edit]"), function(btn){
    btn.addEventListener("click", function(){
      var id = btn.getAttribute("data-edit");
      var s = students.filter(function(x){ return x.id === id; })[0];
      if (!s) return;
      state.editingId = id;
      qs("fId").value = s.id; qs("fName").value = s.name; qs("fDob").value = s.dob || ""; qs("fCls").value = state.cls;
      qs("fName").focus();
    });
  });
  Array.prototype.forEach.call(qs("manageTable").querySelectorAll("[data-del]"), function(btn){
    btn.addEventListener("click", function(){
      var id = btn.getAttribute("data-del");
      uiConfirm("Xóa học sinh " + id + " khỏi danh sách?", function(){
        busyShow("Đang xóa học sinh " + id + "…");
        apiPost({ action:"appStudentDelete", id:id, school:state.school, cls:state.cls }).then(function(res){
          busyHide();
          if (res.status !== "ok") { uiAlert("Lỗi: " + res.message); return; }
          uiToast("Đã xóa học sinh " + id + " khỏi danh sách.");
          loadClassData(true);
        }).catch(function(e){ busyHide(); uiAlert("Không gọi được API: " + (e.message || e)); });
      });
    });
  });
}

function saveStudent(force){
  var id = qs("fId").value.trim();
  var name = qs("fName").value.trim();
  if (!id || !name) { qs("manageMsg").textContent = "Cần nhập Mã số HS và Họ tên."; return; }
  apiPost({
    action:"appStudentSave",
    id:id, oldId: state.editingId || id, oldCls: state.cls,
    isNew: state.editingId ? "" : "1", // thêm mới: server chặn nếu mã đã có (không ghi đè học sinh khác)
    force: force ? "1" : "",
    name:name, dob: qs("fDob").value.trim(),
    school: state.school, oldSchool: state.school,
    cls: qs("fCls").value.trim() || state.cls,
    teacher: (state.data && state.data.teacher) || ""
  }).then(function(res){
    if (res.status === "dup") { // nghi nhập trùng 1 người với mã khác -> hỏi lại
      uiConfirm(res.message + "\n\nNếu đây là 2 bạn khác nhau (trùng tên), bấm đồng ý để vẫn thêm.", function(){ saveStudent(true); });
      return;
    }
    if (res.status !== "ok") { qs("manageMsg").textContent = "Lỗi: " + res.message; return; }
    qs("manageMsg").textContent = "Đã lưu.";
    qs("fId").value=""; qs("fName").value=""; qs("fDob").value=""; state.editingId = "";
    loadClassData(true);
  });
}
qs("btnAddStudent").addEventListener("click", function(){ saveStudent(false); });

// Xóa cả lớp khỏi danh sách: đếm trước -> bắt gõ lại tên lớp -> xóa. Không đụng tới điểm.
qs("btnDelClass").addEventListener("click", function(){
  var school = state.school, cls = state.cls;
  if (!school || !cls) return;
  var msgEl = qs("manageMsg"); msgEl.textContent = "Đang kiểm tra…";
  apiPost({ action:"appClassDelete", school:school, cls:cls, dry:"1" }).then(function(res){
    msgEl.textContent = "";
    if (!res || res.status !== "ok") { uiAlert(/Action không hợp lệ/.test((res && res.message) || "") ? "Apps Script đang chạy bản cũ chưa có chức năng xóa cả lớp. Hãy dán Code.gs mới (v1.0.28 trở lên) vào Apps Script rồi Deploy → Manage deployments → Edit → New version → Deploy, sau đó thử lại." : "Lỗi: " + ((res && res.message) || "không rõ")); return; }
    if (!res.count) {
      var ne = ((state.data && state.data.students) || []).filter(function(s){ return s.extra; }).length;
      uiAlert("Danh sách học sinh của lớp " + cls + " hiện không còn dòng nào để xóa." + (ne ? "\n\n" + ne + " bạn còn hiện trong bảng là lấy từ dữ liệu bài đã nộp (nhãn “chỉ có trong điểm”), không nằm trong danh sách nên không xóa ở đây. Điểm vẫn được giữ." : "\n\nNếu bảng vẫn còn hiện học sinh (không có ngày sinh), đó là các bạn lấy từ dữ liệu bài đã nộp, không phải từ danh sách.")); return;
    }
    uiPrompt("Sẽ xóa " + res.count + " học sinh của " + school + " — Lớp " + cls + " khỏi danh sách.\nĐiểm đã làm KHÔNG bị xóa. Không hoàn tác được.\n\nGõ lại tên lớp \"" + cls + "\" để xác nhận:", "", function(v){
      if (v === null) return;
      if (String(v).trim().toLowerCase() !== cls.trim().toLowerCase()) { uiAlert("Tên lớp gõ không khớp, chưa xóa gì."); return; }
      msgEl.textContent = "Đang xóa…"; busyShow("Đang xóa lớp " + cls + "…");
      apiPost({ action:"appClassDelete", school:school, cls:cls, confirm:String(v).trim() }).then(function(r2){
        busyHide();
        if (!r2 || r2.status !== "ok") { msgEl.textContent = ""; uiAlert("Lỗi: " + ((r2 && r2.message) || "không rõ") + "\nChưa xóa được, hãy thử lại."); return; }
        msgEl.textContent = "";
        uiToast("Đã xóa xong " + r2.count + " học sinh của lớp " + cls + " khỏi danh sách.\nĐiểm và điểm danh vẫn giữ nguyên.");
        if (typeof impRefresh === "function") impRefresh(); else loadClassData(true);
      }).catch(function(e){ busyHide(); msgEl.textContent = ""; uiAlert("Không gọi được API: " + (e.message || e) + "\nHãy kiểm tra lại danh sách xem đã xóa chưa trước khi thử lại."); });
    });
  }).catch(function(e){ msgEl.textContent = "Không gọi được API: " + (e.message || e); });
});

// Xóa cả trường khỏi danh sách: đếm trước -> bắt gõ lại tên trường -> xóa. Không đụng tới điểm, điểm danh, phân công.
qs("btnDelSchool").addEventListener("click", function(){
  var school = state.school;
  if (!school) return;
  var msgEl = qs("manageMsg"); msgEl.textContent = "Đang kiểm tra…";
  apiPost({ action:"appSchoolDelete", school:school, dry:"1" }).then(function(res){
    msgEl.textContent = "";
    if (!res || res.status !== "ok") { uiAlert(/Action không hợp lệ/.test((res && res.message) || "") ? "Apps Script đang chạy bản cũ chưa có chức năng xóa cả trường. Hãy dán Code.gs mới (v1.0.32 trở lên) vào Apps Script rồi Deploy → Manage deployments → Edit → New version → Deploy, sau đó thử lại." : "Lỗi: " + ((res && res.message) || "không rõ")); return; }
    if (!res.count) {
      uiAlert("Danh sách học sinh của trường " + school + " hiện không còn dòng nào để xóa (có thể đã xóa rồi).\n\nCác bạn còn hiện trong bảng (không có ngày sinh, nhãn “chỉ có trong điểm”) là lấy từ dữ liệu bài đã nộp, không nằm trong danh sách nên không xóa ở đây. Điểm vẫn được giữ.\n\nNếu bảng này KHÔNG có nhãn đó mà vẫn còn học sinh, hãy cập nhật Code.gs lên v1.0.33 rồi thử lại."); return;
    }
    uiPrompt("Sẽ xóa " + res.count + " học sinh của " + res.classes + " lớp thuộc " + school + " khỏi danh sách.\nĐiểm đã làm và điểm danh KHÔNG bị xóa. Không hoàn tác được.\n\nGõ lại tên trường \"" + school + "\" để xác nhận:", "", function(v){
      if (v === null) return;
      if (String(v).trim().toLowerCase() !== school.trim().toLowerCase()) { uiAlert("Tên trường gõ không khớp, chưa xóa gì."); return; }
      msgEl.textContent = "Đang xóa…"; busyShow("Đang xóa cả trường " + school + "…");
      apiPost({ action:"appSchoolDelete", school:school, confirm:String(v).trim() }).then(function(r2){
        busyHide();
        if (!r2 || r2.status !== "ok") { msgEl.textContent = ""; uiAlert("Lỗi: " + ((r2 && r2.message) || "không rõ") + "\nChưa xóa được, hãy thử lại."); return; }
        msgEl.textContent = "";
        uiToast("Đã xóa xong " + r2.count + " học sinh (" + r2.classes + " lớp) của " + school + " khỏi danh sách.\nĐiểm và điểm danh vẫn giữ nguyên.");
        if (typeof impRefresh === "function") impRefresh(); else loadClassData(true);
      }).catch(function(e){ busyHide(); msgEl.textContent = ""; uiAlert("Không gọi được API: " + (e.message || e) + "\nHãy kiểm tra lại danh sách xem đã xóa chưa trước khi thử lại."); });
    });
  }).catch(function(e){ msgEl.textContent = "Không gọi được API: " + (e.message || e); });
});
