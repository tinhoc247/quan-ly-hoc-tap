# Hệ thống quản lý học tập — bản độc lập, đăng nhập bằng tên

Mỗi chức năng là **một trang riêng** (một file HTML), dùng chung phần đăng nhập, thanh điều hướng và trợ lý:

```
index.html             ← đăng nhập (vào đầu tiên; đăng nhập xong chuyển tới trang đang mở dở hoặc Xem điểm)
ket-qua.html           ← 📊 Xem điểm (chọn trường / lớp, bộ lọc, bảng điểm, chi tiết học sinh, xuất Excel / CSV)
quan-ly-hoc-sinh.html  ← 👩‍🎓 Quản lý học sinh (chỉ Quản lý)
ban-giao-lop.html      ← 🧑‍🏫 Bàn giao lớp (chỉ Quản lý)
diem-danh.html         ← 📋 Điểm danh
nhat-ky-nhan-lop.html  ← 📒 Nhật ký nhận lớp / trả lớp
tai-lieu.html          ← 📚 Tài liệu
css/                   ← kiểu dáng
  base.css            biến màu, nút, ô nhập
  table.css           bảng kết quả, cột cố định, bộ lọc
  components.css      huy hiệu, ghi chú, hộp thoại, khung xem tài liệu, thẻ trang
  login.css           màn hình đăng nhập
  layout.css          bố cục header + thanh điều hướng + nội dung, responsive
  assign.css          trang Bàn giao lớp
  attendance.css      trang Điểm danh
  handover.css        trang Nhật ký nhận lớp
  chatbot.css         chatbox trợ giúp
js/                   ← code chạy trên trình duyệt
  Dùng chung (mọi trang):
    config.js         hằng số, trạng thái dùng chung
    util.js           hàm tiện ích, hộp thoại “Chú ý”, so sánh phiên bản
    api.js            gọi Apps Script
    auth.js           phiên đăng nhập, vai trò, đăng xuất
    shell.js          tiêu đề + thanh điều hướng + chatbox; trang chỉ-Quản-lý chặn giáo viên
    chatbot.js        chatbox trợ giúp (bộ câu hỏi có sẵn)
    main.js           khởi động (luôn nạp cuối; chưa đăng nhập thì về index.html)
  Dùng cho trang có chọn trường / lớp (Xem điểm, Quản lý học sinh, Điểm danh, Nhật ký):
    schools.js        chọn trường, lớp, tải dữ liệu lớp, tự cập nhật (chỉ trang Xem điểm)
  Riêng từng trang:
    login.js          index.html — đăng nhập (đọc sheet Danh sách user)
    results.js        ket-qua.html — bảng kết quả, bộ lọc, chi tiết học sinh
    manage.js         quan-ly-hoc-sinh.html
    manage-import.js  quan-ly-hoc-sinh.html — nhập danh sách học sinh từ Excel / CSV (file mẫu, xem trước, xác nhận)
    xlsx-lite.js      đọc / ghi file .xlsx và đọc .csv ngay trên trình duyệt (không cần thư viện ngoài)
    assign.js         ban-giao-lop.html
    attendance.js, attendance-edit.js, attendance-export.js   diem-danh.html
    handover.js       nhat-ky-nhan-lop.html
    docs.js           tai-lieu.html (kèm khung xem tài liệu ngay trong hệ thống)
```
Mỗi trang chỉ nạp đúng CSS/JS của mình (xem cuối từng file `.html`). Trang nào cần chọn lớp thì có thanh **Trường / Lớp** riêng; lựa chọn gần nhất được nhớ nên chuyển trang vẫn giữ nguyên lớp. Địa chỉ gõ thẳng một trang khi chưa đăng nhập sẽ chuyển về `index.html` rồi quay lại đúng trang đó sau khi đăng nhập; giáo viên mở trang chỉ-Quản-lý sẽ được báo rõ.

apps-script/          ← code dán vào Apps Script của từng user
  Config.gs  SidLog.gs  Utils.gs  Inbox.gs  Router.gs  SheetSchema.gs
  Sort.gs  Duplicates.gs  Roster.gs  Assign.gs  Attendance.gs  AttendanceGrid.gs  Auth.gs  ApiRouter.gs  Substitute.gs  Docs.gs
