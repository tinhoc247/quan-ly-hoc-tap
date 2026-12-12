"use strict";
// Chọn trường/lớp, tải dữ liệu, tự cập nhật
function fillSelect(sel, items, placeholder){
  sel.innerHTML = "";
  var opt0 = document.createElement("option");
  opt0.value = ""; opt0.textContent = placeholder;
  sel.appendChild(opt0);
  items.forEach(function(v){
    var o = document.createElement("option");
    o.value = v; o.textContent = v;
    sel.appendChild(o);
  });
}

function showNoSchoolHint(schools){
  var el = qs("emptyCard").firstElementChild;
  if (!el) return;
  el.textContent = (schools && schools.length) ? "Chọn một trường rồi một lớp để xem kết quả."
    : "Chưa tìm thấy trường nào. Sheet cần có ít nhất 1 sheet kết quả của trường (do hệ thống nhận bài tạo ra) hoặc sheet _HOC_SINH có danh sách học sinh.";
}

function saveLast(){ try { localStorage.setItem("ketqua_last", JSON.stringify({ school:state.school, cls:state.cls })); } catch(e){} }

var PREFETCH = {}; // PREFETCH[trường] = Promise tải sẵn dữ liệu cả trường (chạy song song với danh sách trường)
function loadSchools(){
  // Đã biết trường lần trước -> tải dữ liệu trường đó NGAY, không đợi danh sách trường trả về (tiết kiệm 1 lượt chờ)
  var pre = {}; try { pre = JSON.parse(localStorage.getItem("ketqua_last") || "{}"); } catch(e){}
  var provisional = false;
  if (pre.school) {
    PREFETCH[pre.school] = fetchSchool(pre.school); PREFETCH[pre.school].catch(function(){});
    if (sdLoad(pre.school)) { // có dữ liệu tạm của phiên -> hiện NGAY, danh sách trường tải về sau sẽ xác nhận / cập nhật
      provisional = true;
      fillSelect(qs("selSchool"), [pre.school], "— Chọn trường —");
      qs("selSchool").value = pre.school; state.school = pre.school; state.cls = pre.cls || "";
      loadClasses(pre.school);
    }
  }
  apiGet({ action:"appSchools" }).then(function(res){
    if (res.status !== "ok") { alert("Lỗi tải danh sách trường: " + res.message); return; }
    if (!Array.isArray(res.schools)) {
      qs("emptyCard").firstElementChild.textContent = "Apps Script đang chạy bản CŨ nên không trả về danh sách trường. Hãy dán Code.gs mới vào Apps Script rồi Deploy → New version (link /exec giữ nguyên), sau đó tải lại trang.";
      return;
    }
    fillSelect(qs("selSchool"), res.schools, "— Chọn trường —");
    showNoSchoolHint(res.schools);
    var last = {}; try { last = JSON.parse(localStorage.getItem("ketqua_last") || "{}"); } catch(e){}
    if (last.school && res.schools.indexOf(last.school) > -1) { // nhớ trường/lớp lần trước
      qs("selSchool").value = last.school;
      if (!(provisional && state.school === last.school)) { state.school = last.school; state.cls = last.cls || ""; loadClasses(last.school); }
    } else if (provisional) { // trường đã hiện tạm không còn tồn tại -> quay về chưa chọn
      qs("selSchool").value = ""; qs("selSchool").dispatchEvent(new Event("change"));
    }
  }).catch(function(err){ alert("Không gọi được API: " + err); });
}

function fetchSchool(school){
  function legacy(){ // Code.gs cũ chưa có appSchoolData
    return apiGet({ action:"appClasses", school:school }).then(function(r){
      if (r.status !== "ok") throw new Error(r.message);
      return { classes:r.classes, byClass:(SD[school] && SD[school].byClass) || {} };
    });
  }
  if (noSD) return legacy();
  return apiGet({ action:"appSchoolData", school:school }).then(function(r){
    if (r.status === "ok" && r.byClass) return { classes:r.classes, byClass:r.byClass };
    noSD = true; return legacy();
  });
}

// Bộ nhớ tạm theo tab (sessionStorage): tải lại trang trong cùng phiên thì hiện dữ liệu cũ NGAY rồi cập nhật ngầm
function sdKey(school){ return "ketqua_sd:" + (AUTH ? AUTH.ten + "|" + (curWs() ? curWs().link : "") : "") + "|" + school; }
function sdSave(school, o){ try { sessionStorage.setItem(sdKey(school), JSON.stringify(o)); } catch(e){ try { sessionStorage.removeItem(sdKey(school)); } catch(e2){} } }
function sdLoad(school){ try { return JSON.parse(sessionStorage.getItem(sdKey(school)) || "null"); } catch(e){ return null; } }

