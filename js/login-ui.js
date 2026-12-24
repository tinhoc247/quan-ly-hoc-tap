"use strict";
// Trang đăng nhập: nút hiện/ẩn mật khẩu
document.addEventListener("click", function(ev){
  var b = ev.target.closest && ev.target.closest("[data-eye]");
  if (!b) return;
  var inp = document.getElementById(b.getAttribute("data-eye"));
  if (!inp) return;
  var show = inp.type === "password";
  inp.type = show ? "text" : "password";
  b.setAttribute("aria-pressed", show ? "true" : "false");
  b.setAttribute("aria-label", show ? "Ẩn mật khẩu" : "Hiện mật khẩu");
});

// Thông báo của form giáo viên luôn là lỗi/nhắc nhở: hiện hộp có biểu tượng khi có nội dung
(function(){
  var m = document.getElementById("loginMsg");
  if (!m) return;
  function sync(){ m.dataset.state = m.textContent.trim() ? "error" : ""; }
  new MutationObserver(sync).observe(m, { childList: true, characterData: true, subtree: true });
  sync();
})();
