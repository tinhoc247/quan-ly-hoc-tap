"use strict";
// Đọc sheet Danh sách user (tên + link Apps Script)
function validLink(l){ return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(l||"").trim()); }

// Đọc sheet Danh sách user qua Google Visualization API (JSONP, không vướng CORS)
function readUsers(){
  return new Promise(function(resolve, reject){
    var cb = "__ketqua_users_" + Date.now(), sc = document.createElement("script"), done = false;
    function end(err, val){ if (done) return; done = true; clearTimeout(tm); try { delete window[cb]; } catch(e){ window[cb] = undefined; } sc.remove(); err ? reject(err) : resolve(val); }
    var tm = setTimeout(function(){ end(new Error("Hết thời gian chờ khi đọc Danh sách user")); }, 15000);
    window[cb] = function(r){
      if (!r || r.status !== "ok" || !r.table) { end(new Error("Không đọc được Danh sách user (Sheet đã chia sẻ 'Bất kỳ ai có đường liên kết' chưa?)")); return; }
      var cols = r.table.cols.map(function(c){ return fold(c.label); }), rows = r.table.rows.map(function(x){ return (x.c || []).map(function(c){ return c && c.v != null ? String(c.v) : ""; }); });
      if (cols.indexOf("ten") < 0 && rows.length) { cols = rows[0].map(fold); rows = rows.slice(1); } // gviz không nhận ra dòng tiêu đề
      var iTen = cols.indexOf("ten"), iLink = cols.indexOf("link"), iTeam = cols.indexOf("team");
      if (iTen < 0 || iLink < 0) { end(new Error("Sheet thiếu cột 'Tên' hoặc 'Link'")); return; }
      end(null, rows.map(function(r){ return { ten: (r[iTen]||"").trim(), team: iTeam > -1 ? (r[iTeam]||"").trim() : "", link: (r[iLink]||"").trim() }; })
        .filter(function(u){ return u.ten && validLink(u.link); }));
    };
    sc.onerror = function(){ end(new Error("Không tải được Danh sách user (kiểm tra mạng / quyền chia sẻ Sheet)")); };
    sc.src = "https://docs.google.com/spreadsheets/d/" + USERS_SHEET_ID + "/gviz/tq?headers=1&gid=" + USERS_SHEET_GID + "&tqx=out:json;responseHandler:" + cb;
    document.head.appendChild(sc);
  });
}