function loadClasses(school){
  if (!SD[school]) { var cached = sdLoad(school); if (cached && cached.classes) SD[school] = cached; }
  var sel = qs("selClass"), c = SD[school];
  if (c) {
    fillSelect(sel, c.classes, "— Chọn lớp —"); sel.disabled = false; if (state.cls) sel.value = state.cls;
    if (!state.data && state.cls && c.classes.indexOf(state.cls) > -1) selectClass(state.cls); // có dữ liệu tạm -> hiện ngay, cập nhật ngầm sau
  }
  else { fillSelect(sel, [], school ? "Đang tải lớp…" : "— Chọn lớp —"); sel.disabled = true; }
  if (!school) return;
  var pf = PREFETCH[school]; delete PREFETCH[school];
  (pf || fetchSchool(school)).catch(function(){ return fetchSchool(school); }).then(function(o){
    SD[school] = o; sdSave(school, o);
    if (state.school !== school) return;
    fillSelect(sel, o.classes, "— Chọn lớp —"); sel.disabled = false;
    if (state.cls && o.classes.indexOf(state.cls) > -1) {
      sel.value = state.cls;
      if (!state.data) selectClass(state.cls);
      else if (o.byClass[state.cls]) applyClassData(o.byClass[state.cls]);
    }
  }).catch(function(e){ if (state.school === school) alert("Lỗi tải danh sách lớp: " + (e.message || e)); });
}

function selectClass(cls){
  state.cls = cls; state.page = 1; state.sig = ""; stopPolling(); saveLast();
  if (!cls) {
    state.data = null;
    qs("resultCard").style.display = "none"; qs("teacherCard").style.display = "none";
    qs("btnManage").disabled = true; qs("emptyCard").style.display = "block";
    return;
  }
  qs("btnManage").disabled = false;
  setPanel(""); // đã chọn lớp -> về màn hình Xem điểm
  var cd = SD[state.school] && SD[state.school].byClass[cls];
  if (cd) applyClassData(cd); // có sẵn trong bộ nhớ -> hiện ngay
  else { qs("emptyCard").style.display = "block"; qs("emptyCard").firstElementChild.textContent = "Đang tải dữ liệu lớp…"; loadClassData(false); }
  startPolling();
}

function stopPolling(){ if (state.timer) { clearInterval(state.timer); state.timer = null; } }

// Tự cập nhật: hỏi appPing (rất nhẹ) mỗi PING_MS; chỉ khi "dấu vân tay" đổi (hoặc quá FULL_REFRESH_MS) mới tải đầy đủ.
// Apps Script cũ chưa có appPing -> quay về tải đầy đủ mỗi POLL_MS như trước.
function pollTick(){
  if (state.busy || document.hidden || !state.school || !state.cls) return;
  var school = state.school, cls = state.cls, now = Date.now();
  if (state.noPing) { if (now - state.lastFull >= POLL_MS) loadClassData(true); return; }
  state.busy = true;
  apiGet({ action:"appPing", school:school, cls:cls }).then(function(res){
    state.busy = false;
    if (state.school !== school || state.cls !== cls) return;
    if (!res || res.status !== "ok" || res.sig === undefined) { state.noPing = true; loadClassData(true); return; }
    var changed = res.sig !== state.pingSig, stale = Date.now() - state.lastFull >= FULL_REFRESH_MS;
    state.pingSig = res.sig;
    if (changed || stale) loadClassData(true);
  }).catch(function(){ state.busy = false; });
}
function startPolling(){
  stopPolling();
  state.pingSig = ""; state.noPing = false;
  state.timer = setInterval(pollTick, PING_MS);
}
// Quay lại tab / cửa sổ -> kiểm tra ngay, không phải đợi chu kỳ tiếp theo
document.addEventListener("visibilitychange", function(){ if (!document.hidden && state.timer) pollTick(); });
window.addEventListener("focus", function(){ if (state.timer) pollTick(); });

qs("selSchool").addEventListener("change", function(){
  state.school = this.value; state.cls = ""; state.data = null; state.sig = ""; state.page = 1;
  stopPolling(); saveLast();
  qs("resultCard").style.display = "none";
  qs("teacherCard").style.display = "none";
  qs("btnManage").disabled = true;
  qs("emptyCard").style.display = "block";
  qs("emptyCard").firstElementChild.textContent = "Chọn một lớp để xem kết quả.";
  loadClasses(this.value);
});

qs("selClass").addEventListener("change", function(){ selectClass(this.value); });

