// Hiệu ứng Noel ở trang đăng nhập: tuyết rơi + nón ông già Noel.
// Tự bật trong khoảng thời gian dưới đây (tính cả hai ngày), lặp lại hằng năm. Định dạng [tháng, ngày].
(function(){
  var TU = [12, 1], DEN = [1, 6];
  var d = new Date(), n = (d.getMonth()+1)*100 + d.getDate(), a = TU[0]*100+TU[1], b = DEN[0]*100+DEN[1];
  if (!(a <= b ? n >= a && n <= b : n >= a || n <= b)) return;

  var card = document.getElementById("loginCard");
  card.style.position = "relative";
  card.insertAdjacentHTML("beforeend", '<svg viewBox="0 0 100 80" aria-hidden="true" style="position:absolute;top:-30px;right:-8px;width:86px;pointer-events:none;filter:drop-shadow(0 4px 5px rgba(0,0,0,.2))">'
    + '<path d="M14 36C28 8 68 0 90 16c8 8 0 22-12 30l-4-14-18 34z" fill="#d92b3a"/>'
    + '<path d="M14 36L56 68" stroke="#fff" stroke-width="15" stroke-linecap="round"/><circle cx="76" cy="48" r="10" fill="#fff" stroke="#e3e8f2"/></svg>');

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var c = document.createElement("canvas"), x = c.getContext("2d"), W, H, f = [];
  c.setAttribute("aria-hidden", "true");
  c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:101";
  document.body.appendChild(c);
  function size(){ W = c.width = innerWidth; H = c.height = innerHeight; }
  addEventListener("resize", size); size();
  for (var i = 0; i < Math.min(90, W/14); i++) f.push({ x:Math.random()*W, y:Math.random()*H, r:2+Math.random()*3.5, v:.3+Math.random()*.8, p:Math.random()*6 });
  (function ve(){
    x.clearRect(0, 0, W, H);
    x.fillStyle = "rgba(255,255,255,.95)"; x.strokeStyle = "rgba(110,150,220,.55)";
    f.forEach(function(s){
      s.y += s.v; s.p += .015; s.x += Math.sin(s.p)*.4;
      if (s.y > H + 6) { s.y = -6; s.x = Math.random()*W; }
      x.beginPath(); x.arc(s.x, s.y, s.r, 0, 7); x.fill(); x.stroke();
    });
    requestAnimationFrame(ve);
  })();
})();
