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

// Thẻ "chưa chọn lớp" (emptyCard) và thẻ nội dung (resultCard) của từng trang; trang nào không có thì bỏ qua
function setEmpty(text, show){
  var c = qs("emptyCard"); if (!c || !c.firstElementChild) return;
  if (text != null) c.firstElementChild.textContent = text;
  if (show) c.style.display = "block";
}
// Trang tự định nghĩa: applyClassData(d) khi có dữ liệu lớp; onClassCleared() khi bỏ chọn lớp / đổi trường
function classCleared(){
  state.data = null;
  var r = qs("resultCard"); if (r) r.style.display = "none";
  setEmpty(null, true);
  if (typeof onClassCleared === "function") onClassCleared();
}
function showNoSchoolHint(schools){
  setEmpty((schools && schools.length) ? "Chọn một trường rồi một lớp để xem kết quả."
    : "Chưa tìm thấy trường nào. Sheet cần có ít nhất 1 sheet kết quả của trường (do hệ thống nhận bài tạo ra) hoặc sheet _HOC_SINH có danh sách học sinh.");
}

function saveLast(){ try { localStorage.setItem("ketqua_last", JSON.stringify({ school:state.school, cls:state.cls })); } catch(e){} }

function slKey(){ return "ketqua_sl:" + (AUTH ? AUTH.ten + "|" + tmKeyPart() : ""); }
function slLoad(){ try { var a = JSON.parse(sessionStorage.getItem(slKey()) || "null"); return Array.isArray(a) ? a : null; } catch(e){ return null; } }
var PREFETCH = {}; // PREFETCH[trường] = Promise tải sẵn dữ liệu cả trường (chạy song song với danh sách trường)
function loadSchools(){
  // Đã biết trường lần trước -> tải dữ liệu trường đó NGAY, không đợi danh sách trường trả về (tiết kiệm 1 lượt chờ)
  var pre = {}; try { pre = JSON.parse(localStorage.getItem("ketqua_last") || "{}"); } catch(e){}
  var provisional = false;
  if (pre.school) {
    PREFETCH[pre.school] = fetchSchool(pre.school); PREFETCH[pre.school].catch(function(){});
    if (PAGE.id === "attend" && pre.cls) { // tải sẵn bảng điểm danh song song với dữ liệu lớp (đỡ 1 lượt chờ nối tiếp)
      var gp = { key: pre.school + "|" + pre.cls, at: Date.now(), pre: { grid: apiGet({ action:"appGridGet", school:pre.school, cls:pre.cls }), subs: apiGet({ action:"appSubGet", school:pre.school, cls:pre.cls }) } };
      gp.pre.grid.catch(function(){}); gp.pre.subs.catch(function(){}); window.gPrefetch = gp;
    }
    if (sdLoad(pre.school)) { // có dữ liệu tạm của phiên -> hiện NGAY, danh sách trường tải về sau sẽ xác nhận / cập nhật
      provisional = true;
      var cl0 = slLoad(); // danh sách trường lần trước: hiện đủ ngay, bản mới tải về sau sẽ xác nhận
      fillSelect(qs("selSchool"), cl0 && cl0.indexOf(pre.school) > -1 ? cl0 : [pre.school], "— Chọn trường —");
      qs("selSchool").value = pre.school; state.school = pre.school; state.cls = pre.cls || "";
      loadClasses(pre.school);
    }
  }
  apiGet({ action:"appSchools" }).then(function(res){
    if (res.status !== "ok") { uiAlert("Lỗi tải danh sách trường: " + res.message); return; }
    if (!Array.isArray(res.schools)) {
      setEmpty("Apps Script đang chạy bản CŨ nên không trả về danh sách trường. Hãy dán Code.gs mới vào Apps Script rồi Deploy → New version (link /exec giữ nguyên), sau đó tải lại trang.", true);
      return;
    }
    try { sessionStorage.setItem(slKey(), JSON.stringify(res.schools)); } catch(e){}
    fillSelect(qs("selSchool"), res.schools, "— Chọn trường —");
    showNoSchoolHint(res.schools);
    var last = {}; try { last = JSON.parse(localStorage.getItem("ketqua_last") || "{}"); } catch(e){}
    if (last.school && res.schools.indexOf(last.school) > -1) { // nhớ trường/lớp lần trước
      qs("selSchool").value = last.school;
      if (!(provisional && state.school === last.school)) { state.school = last.school; state.cls = last.cls || ""; loadClasses(last.school); }
    } else if (provisional) { // trường đã hiện tạm không còn tồn tại -> quay về chưa chọn
      qs("selSchool").value = ""; qs("selSchool").dispatchEvent(new Event("change"));
    }
    if (typeof onSchoolsLoaded === "function") onSchoolsLoaded(res.schools); // trang Điểm danh vẽ lại ô chọn trường + thanh lớp
  }).catch(function(err){ uiAlert("Không gọi được API: " + (err && err.message || err)); });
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
function sdKey(school){ return "ketqua_sd:" + (AUTH ? AUTH.ten + "|" + tmKeyPart() : "") + "|" + school; }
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
  }).catch(function(e){ if (state.school === school) uiAlert("Lỗi tải danh sách lớp: " + (e.message || e)); });
}

