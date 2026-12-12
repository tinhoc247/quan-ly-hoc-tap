// Giáo viên chỉ được: xem + điểm danh, và chỉ với lớp mình phụ trách.
var TEACHER_ACTIONS_ = { appSchools: 1, appClasses: 1, appSchoolData: 1, appClassData: 1, appStudentData: 1, appAttendGet: 1, appAttendSave: 1, appGridGet: 1, appGridSave: 1, appHandoverGet: 1, appPing: 1, appSubGet: 1 };

function handleAppAction_(e) {
  var p = e && e.parameter ? e.parameter : {};
  var action = p.action;
  var lock = null;
  try {
    if (action === "appWhoAmI") {
      var diag = { status: "ok", version: GS_VERSION, self: selfDeploymentId_(), role: "" };
      try { diag.role = appRoleOf_(p.ten); diag.owners = ownerNames_().length; }
      catch (err0) { diag.error = String(err0 && err0.message || err0); }
      return jsonOut(diag);
    }
    var role = appRoleOf_(p.ten);
    if (!role) return jsonOut({ status: "error", message: "Tên đăng nhập không có quyền với dữ liệu này." });

    var own = null;
    if (role === "teacher") {
      if (!TEACHER_ACTIONS_[action]) return jsonOut({ status: "error", message: "Giáo viên không có quyền thực hiện thao tác này." });
      own = teacherClassSet_(p.ten);
      var needCls = (action === "appClassData" || action === "appPing" || action === "appAttendGet" || action === "appAttendSave" || action === "appGridGet" || action === "appGridSave" || action === "appSubGet");
      if (needCls && !own[String(p.school || "").trim() + "|" + normalizeText(p.cls)]) {
        return jsonOut({ status: "error", message: "Bạn không phụ trách lớp này." });
      }
      if (action === "appStudentData") {
        var st = appRosterRows_().filter(function (r) { return r.school === String(p.school || "").trim() && r.id === String(p.id || "").trim(); })[0];
        var stSchool = String(p.school || "").trim(), stCls = st ? st.cls : "";
        if (!st) { // học sinh chưa có trong _HOC_SINH: lấy lớp từ sheet kết quả
          var fr = appResultRows_(stSchool).filter(function (x) { return String(x[0]).trim() === String(p.id || "").trim(); })[0];
          if (fr) stCls = String(fr[3]).trim();
        }
        if (!stCls || !own[stSchool + "|" + normalizeText(stCls)]) return jsonOut({ status: "error", message: "Bạn không phụ trách học sinh này." });
      }
    }

    if (action === "appSchools") {
      var sc = appSchools_();
      if (own) sc = sc.filter(function (s) { return Object.keys(own).some(function (k) { return k.indexOf(s + "|") === 0; }); });
      return jsonOut({ status: "ok", schools: sc });
    }
    if (action === "appClasses") {
      var cl = appClasses_(p.school || "");
      if (own) cl = cl.filter(function (c) { return own[String(p.school || "").trim() + "|" + normalizeText(c)]; });
      return jsonOut({ status: "ok", classes: cl });
    }
    if (action === "appPing") return jsonOut(appPing_(p.school || "", p.cls || "")); // rất nhẹ: chỉ để biết có dữ liệu mới không
    if (action === "appClassData") return jsonOut({ status: "ok", data: appClassData_(p.school || "", p.cls || "") });
    if (action === "appGridGet") return jsonOut({ status: "ok", grid: appGridGet_(String(p.school || "").trim(), String(p.cls || "").trim()) });
    if (action === "appSubGet") return jsonOut(appSubGet_(p.school || "", p.cls || ""));
    if (action === "appAttendGet") {
      var at = appAttendGet_(p.school || "", p.cls || "", p.date || "");
      return jsonOut({ status: "ok", records: at.records, stats: at.stats, sessions: at.sessions });
    }
    if (action === "appHandoverGet") return jsonOut(appHandoverGet_(p, own));
    if (action === "appAssignGet") return jsonOut(appAssignGet_()); // chỉ quản lý (giáo viên bị chặn ở trên)
    if (action === "appSchoolData") {
      var sd = appSchoolData_(p.school || "");
      if (own) {
        var keep = sd.classes.filter(function (c) { return own[String(p.school || "").trim() + "|" + normalizeText(c)]; });
        var bc = {};
        keep.forEach(function (c) { bc[c] = sd.byClass[c]; });
        sd = { classes: keep, byClass: bc };
      }
      return jsonOut({ status: "ok", classes: sd.classes, byClass: sd.byClass });
    }
    if (action === "appStudentData") return jsonOut({ status: "ok", data: appStudentData_(p.school || "", p.id || "") });

    // Ghi dữ liệu (có khóa chống ghi chồng)
    lock = LockService.getScriptLock();
    lock.waitLock(20000);
    if (action === "appAttendSave") return jsonOut(appAttendSave_(p));
    if (action === "appGridSave") return jsonOut(appGridSave_(p, role));
    if (action === "appHandoverSave") return jsonOut(appHandoverSave_(p, role, p.ten));
    // Chỉ vai trò "manager" mới tới được đây:
    var wr = null;
    if (action === "appStudentSave") wr = appSaveStudent_(p);
    else if (action === "appStudentDelete") wr = appDeleteStudent_(p);
    else if (action === "appTeacherSave") wr = appSaveTeacher_(p);
    else if (action === "appAssignSave") wr = appAssignSave_(p);
    else if (action === "appAssignChange") wr = appAssignChange_(p);
    else if (action === "appSubSave") wr = appSubSave_(p);
    if (wr) { if (wr.status === "ok") wr.ver = bumpDataVer_(); return jsonOut(wr); } // ghi xong -> tăng số phiên bản dữ liệu
    // Lưu ý: KHÔNG có action nào sửa điểm — điểm chỉ do luồng nhận bài ghi vào.
    return jsonOut({ status: "error", message: "Action không hợp lệ: " + action });
  } catch (err) {
    return jsonOut({ status: "error", message: String(err && err.message || err) });
  } finally {
    if (lock) { try { lock.releaseLock(); } catch (e2) {} }
  }
}
