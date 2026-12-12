# Hệ thống quản lý học tập — bản độc lập, đăng nhập bằng tên

Cấu trúc chia nhỏ theo chức năng:

```
ket-qua.html          ← khung giao diện (chỉ HTML)
css/                  ← kiểu dáng
  base.css            biến màu, nút, ô nhập
  table.css           bảng kết quả, cột cố định, bộ lọc
  components.css      modal, huy hiệu, ghi chú dùng chung
  login.css           màn hình đăng nhập
  layout.css          bố cục sidebar + nội dung, responsive
  assign.css          công cụ phân công giáo viên
  attendance.css      bảng điểm danh theo tiết
  handover.css        nhật ký nhận lớp / trả lớp
  chatbot.css         chatbox trợ giúp
js/                   ← code chạy trên trình duyệt (nạp theo đúng thứ tự dưới đây)
  config.js           hằng số, trạng thái dùng chung
  util.js             hàm tiện ích
  api.js              gọi Apps Script
  users.js            đọc sheet Danh sách user
  auth.js             đăng nhập / phân quyền
  schools.js          chọn trường, lớp, tự cập nhật
  results.js          bảng kết quả, bộ lọc, chi tiết học sinh
  manage.js           quản lý học sinh
  assign.js           phân công giáo viên
  attendance.js       điểm danh dạng bảng (mỗi cột là 1 tiết)
  handover.js         nhật ký nhận lớp / trả lớp
  chatbot.js          chatbox trợ giúp (bộ câu hỏi có sẵn)
  main.js             khởi động (luôn nạp cuối)
apps-script/          ← code dán vào Apps Script của từng user
  Config.gs  SidLog.gs  Utils.gs  Inbox.gs  Router.gs  SheetSchema.gs
  Sort.gs  Duplicates.gs  Roster.gs  Assign.gs  Attendance.gs  AttendanceGrid.gs  Auth.gs  ApiRouter.gs
```
Giữ nguyên cấu trúc thư mục `css/`, `js/` cạnh `ket-qua.html` khi đưa lên web. Trong Apps Script: tạo mỗi file `.gs` bằng dấu **+ → Script**, đặt đúng tên rồi dán nội dung (14 file; thứ tự không quan trọng). Xóa `Code.gs` cũ để không bị trùng hàm.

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
**Quản lý ghi nhận**, giáo viên chỉ xem. Bấm **📒 Nhật ký nhận lớp** trên thanh nút. Nếu đã chọn trường + lớp thì hiện nhật ký lớp đó; tick **Xem tất cả lớp** để xem mọi lớp.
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
Quản lý bấm **🧑‍🏫 Phân công giáo viên** trên thanh nút → nhập/chọn tên giáo viên → **tích chọn lớp** (có thể tích cả trường bằng ô ở đầu mỗi trường, hoặc lọc bằng ô tìm kiếm) → **Lưu phân công**.
- Lớp được tích: thêm giáo viên vào cột *Giáo viên phụ trách* (giữ nguyên các giáo viên khác của lớp).
- Lớp bỏ tích: gỡ giáo viên đó khỏi lớp (giữ nguyên giáo viên khác).
- Lớp chưa có học sinh trong `_HOC_SINH` (chỉ có trong sheet kết quả) vẫn tích được: giáo viên được lưu ở sheet `_PHAN_CONG` (tự tạo, cột Trường / Lớp / Giáo viên).
- Gõ tên giáo viên đã có thì các lớp của người đó tự được tích sẵn để sửa.
- **Không ghi trùng**: một giáo viên không bao giờ xuất hiện 2 lần ở cùng một lớp (so tên không phân biệt hoa/thường/dấu: `nguyen van a` = `Nguyễn Văn A`). Mỗi lần chỉ nhập 1 giáo viên, không dùng dấu `,` `;` `/`.
- **Lớp đã có giáo viên khác**: khi lưu sẽ hiện hộp cảnh báo, chọn **Thay thế giáo viên cũ** (lớp chỉ còn giáo viên mới) hoặc **Thêm** (lớp có nhiều giáo viên) hoặc **Hủy**.
- **Sửa / xóa phân công**: tab **📝 Đã phân công (sửa / xóa)** liệt kê từng giáo viên và các lớp của họ. ✎ cạnh tên giáo viên = sửa tên (áp dụng mọi lớp); ✎ cạnh một lớp = đổi lớp đó sang giáo viên khác; ✕ = gỡ khỏi lớp; **🗑 Gỡ hết** = gỡ giáo viên khỏi mọi lớp. Có hiệu lực ngay.
- Cần dán `Code.gs` mới vào Apps Script rồi **Deploy → New version** (như bước cài đặt dưới).

