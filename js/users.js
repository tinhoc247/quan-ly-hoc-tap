"use strict";
// Danh sách quản lý (tên + link Apps Script).
function validLink(l){ return /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(String(l||"").trim()); }

// v1.0.90: giáo viên đăng nhập chỉ bằng tên (như v1.0.79) nên không có tài khoản Firebase để đọc danh sách.
// Thứ tự đọc: (1) danh sách quản lý lưu lúc quản lý đăng nhập (cùng tab), (2) Firestore "workspaces" không cần đăng nhập
// (nếu Rules cho phép đọc), (3) sheet Danh sách user đã chia sẻ "Bất kỳ ai có đường liên kết" (như v1.0.79).
function readUsers(){
  var list = [];
  try { list = JSON.parse(sessionStorage.getItem("qlht_users") || "[]"); } catch (e) {}
  list = list.filter(function(u){ return u.ten && validLink(u.link); });
  if (list.length) return Promise.resolve(list);
  return readUsersFirestore_().catch(function(){ return readUsersSheet_(); });
}

function readUsersFirestore_(){
  return import(new URL("js/firebase-config.js", document.baseURI).href).then(function(m){
    var c = m.firebaseConfig;
    if (!c || !c.projectId) throw new Error("Chưa cấu hình Firebase");
    var url = "https://firestore.googleapis.com/v1/projects/" + c.projectId + "/databases/(default)/documents/workspaces?pageSize=300" + (c.apiKey ? "&key=" + encodeURIComponent(c.apiKey) : "");
    return fetch(url).then(function(r){ if (!r.ok) throw new Error("Firestore " + r.status); return r.json(); });
  }).then(function(j){
    function f(d, k){ var x = d.fields && d.fields[k]; return x && x.stringValue ? String(x.stringValue).trim() : ""; }
    var out = (j.documents || []).map(function(d){ return { ten: f(d, "ten"), team: f(d, "team"), link: f(d, "link") }; })
      .filter(function(u){ return u.ten && validLink(u.link); });
    if (!out.length) throw new Error("Danh sách trống");
    return out;
  });
}

// Đọc sheet Danh sách user qua Google Visualization API (JSONP, không vướng CORS)
function readUsersSheet_(){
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
