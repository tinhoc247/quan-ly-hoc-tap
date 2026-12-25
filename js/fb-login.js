import { ready, A, F, auth, db, errText, userLinks } from "./fb.js";
const $ = id => document.getElementById(id);
const STATE = { pending: "Tài khoản đang chờ quản trị duyệt.", rejected: "Tài khoản đã bị từ chối.", disabled: "Tài khoản đã bị khoá." };
const say = (t, ok) => { const m = $("fbMsg"); m.textContent = t; m.style.color = ok ? "#067647" : "#b42318"; };
let unwatch = null;

if (ready) {
  $("fbEye").addEventListener("click", () => {
    const on = $("fbPass").type === "password";
    $("fbPass").type = on ? "text" : "password";
    $("fbEye").setAttribute("aria-pressed", on);
    $("fbEye").setAttribute("aria-label", on ? "Ẩn mật khẩu" : "Hiện mật khẩu");
  });
  // v1.0.90: mặc định hiện form giáo viên (chỉ gõ tên, như v1.0.79); quản lý bấm liên kết để đăng nhập bằng tài khoản
  $("toMgr").disabled = false;
  const role = r => { $("loginCard").dataset.role = r; $("toMgr").setAttribute("aria-pressed", r === "manager"); $("fbToTeacher").setAttribute("aria-pressed", r === "teacher"); };
  const toMgr = () => { role("manager"); $("loginForm").style.display = "none"; $("fbForm").style.display = ""; view("login"); say(""); };
  const toTeacher = () => { role("teacher"); stopWatch(); $("fbForm").style.display = "none"; $("loginForm").style.display = ""; setTimeout(() => $("loginName").focus(), 50); };
  $("toMgr").addEventListener("click", ev => { ev.preventDefault(); toMgr(); });
  $("fbToTeacher").addEventListener("click", toTeacher);

  // Ba màn hình của khung đăng nhập:
  //  login   : email, mật khẩu, Đăng nhập / Đăng ký / Google
  //  profile : đã xác thực xong, chỉ còn họ tên (+ link) và nút Đăng ký
  //  pending : chờ quản trị duyệt (chỉ có thông báo và nút quay lại)
  const show = ids => {
    for (const [id, el] of Object.entries({ name: "fbName", link: "fbLink", email: "fbEmail", pass: "fbPass", login: "fbLogin", reg: "fbRegister", google: "fbGoogle", links: "fbLinks", back: "fbBack" }))
      $(el).style.display = ids.includes(id) ? "" : "none";
  };
  const view = v => ($("fbRegister").textContent = v === "profile" ? "Đăng ký" : "Tạo tài khoản", show(v === "login" ? ["email", "pass", "login", "reg", "google", "links"] : v === "profile" ? ["name", "link", "reg", "back"] : ["back"]));
  view("login");

  function stopWatch() { if (unwatch) { unwatch(); unwatch = null; } }
  async function backToLogin(msg, ok, email) {
    stopWatch();
    window.QLHT_FB = false;
    try { ["qlht_token", "qlht_admin", "qlht_users"].forEach(k => sessionStorage.removeItem(k)); } catch (e) {}
    try { await A.signOut(auth); } catch (e) {}
    $("fbPass").value = ""; $("fbName").value = ""; $("fbLink").value = "";
    if (email) $("fbEmail").value = email;
    view("login"); say(msg || "", ok);
  }
  $("fbBack").addEventListener("click", () => backToLogin(""));

  // Đã duyệt: chạy tiếp luồng đăng nhập cũ với tên trong hồ sơ
  async function enter(cred, u, wsEarly) {
    stopWatch();
    const ten = String(u.ten || "").trim();
    if (!ten) return backToLogin("Hồ sơ của bạn chưa có họ tên. Nhờ quản trị vào trang Quản trị bấm ✏️ Sửa tên, rồi đăng nhập lại.", false, cred.user.email);
    const [ws, token] = await Promise.all([Promise.resolve(wsEarly).then(x => x || F.getDocs(F.collection(db, "workspaces"))), cred.user.getIdToken()]);
    // v1.0.97: tài khoản tạo trên Web IC3 có link app nhưng có thể chưa nằm trong "workspaces" -> tự thêm link của chính mình
    // (danh sách trống thì để trống, để còn đọc sheet Danh sách user như cũ)
    const list = ws.docs.map(d => d.data()), own = userLinks(u);
    if (list.length) own.forEach(x => { if (!list.some(w => w.link === x.link)) list.push({ ten, team: x.name, link: x.link }); });
    sessionStorage.setItem("qlht_users", JSON.stringify(list));
    sessionStorage.setItem("qlht_token", token);
    sessionStorage.setItem("qlht_admin", u.role === "admin" ? "1" : "");
    // Không hiện form nhập tên: tên lấy từ hồ sơ, chạy ngầm luồng kiểm tra Apps Script; lỗi (nếu có) hiện ngay trên khung đăng nhập
    lastEmail = cred.user.email;
    window.QLHT_FB = true; // báo cho login.js biết đây là đăng nhập quản lý (có token)
    say("⏳ Đang vào hệ thống...", true);
    $("loginName").value = ten;
    $("loginForm").requestSubmit();
  }
  let lastEmail = "";
  new MutationObserver(() => {
    if (!window.QLHT_FB) return; // đăng nhập giáo viên: lỗi hiện ngay trên form tên
    const t = $("loginMsg").textContent.trim();
    if (!t) return;
    $("loginMsg").textContent = "";
    backToLogin(t, false, lastEmail);
  }).observe($("loginMsg"), { childList: true, characterData: true, subtree: true });

  function notify(text) {
    try { if ("Notification" in window && Notification.permission === "granted") new Notification("Hệ thống quản lý học tập", { body: text }); } catch (e) {}
    const t0 = document.title; document.title = "🔔 " + text;
    setTimeout(() => { document.title = t0; }, 8000);
  }

  // Chờ duyệt: theo dõi hồ sơ theo thời gian thực. Duyệt xong -> báo và quay về màn hình đăng nhập
  function pending(cred, ref, status) {
    stopWatch(); view("pending");
    say((STATE[status] || STATE.pending) + (status === "pending" || !status ? " Trang sẽ tự báo ngay khi quản trị duyệt, bạn không cần tải lại." : ""));
    try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {}
    let last = status || "pending";
    const email = cred.user.email;
    unwatch = F.onSnapshot(ref, s => {
      const u = s.data();
      if (!u || u.status === last) return;
      last = u.status;
      if (u.status === "approved") {
        notify("Tài khoản của bạn đã được duyệt.");
        backToLogin("🎉 Tài khoản đã được quản trị duyệt. Hãy đăng nhập để vào hệ thống.", true, email);
      } else {
        say(STATE[u.status] || STATE.pending);
        if (u.status !== "pending") notify(STATE[u.status]);
      }
    }, e => say(errText(e)));
  }

  // Đã xác thực (email hoặc Google) nhưng chưa có hồ sơ: chỉ còn nhập họ tên và bấm Đăng ký
  let profileCred = null;
  function profile(cred, msg) {
    profileCred = cred;
    $("fbName").value = $("fbName").value || cred.user.displayName || "";
    view("profile");
    say(msg);
  }
  async function finish() {
    const cred = profileCred, ten = $("fbName").value.trim(), link = $("fbLink").value.trim();
    if (!ten) return say("Nhập họ và tên (đúng như tên được phân công).");
    if (link && !validLink(link)) return say("Link app phải có dạng https://script.google.com/macros/s/.../exec");
    say("⏳ Đang đăng ký...");
    try {
      await cred.user.reload();
      if (!cred.user.emailVerified) return say("Email chưa được xác minh. Bấm link trong thư đã gửi (xem cả Spam) rồi bấm Đăng ký lại.");
      await cred.user.getIdToken(true); // lấy token mới có email_verified = true
      const ref = F.doc(db, "users", cred.user.uid);
      await F.setDoc(ref, { email: cred.user.email, ten, link, role: "user", status: "pending", createdAt: F.serverTimestamp() });
      profileCred = null;
      pending(cred, ref, "pending");
    } catch (e) { say(errText(e)); }
  }

  // Sau khi đăng nhập/đăng ký thành công: tuỳ hồ sơ mà đi tiếp
  async function after(cred) {
    if (!cred.user.emailVerified) {
      try { await A.sendEmailVerification(cred.user); } catch (e) {}
      return profile(cred, "Đã gửi email xác minh tới " + cred.user.email + ". Bấm link trong thư (xem cả Spam), nhập họ tên rồi bấm Đăng ký.");
    }
    // v1.0.100: đọc danh sách workspace song song với hồ sơ (lỗi thì enter() đọc lại)
    const wsEarly = F.getDocs(F.collection(db, "workspaces")).catch(() => null);
    const ref = F.doc(db, "users", cred.user.uid), snap = await F.getDoc(ref);
    if (!snap.exists()) return profile(cred, "Nhập họ tên đúng như tên được phân công (quản lý điền thêm link app), rồi bấm Đăng ký.");
    const u = snap.data();
    if (u.status !== "approved") return pending(cred, ref, u.status);
    await enter(cred, u, wsEarly);
  }

  const strong = p => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

  async function run(register, google) {
    const email = $("fbEmail").value.trim(), pass = $("fbPass").value;
    if (!google && (!email || !pass)) return say(register ? "Nhập email và mật khẩu, rồi bấm Tạo tài khoản." : "Nhập email và mật khẩu.");
    if (register && !google && !strong(pass)) return say("Mật khẩu cần mạnh: ít nhất 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.");
    say("⏳ Đang kiểm tra...");
    try {
      const cred = google
        ? await A.signInWithPopup(auth, new A.GoogleAuthProvider().setCustomParameters({ prompt: "select_account" }))
        : register
        ? await A.createUserWithEmailAndPassword(auth, email, pass)
        : await A.signInWithEmailAndPassword(auth, email, pass);
      await after(cred);
    } catch (e) { say(errText(e)); }
  }
  $("fbForm").addEventListener("submit", ev => { ev.preventDefault(); run(false); });
  $("fbGoogle").addEventListener("click", () => run(false, true));
  $("fbRegister").addEventListener("click", () => profileCred ? finish() : run(true));
  $("fbForgot").addEventListener("click", async () => {
    try { await A.sendPasswordResetEmail(auth, $("fbEmail").value.trim()); say("Đã gửi email đặt lại mật khẩu (nếu email tồn tại)."); }
    catch (e) { say(errText(e)); }
  });
}

// chưa cấu hình Firebase: chỉ có form nhập tên (đã hiện sẵn)
