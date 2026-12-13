"use strict";
// Xuất bảng điểm danh đang mở ra file Excel (.xlsx) hoặc CSV. Quản lý và giáo viên đều dùng được
// (giáo viên chỉ xuất được lớp mình phụ trách vì chỉ mở được các lớp đó). Chạy hoàn toàn trên trình duyệt.

// ---------- Ghép dữ liệu thành bảng ----------
function exBuild(){
  var cols = G.columns || gColumns(), tiet = cols.filter(function(c){ return c.k === "t"; }), extra = cols.filter(function(c){ return c.k === "col"; });
  // bỏ các cột tiết trống ở cuối (chưa có ngày / giáo viên / bài / ô nào)
  function used(t){
    var s = gSess(t);
    if (s.ngay || s.gv || s.bai || s.done) return true;
    return G.students.some(function(st){ return G.d.cells[st.id] && G.d.cells[st.id][t]; });
  }
  while (tiet.length && !used(tiet[tiet.length - 1].t)) tiet.pop();

  var now = new Date(), pad = function(n){ return ("0" + n).slice(-2); };
  var stamp = pad(now.getDate()) + "/" + pad(now.getMonth() + 1) + "/" + now.getFullYear() + " " + pad(now.getHours()) + ":" + pad(now.getMinutes());
  var siso = G.students.filter(function(s){ return !gHasNL(s.id); }).length;
  var nFix = 4, width = nFix + tiet.length + extra.length;
  function row(){ var r = []; for (var i = 0; i < width; i++) r.push(""); return r; }
  var rows = [], styles = []; // styles song song với rows: mảng chỉ số kiểu theo ô
  function add(cells, st){ var r = row(), s = row().map(function(){ return 0; }); cells.forEach(function(c, i){ r[i] = c; }); (st || []).forEach(function(v, i){ s[i] = v; }); rows.push(r); styles.push(s); }
  function fill(st){ var a = []; for (var i = 0; i < width; i++) a.push(st); return a; }

  add(["ĐIỂM DANH — " + G.school + " — Lớp " + G.cls], [1]);
  add(["GV phụ trách: " + ((G.cd && G.cd.teacher) || "chưa có") + "   |   Sĩ số: " + siso + "   |   Xuất lúc: " + stamp], [0]);
  add([]);

  function head(label, fn){
    var cells = ["", "", "", label], st = [0, 0, 0, 3];
    tiet.forEach(function(c){ cells.push(fn(c.t, gSess(c.t), gDateParts(gSess(c.t).ngay))); st.push(4); });
    extra.forEach(function(){ cells.push(""); st.push(0); });
    add(cells, st);
  }
  head("THỨ", function(t, s, p){ return p ? p.thu : ""; });
  head("NGÀY", function(t, s, p){ return p ? p.full : ""; });
  head("HỌ TÊN GV", function(t, s){ return s.gv; });
  head("BÀI DẠY", function(t, s){ return s.bai; });
  head("ĐÃ HOÀN THÀNH", function(t, s){ return s.done ? "Có" : ""; });
  var headRow = rows.length + 1; // số thứ tự hàng (1-based) của hàng tiêu đề cột
  var titles = ["MÃ SỐ HS", "HỌ & TÊN", "NGÀY SINH", "GHI CHÚ"];
  tiet.forEach(function(c){ titles.push(c.t); });
  extra.forEach(function(c){ titles.push(c.name); });
  add(titles, fill(2));

  G.students.forEach(function(s){
    var cells = [s.id, s.name, s.dob || "", G.d.notes[s.id] || ""], st = [5, 5, 4, 5];
    tiet.forEach(function(c){
      var v = (G.d.cells[s.id] && G.d.cells[s.id][c.t]) || "";
      cells.push(v); st.push(v === "x" ? 7 : v === "V" ? 8 : v === "NL" ? 9 : v === "Mới" ? 10 : 4);
    });
    extra.forEach(function(c){ cells.push((G.d.extra[s.id] && G.d.extra[s.id][c.id]) || ""); st.push(5); });
    add(cells, st);
  });
  [["Có mặt (x)", ["x", "Mới"]], ["Vắng (V)", ["V"]]].forEach(function(f){
    var cells = ["", f[0], "", ""], st = [0, 6, 0, 0];
    tiet.forEach(function(c){
      var n = 0, any = false;
      G.students.forEach(function(s){ var v = G.d.cells[s.id] && G.d.cells[s.id][c.t]; if (v) any = true; if (f[1].indexOf(v) > -1) n++; });
      cells.push(any ? n : ""); st.push(6);
    });
    add(cells, st);
  });
  return { rows: rows, styles: styles, headRow: headRow, nTiet: tiet.length, nExtra: extra.length };
}

