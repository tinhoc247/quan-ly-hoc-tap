// ======================================================
// PHIÊN BẢN CODE.GS — tăng số mỗi lần sửa, rồi ghi vào lịch sử bên dưới
//  v1.0.0 (2026-12-12): Thêm app "Kết quả học sinh": đăng nhập bằng tên (đối chiếu sheet Danh sách user),
//                       vai trò quản lý / giáo viên, điểm danh, bỏ mã quản trị phía trình duyệt.
//  v1.0.34 (2026-12-16): Sửa học sinh đã có trong danh sách vẫn bị gắn nhãn "chỉ có trong điểm" (mất ngày sinh, hiện thừa): so khớp trường / lớp / mã số không còn phân biệt hoa-thường, khoảng trắng, dấu gạch, dạng Unicode; trường / lớp trùng tên chỉ khác cách viết gộp thành một.
//  v1.0.33 (2026-12-15): Danh sách lớp đánh dấu (extra = 1) những bạn chỉ có trong dữ liệu bài đã nộp, chưa có dòng nào trong _HOC_SINH (nên không xóa được bằng nút Xóa); xóa cả lớp / cả trường so tên trường không phân biệt hoa/thường, khoảng trắng, dạng Unicode.
//  v1.0.32 (2026-12-15): Xóa cả trường khỏi danh sách học sinh: appSchoolDelete (đếm trước, bắt gõ lại tên trường, chỉ quản lý, không đụng tới điểm / điểm danh / phân công).
//  v1.0.31 (2026-12-15): Bỏ bộ lọc "mã số không có lớp" của v1.0.26: mã số trong sheet kết quả không bao giờ kèm tên lớp (vd "IC3 - 21"), lọc như vậy làm lớp chưa nhập danh sách bị trống. Học sinh đã nộp bài nhưng chưa có trong danh sách lại hiện (không có ngày sinh) cho tới khi nhập danh sách lớp.
//  v1.0.30 (2026-12-15): Học sinh được định danh bằng Trường + Lớp + Mã số (mã "IC3 - 1" lặp lại ở mỗi lớp là các em khác nhau): nhập Excel không còn báo "Trùng Mã số" giữa các lớp; thêm / sửa / xóa / ngày sinh / xem chi tiết đều theo đúng lớp (appStudentDelete và appStudentData nhận thêm "cls").
//  v1.0.29 (2026-12-15): Sửa nhầm điểm giữa các lớp: điểm gộp theo (lớp + mã số) thay vì chỉ mã số, nên cùng mã "IC3 - 1" ở lớp khác không còn hiện sang lớp này.
//  v1.0.28 (2026-12-15): Xóa cả lớp khỏi danh sách học sinh: appClassDelete (đếm trước, bắt gõ lại tên lớp, chỉ quản lý, không đụng tới điểm).
//  v1.0.27 (2026-12-15): Chống nhập trùng học sinh: thêm tay chặn mã số đã có (không ghi đè); cùng trường + lớp + họ tên nhưng khác mã -> cảnh báo (appStudentSave trả "dup"), nhập Excel đánh dấu "Nghi trùng" và mặc định không nhập (tham số allowDup).
//  v1.0.26 (2026-12-15): Bảng điểm của lớp không còn hiện mã số thiếu tên lớp (vd "IC3 - 11") lấy từ sheet kết quả; mã phải chứa tên lớp mới được tự thêm vào danh sách.
//  v1.0.25 (2026-12-13): Nhập danh sách học sinh từ file Excel (.xlsx / .csv): appStudentImport (xem trước + ghi 1 lượt, chỉ quản lý).
//  v1.0.24 (2026-12-13): Mã phiên gửi bằng tham số "sess" (không dùng "sid" trùng tên với mã nộp bài); vẫn nhận "sid" cho bản giao diện cũ.
//  v1.0.23 (2026-12-13): Chống dùng 1 tài khoản ở 2 nơi cùng lúc: appSessionStart / appSessionCheck; đăng nhập mới đăng xuất phiên cũ.
//  v1.0.22 (2026-12-13): Tải nhanh trang Tài liệu: appDocsNotesGet trả cả tài liệu và ghi chú trong 1 lần gọi.
//  v1.0.21 (2026-12-13): Thêm “Ghi chú / Thông báo” trên trang Tài liệu: quản lý soạn văn bản có định dạng, chọn giáo viên nhận (sheet _GHI_CHU): appNotesGet, appNotesSave.
//  v1.0.20 (2026-12-13): Tài liệu: chọn giáo viên được xem từng tài liệu (cột F “Người xem” của _TAI_LIEU; để trống = mọi giáo viên); appDocsGet lọc theo giáo viên, appDocsSave thêm op "viewers".
//  v1.0.19 (2026-12-13): Điểm danh: sửa trực tiếp ngày sinh học sinh (quản lý + giáo viên phụ trách lớp): appDobSave.
//  v1.0.18 (2026-12-13): Thêm mục “Tài liệu”: quản lý thêm / sửa / xóa link (sheet _TAI_LIEU), giáo viên mở xem: appDocsGet, appDocsSave.
//  v1.0.17 (2026-12-13): Bảng điểm hiện cả bài đang chờ trong _INBOX (nhãn “Đang ghi”).
//  v1.0.16 (2026-12-12): Nhớ DATA_VER trong CacheService để giảm lượt đọc Properties; giao diện ping 5 giây, tải đầy đủ cách nhau ít nhất 10 giây.
//  v1.0.15 (2026-12-12): Cấp / xóa dạy thay tự ghi vào Nhật ký nhận lớp.
//  v1.0.14 (2026-12-12): Nhật ký nhận lớp: giáo viên chỉ xem lượt của chính mình, quản lý xem tất cả (appHandoverGet).
//  v1.0.13 (2026-12-12): Giáo viên chỉ chọn / điểm danh đúng ngày mình dạy; appSubGet không lọc lớp trả về mọi lịch dạy thay (quản lý).
//  v1.0.12 (2026-12-12): Phân công có ô "Dạy thay": cấp quyền nhiều lớp theo ngày (appSubSave op addMany).
//  v1.0.11 (2026-12-12): Điểm danh toàn màn hình, thao tác kiểu bảng tính, thêm cột tự đặt tên; giáo viên dạy thay theo ngày (sheet _DAY_THAY): appSubGet, appSubSave.
//  v1.0.10 (2026-12-12): Giảm độ trễ dữ liệu: action appPing (dấu vân tay rất nhẹ để giao diện tự cập nhật nhanh), đọc _HOC_SINH 1 lần / request, nhớ phân quyền 60 giây (tự làm mới khi đổi phân công), lưu điểm danh nhanh hơn.
//  v1.0.9 (2026-12-12): Sửa lỗi nhật ký không ghi nhận: phân công / đổi / gỡ giáo viên nay TỰ ghi nhận lớp / trả lớp; thêm nút "Đồng bộ từ phân công"; quản lý xóa nhiều lượt / xóa hết: appHandoverSave op sync, deleteMany, clear.
//  v1.0.8 (2026-12-12): Thêm công cụ "Nhật ký nhận lớp": quản lý ghi thời gian giáo viên nhận lớp / trả lớp (giáo viên chỉ xem) (sheet _NHAT_KY_LOP): action appHandoverGet, appHandoverSave.
//  v1.0.7 (2026-12-12): Phân công: chống ghi trùng giáo viên (so không dấu/hoa thường); lớp đã có GV khác thì chọn Thêm hoặc Thay thế; thêm sửa/xóa phân công: action appAssignChange.
//  v1.0.6 (2026-12-12): Điểm danh dạng bảng theo mẫu (mỗi cột là 1 tiết; x / V / NL / Mới): action appGridGet, appGridSave; sheet _DD_BUOI, _DD_O.
//  v1.0.5 (2026-12-12): Phân công được cả lớp CHƯA có học sinh trong _HOC_SINH (lưu ở sheet _PHAN_CONG); giáo viên xem được học sinh chỉ có trong sheet kết quả.
//  v1.0.4 (2026-12-12): Thêm công cụ "Phân công giáo viên" (tích chọn trường/lớp): action appAssignGet, appAssignSave.
//  v1.0.3 (2026-12-12): authorizeApp() mở sheet Danh sách user trực tiếp (bản 1.0.2 thoát sớm nên không xin được quyền).
//  v1.0.2 (2026-12-12): Thêm hàm authorizeApp() để cấp quyền đọc sheet Danh sách user (sửa lỗi "You do not have permission to call SpreadsheetApp.openById").
//  v1.0.1 (2026-12-12): appWhoAmI trả thêm thông tin chẩn đoán (version, ID deploy, lỗi quyền đọc sheet) để app báo rõ nguyên nhân đăng nhập thất bại.
// ======================================================
var GS_VERSION = "1.0.34";

