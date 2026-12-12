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