// ---------- CSV ----------
function exCsv(b){
  function q(v){
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s) && isNaN(Number(s))) s = "'" + s; // tránh Excel hiểu nhầm là công thức
    return /[",\r\n]/.test(s) ? "\"" + s.replace(/"/g, "\"\"") + "\"" : s;
  }
  return "\uFEFF" + b.rows.map(function(r){ return r.map(q).join(","); }).join("\r\n");
}

// ---------- XLSX (tự ghép gói zip không nén, không cần thư viện) ----------
var EX_CRC = (function(){ var t = [], n, k, c; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function exCrc(u8){ var c = 0xFFFFFFFF, i; for (i = 0; i < u8.length; i++) c = EX_CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function exZip(files){ // files: [{ name, data:string }]
  var enc = new TextEncoder(), parts = [], central = [], offset = 0;
  function u16(n){ return [n & 255, (n >>> 8) & 255]; }
  function u32(n){ return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
  files.forEach(function(f){
    var name = enc.encode(f.name), data = enc.encode(f.data), crc = exCrc(data);
    var local = [].concat([0x50, 0x4B, 3, 4], u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0));
    parts.push(new Uint8Array(local), name, data);
    central.push({ name: name, crc: crc, size: data.length, offset: offset });
    offset += local.length + name.length + data.length;
  });
  var cdStart = offset, cdSize = 0;
  central.forEach(function(c){
    var h = [].concat([0x50, 0x4B, 1, 2], u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c.crc), u32(c.size), u32(c.size), u16(c.name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(c.offset));
    parts.push(new Uint8Array(h), c.name); cdSize += h.length + c.name.length;
  });
  parts.push(new Uint8Array([].concat([0x50, 0x4B, 5, 6], u16(0), u16(0), u16(central.length), u16(central.length), u32(cdSize), u32(cdStart), u16(0))));
  return new Blob(parts, { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
function exX(s){ return String(s).replace(/[&<>"]/g, function(c){ return { "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""); }
function exColName(i){ var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function exXlsx(b){
  var W = b.rows[0].length, sheet = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><worksheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">";
  sheet += "<sheetViews><sheetView workbookViewId=\"0\"><pane xSplit=\"2\" ySplit=\"" + b.headRow + "\" topLeftCell=\"C" + (b.headRow + 1) + "\" activePane=\"bottomRight\" state=\"frozen\"/></sheetView></sheetViews>";
  sheet += "<cols><col min=\"1\" max=\"1\" width=\"13\" customWidth=\"1\"/><col min=\"2\" max=\"2\" width=\"28\" customWidth=\"1\"/><col min=\"3\" max=\"3\" width=\"12\" customWidth=\"1\"/><col min=\"4\" max=\"4\" width=\"22\" customWidth=\"1\"/>";
  if (b.nTiet) sheet += "<col min=\"5\" max=\"" + (4 + b.nTiet) + "\" width=\"11\" customWidth=\"1\"/>";
  if (b.nExtra) sheet += "<col min=\"" + (5 + b.nTiet) + "\" max=\"" + W + "\" width=\"18\" customWidth=\"1\"/>";
  sheet += "</cols><sheetData>";
  b.rows.forEach(function(r, ri){
    sheet += "<row r=\"" + (ri + 1) + "\">";
    r.forEach(function(v, ci){
      var st = b.styles[ri][ci], ref = exColName(ci) + (ri + 1), sa = st ? " s=\"" + st + "\"" : "";
      if (v === "" && !st) return;
      if (typeof v === "number") sheet += "<c r=\"" + ref + "\"" + sa + "><v>" + v + "</v></c>";
      else if (v === "") sheet += "<c r=\"" + ref + "\"" + sa + "/>";
      else sheet += "<c r=\"" + ref + "\"" + sa + " t=\"inlineStr\"><is><t xml:space=\"preserve\">" + exX(v) + "</t></is></c>";
    });
    sheet += "</row>";
  });
  sheet += "</sheetData></worksheet>";
  // 0 mặc định | 1 tiêu đề lớn | 2 đầu cột | 3 nhãn hàng | 4 ô giữa | 5 ô trái | 6 tổng | 7 x | 8 V | 9 NL | 10 Mới
  var styles = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><styleSheet xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\">" +
    "<fonts count=\"3\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"14\"/><name val=\"Calibri\"/></font></fonts>" +
    "<fills count=\"7\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill>" +
    ["DCE6F5", "DCFCE7", "FEE2E2", "E5E7EB", "FEF3C7"].map(function(c){ return "<fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF" + c + "\"/><bgColor indexed=\"64\"/></patternFill></fill>"; }).join("") + "</fills>" +
    "<borders count=\"2\"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style=\"thin\"><color rgb=\"FF9CA3AF\"/></left><right style=\"thin\"><color rgb=\"FF9CA3AF\"/></right><top style=\"thin\"><color rgb=\"FF9CA3AF\"/></top><bottom style=\"thin\"><color rgb=\"FF9CA3AF\"/></bottom><diagonal/></border></borders>" +
    "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"11\">" +
    "<xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/>" +
    "<xf numFmtId=\"0\" fontId=\"2\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/>" +
    "<xf numFmtId=\"49\" fontId=\"1\" fillId=\"2\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>" +
    "<xf numFmtId=\"49\" fontId=\"1\" fillId=\"2\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"left\" vertical=\"center\"/></xf>" +
    "<xf numFmtId=\"49\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>" +
    "<xf numFmtId=\"49\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"left\" vertical=\"center\" wrapText=\"1\"/></xf>" +
    "<xf numFmtId=\"0\" fontId=\"1\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\"/></xf>" +
    [3, 4, 5, 6].map(function(f){ return "<xf numFmtId=\"49\" fontId=\"1\" fillId=\"" + f + "\" borderId=\"1\" xfId=\"0\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\"/></xf>"; }).join("") +
    "</cellXfs><cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>";
  var ns = "xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\" xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"", head = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>";
  return exZip([
    { name: "[Content_Types].xml", data: head + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/><Override PartName=\"/xl/worksheets/sheet1.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/><Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/></Types>" },
    { name: "_rels/.rels", data: head + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>" },
    { name: "xl/workbook.xml", data: head + "<workbook " + ns + "><sheets><sheet name=\"Điểm danh\" sheetId=\"1\" r:id=\"rId1\"/></sheets></workbook>" },
    { name: "xl/_rels/workbook.xml.rels", data: head + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet1.xml\"/><Relationship Id=\"rId2\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/></Relationships>" },
    { name: "xl/styles.xml", data: styles },
    { name: "xl/worksheets/sheet1.xml", data: sheet }
  ]);
}

// ---------- Tải về ----------
function exFileName(ext){
  var d = new Date(), p = function(n){ return ("0" + n).slice(-2); };
  var base = "DiemDanh_" + G.school + "_Lop" + G.cls + "_" + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  return base.replace(/[\\\/:*?"<>|\s]+/g, "_") + "." + ext;
}
function exDownload(blob, name){
  var url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function(){ a.remove(); URL.revokeObjectURL(url); }, 1500);
}
function gExport(kind){
  if (!G || !G.d) { gNotice("Bảng điểm danh chưa tải xong."); return; }
  try {
    var b = exBuild();
    if (kind === "csv") exDownload(new Blob([exCsv(b)], { type: "text/csv;charset=utf-8" }), exFileName("csv"));
    else exDownload(exXlsx(b), exFileName("xlsx"));
    gSay((gDirtyCount() ? "Đã xuất (gồm cả thay đổi chưa lưu)" : "Đã xuất file") + " lúc " + new Date().toLocaleTimeString("vi-VN"), "");
  } catch (e) { gNotice("Không xuất được file: " + (e.message || e)); }
}
qs("attExport").addEventListener("click", function(e){
  if (!G || !G.d) return;
  var r = e.currentTarget.getBoundingClientRect();
  gMenu(r.left, r.bottom + 4, [["Excel (.xlsx)", function(){ gExport("xlsx"); }], ["CSV (.csv)", function(){ gExport("csv"); }]]);
});
