"use strict";
// Trợ lý hướng dẫn sử dụng (chatbox). Trả lời theo bộ câu hỏi có sẵn của app, chạy hoàn toàn trên trình duyệt:
// không gửi nội dung chat đi đâu và không đọc dữ liệu học sinh. Câu hỏi ngoài phạm vi -> lịch sự từ chối.
var CHAT_LATEST_VER = "1.0.24"; // Code.gs mới nhất (khớp GS_VERSION ở apps-script/Config.gs)

function chNorm(s){ return fold(s).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim(); }
function chMgr(){ return typeof isManager === "function" && isManager(); }
function chVer(){ var w = typeof curWs === "function" ? curWs() : null; return w && /^\d/.test(String(w.ver || "")) ? String(w.ver) : ""; }

// k = từ khóa (nhiều từ => khớp mạnh hơn); mgr = tính năng chỉ dành cho Quản lý (giáo viên nhận câu trả lời tn);
// a = câu trả lời (HTML do app tự viết); rel = gợi ý câu hỏi liên quan.
var CHAT_KB = [
 { id:"dangnhap", t:"Đăng nhập không được", k:["đăng nhập","không đăng nhập được","không vào được","tên đăng nhập","mật khẩu","mã pin","login","không có quyền với dữ liệu","apps script chưa trả lời"],
   a:"<b>Đăng nhập</b>: nhập đúng <b>họ và tên</b> của bạn (không phân biệt hoa/thường/dấu), không có mật khẩu.<ul><li>Báo <i>“Tên đăng nhập không có quyền với dữ liệu này”</i>: tên chưa có trong danh sách. Quản lý cần có tên trong sheet <i>Danh sách user</i>; giáo viên cần được quản lý <b>phân công ít nhất một lớp</b>.</li><li>Quản lý vừa sửa danh sách: chờ khoảng 1 phút rồi đăng nhập lại.</li><li>Báo <i>“Apps Script chưa trả lời đúng”</i>: người cài đặt kiểm tra Apps Script đã <b>Deploy → New version</b> và đúng link.</li></ul>", rel:["vaitro","capnhatgs","gvkhongthaylop"] },
 { id:"vaitro", t:"Quản lý và giáo viên khác nhau thế nào?", k:["vai trò","quyền hạn","quản lý là gì","giáo viên được làm gì","giáo viên làm được gì","phân quyền","quyền của tôi","tôi là ai","tôi được làm gì"],
   a:function(){ return "Tài khoản của bạn hiện là <b>" + (chMgr() ? "Quản lý" : "Giáo viên") + "</b>.<ul><li><b>Quản lý</b>: xem điểm, thêm/sửa/xóa học sinh, phân công giáo viên, ghi nhận nhận/trả lớp, điểm danh.</li><li><b>Giáo viên</b>: xem điểm và điểm danh <b>các lớp mình phụ trách</b>, xem nhật ký nhận lớp của các lớp đó.</li><li>Không ai sửa được điểm trong app.</li></ul>"; }, rel:["xemdiem","phancong","nhatky"] },
 { id:"xemdiem", t:"Cách xem điểm một lớp", k:["xem điểm","chọn trường","chọn lớp","bảng điểm","xem kết quả","tìm lớp","chọn trường lớp"],
   a:"Ở trang <b>📊 Xem điểm</b>, chọn <b>Trường</b> rồi <b>Lớp</b>, bảng kết quả hiện ngay. Trường, lớp và bộ lọc nằm ngay trên bảng điểm. Giáo viên chỉ thấy các lớp được phân công; nếu được nhiều quản lý phân công thì trường / lớp của tất cả quản lý hiện chung trong một danh sách (không cần chọn từng quản lý).", rel:["docbang","boloc","chitiet","nhieuquanly"] },
 { id:"docbang", t:"Ý nghĩa các cột và màu trong bảng", k:["ý nghĩa","màu sắc","màu vàng","màu xanh","màu đỏ","các cột","xếp loại","chưa đạt","kết quả đạt","xuất sắc","loại giỏi","loại khá","điểm cao nhất","số lần làm","màu ô","đọc bảng"],
   a:"Mỗi bài có 6 cột theo thứ tự: <b>Điểm mới nhất</b> (điểm lần làm cuối, tô nổi bật), <b>Điểm cao nhất</b>, <b>Xếp loại</b>, <b>Kết quả</b>, <b>Số lần làm</b>, <b>Thời gian làm cuối</b>. Dấu <b>—</b> là học sinh chưa làm bài đó.<ul><li>Màu vàng: <b>Xuất sắc</b> · xanh lá: <b>Giỏi</b> · xanh dương: <b>Khá</b></li><li>Xanh nhạt: <b>Đạt</b> · đỏ nhạt: <b>Chưa đạt</b></li></ul>Bài Kiểm tra tính trên thang 1000: từ 800 là Đạt (800–899 Khá, 900–999 Giỏi, 1000 Xuất sắc).", rel:["boloc","chitiet"] },
 { id:"chitiet", t:"Xem chi tiết một học sinh", k:["chi tiết học sinh","xem từng học sinh","bấm vào tên","một học sinh","kết quả của học sinh"],
   a:"Trong bảng điểm, <b>bấm vào tên học sinh</b> để mở khung chi tiết: toàn bộ bài đã làm, lớp và giáo viên phụ trách.", rel:["docbang","boloc"] },
 { id:"boloc", t:"Tìm / lọc học sinh và bài", k:["bộ lọc","lọc theo","lọc học sinh","tìm học sinh","tìm kiếm","tìm tên","loại bài","chủ đề","số dòng","phân trang","bỏ lọc"],
   a:"<ul><li>Thanh trên bảng điểm: ô <i>Tìm học sinh</i> (theo tên hoặc mã số) và <i>Số dòng / trang</i> (mặc định 10 dòng; có thể chọn Tự động vừa màn hình, 15, 20, 30, Tất cả).</li><li>Phía trên bảng: lọc theo <b>Loại bài</b> (Ôn tập / Kiểm tra) và <b>Chủ đề</b>; bấm <b>Bỏ lọc</b> để xem lại tất cả.</li></ul>", rel:["xemdiem","docbang"] },
 { id:"tucapnhat", t:"Điểm mới có tự cập nhật không?", k:["tự động cập nhật","cập nhật","làm mới","tải lại","không thấy điểm mới","điểm mới","refresh","cập nhật lúc","chậm"],
   a:"Bảng điểm <b>không tự tải lại</b>: bấm nút <b>↻ Cập nhật</b> ở thanh trên để xem bài mới nộp; dòng <i>“Cập nhật lúc…”</i> cho biết lần tải gần nhất. Bài vừa nộp có thể hiện chậm vài chục giây. Chưa thấy thì bấm <b>F5</b> tải lại trang.", rel:["loiketnoi"] },
 { id:"suadiem", t:"Có sửa điểm được không?", k:["sửa điểm","chỉnh điểm","đổi điểm","xóa điểm","điểm sai","nhập điểm"],
   a:"App <b>không có thao tác nào sửa điểm</b> (kể cả Quản lý). Điểm chỉ do bài làm của học sinh ghi vào. Nếu điểm có vấn đề, hãy báo người phụ trách bài làm/quản trị hệ thống.", rel:["quanlyhs"] },
 { id:"quanlyhs", t:"Thêm / sửa / xóa học sinh", mgr:true, k:["thêm học sinh","sửa học sinh","xóa học sinh","quản lý học sinh","nhập học sinh","danh sách học sinh","mã số hs","thêm hs","nhập excel","import excel","file mẫu","tải file mẫu","nhập từ file","danh sách excel"],
   a:"Bấm <b>👩‍🎓 Quản lý học sinh</b> trên thanh trên cùng → chọn trường + lớp → điền <b>Mã số HS, Họ tên, Ngày sinh, Lớp</b> → <b>➕ Thêm / Cập nhật học sinh</b> (trùng mã số thì cập nhật). Muốn xóa, dùng nút xóa ở bảng bên dưới (có hỏi xác nhận).<br><b>Nhập cả danh sách từ Excel:</b> ở thẻ <b>📥 Nhập danh sách học sinh từ Excel</b> bấm <b>⬇ Tải file mẫu</b>, điền (Mã số HS · Họ tên · Ngày sinh · Trường · Lớp), rồi <b>📂 Chọn file…</b> (hoặc kéo thả) → xem bảng kiểm tra → <b>✅ Xác nhận nhập</b>. Mã số HS chỉ cần không trùng trong cùng lớp (mỗi lớp có thể đánh lại từ 1). Trùng Mã số HS + Trường + Lớp thì cập nhật hoặc bỏ qua tuỳ bạn chọn; đánh số lại cho học sinh đã có (cùng lớp + họ tên) thì tự đổi mã số; tối đa 2000 dòng mỗi lần. Cần Code.gs v1.0.26 trở lên.",
   tn:"Thêm/sửa/xóa học sinh chỉ dành cho tài khoản <b>Quản lý</b>. Bạn có thể nhờ quản lý chỉnh danh sách; bạn vẫn xem được học sinh của lớp mình phụ trách.", rel:["suadiem","lopchuahs"] },
 { id:"diemdanh", t:"Cách điểm danh", k:["điểm danh","học sinh vắng","ghi vắng","vắng mặt","có mặt","nghỉ luôn","nl","tiết dạy","buổi học","ghi x","bảng điểm danh"],
   a:"Bấm <b>📋 Điểm danh</b> trên thanh trên cùng → chọn trường + lớp (sau đó đổi lớp ngay trong bảng).<ul><li>Kéo chuột chọn vùng, gõ x, v, n, m hoặc Delete; bấm lại ô đang chọn để đổi giá trị.</li><li>Ctrl+C / X / V / Z, Ctrl+D, Ctrl+R; kéo vùng chọn để di chuyển (Ctrl = sao chép), kéo ô vuông để điền; bấm số tiết để chọn / xóa cột; <b>+ Thêm cột</b> thêm cột chữ ở cuối bảng.</li><li><b>👥 Dạy thay</b>: quản lý cấp quyền cho giáo viên khác theo khoảng ngày.</li><li>Nhớ bấm <b>💾 Lưu</b>.</li></ul>", rel:["diemdanh2","gvkhongthaylop"] },
 { id:"xuatdiemdanh", t:"Xuất file điểm danh", k:["xuất file","xuất điểm danh","tải điểm danh","xuất excel","tải về máy","file csv","file xlsx","in điểm danh"],
   a:"<ul><li>Trong bảng điểm danh bấm <b>⬇ Xuất file</b> rồi chọn <b>Excel (.xlsx)</b> hoặc <b>CSV</b>. Cả Quản lý và Giáo viên đều xuất được (giáo viên chỉ lớp mình phụ trách).</li><li>File xuất đúng những gì đang hiện trên màn hình, kể cả thay đổi chưa lưu.</li><li><b>Quản lý</b> còn chèn / xóa cột tiết, chèn cột tự đặt vào vị trí bất kỳ và xóa dữ liệu học sinh ngay trong bảng (chuột phải).</li></ul>", rel:["diemdanh","diemdanh2"] },
 { id:"diemdanh2", t:"Điểm danh: lưu, thêm tiết, bài dạy", k:["lưu điểm danh","bài dạy","ngày dạy","thêm tiết","thêm 5 tiết","hoàn thành","ctrl s","không lưu được điểm danh","mất điểm danh"],
   a:"<ul><li>Chưa bấm <b>💾 Lưu điểm danh</b> thì thay đổi chưa được ghi; rời trang hoặc đổi lớp sẽ có hỏi nếu còn thay đổi chưa lưu.</li><li>Mặc định hiện 20 tiết; cần thêm thì bấm <b>➕ Thêm 5 tiết</b>.</li><li>Ô <b>Bài dạy</b> (vùng màu xanh) chỉ <b>Quản lý</b> sửa được (bấm đúp). Giáo viên không điền vào vùng xanh.</li><li>Học sinh đã ghi <b>NL</b> ở tiết trước thì không tính vào sĩ số.</li></ul>", rel:["diemdanh"] },
 { id:"phancong", t:"Phân công giáo viên cho lớp", mgr:true, k:["phân công","giáo viên phụ trách","gán giáo viên","thêm giáo viên","đổi giáo viên","lớp chưa có giáo viên","phân công giáo viên"],
   a:"Bấm <b>🧑‍🏫 Bàn giao lớp</b> → nhập/chọn <b>tên giáo viên</b> (mỗi lần 1 người) → <b>chọn trường</b> trong danh sách → <b>tích các lớp</b> của trường đó (hoặc <b>Chọn cả trường</b>; có thể đổi sang trường khác, lớp đã tích vẫn được giữ) → <b>✅ Xác nhận</b>.<ul><li>Bỏ tích = gỡ giáo viên khỏi lớp. Không bao giờ ghi trùng một giáo viên hai lần ở cùng lớp.</li><li>Lớp đã có giáo viên khác: chọn <b>Thay thế</b> hoặc <b>Thêm</b>.</li><li>Lớp chưa có học sinh vẫn phân công được.</li></ul>",
   tn:"Phân công giáo viên chỉ dành cho tài khoản <b>Quản lý</b>. Nếu bạn thấy thiếu lớp, hãy nhờ quản lý phân công cho bạn.", rel:["suaxoapc","gvkhongthaylop"] },
 { id:"suaxoapc", t:"Sửa / xóa phân công", mgr:true, k:["sửa phân công","xóa phân công","gỡ giáo viên","đổi tên giáo viên","gỡ hết","thay giáo viên","gỡ khỏi lớp"],
   a:"Ở trang <b>🧑‍🏫 Bàn giao lớp</b>, mở tab <b>📝 Đã phân công (sửa / xóa)</b>: <b>✎</b> cạnh tên = sửa tên (áp dụng mọi lớp); <b>✎</b> cạnh một lớp = đổi lớp đó sang giáo viên khác; <b>✕</b> = gỡ khỏi lớp; <b>🗑 Gỡ hết</b> = gỡ khỏi mọi lớp. Có hiệu lực ngay. Báo <i>“Action không hợp lệ”</i> nghĩa là Apps Script đang chạy bản cũ.",
   tn:"Sửa/xóa phân công chỉ dành cho tài khoản <b>Quản lý</b>.", rel:["phancong","capnhatgs"] },
 { id:"gvkhongthaylop", t:"Giáo viên không thấy lớp của mình", k:["không thấy lớp","không có lớp","lớp không hiện","giáo viên không thấy","thiếu lớp","mất lớp","chưa được phân công","không thấy học sinh","không thấy trường"],
   a:"Giáo viên chỉ thấy <b>các lớp đã được phân công cho đúng tên mình</b> (không phân biệt hoa/thường/dấu). Nếu thiếu lớp, nhờ <b>Quản lý</b> phân công qua <b>🧑‍🏫 Bàn giao lớp</b>. Lớp của <b>quản lý khác</b> vừa giao: bấm <b>🔄 Cập nhật lớp</b> (góc trên, cạnh Đăng xuất) rồi <b>F5</b>; vẫn chưa thấy thì đăng xuất và đăng nhập lại một lần. Vẫn không có: kiểm tra quản lý đó đã gõ <b>đúng tên</b> bạn (không phân biệt hoa/thường/dấu) và Apps Script của họ đã <i>Deploy → New version</i>.", rel:["nhieuquanly","phancong","dangxuat"] },
 { id:"tailieu", t:"Tài liệu (link xem trong hệ thống)", k:["tài liệu","link","đường dẫn","thêm link","xem tài liệu","google sheet","bảng tính","mở link","nhúng"],
   a:function(){ return chMgr()
     ? "Bấm <b>📚 Tài liệu</b> → nhập <b>Tiêu đề</b> và <b>Link</b> (https://…) → <b>＋ Thêm</b>. Giáo viên thấy ngay danh sách này. <b>✎</b> sửa, <b>🗑</b> xóa. Link Google cần chia sẻ “Bất kỳ ai có đường liên kết – Người xem”. Nếu báo thiếu Tài liệu: Apps Script cần v1.0.18 trở lên."
     : "Bấm <b>📚 Tài liệu</b> rồi <b>👁 Xem</b> ở tài liệu cần mở; nội dung hiện ngay trong hệ thống (Esc để đóng). Nếu trang không hiện, dùng <b>↗ Mở trong tab mới</b>. Tài liệu do Quản lý thêm."; }, rel:["vaitro"] },
 { id:"nhatky", t:"Nhật ký nhận lớp / trả lớp", k:["nhật ký","nhận lớp","trả lớp","nhận trả lớp","dạy thay","ghi nhận","đang nhận lớp","không nhận lại được lớp","nhận lại lớp"],
   a:function(){ return chMgr()
     ? "Bấm <b>📒 Nhật ký nhận lớp</b> (muốn ghi nhận cho một lớp thì chọn trường + lớp ở thanh phía trên).<ul><li><b>Nhận lớp</b>: chọn/gõ tên giáo viên → <b>✅ Nhận lớp</b>. Ô <i>Thời gian</i> để trống = giờ hiện tại; muốn ghi bù thì chọn giờ (không được ở tương lai).</li><li><b>Trả lớp</b>: bấm <b>↩ Trả lớp</b> ở dòng “Đang nhận lớp”.</li><li>Giáo viên chưa trả lớp thì không nhận lại được — hãy trả lượt trước.</li><li><b>✎</b> sửa giờ/ghi chú, <b>✕</b> xóa lượt; tick ô vuông rồi <b>🗑 Xóa đã chọn</b>, hoặc <b>🗑 Xóa tất cả</b> để dọn nhật ký.</li><li>Khi <b>phân công / đổi / gỡ giáo viên</b>, nhật ký <b>tự ghi</b> nhận lớp / trả lớp. Phân công có từ trước chưa có trong nhật ký: bấm <b>🔄 Đồng bộ từ phân công</b>.</li><li>Tick <i>Xem tất cả lớp</i> để xem mọi lớp.</li><li>Cột <b>Người bàn giao</b> là họ tên quản lý đã bàn giao / ghi nhật ký dòng đó.</li></ul>"
     : "Bấm <b>📒 Nhật ký nhận lớp</b> để xem lịch sử nhận/trả của <b>tất cả lớp bạn đã nhận, dù do quản lý nào bàn giao</b> (hệ thống tự gộp từ mọi quản lý). Cột <b>Người bàn giao</b> cho biết quản lý nào đã giao lớp đó; kèm ngày nhận, ngày trả, thời lượng. <b>Việc ghi nhận do Quản lý thực hiện</b>; nếu thông tin chưa đúng, hãy báo quản lý chỉnh. Thiếu lớp mới giao: bấm <b>🔄 Cập nhật lớp</b>."; }, rel:["nhieuquanly","phancong","capnhatgs"] },
 { id:"capnhatgs", t:"Cập nhật Apps Script (lỗi “Action không hợp lệ”)", k:["apps script","code gs","deploy","new version","cập nhật mã","dán code","phiên bản cũ","bản cũ","action không hợp lệ","không hợp lệ","cập nhật phiên bản","tính năng mới không chạy","tính năng không hiện"],
   a:function(){ var v = chVer(); return "Báo <i>“Action không hợp lệ”</i> hoặc tính năng mới không chạy nghĩa là <b>Apps Script đang chạy bản cũ</b>" + (v ? " (hiện v" + v + (verGE(v, CHAT_LATEST_VER) ? ", đã là bản mới nhất" : ", bản mới nhất là v" + CHAT_LATEST_VER) + ")" : "") + ". Người cài đặt làm:<ol><li>Google Sheet → <b>Extensions → Apps Script</b>, xóa hết <code>Code.gs</code> cũ và dán toàn bộ <code>Code-gop-1-file.gs.txt</code> → Save.</li><li><b>Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy</b> (chỉ Save mà không New version thì chưa có hiệu lực).</li><li>Tải lại trang (Ctrl+F5); số phiên bản hiện cạnh tên app ở thanh trên cùng.</li></ol>Có nhiều Google Sheet thì làm cho từng Sheet."; }, rel:["phienban","caidat"] },
 { id:"phienban", t:"Xem đang chạy phiên bản nào", k:["phiên bản","version","đang chạy bản nào","số phiên bản"],
   a:function(){ var v = chVer(); return "Thanh trên cùng ghi <b>Web v" + (typeof WEB_VERSION !== "undefined" ? WEB_VERSION : "?") + "</b> (giao diện web; màn hình đăng nhập cũng hiện số này) và <b>Code.gs v…</b> (Apps Script)" + (v ? " — Code.gs của bạn: <b>v" + v + "</b>, mới nhất: v" + CHAT_LATEST_VER : " (hiện chưa đọc được số Code.gs — Apps Script có thể là bản rất cũ)") + ". Báo lỗi thì kèm cả hai số này. Code.gs thấp hơn bản mới nhất: xem mục cập nhật Apps Script; Web thấp hơn: nhờ người cài đặt chép lại thư mục web rồi bấm Ctrl+F5."; }, rel:["capnhatgs"] },
 { id:"nhieuquanly", t:"Được nhiều quản lý giao lớp (gộp lớp, Cập nhật lớp)", k:["nhiều quản lý","quản lý khác","quản lý khác giao","hai quản lý","gộp lớp","gộp trường","cập nhật lớp","lớp mới giao","mới được giao","không nhận được lớp","giao lớp nhưng không thấy","chọn từng quản lý","người bàn giao","ai bàn giao"],
   a:function(){ return chMgr()
     ? "Mỗi quản lý có Apps Script riêng. Khi <b>quản lý khác</b> cũng phân công cho cùng một giáo viên, giáo viên đó thấy lớp của tất cả quản lý trong <b>Xem điểm / Điểm danh / Nhật ký</b> mà không phải chọn từng quản lý. Cột <b>Người bàn giao</b> ở Nhật ký cho biết quản lý nào đã giao. Lưu ý gõ <b>đúng tên</b> giáo viên (không phân biệt hoa/thường/dấu) và Apps Script của bạn phải là Code.gs mới đã <i>Deploy → New version</i>."
     : "Nếu <b>nhiều quản lý</b> cùng giao lớp cho bạn, <b>Trường / Lớp</b> ở Xem điểm và Điểm danh là danh sách gộp của tất cả quản lý; bấm vào lớp nào hệ thống tự lấy đúng nơi giữ lớp đó. <b>Nhật ký nhận lớp</b> cũng gộp, cột <b>Người bàn giao</b> cho biết quản lý nào đã giao.<ul><li>Quản lý khác vừa giao mà chưa thấy: bấm <b>🔄 Cập nhật lớp</b> (góc trên, cạnh Đăng xuất) rồi <b>F5</b>. Trang cũng tự kiểm tra mỗi vài phút.</li><li>Vẫn chưa thấy: đăng xuất, đăng nhập lại một lần.</li><li>Tài liệu và Ghi chú của các quản lý cũng hiện chung; không còn ô chọn quản lý.</li></ul>"; }, rel:["gvkhongthaylop","nhatky","dangxuat"] },
 { id:"thongbaomoi", t:"Số đỏ trên menu Tài liệu (tin mới)", k:["số đỏ","chấm đỏ","dấu đỏ","thông báo mới","tin mới","ghi chú mới","tài liệu mới","có tin mới","huy hiệu","gửi bởi","ai gửi"],
   a:function(){ return chMgr()
     ? "Khi bạn thêm <b>tài liệu</b> hoặc soạn <b>ghi chú</b> cho giáo viên, trên menu <b>📚 Tài liệu</b> của giáo viên hiện <b>số đỏ</b> (số mục mới chưa xem). Tên người gửi (tên bạn) hiện nổi bật ở từng tài liệu / ghi chú. Nhớ chọn đúng giáo viên nhận bằng nút <b>👥</b>."
     : "Menu <b>📚 Tài liệu</b> hiện <b>số đỏ</b> là số tài liệu + ghi chú mới chưa xem (tên tab trình duyệt cũng hiện <b>(n)</b>). Hệ thống tự kiểm tra mỗi 1 phút, mở trang Tài liệu là số tự mất. Mỗi mục ghi rõ <b>Gửi bởi</b> quản lý nào. Chưa thấy tin dù quản lý báo đã gửi: nhờ họ kiểm tra đã chọn đúng tên bạn ở nút 👥, rồi bấm <b>🔄 Cập nhật lớp</b>."; }, rel:["tailieu","nhieuquanly"] },
 { id:"dangxuat", t:"Đăng xuất / đổi Google Sheet", k:["đăng xuất","thoát","logout","đổi sheet","chọn sheet","nhiều sheet","workspace","đổi tài khoản","đổi người dùng","hết phiên"],
   a:"Bấm <b>🚪 Đăng xuất</b> ở góc trên bên phải để đổi tài khoản. Nếu tên bạn có ở nhiều Google Sheet (nhiều quản lý) thì <b>Quản lý</b> có ô chọn Sheet cạnh nút đó. <b>Giáo viên</b> được nhiều quản lý giao lớp không cần chọn: Xem điểm, Điểm danh, Nhật ký, Tài liệu, Ghi chú đều đã gộp sẵn. Phiên đăng nhập chỉ giữ trong tab đang mở: đóng tab hoặc hết phiên thì phải đăng nhập lại.", rel:["dangnhap","vaitro","nhieuquanly"] },
 { id:"baomat", t:"Bảo mật và quyền riêng tư", k:["bảo mật","an toàn","ai thấy được","riêng tư","quyền riêng tư","bị lộ","đoán tên"],
   a:"Mọi thao tác (kể cả xem) đều được Apps Script kiểm tra tên và vai trò ở phía máy chủ. Lưu ý: thông tin đăng nhập duy nhất là <b>tên</b>, nên ai biết tên một tài khoản có thể vào bằng quyền đó; hãy giữ kín link sheet <i>Danh sách user</i>. Chatbox này chạy trên trình duyệt, không gửi nội dung chat đi đâu.", rel:["dangnhap"] },
 { id:"caidat", t:"Cài đặt ban đầu cho người quản trị", mgr:true, k:["cài đặt","cài app","setup","triển khai","danh sách user","authorizeapp","cấp quyền","lần đầu","tạo mới"],
   a:"Tóm tắt: (1) sheet <b>Danh sách user</b> chia sẻ “Bất kỳ ai có đường liên kết – Người xem”, có cột <i>Tên</i> và <i>Link</i>; (2) mỗi Google Sheet kết quả: dán Apps Script, chạy hàm <b>authorizeApp</b> và cấp quyền; (3) <b>Deploy → New version</b>; (4) mở <code>ket-qua.html</code> và đăng nhập. Chi tiết xem file <code>HUONG_DAN.md</code>.",
   tn:"Phần cài đặt dành cho người quản trị hệ thống. Bạn có thể nhờ quản lý hỗ trợ.", rel:["capnhatgs"] },
 { id:"lopchuahs", t:"Lớp mới / không thấy học sinh", k:["lớp mới","lớp chưa có học sinh","lớp không có học sinh","học sinh không hiện","không thấy học sinh","thiếu học sinh"],
   a:"Danh sách học sinh lấy từ sheet <code>_HOC_SINH</code> và từ sheet kết quả của trường (học sinh đã làm bài). Học sinh chưa có ở cả hai nơi thì chưa hiện — <b>Quản lý</b> có thể thêm bằng <b>👩‍🎓 Quản lý học sinh</b>. Lớp chưa có học sinh vẫn phân công được giáo viên.", rel:["quanlyhs","gvkhongthaylop"] },
 { id:"loiketnoi", t:"Lỗi kết nối / không tải được dữ liệu", k:["lỗi kết nối","không tải được","không gọi được api","mất mạng","lỗi mạng","bị lỗi","bị treo","đang tải","không hiện gì","trắng trang","báo lỗi gì","hiện lỗi","có lỗi"],
   a:"Thử lần lượt: (1) kiểm tra mạng; (2) tải lại trang <b>F5</b>; (3) nếu báo hết phiên thì đăng nhập lại; (4) nếu thông báo nhắc dán <i>Code.gs mới</i> thì xem mục cập nhật Apps Script. Vẫn lỗi: chụp màn hình thông báo và gửi cho người quản lý/quản trị.", rel:["capnhatgs","tucapnhat"] },
 { id:"lienhe", t:"Liên hệ hỗ trợ / báo lỗi", k:["liên hệ","hỗ trợ","báo lỗi","góp ý","người phụ trách","admin"],
   a:"Hãy liên hệ <b>người quản lý</b> hoặc người cài đặt app, kèm ảnh chụp thông báo lỗi và thao tác bạn vừa làm để được xử lý nhanh.", rel:["loiketnoi"] }
];
CHAT_KB.forEach(function(e){ e.kn = e.k.map(chNorm); });