function selectClass(cls){
  state.cls = cls; state.page = 1; state.sig = ""; stopPolling(); saveLast();
  if (!cls) { classCleared(); return; }
  var cd = SD[state.school] && SD[state.school].byClass[cls];
  if (cd) applyClassData(cd); // có sẵn trong bộ nhớ -> hiện ngay
  else { var r = qs("resultCard"); if (r) r.style.display = "none"; setEmpty("Đang tải dữ liệu lớp…", true); loadClassData(false); }
  startPolling();
}

function loadClassData(silent){
  var school = state.school, cls = state.cls;
  if (!school || !cls) return;
  state.busy = true; state.lastFull = Date.now();
  return apiGet({ action:"appClassData", school:school, cls:cls }).then(function(res){
    if (state.school !== school || state.cls !== cls) return;
    if (res.status !== "ok") { if (!silent) uiAlert("Lỗi tải dữ liệu lớp: " + res.message); return; }
    if (SD[school]) SD[school].byClass[cls] = res.data;
    applyClassData(res.data);
  }).catch(function(err){ if (!silent) uiAlert("Không gọi được API: " + (err && err.message || err)); })
    .then(function(){ state.busy = false; });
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
    // Vừa tải xong chưa đủ lâu: giữ pingSig cũ để lượt ping sau vẫn thấy thay đổi
    if (changed && Date.now() - state.lastFull < MIN_FULL_MS) return;
    state.pingSig = res.sig;
    if (changed || stale) loadClassData(true);
  }).catch(function(){ state.busy = false; });
}
function startPolling(){
  stopPolling();
  return; // v1.0.66: không tự cập nhật nền nữa (giảm lượt gọi Apps Script); người dùng bấm nút "Cập nhật" khi cần
  if (!PAGE.poll) return;
  state.pingSig = ""; state.noPing = false;
  state.timer = setInterval(pollTick, PING_MS);
}
// Quay lại tab / cửa sổ -> kiểm tra ngay, không phải đợi chu kỳ tiếp theo
document.addEventListener("visibilitychange", function(){ if (!document.hidden && state.timer) pollTick(); });
window.addEventListener("focus", function(){ if (state.timer) pollTick(); });

qs("selSchool").addEventListener("change", function(){
  state.school = this.value; state.cls = ""; state.data = null; state.sig = ""; state.page = 1;
  stopPolling(); saveLast();
  classCleared();
  setEmpty("Chọn một lớp để xem kết quả.");
  loadClasses(this.value);
});

qs("selClass").addEventListener("change", function(){ selectClass(this.value); });

