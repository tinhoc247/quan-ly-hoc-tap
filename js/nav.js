"use strict";
// Thanh chọn trường, lớp và bộ lọc nằm ngay trên màn Xem điểm (luôn hiện khi đã đăng nhập)
function setPanel(){
  qs("scoreBar").style.display = AUTH ? "block" : "none";
  // bảng điểm "tự động vừa màn hình" tính lại số dòng khi vùng hiển thị đổi
  setTimeout(function(){ window.dispatchEvent(new Event("resize")); }, 0);
}
qs("btnScores").addEventListener("click", function(){ setPanel(); });