var CH = { open:false, last:"", pos:null, cur:null, moved:false };
var CH_SIZE = 54, CH_KEY = "chatLauncherPos";
function chClamp(x, y){
  return { x: Math.min(Math.max(8, x), Math.max(8, window.innerWidth - CH_SIZE - 8)), y: Math.min(Math.max(8, y), Math.max(8, window.innerHeight - CH_SIZE - 8)) };
}
function chLoadPos(){ try { var j = JSON.parse(localStorage.getItem(CH_KEY) || "null"); if (j && isFinite(j.x) && isFinite(j.y)) return { x:+j.x, y:+j.y }; } catch(e){} return null; }
function chSavePos(){ try { localStorage.setItem(CH_KEY, JSON.stringify(CH.pos)); } catch(e){} }
function chApplyPos(){
  var p = chClamp((CH.pos || { x: window.innerWidth - CH_SIZE - 16, y: window.innerHeight - CH_SIZE - 16 }).x, (CH.pos || { y: window.innerHeight - CH_SIZE - 16 }).y);
  CH.cur = p;
  var L = qs("chLauncher"); L.style.left = p.x + "px"; L.style.top = p.y + "px";
  if (CH.open) chPlacePanel();
}
// Khung chat mở về phía còn nhiều chỗ trống quanh nút, không che nút
function chPlacePanel(){
  var P = qs("chPanel"), vw = window.innerWidth, vh = window.innerHeight, p = CH.cur || { x:8, y:8 };
  var w = Math.min(380, vw - 16), above = (p.y - 16) >= (vh - (p.y + CH_SIZE) - 16);
  var space = above ? p.y - 16 : vh - (p.y + CH_SIZE) - 16, h = Math.min(560, Math.max(220, space));
  P.style.width = w + "px"; P.style.height = h + "px";
  var left = (p.x + CH_SIZE / 2 > vw / 2) ? p.x + CH_SIZE - w : p.x, top = above ? p.y - 8 - h : p.y + CH_SIZE + 8;
  P.style.left = Math.min(Math.max(8, left), Math.max(8, vw - w - 8)) + "px";
  P.style.top = Math.min(Math.max(8, top), Math.max(8, vh - h - 8)) + "px";
}
function chById(id){ return CHAT_KB.filter(function(e){ return e.id === id; })[0]; }

