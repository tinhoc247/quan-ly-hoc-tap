"use strict";
// Gọi Apps Script
// Gọi trực tiếp Apps Script; Apps Script tự kiểm tra "ten" và vai trò.
function scriptCall(link, ten, params, ms){
  var body = new URLSearchParams(params); body.set("ten", ten);
  var ctrl = new AbortController(), tm = setTimeout(function(){ ctrl.abort(); }, ms || 30000);
  return fetch(link, { method:"POST", body: body, signal: ctrl.signal })
    .then(function(r){ return r.json(); })
    .then(function(j){ clearTimeout(tm); return j; }, function(e){ clearTimeout(tm); throw e; });
}
// Mọi dữ liệu gọi thẳng Apps Script của workspace đang chọn; Apps Script kiểm tra quyền theo tên.
function callApi(params){
  var w = curWs();
  if (!w) return Promise.reject(new Error("Chưa đăng nhập"));
  var p = {}; Object.keys(params).forEach(function(k){ if (k !== "key" && k !== "ten") p[k] = params[k]; });
  return scriptCall(w.link, AUTH.ten, p).then(function(res){
    if (res && res.status === "error" && /không có quyền với dữ liệu/.test(res.message || "")) { logout(true); }
    return res;
  });
}
function apiGet(params){ return callApi(params); }
function apiPost(params){ return callApi(params); }

