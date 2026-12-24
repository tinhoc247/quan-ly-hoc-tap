import { ready, A, F, auth, db, errText } from "./fb.js";
const $ = id => document.getElementById(id);
const STATE = { pending: "Tài khoản đang chờ quản trị duyệt.", rejected: "Tài khoản đã bị từ chối.", disabled: "Tài khoản đã bị khoá." };
const say = (t, ok) => { const m = $("fbMsg"); m.textContent = t; m.style.color = ""; m.dataset.state = !t ? "" : /^Đang/.test(t) ? "wait" : ok ? "ok" : /chờ quản trị duyệt|Đã gửi email xác minh|Nhập họ tên đúng/.test(t) ? "info" : "error"; };
let unwatch = null;

if (ready) {
  $("fbVer").textContent = "Phiên bản web v" + window.WEB_VERSION;
  // v1.0.90: mặc định hiện form giáo viên (chỉ gõ tên, như v1.0.79); quản lý bấm liên kết để đăng nhập bằng tài khoản
  $("toMgr").disabled = false;
  const role = r => { $("loginCard").dataset.role = r; $("toMgr").setAttribute("aria-pressed", r === "manager"); $("fbToTeacher").setAttribute("aria-pressed", r === "teacher"); };
  const head = (t, d) => { $("cardTitle").textContent = t; $("cardSub").textContent = d; };
  const toMgr = () => { role("manager"); $("loginForm").style.display = "none"; $("fbForm").style.display = ""; view("login"); say(""); };
  const toTeacher = () => { role("teacher"); stopWatch(); $("fbForm").style.display = "none"; $("loginForm").style.display = ""; head("Đăng nhập", "Giáo viên nhập họ tên được phân công để vào điểm danh và xem điểm."); setTimeout(() => $("loginName").focus(), 50); };
  $("toMgr").addEventListener("click", ev => { ev.preventDefault(); toMgr(); });
  $("fbToTeacher").addEventListener("click", toTeacher);

  // Ba màn hình của khung đăng nhập:
  //  login   : email, mật khẩu, Đăng nhập / Đăng ký / Google
  //  profile : đã xác thực xong, chỉ còn họ tên (+ link) và nút Đăng ký
  //  pending : chờ quản trị duyệt (chỉ có thông báo và nút quay lại)
  const FIELDS = { name: "fldName", link: "fldLink", email: "fldEmail", pass: "fldPass", login: "fbLogin", reg: "fbRegister", google: "fbGoogle", links: "fbLinks", back: "fbBack", or: "fbOr", toReg: "fbSwapReg", toLogin: "fbSwapLogin" };
  const show = ids => { for (const [id, el] of Object.entries(FIELDS)) $(el).style.display = ids.includes(id) ? "" : "none"; };
  const HEAD = {
    login: ["Đăng nhập quản lý", "Dùng tài khoản email đã được quản trị duyệt."],
    register: ["Tạo tài khoản", "Tài khoản mới cần được quản trị duyệt trước khi vào hệ thống."],
    profile: ["Hoàn tất đăng ký", "Chỉ còn bước xác nhận họ tên."],
    pending: ["Đang chờ duyệt", "Trang sẽ tự báo khi quản trị duyệt xong."]
  };
  const LAYOUT = {
    login: ["email", "pass", "login", "links", "or", "google", "toReg"],
    register: ["name", "email", "pass", "reg", "or", "google", "toLogin"],
    profile: ["name", "link", "reg", "back"],
    pending: ["back"]
  };
  let mode = "login";
  const view = v => {
    mode = v;
    show(LAYOUT[v]);
    if ($("loginCard").dataset.role === "manager") head(HEAD[v][0], HEAD[v][1]);
    $("fbPass").autocomplete = v === "register" ? "new-password" : "current-password";
    $("fbPass").placeholder = v === "register" ? "Từ 8 ký tự, có chữ hoa, số, ký hiệu" : "Tối thiểu 8 ký tự";
    $("fbRegister").textContent = v === "profile" ? "Hoàn tất đăng ký" : "Tạo tài khoản";
  };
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
  async function enter(cred, u) {
    stopWatch();
    const ten = String(u.ten || "").trim();
    if (!ten) return backToLogin("Hồ sơ của bạn chưa có họ tên. Nhờ quản trị vào trang Quản trị bấm ✏️ Sửa tên, rồi đăng nhập lại.", false, cred.user.email);
    const [ws, token] = await Promise.all([F.getDocs(F.collection(db, "workspaces")), cred.user.getIdToken()]);
    sessionStorage.setItem("qlht_users", JSON.stringify(ws.docs.map(d => d.data())));
    sessionStorage.setItem("qlht_token", token);
    sessionStorage.setItem("qlht_admin", u.role === "admin" ? "1" : "");
    // Không hiện form nhập tên: tên lấy từ hồ sơ, chạy ngầm luồng kiểm tra Apps Script; lỗi (nếu có) hiện ngay trên khung đăng nhập
    lastEmail = cred.user.email;
    window.QLHT_FB = true; // báo cho login.js biết đây là đăng nhập quản lý (có token)
    say("Đang vào hệ thống...", true);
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
        backToLogin("Tài khoản đã được quản trị duyệt. Hãy đăng nhập để vào hệ thống.", true, email);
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
    say("Đang đăng ký...");
    try {
      await cred.user.reload();
      if (!cred.user.emailVerified) return say("Email chưa được xác minh. Bấm link trong thư đã gửi (xem cả Spam) rồi bấm Hoàn tất đăng ký lại.");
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
      return profile(cred, "Đã gửi email xác minh tới " + cred.user.email + ". Bấm link trong thư (xem cả Spam), nhập họ tên rồi bấm Hoàn tất đăng ký.");
    }
    const ref = F.doc(db, "users", cred.user.uid), snap = await F.getDoc(ref);
    if (!snap.exists()) return profile(cred, "Nhập họ tên đúng như tên được phân công (quản lý điền thêm link app), rồi bấm Hoàn tất đăng ký.");
    const u = snap.data();
    if (u.status !== "approved") return pending(cred, ref, u.status);
    await enter(cred, u);
  }

  const strong = p => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

  async function run(register, google) {
    const email = $("fbEmail").value.trim(), pass = $("fbPass").value;
    if (!google && (!email || !pass)) return say("Nhập email và mật khẩu.");
    if (register && !google && !strong(pass)) return say("Mật khẩu cần mạnh: ít nhất 8 ký tự, có chữ hoa, chữ thường, số và ký tự đặc biệt.");
    say("Đang kiểm tra...");
    try {
      const cred = google
        ? await A.signInWithPopup(auth, new A.GoogleAuthProvider().setCustomParameters({ prompt: "select_account" }))
        : register
        ? await A.createUserWithEmailAndPassword(auth, email, pass)
        : await A.signInWithEmailAndPassword(auth, email, pass);
      await after(cred);
    } catch (e) { say(errText(e)); }
  }
  $("fbForm").addEventListener("submit", ev => {
    ev.preventDefault();
    if (mode === "login") run(false);
    else if (mode === "register" || mode === "profile") $("fbRegister").click();
  });
  $("fbGoogle").addEventListener("click", () => run(false, true));
  $("fbRegister").addEventListener("click", () => {
    if (profileCred) return finish();
    if (!$("fbName").value.trim()) return say("Nhập họ và tên (đúng như tên được phân công).");
    run(true);
  });
  $("fbToReg").addEventListener("click", () => { say(""); view("register"); $("fbName").focus(); });
  $("fbToLogin").addEventListener("click", () => { say(""); view("login"); $("fbEmail").focus(); });
  $("fbForgot").addEventListener("click", async () => {
    if (!$("fbEmail").value.trim()) return say("Nhập email trước, rồi bấm Quên mật khẩu.");
    try { await A.sendPasswordResetEmail(auth, $("fbEmail").value.trim()); say("Đã gửi email đặt lại mật khẩu (nếu email tồn tại)."); }
    catch (e) { say(errText(e)); }
  });
}

// chưa cấu hình Firebase: chỉ có form nhập tên (đã hiện sẵn)