function chAnswerHtml(e){
  if (e.mgr && !chMgr()) return (e.tn || "Tính năng này chỉ dành cho tài khoản <b>Quản lý</b>.") + "<div class='ch-note'>Tài khoản của bạn: Giáo viên.</div>";
  return typeof e.a === "function" ? e.a() : e.a;
}

function chMatch(q){
  var padded = " " + q + " ", scored = [];
  CHAT_KB.forEach(function(e){
    var s = 0;
    e.kn.forEach(function(p){
      if (padded.indexOf(" " + p + " ") > -1) { var n = p.split(" ").length; s += n === 1 ? 2.5 : (n === 2 ? 4 : 5.5); }
    });
    if (s) scored.push({ e:e, s:s });
  });
  scored.sort(function(a, b){ return b.s - a.s; });
  return scored;
}

var CH_SMALL = [
 { re:/^(xin chao|chao|hello|hi|alo|chao ban|chao bot)\b/, words:5, r:"greet" },
 { re:/(cam on|thanks|thank you|cảm ơn)/, words:12, r:"thanks" },
 { re:/(tam biet|bye|hen gap lai)/, words:6, r:"bye" },
 { re:/(ban la ai|ban la gi|ban co the lam gi|ban giup duoc gi|ho tro duoc gi|giup duoc gi|co the hoi gi|huong dan|tro giup|help)/, words:10, r:"about" }
];