```
Giữ nguyên cấu trúc thư mục `css/`, `js/` cạnh các file `.html` khi đưa lên web; địa chỉ vào hệ thống là `index.html`. Trong Apps Script: tạo mỗi file `.gs` bằng dấu **+ → Script**, đặt đúng tên rồi dán nội dung (14 file; thứ tự không quan trọng). Xóa `Code.gs` cũ để không bị trùng hàm.

## Đăng nhập & quyền
Nhập **họ tên** (không phân biệt hoa/thường/dấu). App đọc sheet **Danh sách user** (cột Tên + Link), rồi hỏi Apps Script xem tên đó là ai:

| Tên | Vai trò | Quyền |
|---|---|---|
| Tên ở dòng có Link = link Apps Script đó | **Quản lý** | Xem điểm, thêm/sửa/xóa học sinh, đặt giáo viên phụ trách, điểm danh |
| Tên ở cột **Giáo viên phụ trách** của `_HOC_SINH` | **Giáo viên** | Chỉ xem + điểm danh, **chỉ lớp mình phụ trách** |

Không có thao tác nào sửa điểm. Cột "Giáo viên phụ trách" có thể ghi nhiều người, cách nhau `,` `;` `/`. Giáo viên có mặt ở nhiều Sheet thì có ô chọn Sheet.
Sửa sheet Danh sách user là có hiệu lực ngay ở lần đăng nhập sau (Apps Script lưu tạm 1 phút).

## Chatbox trợ giúp
Sau khi đăng nhập, góc dưới bên phải có nút tròn **💬** (nổi nhẹ để dễ thấy). **Kéo nút đi bất cứ đâu** nếu nó che nút khác — app nhớ vị trí; bấm (không kéo) để mở/đóng; khung chat tự mở về phía còn nhiều chỗ trống và không che nút. Đang chọn nút thì phím mũi tên cũng di chuyển được. Gõ câu hỏi về cách sử dụng (có dấu hoặc không dấu) hoặc bấm các gợi ý có sẵn: đăng nhập, xem điểm, ý nghĩa màu/cột, bộ lọc, điểm danh, phân công, nhật ký nhận lớp, cập nhật Apps Script, lỗi thường gặp…
- Câu trả lời **phụ thuộc vai trò**: giáo viên hỏi tính năng của quản lý sẽ được báo là chỉ dành cho Quản lý.
- Câu hỏi **ngoài phạm vi** (hoặc cần tra cứu dữ liệu cụ thể của học sinh/giáo viên) sẽ được lịch sự từ chối và gợi ý các chủ đề hỗ trợ được.
- Chatbox chạy hoàn toàn trên trình duyệt, trả lời theo bộ nội dung viết sẵn (không phải AI tự do) và không gửi nội dung chat đi đâu. Không cần cập nhật Apps Script.
- Muốn bổ sung câu trả lời: thêm một mục vào mảng `CHAT_KB` ở đầu `js/chatbot.js` (id, tiêu đề `t`, từ khóa `k`, câu trả lời `a`). Khi nâng phiên bản Code.gs, sửa luôn `CHAT_LATEST_VER`.

## Nhật ký nhận lớp / trả lớp (Code.gs v1.0.9)
**Quản lý ghi nhận**, giáo viên chỉ xem. Bấm **📒 Nhật ký nhận lớp** trên thanh điều hướng (trang riêng). Nếu đã chọn trường + lớp ở thanh phía trên thì ghi nhận được cho lớp đó; tick **Xem tất cả lớp** để xem nhật ký của mọi lớp.
- **Nhận lớp**: quản lý chọn/gõ tên giáo viên → **✅ Nhận lớp**. Ô *Thời gian* để trống = giờ hiện tại (giờ Việt Nam, lấy từ máy chủ); muốn ghi bù thì chọn giờ (không được ở tương lai). Có ô ghi chú tùy chọn (VD: dạy thay).
- **Trả lớp**: bấm **↩ Trả lớp** ở dòng “Đang nhận lớp” → ghi giờ trả và tính thời lượng (giờ trả không được trước giờ nhận).
- Một giáo viên không thể nhận lại lớp khi chưa trả lớp trước đó.
- Sửa giờ / ghi chú bằng ✎, xóa lượt bằng ✕. **Quản lý** còn có thể tick ô vuông đầu dòng rồi **🗑 Xóa đã chọn**, hoặc **🗑 Xóa tất cả** (của lớp đang xem, hoặc mọi lớp nếu đang xem tất cả).
- **Tự ghi từ phân công (v1.0.9)**: khi quản lý **phân công** giáo viên vào lớp → tự ghi *nhận lớp*; **gỡ** giáo viên / **đổi sang giáo viên khác** / chọn **Thay thế** → tự ghi *trả lớp* cho người cũ (và *nhận lớp* cho người mới). **Sửa tên** giáo viên thì đổi tên trong cả nhật ký. Dòng tự ghi có ghi chú “Tự ghi từ phân công”.
- **🔄 Đồng bộ từ phân công**: tạo lượt “đang nhận lớp” (giờ hiện tại) cho các giáo viên đã được phân công từ trước mà nhật ký chưa có. Chỉ thêm, không tự đóng lượt nào; dùng 1 lần sau khi nâng lên v1.0.9.
- **Giáo viên** chỉ xem được nhật ký các lớp mình phụ trách, không có nút ghi/sửa/xóa.
- Dữ liệu lưu ở sheet `_NHAT_KY_LOP` (tự tạo): Mã, Trường, Lớp, Giáo viên, Nhận lớp, Trả lớp, Ghi chú, Người ghi. Dòng có cột *Trả lớp* trống nghĩa là đang nhận lớp.
- Cần dán `Code.gs` mới vào Apps Script rồi **Deploy → New version** (như bước cài đặt dưới).

## Phân công giáo viên (Code.gs v1.0.7)
Quản lý bấm **🧑‍🏫 Bàn giao lớp** trên thanh điều hướng (trang riêng) → nhập/chọn tên giáo viên → **tích chọn lớp** (có thể tích cả trường bằng ô ở đầu mỗi trường, hoặc lọc bằng ô tìm kiếm) → **Lưu phân công**.
- Lớp được tích: thêm giáo viên vào cột *Giáo viên phụ trách* (giữ nguyên các giáo viên khác của lớp).
- Lớp bỏ tích: gỡ giáo viên đó khỏi lớp (giữ nguyên giáo viên khác).
- Lớp chưa có học sinh trong `_HOC_SINH` (chỉ có trong sheet kết quả) vẫn tích được: giáo viên được lưu ở sheet `_PHAN_CONG` (tự tạo, cột Trường / Lớp / Giáo viên).
- Gõ tên giáo viên đã có thì các lớp của người đó tự được tích sẵn để sửa.
- **Không ghi trùng**: một giáo viên không bao giờ xuất hiện 2 lần ở cùng một lớp (so tên không phân biệt hoa/thường/dấu: `nguyen van a` = `Nguyễn Văn A`). Mỗi lần chỉ nhập 1 giáo viên, không dùng dấu `,` `;` `/`.
- **Lớp đã có giáo viên khác**: khi lưu sẽ hiện hộp cảnh báo, chọn **Thay thế giáo viên cũ** (lớp chỉ còn giáo viên mới) hoặc **Thêm** (lớp có nhiều giáo viên) hoặc **Hủy**.
- **Sửa / xóa phân công**: tab **📝 Đã phân công (sửa / xóa)** liệt kê từng giáo viên và các lớp của họ. ✎ cạnh tên giáo viên = sửa tên (áp dụng mọi lớp); ✎ cạnh một lớp = đổi lớp đó sang giáo viên khác; ✕ = gỡ khỏi lớp; **🗑 Gỡ hết** = gỡ giáo viên khỏi mọi lớp. Có hiệu lực ngay.
- Cần dán `Code.gs` mới vào Apps Script rồi **Deploy → New version** (như bước cài đặt dưới).

## Điểm danh: sửa ngày sinh + kéo / sao chép hàng Bài dạy (Code.gs v1.0.19)
Cập nhật `Roster.gs`, `Config.gs`, `ApiRouter.gs` (hoặc dán lại `Code-gop-1-file.gs.txt`) → Deploy → New version; đưa lại `ket-qua.html`, `css/`, `js/` (có thêm `js/attendance-edit.js`).
- **Ngày sinh** (Quản lý và Giáo viên): bấm vào ô ngày sinh để gõ, Enter / Tab chuyển xuống học sinh kế, Esc hủy. Lưu ngay vào sheet `_HOC_SINH` (không cần bấm 💾). Gõ liền `25032015` sẽ tự thành `25/03/2015`. Giáo viên chỉ sửa được học sinh thuộc lớp mình.
- **Bài dạy** (chỉ Quản lý; **Họ tên GV** tự theo ngày dạy được phân công: giáo viên dạy thay đang có hiệu lực ở ngày đó, nếu không thì giáo viên phụ trách lớp; đổi phân công / dạy thay thì tên đổi theo, không sửa tay): bấm hoặc kéo để chọn vùng; kéo ô vuông nhỏ ở góc để điền tiếp; kéo vùng đang chọn để di chuyển (giữ Ctrl = sao chép); Ctrl+C / X / V (dán được từ Excel), Ctrl+D / Ctrl+R, Delete, Ctrl+Z; bấm đúp hoặc gõ thẳng để sửa; chuột phải có menu.
- Mọi thông báo của hệ thống đều có tiêu đề **Chú ý**.

## Tài liệu (Code.gs v1.0.18)
Thêm file `Docs.gs` vào Apps Script (hoặc dán lại toàn bộ `Code-gop-1-file.gs.txt`), cập nhật `Config.gs`, `ApiRouter.gs` → Deploy → New version. Cần cập nhật cả `ket-qua.html`, `css/components.css`, `js/` (có thêm `docs.js`).
- Nút **📚 Tài liệu** trên thanh menu: **Quản lý** nhập tiêu đề + link https rồi bấm **＋ Thêm**; có ✎ sửa, 🗑 xóa. **Giáo viên** chỉ xem danh sách và bấm **👁 Xem**.
- Bấm **Xem** thì tài liệu mở ngay trong hệ thống (toàn màn hình, Esc để đóng). Tự đổi link Google Sheets / Docs / Slides / Forms / Drive / YouTube sang dạng nhúng được; luôn có liên kết **↗ Mở trong tab mới** phòng khi trang web không cho nhúng.
- Link Google cần chia sẻ "Bất kỳ ai có đường liên kết – Người xem" (hoặc người xem đã đăng nhập Google có quyền).
- Dữ liệu lưu ở sheet `_TAI_LIEU` (tự tạo ở lần thêm đầu tiên); mỗi Google Sheet kết quả (workspace) có danh sách riêng.

### Phân quyền xem từng tài liệu (Code.gs v1.0.20)
- Cần dán lại `Docs.gs`, `ApiRouter.gs`, `Config.gs` (hoặc toàn bộ `Code-gop-1-file.gs.txt`) → Deploy → New version; đưa lại `tai-lieu.html`, `css/components.css`, `js/docs.js`.
- Quản lý bấm **👥** ở mỗi tài liệu (hoặc nút **👥 Mọi giáo viên** khi thêm mới) để tích giáo viên được xem. **Không tích ai = mọi giáo viên đều xem.**
- Tên người xem lưu ở cột F "Người xem" của sheet `_TAI_LIEU`. Apps Script chỉ gửi link cho giáo viên có tên trong danh sách, nên giáo viên khác không thấy tài liệu trong hệ thống.
- Lưu ý: đây là phân quyền trong hệ thống. Nếu file Google để chế độ "Bất kỳ ai có đường liên kết" thì ai đã có link vẫn mở được; muốn chặn tuyệt đối, hãy đặt quyền chia sẻ ngay trong Google Drive.
- Nút **👁 Xem** mở tài liệu trong tab mới.

### Ghi chú / Thông báo (Code.gs v1.0.21)
- Thêm file `Notes.gs` vào Apps Script (hoặc dán lại toàn bộ `Code-gop-1-file.gs.txt`), cập nhật `ApiRouter.gs`, `Config.gs` → Deploy → New version. Đưa lại `tai-lieu.html`, `css/components.css`, `js/docs.js`, `js/notes.js` (file mới).
- Ngay dưới danh sách tài liệu có khối **📝 Ghi chú / Thông báo**. **Quản lý** bấm **＋ Soạn ghi chú**: nhập tiêu đề, soạn nội dung (đậm, nghiêng, màu chữ, tô nền, danh sách, căn lề, link) hoặc **dán (Ctrl+V) từ Word, Google Docs, trang web** — giữ được chữ đậm, màu, bảng, link; ảnh và mã lạ bị loại bỏ.
- Nút **👥** chọn giáo viên nhận (không chọn ai = mọi giáo viên). Giáo viên chỉ thấy ghi chú gửi cho mình, mới nhất ở trên. Quản lý có ✎ sửa, 🗑 xóa.
- Dữ liệu lưu ở sheet `_GHI_CHU` (tối đa 45.000 ký tự mỗi ghi chú). Lưu ý: ghi chú không nên chứa mật khẩu quan trọng nếu không cần, vì quản lý có thể xem toàn bộ sheet.


### Tải nhanh trang Tài liệu (Code.gs v1.0.22)
- Dán lại `Notes.gs`, `ApiRouter.gs`, `Config.gs` (hoặc toàn bộ `Code-gop-1-file.gs.txt`) → Deploy → New version; đưa lại `js/api.js`, `js/docs.js`, `js/notes.js`.
- Trang Tài liệu chỉ gọi Apps Script 1 lần (`appDocsNotesGet`) thay vì 2 lần, và hiện ngay dữ liệu lần trước (lưu trong trình duyệt) rồi mới cập nhật ngầm. Chưa cập nhật Apps Script thì trang vẫn chạy như cũ.

### Mỗi tài khoản chỉ dùng ở 1 nơi (Code.gs v1.0.23)
- Thêm file `Session.gs` vào Apps Script (hoặc dán lại toàn bộ `Code-gop-1-file.gs.txt`), cập nhật `ApiRouter.gs`, `Config.gs` → Deploy → New version. Đưa lại `js/api.js`, `js/auth.js`, `js/login.js`, `js/shell.js`.
- Đăng nhập mới sẽ **đăng xuất phiên cũ** của cùng tên (cả Quản lý và Giáo viên, ở thiết bị hoặc tab khác). Phiên bị đá thấy thông báo "Tài khoản này vừa được đăng nhập ở nơi khác" trong tối đa khoảng 45 giây (hoặc ngay khi thao tác).
- Mã phiên lưu trong Script Properties (khóa `SESS_<tên>`); muốn cho một người vào lại ngay, chỉ cần họ đăng nhập lại. Chưa cập nhật Apps Script thì mọi thứ chạy như cũ, không chống trùng.

## Nhập danh sách học sinh từ Excel (Code.gs v1.0.25 + giao diện v1.0.60)
Chỉ **Quản lý**, tại trang **👩‍🎓 Quản lý học sinh**, thẻ **📥 Nhập danh sách học sinh từ Excel**.
1. **⬇ Tải file mẫu** → `Mau-nhap-hoc-sinh.xlsx` gồm 3 sheet: **Học sinh** (5 cột đúng thứ tự của sheet `_HOC_SINH`: *Mã số HS · Họ tên · Ngày sinh · Trường · Lớp*, các cột đã đặt định dạng Văn bản để Excel không tự đổi ngày; nếu đang chọn trường / lớp thì cột Trường, Lớp được điền sẵn 60 dòng), **Hướng dẫn**, **Danh mục** (tên các trường và lớp đang có để gõ cho khớp). Hệ thống **bỏ qua hàng ẩn và cột ẩn** trong file (đừng ẩn cột bắt buộc như Mã số HS / Họ tên).
2. **📂 Chọn file…** (hoặc kéo thả vào thẻ): nhận `.xlsx` hoặc `.csv` (UTF-8). File `.xls` cũ: mở bằng Excel → Lưu thành `.xlsx`. Ô ngày sinh dạng ngày của Excel được đổi thành `dd/mm/yyyy`. Trường hoặc Lớp để trống = lấy trường / lớp đang chọn trên trang.
3. **Xem trước:** máy chủ kiểm tra từng dòng (chưa ghi gì) và báo *Mới / Cập nhật / Không đổi / Bỏ qua / Lỗi*, cảnh báo trường hoặc lớp chưa có trong hệ thống. Dòng lỗi (thiếu mã / tên / trường / lớp, ngày sinh sai, trùng mã trong file…) được xếp lên đầu và **không** được nhập.
4. **✅ Xác nhận nhập** → ghi 1 lượt vào `_HOC_SINH`. Trùng *Mã số HS + Trường* với học sinh đã có: chọn **Cập nhật thông tin** (ngày sinh để trống thì giữ ngày sinh cũ) hoặc **Bỏ qua, giữ nguyên**. Học sinh mới vào lớp đã có giáo viên sẽ tự thuộc giáo viên đó. Chỉ thêm / cập nhật, **không xóa** ai và không đụng tới điểm. Tối đa 2000 dòng mỗi lần.
- **Cập nhật:** thay `apps-script/` (hoặc dán lại `Code-gop-1-file.gs.txt`) rồi **Deploy → New version**; thêm web các file `js/xlsx-lite.js`, `js/manage-import.js`, và sửa `quan-ly-hoc-sinh.html`, `css/components.css`, `js/chatbot.js`, `js/config.js`. Nếu quên cập nhật Apps Script, trang sẽ báo “Apps Script đang chạy bản cũ…”.

## Bản v1.0.11
Thêm file `Substitute.gs` vào Apps Script (hoặc dán lại toàn bộ `Code-gop-1-file.gs.txt`) → Deploy → New version.
- Điểm danh toàn màn hình: kéo chọn vùng, Ctrl+C/X/V/Z, chuột phải, bấm số tiết để xóa cột (quản lý), **+ Thêm cột** (luôn thêm ở cuối).
- **👥 Dạy thay**: quản lý chọn giáo viên và khoảng ngày; trong thời gian đó người dạy thay đăng nhập bằng tên, xem và điểm danh lớp, hết hạn tự mất quyền.

## Bản v1.0.12
Cập nhật `Config.gs`, `Substitute.gs` (hoặc file gộp) → Deploy → New version → đăng nhập lại.
- Phân công: tích **Dạy thay**, chọn ngày, tích lớp → cấp quyền tạm thời, không đổi giáo viên chính.
- Điểm danh: kéo vùng chọn để di chuyển (Ctrl = sao chép), kéo ô vuông để điền; Ctrl+D / Ctrl+R / Ctrl+A.

## Cập nhật giao diện: xuất file điểm danh & quản lý toàn quyền cột (chỉ sửa phần web, không cần đổi Apps Script)
Thay các file `ket-qua.html`, `js/attendance.js` và thêm file mới `js/attendance-export.js`.
- **⬇ Xuất file** (cả Quản lý và Giáo viên): trong bảng điểm danh bấm nút → chọn **Excel (.xlsx)** hoặc **CSV (.csv)**. File gồm tên trường/lớp, GV phụ trách, sĩ số, thứ/ngày/giáo viên/bài dạy/hoàn thành từng tiết, danh sách học sinh với các ô x / V / NL / Mới, ghi chú, các cột tự thêm và dòng tổng Có mặt / Vắng. Xuất đúng những gì đang hiện trên màn hình (kể cả thay đổi chưa lưu). Giáo viên chỉ xuất được lớp mình phụ trách.
- **Quản lý toàn quyền với cột / hàng** (giáo viên giữ nguyên quyền cũ):
  - Chuột phải (hoặc bấm) số tiết: **chèn cột tiết bên trái / bên phải**, xóa cột tiết (các tiết sau tự dồn), xóa nội dung cột.
  - Bấm tên cột tự đặt: đổi tên, xóa, **chèn cột bên trái / bên phải** (vị trí bất kỳ, không còn bị dồn về cuối), xóa nội dung cột nhưng giữ cột.
  - **+ Thêm cột**: chọn thêm cột chữ hoặc thêm 1 cột tiết ở cuối.
  - Chuột phải vào ô: **Xóa dữ liệu của học sinh đang chọn** (xóa cả hàng điểm danh, ghi chú, cột tự thêm). Có thể Ctrl+Z trước khi lưu.
  - Sửa Ngày / Giáo viên / Bài dạy từng tiết (bấm đúp) như cũ.

## Cập nhật giao diện: "Bàn giao lớp"
Thay `ket-qua.html`, `js/assign.js`, `js/chatbot.js`, `js/handover.js`, `js/auth.js` (không cần đổi Apps Script).
- Màn *Phân công giáo viên* đổi tên thành **🧑‍🏫 Bàn giao lớp**; nút lưu đổi thành **✅ Xác nhận**; tab thứ hai là **Đã bàn giao (sửa / xóa)**.
- Chọn **Trường** bằng danh sách thả xuống, bên dưới chỉ hiện **các lớp của trường đó** để tích (hoặc **Chọn cả trường / Bỏ chọn trường**). Đổi sang trường khác vẫn giữ các lớp đã tích; mỗi trường trong danh sách cho biết đã chọn bao nhiêu lớp, và có dòng tổng số lớp đã chọn.

## Cập nhật giao diện: Xem điểm
Thay `ket-qua.html`, `js/config.js`, `js/results.js`, `js/chatbot.js`, `css/table.css` (không cần đổi Apps Script).
- Mỗi bài vẫn 6 cột nhưng xếp lại: **Điểm mới nhất** (điểm lần làm cuối, tô nổi bật màu chàm, chữ đậm) → Điểm cao nhất → Xếp loại → Kết quả → Số lần làm → Thời gian làm cuối.
- Điểm chỉ hiện số điểm, bỏ phần "/1000" (vd 726/1000 → 726).
- Mặc định hiện **10 dòng / trang** (vẫn đổi được ở ô *Số dòng / trang*).
- Cỡ chữ bảng điểm tăng thêm 1 (13 → 14px; hàng tiêu đề phụ 12 → 13px).

## Cập nhật giao diện: bớt thanh cuộn
Thay `css/layout.css`, `css/handover.css`, `js/results.js`.
- Xem điểm: bảng trải kín khung: với số dòng cố định (10, 15, 20, 30) chiều cao mỗi hàng tự chia để lấp đầy khung (tối thiểu 30px, tối đa 72px), nên không còn khoảng trống bên dưới và không có thanh cuộn dọc khi đủ chỗ. Nếu màn hình quá thấp hoặc chọn Tất cả thì vẫn cuộn.
- Nhật ký nhận lớp: cột ô tích thu nhỏ vừa đủ, bảng vừa khung hộp thoại, không còn thanh cuộn ngang.

## Cập nhật giao diện: tự động lưu điểm danh
Thay `ket-qua.html`, `css/attendance.css`, `js/attendance.js`.
- Cạnh nút **💾 Lưu** có **công tắc gạt Tự động lưu** (Tắt / Bật) (cả Quản lý và Giáo viên). **Tắt** (mặc định) = lưu thủ công bằng 💾 hoặc Ctrl+S như cũ. **Bật** = sau khi sửa khoảng 1,5 giây (không đang gõ trong ô) bảng tự lưu, thanh trạng thái báo "Sẽ tự lưu…" rồi "Đã lưu lúc…". Lựa chọn được nhớ trên máy đang dùng.
- Đóng bảng khi đang bật tự lưu và còn thay đổi: tự lưu rồi mới đóng. Lỗi mạng / lỗi lưu thì báo đỏ, không tự thử lại liên tục; sửa tiếp hoặc bấm 💾 để lưu lại.

## Điểm danh theo mẫu bảng (Code.gs v1.0.6)
Bấm **📋 Điểm danh** (trang riêng) → chọn trường + lớp (lần sau tự mở lớp gần nhất; đổi lớp ngay trong bảng) → bảng hiện ra: mỗi **cột là một tiết**, mỗi **hàng là một học sinh**.
- **Ngày dạy**: bấm vào ô *Ngày* của tiết → chọn ngày. *Thứ* tự tính, *Họ tên GV* tự điền tên giáo viên.
- **Ghi vào ô**: bấm ô để đổi theo vòng *trống → x (có mặt) → V (vắng) → NL (nghỉ luôn) → Mới (HS mới)*. Hoặc chọn ô rồi gõ `x`, `v`, `n`, `m`, `Delete` (xóa), phím mũi tên để di chuyển.
- Nút **x** nhỏ dưới mỗi tiết: điền x cho mọi ô còn trống của tiết đó (bỏ qua học sinh đã NL ở tiết trước).
- Tick **Đã hoàn thành** khi dạy xong tiết (cột chuyển màu xanh lá).
- **Ghi chú** từng học sinh sửa trực tiếp trong ô. Cuối bảng có số **Có mặt / Vắng** từng tiết; **Sĩ số** không tính học sinh NL.
- **Bài dạy** (khu vực màu xanh) chỉ **Quản lý** sửa: bấm đúp vào ô *Bài dạy*. Giáo viên không sửa được.
- Bấm **💾 Lưu điểm danh** (hoặc Ctrl+S). Mặc định hiện 20 tiết, bấm **➕ Thêm 5 tiết** khi cần.
- Dữ liệu lưu ở 2 sheet tự tạo: `_DD_BUOI` (thông tin từng tiết) và `_DD_O` (các ô x/V/NL/Mới và ghi chú). Sheet `_DIEM_DANH` của bản điểm danh theo ngày cũ không còn được dùng (dữ liệu cũ vẫn nằm đó, không bị xóa).

## Cách cập nhật Apps Script (làm cho TỪNG Google Sheet kết quả)
**Cách A — dán 1 file (nhanh nhất):**
1. Mở Google Sheet → **Extensions → Apps Script**.
2. Bên trái, mở `Code.gs` cũ → chọn hết (Ctrl+A) → xóa.
3. Mở file `apps-script/Code-gop-1-file.gs.txt`, copy toàn bộ → dán vào `Code.gs` → **Save** (Ctrl+S).

**Cách B — dán từng file (dễ bảo trì):** dấu **+ → Script**, đặt tên đúng như trong `apps-script/` (không cần gõ đuôi `.gs`), dán nội dung từng file; xóa `Code.gs` cũ. Chỉ dùng MỘT trong hai cách, không để lẫn vì sẽ trùng hàm.

**Sau khi dán (cả hai cách):**
4. Chọn hàm `authorizeApp` ở ô chọn hàm phía trên → **Run** → Review permissions → Allow (chỉ cần nếu chưa từng cấp; log phải hiện "Đã mở được sheet: ...").
5. **Deploy → Manage deployments → ✏️ (Edit) → Version: New version → Deploy.** Link `/exec` giữ nguyên, không cần đổi gì trong sheet Danh sách user.
6. Tải lại trang `ket-qua.html` (Ctrl+F5), đăng nhập: phiên bản hiện ngay sau tên app ở thanh trên cùng, phải là **v1.0.17**. Nếu vẫn hiện số cũ nghĩa là chưa tạo New version.

Lưu ý: nếu quản lý có nhiều Google Sheet (nhiều workspace) thì lặp lại các bước trên cho từng Sheet. Dữ liệu trong sheet không bị ảnh hưởng.

## Cài đặt
1. Sheet **Danh sách user** → Chia sẻ → "Bất kỳ ai có đường liên kết" → Người xem. (Dòng đầu là tiêu đề, có cột `Tên` và `Link`.)
2. Mỗi Google Sheet kết quả: Extensions → Apps Script → dán các file trong `apps-script/` (thay `Code.gs` cũ) → **Deploy → Manage deployments → bút → New version → Deploy** (link `/exec` giữ nguyên). **Trước khi Deploy**: trong trình soạn Apps Script chọn hàm `authorizeApp` → **Run** → Review permissions → Allow (cấp quyền đọc sheet Danh sách user). Execution log phải hiện "Đã mở được sheet: ..." (nếu không có dòng này nghĩa là chưa cấp quyền). Sau đó mới Deploy → New version.
3. Mở `ket-qua.html` và đăng nhập. ID/tab của sheet user nằm ở đầu `apps-script/Auth.gs` (`USERS_SHEET_ID`, `USERS_SHEET_GID`) và đầu `js/config.js`; chỉ sửa khi đổi sang sheet khác.

## Nếu quản lý đăng nhập báo "Apps Script chưa trả lời đúng"
Code.gs tự nhận link của mình bằng `ScriptApp.getService().getUrl()`. Nếu không khớp link trong sheet, điền ID giữa `/s/` và `/exec` của link đó vào `APP_SELF_DEPLOYMENT_ID` ở đầu phần "ĐĂNG NHẬP & PHÂN QUYỀN" rồi Deploy lại.

## Mức bảo mật (nói rõ)
- Không có mã bí mật nào trong trình duyệt; Apps Script tự kiểm tra tên ở phía server cho **mọi** thao tác (kể cả xem). Biết link `/exec` mà không biết tên hợp lệ thì không đọc/ghi được gì.
- Credential duy nhất là **tên** (theo yêu cầu): ai biết tên một quản lý/giáo viên là vào được quyền đó, và có thể thử đoán tên. Muốn chắc hơn nên thêm mã PIN riêng.
- Sheet Danh sách user chia sẻ theo link nên ai có link sheet đều thấy tên + link Apps Script; giữ kín link sheet.
- Tự tải lại dữ liệu mỗi 8 giây như bản cũ; trình duyệt chỉ giữ phiên trong tab đang mở.

## Phiên bản
Code.gs hiện là **v1.0.31** (`GS_VERSION` ở `apps-script/Config.gs`, kèm lịch sử thay đổi). App hiển thị số phiên bản Code.gs đang chạy ở thanh trên cùng, để biết Apps Script nào đã Deploy bản mới.

## Ghi chú dạng biểu tượng ⓘ và nút Thoát (v1.0.9, chỉ sửa giao diện)
- Mọi ghi chú hướng dẫn trong app được thu gọn thành biểu tượng **ⓘ**: rê chuột lên (hoặc chạm / nhấn Tab trên điện thoại) để xem nội dung. Thông báo kết quả / lỗi (vd. “Đã lưu…”, “Lỗi…”) vẫn hiện thẳng để không bị bỏ sót.
- (Trước khi tách trang) Các hộp thoại có nút **🚪 Thoát**; nay chỉ hộp **Chi tiết học sinh** (trang Xem điểm) còn nút này, các chức năng khác là trang riêng nên chuyển trang bằng thanh điều hướng. Mô tả cũ: các hộp thoại có thêm nút **🚪 Thoát** ở cuối, luôn dính đáy khung nên không phải cuộn lên bấm ✕. Riêng Phân công, nút Thoát nằm cạnh **💾 Lưu phân công**.
- Thêm ghi chú mới trong code: HTML dùng `<span class="tip" tabindex="0" data-tip="...">i</span>`; JS dùng `tipHtml("nội dung")` (`js/util.js`).

## Tốc độ cập nhật dữ liệu (Code.gs v1.0.10)
- **Bài mới nộp / thay đổi hiện trên màn hình sau khoảng 4–6 giây** (trước đây tới ~20 giây). Cách làm: giao diện hỏi Apps Script mỗi 4 giây bằng `appPing` (chỉ hỏi số dòng các sheet + số phiên bản dữ liệu, **không đọc dữ liệu**); chỉ khi có thay đổi mới tải lại bảng điểm. Ngoài ra vẫn tải đầy đủ ít nhất mỗi 60 giây (để bắt cả trường hợp ai đó sửa tay trực tiếp trong sheet) và tải ngay khi quay lại tab.
- **Mở app nhanh hơn**: tải dữ liệu trường song song với danh sách trường; tải lại trang trong cùng phiên thì hiện bảng điểm ngay từ bộ nhớ tạm của tab rồi cập nhật ngầm (bộ nhớ tạm xóa khi đóng tab / đăng xuất).
- **Apps Script nhẹ hơn**: `_HOC_SINH` chỉ đọc 1 lần mỗi request; kết quả phân quyền được nhớ 60 giây nhưng tự làm mới ngay khi quản lý đổi phân công / học sinh (thao tác ghi tăng số phiên bản dữ liệu `DATA_VER` trong Script Properties); lưu điểm danh bớt một lần định dạng ô.
- Chưa nâng Apps Script lên v1.0.10 thì giao diện mới vẫn chạy, tự quay về tải đầy đủ mỗi 20 giây (không báo lỗi).
- Chỉnh tốc độ ở `js/config.js`: `PING_MS` (mặc định 4000), `FULL_REFRESH_MS` (60000), `POLL_MS` (20000, chỉ dùng với Apps Script cũ). Hạ `PING_MS` thấp hơn 3000 chỉ làm tăng số request, không nên.
- Giới hạn còn lại: mỗi lần **tải đầy đủ** vẫn phải đọc toàn bộ sheet kết quả của trường (rất lớn thì mất vài giây — do Google Sheets, không do app). Khi sheet kết quả lên tới hàng chục nghìn dòng, cân nhắc lưu trữ bớt dữ liệu học kỳ cũ sang sheet khác.

## Bản v1.0.16 — giảm tải Apps Script (thay các con số ở mục “Tốc độ cập nhật dữ liệu”)
- `DATA_VER` được nhớ trong `CacheService` (tối đa 10 phút), không đọc Properties ở mỗi request.
- `PING_MS` = 5000; hai lần tự tải đầy đủ cách nhau ít nhất `MIN_FULL_MS` = 10000.
- Thay đổi hiện trên màn hình sau khoảng 5–15 giây sau khi điểm vào sheet (hàng đợi `_INBOX` có thể thêm tối đa khoảng 1 phút).
- Cập nhật `Auth.gs`, `Config.gs` (hoặc file gộp) → Deploy → New version, rồi đưa lại thư mục `js/` lên host.

## Bản v1.0.17 — hiện bài đang chờ ghi
- Bảng điểm đọc thêm bài đang chờ trong `_INBOX`, gắn nhãn “Đang ghi”; “Số lần làm” là “—” cho đến khi ghi xong.
- Cập nhật `Roster.gs`, `Config.gs` (hoặc file gộp) → Deploy → New version, rồi đưa lại thư mục `js/` lên host.
- Cần trigger `processInbox` (chạy `setupInboxTrigger` một lần); nếu không, bài sẽ nằm mãi ở “Đang ghi”.
- Cửa sổ chi tiết học sinh chỉ hiện bài sau khi đã ghi.

## Tách chức năng thành các trang riêng (giao diện)
- Trước đây mọi chức năng nằm trong một trang `ket-qua.html` và mở dưới dạng hộp thoại; nay mỗi chức năng là một trang (xem danh sách ở đầu file). Dữ liệu và Apps Script **không đổi**, không cần Deploy lại.
- Lối vào là `index.html` (đăng nhập). Phiên đăng nhập vẫn chỉ giữ trong tab đang mở và dùng chung cho mọi trang.
- Điểm danh: rời trang khi còn thay đổi chưa lưu sẽ tự lưu (nếu bật **Tự động lưu**) hoặc hỏi lại; chuyển lớp ngay trong bảng như trước.
- Ô “Giáo viên phụ trách lớp” + nút **Lưu** trên thanh Xem điểm vốn đã bị ẩn từ trước nên không còn trong giao diện mới (việc đặt giáo viên làm ở trang **Bàn giao lớp**).


## Lịch sử phiên bản giao diện web
- **v1.0.61** — Thiết kế lại toàn bộ icon: thay emoji bằng bộ icon SVG thống nhất, menu có ô icon màu, thêm icon trên tab trình duyệt (không cần đổi Apps Script). Thêm: js/icons.js, css/icons.css; sửa: các file .html, js/config.js.
- **v1.0.62** — Các bảng (Quản lý học sinh, bảng xem trước nhập Excel, Xem điểm, Điểm danh, Nhật ký nhận lớp) co giãn vừa theo dữ liệu, không kéo giãn thừa; sửa lỗi thẻ ở trang Quản lý học sinh bị co thấp làm các hàng tràn ra ngoài khung. Sửa: css/table.css, layout.css, attendance.css, handover.css, js/handover.js, js/config.js.
- **v1.0.63** — Bảng canh giữa trong khung, nền giãn thoáng hơn; bảng Nhật ký nhận lớp không còn tràn ra ngoài khung. Sửa: css/layout.css, css/handover.css, js/config.js.
- **v1.0.64** — Các bảng giãn kín chiều ngang khung; tên học sinh canh lề trái. Sửa: css/layout.css, attendance.css, handover.css, js/config.js.
- **v1.0.65** — Trang Quản lý học sinh: bảng co giãn vừa dữ liệu (giữ nguyên canh lề). Sửa: css/layout.css, js/config.js.
- **v1.0.66** — Bỏ tự động cập nhật nền ở Xem điểm (giảm lượt gọi Apps Script, dành quota cho nhận bài nộp); thay bằng nút "↻ Cập nhật" bấm khi cần. Sửa: js/shell.js, schools.js, results.js, config.js.
- **v1.0.78** — Điểm danh: danh sách học sinh trong bảng điểm danh chỉ lấy từ danh sách đã add (Quản lý học sinh), KHÔNG lấy thêm các bạn chỉ có trong dữ liệu điểm; lớp chưa có danh sách thì báo rõ. Cần Code.gs v1.0.33. Sửa: js/attendance.js, js/config.js.
- **v1.0.79** — Nhập danh sách học sinh từ Excel: BỎ QUA hàng ẩn (kể cả hàng bị lọc) và cột ẩn trong file; số dòng trong bản xem trước vẫn đúng với số dòng thật trong Excel. Không cần đổi Apps Script. Sửa: js/xlsx-lite.js, js/config.js.
- **v1.0.77** — Quản lý học sinh: bạn nào chỉ có trong dữ liệu bài đã nộp (chưa có trong danh sách) được gắn nhãn **“chỉ có trong điểm”**, nút Xóa bị tắt (trước đây bấm Xóa không có tác dụng và bạn đó hiện lại), thêm nút **Thêm vào DS**; thông báo “không còn gì để xóa” giải thích rõ nguyên nhân; xóa cả lớp / cả trường so tên trường không phân biệt hoa/thường, khoảng trắng, dạng Unicode. Cần Code.gs v1.0.33. Sửa: js/manage.js, css/base.css, quan-ly-hoc-sinh.html, js/chatbot.js, js/config.js.
- **v1.0.76** — Xóa học sinh / xóa cả lớp / xóa cả trường: có **vòng xoay “Đang xóa…” giữa màn hình** trong lúc xóa (không bấm lung tung được) và **thanh thông báo xanh “Đã xóa xong …”** khi xong; lỗi thì hiện hộp thoại rõ ràng. Không cần cập nhật Code.gs. Sửa: js/util.js, css/base.css, js/manage.js, js/config.js.
- **v1.0.75** — Quản lý học sinh: thêm nút **🗑 Xóa cả trường** (đếm số học sinh / số lớp trước, gõ lại tên trường để xác nhận). Chỉ xóa khỏi danh sách học sinh, KHÔNG xóa điểm, điểm danh, phân công. Cần Code.gs v1.0.32. Sửa: quan-ly-hoc-sinh.html, js/manage.js, js/chatbot.js, js/config.js.
- **v1.0.74** — Sửa lớp chưa nhập danh sách bị trống “Chưa có học sinh trong lớp này”: bảng điểm lại hiện các em đã nộp bài (chưa có ngày sinh) cho tới khi nhập danh sách lớp. Cần Code.gs v1.0.31. Sửa: js/chatbot.js, js/config.js.
- **v1.0.73** — Nhập Excel / thêm / sửa / xóa học sinh theo **Trường + Lớp + Mã số**: mỗi lớp được đánh số lại từ IC3 - 1 mà không bị báo trùng giữa các lớp (trước đây chỉ nhập được 1 lớp, các lớp sau báo “Trùng Mã số HS”). Cần Code.gs v1.0.30. Sửa: js/manage.js, js/manage-import.js, js/results.js, js/attendance-edit.js, quan-ly-hoc-sinh.html, js/chatbot.js, js/config.js.
- **v1.0.72** — Sửa nhầm điểm giữa các lớp (điểm chỉ hiện đúng lớp của học sinh, mã số trùng ở lớp khác không còn lẫn sang). Cần Code.gs v1.0.29. Sửa: js/chatbot.js, js/config.js.
- **v1.0.71** — Quản lý học sinh: **chống nhập trùng** (thêm tay chặn mã số đã có; cùng trường + lớp + họ tên nhưng khác mã thì hỏi lại; nhập Excel có nhãn “Nghi trùng”, mặc định không nhập, có ô tick cho phép) và nút **🗑 Xóa cả lớp** (gõ lại tên lớp để xác nhận, không xóa điểm). Bảng điểm không còn hiện mã thiếu tên lớp. Cần Code.gs v1.0.28. Sửa: js/manage.js, js/manage-import.js, quan-ly-hoc-sinh.html, js/config.js, js/chatbot.js.
- **v1.0.70** — Điểm danh: Quản lý toàn quyền trên dữ liệu. Bấm đúp **HỌ TÊN GV** của tiết để sửa tay (không bị tự động ghi đè với Quản lý); bấm đúp **tên học sinh** để sửa họ tên; chuột phải tên học sinh: **Sửa họ tên / Xóa học sinh khỏi lớp** (dọn luôn dữ liệu điểm danh của em). Không cần đổi Apps Script. Sửa: js/attendance.js, js/attendance-edit.js, js/config.js.
- **v1.0.69** — Đăng nhập nhanh hơn cho giáo viên: nhớ Danh sách user và các Apps Script đã vào lần trước trong máy (hỏi thẳng, khỏi dò hết); mở phiên ngay khi từng link trả lời; link chết chờ tối đa 10 giây và không tự thử lại (trước đây 15 giây x2); việc làm mới workspace chạy nền, không giữ màn hình "Đang tải...". Sửa: js/login.js, js/api.js, js/auth.js, js/config.js.
- **v1.0.68** — Đổi tên menu / trang "Tài liệu" thành "Bàn giao tài liệu". Sửa: js/shell.js, tai-lieu.html, js/config.js.
- **v1.0.67** — Sắp xếp lại thanh menu: Bàn giao lớp, Quản lý học sinh, Tài liệu, Nhật ký nhận lớp, Điểm danh, Xem điểm. Xem điểm có nút **⬇ Xuất Excel / CSV** (xuất đúng bảng đang lọc, gồm mọi học sinh khớp ô tìm, không chỉ trang đang xem). Thêm: js/results-export.js; sửa: js/shell.js, js/xlsx-lite.js (gộp ô), ket-qua.html, js/config.js.
- **v1.0.60** — Quản lý học sinh: **nhập danh sách từ file Excel / CSV** (tải file mẫu, xem trước kiểm tra, xác nhận nhập; cần Code.gs v1.0.25).
- **v1.0.59** — Ghi chú trải kín chiều ngang (bảng dán từ Word / Docs không còn hụt bên phải); giáo viên: khung Tài liệu hoặc Ghi chú nào chưa có nội dung thì ẩn, khung còn lại trải kín trang. Sửa: css/components.css, notes.js, docs.js.
- **v1.0.58** — Số đỏ trên menu **Tài liệu** = số tài liệu + ghi chú mới chưa xem (kèm “(n)” trên tên tab), tự kiểm tra mỗi 60 giây; tên người gửi to và nổi bật ở Tài liệu / Ghi chú; ẩn ô chọn Sheet với giáo viên nhiều quản lý (Tài liệu, Ghi chú cũng gộp). Sửa: shell.js, notes.js, docs.js, api.js, css/base.css, css/components.css.
- **v1.0.57** — Giáo viên có nhiều quản lý: Điểm danh / Xem điểm / Nhật ký gộp trường, lớp từ mọi quản lý (api.js, schools.js, handover.js). Nhật ký thêm cột *Người bàn giao*. Hiện số phiên bản ở màn hình đăng nhập và thanh trên cùng.
- **v1.0.56** — Tự dò lại workspace khi quản lý khác phân công lớp mới (auth.js, shell.js), nút **🔄 Cập nhật lớp**.
- v1.0.55 — bản gốc.
