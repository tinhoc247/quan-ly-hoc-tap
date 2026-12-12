"use strict";
// Quản lý học sinh
// ---------------- Quản lý học sinh ----------------
qs("btnManage").addEventListener("click", function(){
  if (!state.school || !state.cls) return;
  qs("manageClassLabel").textContent = state.school + " — Lớp " + state.cls;
  qs("fCls").value = state.cls;
  qs("fId").value = ""; qs("fName").value = ""; qs("fDob").value = "";
  state.editingId = "";
  qs("manageMsg").textContent = "";
  renderManageTable();
  qs("manageBg").style.display = "flex";
});
qs("manageClose").onclick = function(){ qs("manageBg").style.display = "none"; loadClassData(true); };
qs("manageBg").addEventListener("click", function(e){ if (e.target === qs("manageBg")) { qs("manageBg").style.display="none"; loadClassData(true); } });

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
    });
  });
  Array.prototype.forEach.call(qs("manageTable").querySelectorAll("[data-del]"), function(btn){
    btn.addEventListener("click", function(){
      var id = btn.getAttribute("data-del");
      if (!confirm("Xóa học sinh " + id + " khỏi danh sách?")) return;
          apiPost({ action:"appStudentDelete", id:id, school:state.school }).then(function(res){
        if (res.status !== "ok") { alert("Lỗi: " + res.message); return; }
        refreshAfterManageChange();
      });
    });
  });
}

function refreshAfterManageChange(){
  apiGet({ action:"appClassData", school:state.school, cls:state.cls }).then(function(res){
    if (res.status === "ok") { state.data = res.data; if (SD[state.school]) SD[state.school].byClass[state.cls] = res.data; renderManageTable(); refreshTopicFilter(res.data.topics); renderMainTable(); }
  });
}

qs("btnAddStudent").addEventListener("click", function(){
  var id = qs("fId").value.trim();
  var name = qs("fName").value.trim();
  if (!id || !name) { qs("manageMsg").textContent = "Cần nhập Mã số HS và Họ tên."; return; }
  apiPost({
    action:"appStudentSave",
    id:id, oldId: state.editingId || id,
    name:name, dob: qs("fDob").value.trim(),
    school: state.school, oldSchool: state.school,
    cls: qs("fCls").value.trim() || state.cls,
    teacher: qs("inpTeacher").value.trim()
  }).then(function(res){
    if (res.status !== "ok") { qs("manageMsg").textContent = "Lỗi: " + res.message; return; }
    qs("manageMsg").textContent = "Đã lưu.";
    qs("fId").value=""; qs("fName").value=""; qs("fDob").value=""; state.editingId = "";
    refreshAfterManageChange();
  });
});