function chSuggestIds(){ return chMgr() ? ["xemdiem","diemdanh","phancong","nhatky","capnhatgs"] : ["xemdiem","diemdanh","docbang","nhatky","gvkhongthaylop"]; }

function chAdd(cls, html, isText){
  var box = qs("chLog"), d = document.createElement("div");
  d.className = "ch-msg " + cls;
  if (isText) d.textContent = html; else d.innerHTML = html;
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
  return d;
}
function chChips(ids, label){
  var d = chAdd("bot ch-chips", (label ? "<div class='ch-chips-l'>" + label + "</div>" : ""));
  ids.forEach(function(id){
    var e = chById(id); if (!e) return;
    var b = document.createElement("button"); b.type = "button"; b.className = "ch-chip"; b.setAttribute("data-id", id); b.textContent = e.t;
    d.appendChild(b);
  });
  qs("chLog").scrollTop = qs("chLog").scrollHeight;
}
function chShow(e){
  chAdd("bot", chAnswerHtml(e));
  var rel = (e.rel || []).filter(function(id){ var x = chById(id); return id !== e.id && x && (!x.mgr || chMgr()); }).slice(0, 3);
  if (rel.length) chChips(rel, "Có thể bạn quan tâm:");
}
function chRefuse(){
  chAdd("bot", "Xin lỗi, mình chưa có thông tin để trả lời câu hỏi này. Mình chỉ hỗ trợ <b>cách sử dụng app</b> (đăng nhập, xem điểm, điểm danh, phân công giáo viên, nhật ký nhận lớp, cập nhật Apps Script…) và <b>không tra cứu được dữ liệu cụ thể</b> của học sinh hay giáo viên. Bạn có thể hỏi lại bằng cách khác, hoặc liên hệ người quản lý để được hỗ trợ thêm. Cảm ơn bạn!");
  chChips(chSuggestIds(), "Bạn có thể thử hỏi:");
}

