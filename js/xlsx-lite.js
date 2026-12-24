"use strict";
// Đọc / ghi file Excel (.xlsx) ngay trên trình duyệt, không cần thư viện ngoài.
//   xlWrite(book)  -> Blob .xlsx      book = { sheets:[{ name, cols:[{w, text}], rows:[[cell,...]], freeze:n }] }
//                                     sh.merges = ["A1:C1", ...] (tuỳ chọn: gộp ô)
//                                     cell = giá trị (chuỗi / số) hoặc { v, s } với s = kiểu (xem XL_STYLE)
//   xlRead(file)   -> Promise<[{ name, rows:[[chuỗi,...]] }]>   (.xlsx; ngày trong ô được đổi thành dd/mm/yyyy)
//                     Bỏ qua hàng ẩn, cột ẩn (giữ nguyên số thứ tự hàng/cột để báo lỗi đúng dòng).
//   csvRead(text)  -> [[chuỗi,...]]
var XL_STYLE = { text: 1, head: 2, title: 3, wrap: 4, mute: 5, bold: 6, cell: 7 };

// ---------- ghi ----------
var XL_CRC = (function(){ var t = [], n, k, c; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function xlCrc(u8){ var c = 0xFFFFFFFF, i; for (i = 0; i < u8.length; i++) c = XL_CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function xlZip(files){
  var enc = new TextEncoder(), parts = [], central = [], offset = 0;
  function u16(n){ return [n & 255, (n >>> 8) & 255]; }
  function u32(n){ return [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255]; }
  files.forEach(function(f){
    var name = enc.encode(f.name), data = enc.encode(f.data), crc = xlCrc(data);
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
function xlEsc(s){ return String(s).replace(/[&<>"]/g, function(c){ return { "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ""); }
function xlCol(i){ var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
function xlWrite(book){
  var H = "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>", NS = "xmlns=\"http://schemas.openxmlformats.org/spreadsheetml/2006/main\"";
  var files = [], sheetsXml = [];
  book.sheets.forEach(function(sh, si){
    var x = H + "<worksheet " + NS + ">";
    if (sh.freeze) x += "<sheetViews><sheetView workbookViewId=\"0\"" + (si === 0 ? " tabSelected=\"1\"" : "") + "><pane ySplit=\"" + sh.freeze + "\" topLeftCell=\"A" + (sh.freeze + 1) + "\" activePane=\"bottomLeft\" state=\"frozen\"/></sheetView></sheetViews>";
    if (sh.cols && sh.cols.length) {
      x += "<cols>";
      sh.cols.forEach(function(c, i){ x += "<col min=\"" + (i + 1) + "\" max=\"" + (i + 1) + "\" width=\"" + (c.w || 14) + "\" customWidth=\"1\"" + (c.text ? " style=\"" + XL_STYLE.text + "\"" : "") + "/>"; });
      x += "</cols>";
    }
    x += "<sheetData>";
    sh.rows.forEach(function(r, ri){
      var ht = r && r.ht ? " ht=\"" + r.ht + "\" customHeight=\"1\"" : "";
      x += "<row r=\"" + (ri + 1) + "\"" + ht + ">";
      (r.cells || r).forEach(function(c, ci){
        var v = c, s = 0;
        if (c && typeof c === "object") { v = c.v; s = c.s || 0; }
        if (v === "" || v == null) { if (s) x += "<c r=\"" + xlCol(ci) + (ri + 1) + "\" s=\"" + s + "\"/>"; return; }
        var ref = xlCol(ci) + (ri + 1), sa = s ? " s=\"" + s + "\"" : "";
        if (typeof v === "number") x += "<c r=\"" + ref + "\"" + sa + "><v>" + v + "</v></c>";
        else x += "<c r=\"" + ref + "\"" + sa + " t=\"inlineStr\"><is><t xml:space=\"preserve\">" + xlEsc(v) + "</t></is></c>";
      });
      x += "</row>";
    });
    x += "</sheetData>";
    if (sh.merges && sh.merges.length) { x += "<mergeCells count=\"" + sh.merges.length + "\">"; sh.merges.forEach(function(m){ x += "<mergeCell ref=\"" + m + "\"/>"; }); x += "</mergeCells>"; }
    x += "</worksheet>";
    files.push({ name: "xl/worksheets/sheet" + (si + 1) + ".xml", data: x });
    sheetsXml.push("<sheet name=\"" + xlEsc(sh.name) + "\" sheetId=\"" + (si + 1) + "\" r:id=\"rId" + (si + 1) + "\"/>");
  });
  var n = book.sheets.length, rels = "", ct = "";
  book.sheets.forEach(function(s, i){
    rels += "<Relationship Id=\"rId" + (i + 1) + "\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet" + (i + 1) + ".xml\"/>";
    ct += "<Override PartName=\"/xl/worksheets/sheet" + (i + 1) + ".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>";
  });
  rels += "<Relationship Id=\"rId" + (n + 1) + "\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>";
  // 0 mặc định | 1 văn bản | 2 tiêu đề cột | 3 tiêu đề lớn | 4 xuống dòng | 5 chữ mờ nghiêng | 6 đậm | 7 ô có viền
  var border = "<border><left style=\"thin\"><color rgb=\"FF9CA3AF\"/></left><right style=\"thin\"><color rgb=\"FF9CA3AF\"/></right><top style=\"thin\"><color rgb=\"FF9CA3AF\"/></top><bottom style=\"thin\"><color rgb=\"FF9CA3AF\"/></bottom><diagonal/></border>";
  var styles = H + "<styleSheet " + NS + ">" +
    "<fonts count=\"5\"><font><sz val=\"11\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><color rgb=\"FFFFFFFF\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"14\"/><name val=\"Calibri\"/></font><font><i/><sz val=\"11\"/><color rgb=\"FF6B7280\"/><name val=\"Calibri\"/></font><font><b/><sz val=\"11\"/><name val=\"Calibri\"/></font></fonts>" +
    "<fills count=\"3\"><fill><patternFill patternType=\"none\"/></fill><fill><patternFill patternType=\"gray125\"/></fill><fill><patternFill patternType=\"solid\"><fgColor rgb=\"FF1E3A8A\"/><bgColor indexed=\"64\"/></patternFill></fill></fills>" +
    "<borders count=\"2\"><border><left/><right/><top/><bottom/><diagonal/></border>" + border + "</borders>" +
    "<cellStyleXfs count=\"1\"><xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\"/></cellStyleXfs><cellXfs count=\"8\">" +
    "<xf numFmtId=\"0\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\"/>" +
    "<xf numFmtId=\"49\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\"/>" +
    "<xf numFmtId=\"49\" fontId=\"1\" fillId=\"2\" borderId=\"1\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\" applyFill=\"1\" applyBorder=\"1\" applyAlignment=\"1\"><alignment horizontal=\"center\" vertical=\"center\" wrapText=\"1\"/></xf>" +
    "<xf numFmtId=\"0\" fontId=\"2\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyFont=\"1\"/>" +
    "<xf numFmtId=\"49\" fontId=\"0\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyAlignment=\"1\"><alignment vertical=\"top\" wrapText=\"1\"/></xf>" +
    "<xf numFmtId=\"49\" fontId=\"3\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\"/>" +
    "<xf numFmtId=\"49\" fontId=\"4\" fillId=\"0\" borderId=\"0\" xfId=\"0\" applyNumberFormat=\"1\" applyFont=\"1\"/>" +
    "<xf numFmtId=\"49\" fontId=\"0\" fillId=\"0\" borderId=\"1\" xfId=\"0\" applyNumberFormat=\"1\" applyBorder=\"1\"/>" +
    "</cellXfs><cellStyles count=\"1\"><cellStyle name=\"Normal\" xfId=\"0\" builtinId=\"0\"/></cellStyles></styleSheet>";
  files.unshift(
    { name: "[Content_Types].xml", data: H + "<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/xl/workbook.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml\"/>" + ct + "<Override PartName=\"/xl/styles.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml\"/></Types>" },
    { name: "_rels/.rels", data: H + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"xl/workbook.xml\"/></Relationships>" },
    { name: "xl/workbook.xml", data: H + "<workbook " + NS + " xmlns:r=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships\"><sheets>" + sheetsXml.join("") + "</sheets></workbook>" },
    { name: "xl/_rels/workbook.xml.rels", data: H + "<Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\">" + rels + "</Relationships>" },
    { name: "xl/styles.xml", data: styles }
  );
  return xlZip(files);
}

// ---------- đọc ----------
function xlUnzip(buf){ // -> Promise<{ tên: Uint8Array }>  (hỗ trợ lưu thẳng và nén deflate)
  var u8 = new Uint8Array(buf), dv = new DataView(buf), i, end = -1;
  for (i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054B50) { end = i; break; }
  if (end < 0) return Promise.reject(new Error("Không phải file .xlsx hợp lệ."));
  var n = dv.getUint16(end + 10, true), p = dv.getUint32(end + 16, true), jobs = [], dec = new TextDecoder();
  for (i = 0; i < n; i++) {
    if (dv.getUint32(p, true) !== 0x02014B50) break;
    var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    var ln = dv.getUint16(lo + 26, true), le = dv.getUint16(lo + 28, true), start = lo + 30 + ln + le;
    jobs.push({ name: name, method: method, data: u8.subarray(start, start + csize) });
    p += 46 + nl + el + cl;
  }
  var out = {};
  return Promise.all(jobs.map(function(j){
    if (!/^xl\/(workbook|_rels\/workbook\.xml\.rels|sharedStrings|styles|worksheets\/[^\/]+\.xml)/.test(j.name) && !/^xl\/_rels\/workbook\.xml\.rels$/.test(j.name)) return null;
    if (j.method === 0) { out[j.name] = j.data; return null; }
    if (j.method !== 8) return null;
    if (typeof DecompressionStream === "undefined") throw new Error("Trình duyệt quá cũ để đọc file .xlsx. Hãy lưu file dạng CSV (.csv) hoặc dùng Chrome / Edge / Firefox / Safari bản mới.");
    var ds = new DecompressionStream("deflate-raw");
    return new Response(new Blob([j.data]).stream().pipeThrough(ds)).arrayBuffer().then(function(ab){ out[j.name] = new Uint8Array(ab); });
  })).then(function(){ return out; });
}
function xlUnesc(s){
  return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, function(m, e){
    if (e === "amp") return "&"; if (e === "lt") return "<"; if (e === "gt") return ">"; if (e === "quot") return "\""; if (e === "apos") return "'";
    var code = e.charAt(1) === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    try { return String.fromCodePoint(code); } catch (x) { return ""; }
  });
}
function xlText(xml){ // gộp các đoạn <t> (bỏ phiên âm <rPh>)
  var s = String(xml).replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, ""), out = "", re = /<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g, m;
  while ((m = re.exec(s))) out += m[1] ? xlUnesc(m[1]) : "";
  return out;
}
function xlIsDateFmt(id, code){
  if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58)) return true;
  if (!code) return false;
  var c = code.replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "");
  return /[dmyh]/i.test(c) && !/^(general|@)$/i.test(c);
}
function xlSerialToDate(n){ // số ngày kiểu Excel -> dd/mm/yyyy
  var d = new Date(Math.round((n - 25569) * 86400000)), p = function(x){ return ("0" + x).slice(-2); };
  return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear();
}
function xlColIndex(ref){ var m = /^([A-Z]+)/.exec(ref), n = 0, i; if (!m) return 0; for (i = 0; i < m[1].length; i++) n = n * 26 + m[1].charCodeAt(i) - 64; return n - 1; }
function xlRead(file){
  return file.arrayBuffer().then(xlUnzip).then(function(z){
    var dec = new TextDecoder(), get = function(n){ return z[n] ? dec.decode(z[n]) : ""; };
    var wb = get("xl/workbook.xml"), rels = get("xl/_rels/workbook.xml.rels");
    if (!wb) throw new Error("Không phải file Excel .xlsx hợp lệ (hoặc là file .xls cũ — hãy Lưu thành .xlsx).");
    var relTo = {}, m, re = /<(?:\w+:)?Relationship\b([^>]*?)\/?>/g;
    while ((m = re.exec(rels))) { var id = /\bId="([^"]*)"/.exec(m[1]), tg = /\bTarget="([^"]*)"/.exec(m[1]); if (id && tg) relTo[id[1]] = tg[1]; }
    var sheets = [], re2 = /<(?:\w+:)?sheet\b([^>]*?)\/?>/g;
    while ((m = re2.exec(wb))) {
      var nm = /\bname="([^"]*)"/.exec(m[1]), rid = /\br:id="([^"]*)"/.exec(m[1]) || /\bid="([^"]*)"/.exec(m[1]);
      if (!nm || !rid || !relTo[rid[1]]) continue;
      var t = relTo[rid[1]].replace(/^\//, ""); if (t.indexOf("xl/") !== 0) t = "xl/" + t;
      sheets.push({ name: xlUnesc(nm[1]), path: t });
    }
    var sst = [], ss = get("xl/sharedStrings.xml"), re3 = /<(?:\w+:)?si\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?si>)/g;
    while ((m = re3.exec(ss))) sst.push(m[1] ? xlText(m[1]) : "");
    var st = get("xl/styles.xml"), custom = {}, re4 = /<(?:\w+:)?numFmt\b([^>]*?)\/?>/g;
    while ((m = re4.exec(st))) { var a = /\bnumFmtId="(\d+)"/.exec(m[1]), b = /\bformatCode="([^"]*)"/.exec(m[1]); if (a && b) custom[a[1]] = xlUnesc(b[1]); }
    var xfDate = [], cx = /<(?:\w+:)?cellXfs\b[^>]*>([\s\S]*?)<\/(?:\w+:)?cellXfs>/.exec(st);
    if (cx) { var re5 = /<(?:\w+:)?xf\b([^>]*?)\/?>/g; while ((m = re5.exec(cx[1]))) { var f = /\bnumFmtId="(\d+)"/.exec(m[1]); var fid = f ? +f[1] : 0; xfDate.push(xlIsDateFmt(fid, custom[fid])); } }
    return sheets.map(function(sh){
      var xml = get(sh.path), rows = [], hidCols = {}, re6 = /<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, rm, rowAttr;
      var reRow = /<(?:\w+:)?row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g, auto = 0;
      // Cột ẩn: <col min=".." max=".." hidden="1"/> -> ghi nhớ để bỏ qua ô thuộc các cột này
      var reCol = /<(?:\w+:)?col\b([^>]*?)\/?>/g, cc;
      while ((cc = reCol.exec(xml))) {
        if (!/\bhidden="(?:1|true)"/.test(cc[1])) continue;
        var c1 = /\bmin="(\d+)"/.exec(cc[1]), c2 = /\bmax="(\d+)"/.exec(cc[1]), x1 = c1 ? +c1[1] : 1, x2 = c2 ? Math.min(+c2[1], 16384) : x1, hx;
        for (hx = x1; hx <= x2; hx++) hidCols[hx - 1] = true;
      }
      while ((rm = reRow.exec(xml))) {
        var rn = /\br="(\d+)"/.exec(rm[1]); var ri = rn ? +rn[1] - 1 : auto; auto = ri + 1;
        if (/\bhidden="(?:1|true)"/.test(rm[1])) continue; // hàng ẩn (kể cả hàng bị lọc): bỏ qua
        var cells = [], reC = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, cm, ci = 0;
        while ((cm = reC.exec(rm[2] || ""))) {
          var at = cm[1], ref = /\br="([A-Z]+\d+)"/.exec(at), ty = /\bt="(\w+)"/.exec(at), sx = /\bs="(\d+)"/.exec(at);
          var col = ref ? xlColIndex(ref[1]) : ci; ci = col + 1;
          var body = cm[2] || "", val = "", v = /<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/.exec(body), type = ty ? ty[1] : "n";
          if (type === "s") val = v ? (sst[+v[1]] || "") : "";
          else if (type === "inlineStr") val = xlText(body);
          else if (type === "str" || type === "e") val = v ? xlUnesc(v[1]) : "";
          else if (type === "b") val = v && v[1] === "1" ? "TRUE" : "FALSE";
          else if (v) {
            var raw = xlUnesc(v[1]).trim(), num = Number(raw);
            if (raw !== "" && isFinite(num)) {
              if (sx && xfDate[+sx[1]] && num > 0 && num < 2958466) val = xlSerialToDate(num);
              else val = Number.isInteger(num) && Math.abs(num) < 1e15 ? String(num) : raw;
            } else val = raw;
          }
          if (hidCols[col]) continue; // ô thuộc cột ẩn: bỏ qua
          cells[col] = val;
        }
        for (var k = 0; k < cells.length; k++) if (cells[k] == null) cells[k] = "";
        rows[ri] = cells;
      }
      for (var q = 0; q < rows.length; q++) if (!rows[q]) rows[q] = [];
      return { name: sh.name, rows: rows };
    });
  });
}
function csvRead(text){
  text = String(text).replace(/^\uFEFF/, "");
  var first = (text.split(/\r?\n/)[0] || ""), sep = (first.split(";").length > first.split(",").length) ? ";" : (first.split("\t").length > first.split(",").length ? "\t" : ",");
  var rows = [], row = [], cur = "", q = false, i, ch;
  for (i = 0; i < text.length; i++) {
    ch = text.charAt(i);
    if (q) { if (ch === "\"") { if (text.charAt(i + 1) === "\"") { cur += "\""; i++; } else q = false; } else cur += ch; }
    else if (ch === "\"") q = true;
    else if (ch === sep) { row.push(cur); cur = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text.charAt(i + 1) === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
    else cur += ch;
  }
  if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
