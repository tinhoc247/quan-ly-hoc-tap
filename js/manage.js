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
  students.forEach(function(s){
    html += "<tr><td>" + escapeHtml(s.id) + "</td><td style='text-align:left'>" + escapeHtml(s.name) + "</td><td>" + escapeHtml(s.dob||"") + "</td>" +
      "<td><button class='secondary' data-edit='" + escapeAttr(s.id) + "' style='margin-right:6px'>Sửa</button>" +
      "<button class='danger' data-del='" + escapeAttr(s.id) + "'>Xóa</button></td></tr>";
  });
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
        apiPost({ action:"appStudentDelete", id:id, school:state.school, cls:state.cls }).then(function(res){
          if (res.status !== "ok") { uiAlert("Lỗi: " + res.message); return; }
          loadClassData(true);
        });
      });
    });
  });
}

qs("btnAddStudent").addEventListener("click", function(){
  var id = qs("fId").value.trim();
  var name = qs("fName").value.trim();
  if (!id || !name) { qs("manageMsg").textContent = "Cần nhập Mã số HS và Họ tên."; return; }
  apiPost({
    action:"appStudentSave",
    id:id, oldId: state.editingId || id, oldCls: state.cls,
    name:name, dob: qs("fDob").value.trim(),
    school: state.school, oldSchool: state.school,
    cls: qs("fCls").value.trim() || state.cls,
    teacher: (state.data && state.data.teacher) || ""
  }).then(function(res){
    if (res.status !== "ok") { qs("manageMsg").textContent = "Lỗi: " + res.message; return; }
    qs("manageMsg").textContent = "Đã lưu.";
    qs("fId").value=""; qs("fName").value=""; qs("fDob").value=""; state.editingId = "";
    loadClassData(true);
  });
});
