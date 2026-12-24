import { ready, A, F, auth, db, errText, userLinks } from "./fb.js";
const $ = id => document.getElementById(id);
const LABEL = { pending: "Chờ duyệt", approved: "Đã duyệt", rejected: "Từ chối", disabled: "Đã khoá" };
const say = t => { $("msg").textContent = t; };
let users = [], me = "", editing = null; // editing = { id, text }: ô sửa link đang mở
// Mỗi link là 1 dòng trong "workspaces"; cùng tên thì thêm ~2, ~3... để không ghi đè nhau
function freeId(used, ten) {
  let id = encodeURIComponent(ten), n = 1;
  while (used.has(id)) id = encodeURIComponent(ten) + "~" + ++n;
  used.add(id);
  return id;
}

function el(tag, text, onClick) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (onClick) n.addEventListener("click", onClick);
  return n;
}
const guard = p => p.catch(e => say(errText(e)));
// Lưu hồ sơ và đồng bộ danh sách quản lý: chỉ người đã duyệt, có link mới nằm trong danh sách
async function save(id, data) {
  const old = users.find(u => u.id === id), u = data && { ...old, ...data };
  try {
    const batch = F.writeBatch(db), mine = F.doc(db, "users", id), used = new Set();
    data ? batch.update(mine, data) : batch.delete(mine);
    const oldLinks = userLinks(old).map(x => x.link);
    (await F.getDocs(F.collection(db, "workspaces"))).forEach(d => {
      const w = d.data();
      if (w.ten === old.ten && oldLinks.includes(w.link)) batch.delete(d.ref);
      else used.add(d.id);
    });
    if (u && u.status === "approved")
      userLinks(u).forEach(x => batch.set(F.doc(db, "workspaces", freeId(used, u.ten)), { ten: u.ten, team: x.name, link: x.link }));
    await batch.commit();
    await loadWs();
  } catch (e) { say(errText(e)); }
}

let filter = "";
function render() {
  const q = $("q").value.trim().toLowerCase();
  $("stats").replaceChildren(...[["", "Tất cả"], ...Object.entries(LABEL)].map(([k, label]) => {
    const btn = el("button", "", () => { filter = k; render(); });
    btn.type = "button"; btn.className = filter === k ? "on" : "";
    btn.append(el("b", String(users.filter(u => !k || u.status === k).length)), label);
    return btn;
  }));
  const list = users
    .filter(u => (!filter || u.status === filter) && (u.ten + " " + u.email).toLowerCase().includes(q))
    .sort((x, y) => (y.status === "pending") - (x.status === "pending"));
  $("rows").replaceChildren(...list.map(u => {
    const card = el("div"), info = el("div"), act = el("div"), name = el("div"), self = u.id === me;
    card.className = "card " + u.status;
    const tag = el("span", LABEL[u.status] || u.status); tag.className = "tag";
    name.append(el("b", u.ten), tag);
    info.append(name, el("small", u.email + (self ? " (bạn)" : "")));
    userLinks(u).forEach(x => info.append(el("small", "🔗 " + (x.name ? x.name + ": " : "Quản lý: ") + x.link)));
    const btn = (t, fn) => act.append(el("button", t, fn));
    btn("✏️ Sửa tên", () => { const t = prompt("Họ tên (đúng như tên được phân công):", u.ten); if (t && t.trim()) save(u.id, { ten: t.trim() }); });
    btn("🔗 Link app", () => { editing = { id: u.id, text: userLinks(u).map(x => x.name ? x.name + " | " + x.link : x.link).join("\n") }; render(); });
    if (editing && editing.id === u.id) {
      const box = el("div"), area = el("textarea");
      box.style.width = "100%";
      area.rows = 5; area.style.cssText = "width:100%;box-sizing:border-box";
      area.value = editing.text;
      area.placeholder = "Mỗi dòng 1 link: Tên trường | https://script.google.com/macros/s/.../exec (dòng đầu là link chính)";
      area.addEventListener("input", () => { editing.text = area.value; });
      box.append(area, el("button", "💾 Lưu link", () => {
        const links = [];
        for (const line of editing.text.split("\n").map(x => x.trim()).filter(Boolean)) {
          const link = (line.match(/https:\/\/\S+/) || [""])[0];
          if (!isLink(link)) return say("Link không đúng dạng .../exec: " + line);
          if (!links.some(x => x.link === link)) links.push({ name: line.replace(link, "").replace(/[\s|:]+$|^[\s|:]+/g, ""), link });
        }
        editing = null;
        save(u.id, { link: links[0] ? links[0].link : "", links });
      }), el("button", "Huỷ", () => { editing = null; render(); }));
      act.append(box);
      act.style.width = "100%";
    }
    if (!self) {
      if (u.status !== "approved") btn(u.status === "disabled" ? "🔓 Mở khoá" : "✅ Duyệt", () => save(u.id, { status: "approved" }));
      if (u.status === "pending") btn("✖ Từ chối", () => save(u.id, { status: "rejected" }));
      if (u.status === "approved") btn("🔒 Khoá", () => save(u.id, { status: "disabled" }));
      btn("🗑 Xoá", () => { if (confirm("Xoá hồ sơ " + u.email + "?")) save(u.id, null); });
    }
    const role = el("select");
    role.append(new Option("Người dùng", "user"), new Option("Quản trị", "admin"));
    role.value = u.role; role.disabled = self;
    role.addEventListener("change", () => save(u.id, { role: role.value }));
    act.append(role);
    card.append(info, act);
    return card;
  }));
  say(list.length ? "" : "Không có tài khoản nào trong mục này.");
}

