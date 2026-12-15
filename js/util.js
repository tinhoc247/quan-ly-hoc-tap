"use strict";
// Hàm tiện ích (qs, fold, escape)
function fold(s){ return String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").trim().toLowerCase().replace(/\s+/g," "); }
function qs(id){ return document.getElementById(id); }

function escapeHtml(s){ return String(s==null?"":s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }
function escapeAttr(s){ return escapeHtml(s).replace(/'/g,"&#39;"); }
// Ghi chú dạng biểu tượng ⓘ: rê chuột (hoặc chạm / Tab) để xem nội dung. cls = "up" để hiện phía trên.
function tipHtml(t, cls){ var a = escapeAttr(t); return "<span class='tip" + (cls ? " " + cls : "") + "' tabindex='0' role='img' aria-label='" + a + "' data-tip='" + a + "'>i</span>"; }
// Nút “🚪 Thoát” (data-exit = id nút ✕ của hộp thoại): bấm tương đương ✕
document.addEventListener("click", function(ev){
  var b = ev.target.closest ? ev.target.closest("[data-exit]") : null;
  if (b && qs(b.getAttribute("data-exit"))) qs(b.getAttribute("data-exit")).click();
});


// ---- Hộp thoại thông báo dùng chung (thay alert / confirm / prompt gốc của trình duyệt) ----
// Tiêu đề luôn là “Chú ý”. Không chặn luồng chạy nên kết quả trả qua hàm gọi lại (callback).
//   uiAlert(msg, onClose)            uiConfirm(msg, onYes, onNo)            uiPrompt(msg, defaultValue, onDone(value|null))
function uiDialog(msg, opt, done){
  var prevFocus = document.activeElement;
  var bg = document.createElement("div");
  bg.className = "ui-dlg-bg";
  var html = "<div class='ui-dlg' role='alertdialog' aria-modal='true' aria-labelledby='uiDlgT' aria-describedby='uiDlgM'>" +
    "<h3 id='uiDlgT'>Chú ý</h3><div class='ui-dlg-msg' id='uiDlgM'>" + escapeHtml(msg).replace(/\n/g, "<br>") + "</div>" +
    (opt.input ? "<input type='text' class='ui-dlg-in' autocomplete='off'>" : "") +
    "<div class='ui-dlg-btns'>" + (opt.cancel ? "<button type='button' class='secondary' data-r='0'>Hủy</button>" : "") +
    "<button type='button' data-r='1'>OK</button></div></div>";
  bg.innerHTML = html;
  document.body.appendChild(bg);
  var inp = bg.querySelector(".ui-dlg-in");
  if (inp) inp.value = opt.value == null ? "" : String(opt.value);
  var closed = false;
  function finish(ok){
    if (closed) return; closed = true;
    var val = inp ? inp.value : null;
    document.removeEventListener("keydown", onKey, true);
    if (bg.parentNode) bg.parentNode.removeChild(bg);
    try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) {}
    done(ok, val);
  }
  function onKey(e){
    if (!bg.parentNode) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); finish(false); }
    else if (e.key === "Enter" && !(e.target && e.target.tagName === "BUTTON" && e.target.getAttribute("data-r") === "0")) { e.preventDefault(); e.stopPropagation(); finish(true); }
    else if (e.key === "Tab") { // giữ phím Tab trong hộp thoại
      var f = bg.querySelectorAll("input,button"); if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  document.addEventListener("keydown", onKey, true);
  bg.addEventListener("click", function(e){
    var b = e.target.closest ? e.target.closest("button[data-r]") : null;
    if (b) finish(b.getAttribute("data-r") === "1");
    else if (e.target === bg && opt.cancel) finish(false);
  });
  if (inp) { inp.focus(); inp.select(); } else { var ok = bg.querySelector("button[data-r='1']"); if (ok) ok.focus(); }
}
function uiAlert(msg, onClose){ uiDialog(msg, {}, function(){ if (onClose) onClose(); }); }
function uiConfirm(msg, onYes, onNo){ uiDialog(msg, { cancel: true }, function(ok){ if (ok) { if (onYes) onYes(); } else if (onNo) onNo(); }); }
function uiPrompt(msg, def, onDone){ uiDialog(msg, { cancel: true, input: true, value: def }, function(ok, v){ onDone(ok ? v : null); }); }

// Tín hiệu "đang xử lý" (vòng xoay giữa màn hình, chặn bấm lung tung) và thông báo xong (thanh xanh trên cùng, tự tắt sau vài giây)
function busyShow(txt){
  busyHide();
  var d = document.createElement("div");
  d.id = "busyOv"; d.className = "page-loader"; d.setAttribute("role", "alert"); d.setAttribute("aria-live", "assertive");
  d.innerHTML = "<div class='pl-box'><div class='pl-spin'></div><div class='pl-txt'>" + escapeHtml(txt || "Đang xử lý…") + "</div></div>";
  document.body.appendChild(d);
}
function busyHide(){ var d = document.getElementById("busyOv"); if (d && d.parentNode) d.parentNode.removeChild(d); }
function uiToast(msg, ms){
  var old = document.getElementById("uiToast"); if (old && old.parentNode) old.parentNode.removeChild(old);
  var t = document.createElement("div");
  t.id = "uiToast"; t.className = "ui-toast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite");
  t.innerHTML = "<span class='ui-toast-ic'>✅</span><span class='ui-toast-msg'>" + escapeHtml(msg).replace(/\n/g, "<br>") + "</span><button type='button' class='ui-toast-x' aria-label='Đóng'>×</button>";
  document.body.appendChild(t);
  function close(){ if (t.parentNode) t.parentNode.removeChild(t); }
  t.querySelector(".ui-toast-x").addEventListener("click", close);
  setTimeout(close, ms || 8000);
}

// So sánh phiên bản Code.gs: verGE("1.0.12", "1.0.9") -> true
function verGE(v, min){
  var a = String(v || "").split(".").map(Number), b = min.split(".").map(Number);
  for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; }
  return true;
}
// Ngày hôm nay dạng yyyy-mm-dd (giờ máy)
function gToday(){ var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