## Bản v1.0.11
Thêm file `Substitute.gs` vào Apps Script (hoặc dán lại toàn bộ `Code-gop-1-file.gs.txt`) → Deploy → New version.
- Điểm danh toàn màn hình: kéo chọn vùng, Ctrl+C/X/V/Z, chuột phải, bấm số tiết để xóa cột (quản lý), **+ Thêm cột** (luôn thêm ở cuối).
- **👥 Dạy thay**: quản lý chọn giáo viên và khoảng ngày; trong thời gian đó người dạy thay đăng nhập bằng tên, xem và điểm danh lớp, hết hạn tự mất quyền.

## Bản v1.0.12
Cập nhật `Config.gs`, `Substitute.gs` (hoặc file gộp) → Deploy → New version → đăng nhập lại.
- Phân công: tích **Dạy thay**, chọn ngày, tích lớp → cấp quyền tạm thời, không đổi giáo viên chính.
- Điểm danh: kéo vùng chọn để di chuyển (Ctrl = sao chép), kéo ô vuông để điền; Ctrl+D / Ctrl+R / Ctrl+A.

## Điểm danh theo mẫu bảng (Code.gs v1.0.6)
Bấm **📋 Điểm danh** (chọn trường + lớp trước) → mở bảng: mỗi **cột là một tiết**, mỗi **hàng là một học sinh**.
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
6. Tải lại trang `ket-qua.html` (Ctrl+F5), đăng nhập: phiên bản hiện ngay sau tên app ở thanh trên cùng, phải là **v1.0.10**. Nếu vẫn hiện số cũ nghĩa là chưa tạo New version.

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
Code.gs hiện là **v1.0.10** (`GS_VERSION` ở `apps-script/Config.gs`, kèm lịch sử thay đổi). App hiển thị số phiên bản Code.gs đang chạy ở thanh trên cùng, để biết Apps Script nào đã Deploy bản mới.

## Ghi chú dạng biểu tượng ⓘ và nút Thoát (v1.0.9, chỉ sửa giao diện)
- Mọi ghi chú hướng dẫn trong app được thu gọn thành biểu tượng **ⓘ**: rê chuột lên (hoặc chạm / nhấn Tab trên điện thoại) để xem nội dung. Thông báo kết quả / lỗi (vd. “Đã lưu…”, “Lỗi…”) vẫn hiện thẳng để không bị bỏ sót.
- Mọi hộp thoại (Chi tiết học sinh, Quản lý học sinh, Phân công, Điểm danh, Nhật ký) có thêm nút **🚪 Thoát** ở cuối, luôn dính đáy khung nên không phải cuộn lên bấm ✕. Riêng Phân công, nút Thoát nằm cạnh **💾 Lưu phân công**.
- Thêm ghi chú mới trong code: HTML dùng `<span class="tip" tabindex="0" data-tip="...">i</span>`; JS dùng `tipHtml("nội dung")` (`js/util.js`).

## Tốc độ cập nhật dữ liệu (Code.gs v1.0.10)
- **Bài mới nộp / thay đổi hiện trên màn hình sau khoảng 4–6 giây** (trước đây tới ~20 giây). Cách làm: giao diện hỏi Apps Script mỗi 4 giây bằng `appPing` (chỉ hỏi số dòng các sheet + số phiên bản dữ liệu, **không đọc dữ liệu**); chỉ khi có thay đổi mới tải lại bảng điểm. Ngoài ra vẫn tải đầy đủ ít nhất mỗi 60 giây (để bắt cả trường hợp ai đó sửa tay trực tiếp trong sheet) và tải ngay khi quay lại tab.
- **Mở app nhanh hơn**: tải dữ liệu trường song song với danh sách trường; tải lại trang trong cùng phiên thì hiện bảng điểm ngay từ bộ nhớ tạm của tab rồi cập nhật ngầm (bộ nhớ tạm xóa khi đóng tab / đăng xuất).
- **Apps Script nhẹ hơn**: `_HOC_SINH` chỉ đọc 1 lần mỗi request; kết quả phân quyền được nhớ 60 giây nhưng tự làm mới ngay khi quản lý đổi phân công / học sinh (thao tác ghi tăng số phiên bản dữ liệu `DATA_VER` trong Script Properties); lưu điểm danh bớt một lần định dạng ô.
- Chưa nâng Apps Script lên v1.0.10 thì giao diện mới vẫn chạy, tự quay về tải đầy đủ mỗi 20 giây (không báo lỗi).
- Chỉnh tốc độ ở `js/config.js`: `PING_MS` (mặc định 4000), `FULL_REFRESH_MS` (60000), `POLL_MS` (20000, chỉ dùng với Apps Script cũ). Hạ `PING_MS` thấp hơn 3000 chỉ làm tăng số request, không nên.
- Giới hạn còn lại: mỗi lần **tải đầy đủ** vẫn phải đọc toàn bộ sheet kết quả của trường (rất lớn thì mất vài giây — do Google Sheets, không do app). Khi sheet kết quả lên tới hàng chục nghìn dòng, cân nhắc lưu trữ bớt dữ liệu học kỳ cũ sang sheet khác.