function chAsk(text){
  text = String(text || "").trim().slice(0, 300);
  if (!text) return;
  chAdd("user", text, true);
  var q = chNorm(text), words = q ? q.split(" ").length : 0;
  if (!q) { chRefuse(); return; }
  var m = chMatch(q);
  // Chào hỏi / cảm ơn / giới thiệu chỉ khi không có từ khóa hướng dẫn nào khớp
  if (!m.length || m[0].s < 2.5) {
    for (var i = 0; i < CH_SMALL.length; i++) {
      var s = CH_SMALL[i];
      if (words <= s.words && s.re.test(q)) {
        if (s.r === "greet") { chAdd("bot", "Xin chào! Mình là trợ lý hướng dẫn sử dụng app. Bạn cần hỏi gì ạ?"); chChips(chSuggestIds()); }
        else if (s.r === "thanks") chAdd("bot", "Rất vui được giúp bạn! Cần gì thêm cứ hỏi mình nhé.");
        else if (s.r === "bye") chAdd("bot", "Chào bạn, chúc bạn làm việc hiệu quả!");
        else { chAdd("bot", "Mình là trợ lý hướng dẫn của app, trả lời theo các nội dung hướng dẫn có sẵn (không phải tra cứu dữ liệu). Bạn có thể hỏi về các chủ đề sau:"); chChips(chSuggestIds()); }
        return;
      }
    }
    chRefuse(); return;
  }
  chShow(m[0].e);
  // hai chủ đề sát điểm nhau -> gợi ý thêm
  if (m[1] && m[1].s >= m[0].s - 1 && m[1].s >= 4) chChips([m[1].e.id], "Hoặc có phải bạn muốn hỏi:");
}

