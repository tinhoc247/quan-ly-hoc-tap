import { firebaseConfig } from "./firebase-config.js";
const V = "https://www.gstatic.com/firebasejs/10.14.1/firebase-";
export const ready = !!firebaseConfig.apiKey;
export let A, F, auth, db;
if (ready) {
  const [appM, authM, fsM] = await Promise.all([import(V + "app.js"), import(V + "auth.js"), import(V + "firestore.js")]);
  const { initializeApp } = appM; A = authM; F = fsM;
  const app = initializeApp(firebaseConfig);
  // Không lưu đăng nhập Firebase trên máy (an toàn cho máy dùng chung, đăng xuất là hết)
  auth = A.initializeAuth(app, { persistence: A.inMemoryPersistence, popupRedirectResolver: A.browserPopupRedirectResolver });
  db = F.getFirestore(app);
}
export function errText(e) {
  const c = (e && e.code) || "";
  if (/invalid-credential|wrong-password|user-not-found/.test(c)) return "Email hoặc mật khẩu không đúng.";
  if (/email-already/.test(c)) return "Email này đã đăng ký, hãy bấm Đăng nhập.";
  if (/weak-password/.test(c)) return "Mật khẩu quá yếu, hãy dùng mật khẩu mạnh hơn.";
  if (/invalid-email/.test(c)) return "Email không hợp lệ.";
  if (/popup-blocked/.test(c)) return "Trình duyệt chặn cửa sổ đăng nhập, hãy cho phép popup rồi thử lại.";
  if (/popup-closed|cancelled-popup/.test(c)) return "Bạn đã đóng cửa sổ đăng nhập Google.";
  if (/unauthorized-domain/.test(c)) return "Tên miền này chưa được thêm vào Authorized domains.";
  return "Lỗi: " + (c || e.message);
}

// v1.0.98: 1 tài khoản nhiều link app. "link" = link chính (như cũ), "links" = [{ name, link }]
export const LINK_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
export function userLinks(u) {
  const out = [], seen = new Set();
  for (const x of [...((u && u.links) || []), { name: "", link: u && u.link }]) {
    const link = String(x.link || "").trim();
    if (LINK_RE.test(link) && !seen.has(link)) { seen.add(link); out.push({ name: String(x.name || "").trim(), link }); }
  }
  return out;
}