async function enter(signIn) {
  if (!ready) return;
  try {
    me = (await signIn()).user.uid;
    const s = await F.getDoc(F.doc(db, "users", me));
    if (!s.exists() || s.data().role !== "admin" || s.data().status !== "approved") {
      await A.signOut(auth);
      return say("Tài khoản này không có quyền quản trị.");
    }
    $("f").hidden = true; $("area").hidden = false;
    guard(loadWs());
    F.onSnapshot(F.collection(db, "users"), snap => { users = snap.docs.map(d => ({ id: d.id, ...d.data() })); render(); }, e => say(errText(e)));
  } catch (e) { say(errText(e)); }
}
$("f").addEventListener("submit", ev => { ev.preventDefault(); enter(() => A.signInWithEmailAndPassword(auth, $("e").value.trim(), $("p").value)); });
$("g").addEventListener("click", () => enter(() => A.signInWithPopup(auth, new A.GoogleAuthProvider())));
$("q").addEventListener("input", render);
const isLink = c => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(c || "");
function addRow(u = {}) {
  const row = el("div"); row.className = "wsrow";
  for (const [k, ph] of [["ten", "Tên"], ["team", "Team"], ["link", "Link .../exec"]]) {
    const i = el("input"); i.name = k; i.placeholder = ph; i.value = u[k] || ""; row.append(i);
  }
  row.append(el("button", "✖", () => row.remove()));
  row.lastChild.type = "button";
  $("wsRows").append(row);
}
const readRows = () => [...$("wsRows").children].map(r => Object.fromEntries([...r.querySelectorAll("input")].map(i => [i.name, i.value.trim()])));
// Dán nhiều ô từ Google Sheets -> tự chia thành các dòng (bỏ dòng không có link)
$("wsRows").addEventListener("paste", ev => {
  const text = ev.clipboardData.getData("text");
  if (!text.includes("\t")) return;
  ev.preventDefault();
  const added = text.split("\n").map(line => {
    const c = line.split("\t").map(x => x.trim());
    return { ten: c[0], team: isLink(c[1]) ? "" : c[1], link: c.find(isLink) };
  }).filter(u => u.ten && u.link);
  if (!added.length) return say("Không có dòng nào đủ Tên và Link.");
  const keep = readRows().filter(u => u.ten && u.link && !added.some(a => a.ten === u.ten));
  $("wsRows").replaceChildren();
  [...keep, ...added].forEach(addRow);
  $("wsMsg").textContent = "Chưa lưu: bấm Lưu danh sách.";
});
async function loadWs() {
  const s = await F.getDocs(F.collection(db, "workspaces"));
  $("wsRows").replaceChildren();
  s.docs.forEach(d => addRow(d.data()));
  if (!s.size) addRow();
  $("wsMsg").textContent = "Đã lưu: " + s.size + " quản lý";
}
$("wsAdd").addEventListener("click", () => addRow());
$("wsSave").addEventListener("click", async () => {
  const rows = readRows().filter(u => u.ten || u.link);
  const bad = rows.find(u => !u.ten || !isLink(u.link));
  if (bad) return say("Dòng \"" + (bad.ten || bad.link) + "\" thiếu tên hoặc link không đúng dạng .../exec.");
  if (!rows.length && !confirm("Danh sách trống, xoá hết quản lý?")) return;
  try {
    const batch = F.writeBatch(db), used = new Set();
    (await F.getDocs(F.collection(db, "workspaces"))).forEach(d => batch.delete(d.ref));
    rows.forEach(u => batch.set(F.doc(db, "workspaces", freeId(used, u.ten)), u));
    await batch.commit();
    await loadWs();
  } catch (e) { say(errText(e)); $("wsMsg").textContent = errText(e); }
});