function chSync(){
  var on = typeof AUTH !== "undefined" && !!AUTH && qs("connectedBar") && qs("connectedBar").style.display !== "none";
  qs("chLauncher").style.display = on ? "" : "none";
  if (!on) chSetOpen(false);
}
function chSetOpen(o){
  CH.open = o;
  qs("chPanel").style.display = o ? "flex" : "none";
  qs("chLauncher").setAttribute("aria-expanded", o ? "true" : "false");
  qs("chLauncher").classList.toggle("open", o);
  if (o) {
    qs("chLauncher").classList.add("seen");
    chPlacePanel();
    if (!qs("chLog").children.length) { chAdd("bot", "Xin chào! Mình là trợ lý hướng dẫn sử dụng app. Hỏi mình cách làm một việc nào đó, hoặc chọn nhanh bên dưới."); chChips(chSuggestIds()); }
    setTimeout(function(){ qs("chInput").focus(); }, 50);
  }
}

// Kéo để di chuyển nút (chuột / cảm ứng); bấm (không kéo) để mở/đóng; phím mũi tên khi đang chọn nút cũng di chuyển được
(function(){
  var L = qs("chLauncher"), st = null;
  L.addEventListener("pointerdown", function(ev){
    if (ev.button > 0) return;
    CH.moved = false;
    st = { sx: ev.clientX, sy: ev.clientY, ox: CH.cur.x, oy: CH.cur.y, id: ev.pointerId, drag: false };
    try { L.setPointerCapture(ev.pointerId); } catch(e){}
  });
  L.addEventListener("pointermove", function(ev){
    if (!st || ev.pointerId !== st.id) return;
    var dx = ev.clientX - st.sx, dy = ev.clientY - st.sy;
    if (!st.drag && Math.abs(dx) + Math.abs(dy) < 6) return;
    st.drag = true; CH.moved = true; L.classList.add("drag");
    CH.pos = chClamp(st.ox + dx, st.oy + dy); chApplyPos();
  });
  function end(ev){
    if (!st || ev.pointerId !== st.id) return;
    if (st.drag) chSavePos();
    L.classList.remove("drag"); st = null;
  }
  L.addEventListener("pointerup", end); L.addEventListener("pointercancel", end);
  L.addEventListener("click", function(){ if (CH.moved) { CH.moved = false; return; } chSetOpen(!CH.open); }); // bỏ qua click sinh ra sau khi kéo
  L.addEventListener("keydown", function(ev){
    var d = { ArrowLeft:[-20,0], ArrowRight:[20,0], ArrowUp:[0,-20], ArrowDown:[0,20] }[ev.key];
    if (!d) return;
    ev.preventDefault(); CH.pos = chClamp(CH.cur.x + d[0], CH.cur.y + d[1]); chApplyPos(); chSavePos();
  });
  window.addEventListener("resize", chApplyPos);
})();
qs("chClose").addEventListener("click", function(){ chSetOpen(false); qs("chLauncher").focus(); });
qs("chClear").addEventListener("click", function(){ qs("chLog").innerHTML = ""; chAdd("bot", "Đã xóa hội thoại. Bạn cần hỏi gì tiếp ạ?"); chChips(chSuggestIds()); });
qs("chForm").addEventListener("submit", function(ev){ ev.preventDefault(); var v = qs("chInput").value; qs("chInput").value = ""; chAsk(v); });
qs("chLog").addEventListener("click", function(ev){
  var b = ev.target.closest ? ev.target.closest("button.ch-chip") : null; if (!b) return;
  var e = chById(b.getAttribute("data-id")); if (!e) return;
  chAdd("user", e.t, true); chShow(e);
});
document.addEventListener("keydown", function(ev){ if (ev.key === "Escape" && CH.open && document.activeElement && qs("chPanel").contains(document.activeElement)) chSetOpen(false); });
CH.pos = chLoadPos(); chApplyPos(); chSync();
