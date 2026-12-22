// Default initial scripts mapped by PowerPoint permanent sldId (from ppt/presentation.xml).
// Clean, natural spoken Vietnamese with crisp numbers (2,5D, 9m, 60 Hz, 8443, 503) — easy to read & memorize!
export const SEED_BY_SLD_ID = {
  "256": {
    group: "MỞ ĐẦU",
    dur: 18,
    hook: "Chào Hội đồng → 3 thành viên (Thành, Vũ, Đông) → Tên đề tài",
    breath: "Lấy hơi trước chữ 'xin trình bày' để đọc trọn tên đề tài dõng dạc.",
    speech:
      "Em xin kính chào Quý Thầy Cô trong Hội đồng bảo vệ ạ. [Ngắt nhẹ]\n" +
      "Em là Cao Minh Thành, đại diện nhóm gồm em, bạn Chu Quang Vũ và bạn Lại Duy Đông [Lấy hơi] xin trình bày đề tài: [Nhấn giọng] Nghiên cứu và xây dựng thư viện mô phỏng gameplay cho game bóng chuyền trên nền tảng Unity."
  },
  "257": {
    group: "GAME, LUẬT CHƠI & MỤC TIÊU",
    dur: 38,
    hook: "Game 2,5D → Luật sân 9m, lưới 2,8m, 11/15 điểm, giao bóng 9m, tối đa 3 chạm, nhảy >80%, thể lực & trượt → 4 Mục tiêu (1v1)",
    breath: "3 câu tự nhiên gói trọn Giới thiệu game, 6 nhóm luật bóng chuyền và 4 mục tiêu đề tài.",
    speech:
      "[Chỉ vào sơ đồ] Sản phẩm của đề tài là The Spike Cross Remastered — tựa game bóng chuyền đối kháng góc nhìn ngang 2,5D mô phỏng bám sát luật bóng chuyền thực tế. [Lấy hơi]\n" +
      "Trận đấu diễn ra trên sân 9m mỗi bên, lưới cao 2,8m, chạm 11 hoặc 15 điểm: [Ngắt nhẹ] giao bóng sau vạch 9m gồm cả nhảy đập 2 pha, phối hợp tối đa 3 chạm từ đỡ bước một, chuyền dựng đến bật nhảy trên 80% độ cao để đập bóng, kèm thanh thể lực và trượt cứu bóng. [Lấy hơi]\n" +
      "Trong phạm vi thi đấu 1 đấu 1 với máy và quản lý đội hình ngoài trận, nhóm đặt 4 mục tiêu: xây dựng lõi C++20 gắn với Unity, triển khai Log Server trên VPS, huấn luyện Bot AI và tích hợp 3 phân hệ."
  },
  "258": {
    group: "KHẢO SÁT & LÝ DO CHỌN C# + C++",
    dur: 48,
    hook: "Khảo sát The Spike Cross → Nhược điểm C# thuần → 4 lợi thế C# + C++ (1. Headless 50k nhịp/s & AI <0,05ms | 2. Tất định 0B GC & Log -98% | 3. Đa nền tảng & chuyển sang Unreal/Godot | 4. Online Authoritative Server)",
    breath: "Đếm rõ 4 ý (Một là / Hai là / Ba là / Bốn là) — rất dễ thuộc và bao quát trọn lý do kiến trúc.",
    speech:
      "Khảo sát game The Spike Cross cho thấy: nếu viết bằng C# thuần gắn chặt vào Unity thì vật lý dễ lệch theo FPS, dễ khựng khung hình do thu gom rác trên di động và không thể tách đồ họa để chạy hàng vạn trận huấn luyện AI. [Lấy hơi]\n" +
      "Vì vậy, nhóm kết hợp C# Unity làm tầng trình diễn với lõi C++20 độc lập qua C-ABI, cùng Java – MongoDB và Python scikit-learn nhờ 4 lợi thế cốt lõi: [Ngắt nhẹ]\n" +
      "Một là chạy không đồ họa đạt gần 50.000 nhịp/giây và suy luận AI ngay trong C++ dưới 0,05 ms. [Ngắt nhẹ]\n" +
      "Hai là tính tất định tuyệt đối với 0 Byte GC, giúp chỉ cần gửi nhật ký thao tác nhẹ hơn 98% về Server để tái mô phỏng lại trận đấu. [Lấy hơi]\n" +
      "Ba là tương thích đa nền tảng và tự do chuyển đổi Engine — có thể đưa nguyên thư viện sang Unreal hay Godot mà không phải viết lại luật chơi. [Ngắt nhẹ]\n" +
      "Bốn là khi mở rộng Online, nhúng lõi C++ siêu nhẹ này lên Linux sẽ có ngay một Authoritative Game Server xác thực thao tác và chống gian lận."
  },
  "259": {
    group: "KIẾN TRÚC TỔNG THỂ",
    dur: 22,
    hook: "3 phân hệ (Trái: Thành Game/C++ · Giữa: Vũ Server VPS · Phải: Đông Bot AI) → Khép kín 2 chiều (Log đi, .bin về)",
    breath: "Chỉ tay Trái → Giữa → Phải theo đúng 3 khối trên sơ đồ.",
    speech:
      "[Chỉ vào sơ đồ] Kiến trúc tổng thể gồm 3 phân hệ: bên trái là lõi C++20 và Game Unity do em phụ trách; ở giữa là Log Server trên VPS của bạn Chu Quang Vũ; bên phải là hệ thống Bot AI của bạn Lại Duy Đông. [Lấy hơi]\n" +
      "Hệ thống khép kín hai chiều: nhật ký thao tác gửi qua HTTPS về Server cho AI học, rồi xuất tệp nhị phân .bin nạp ngược vào C++ điều khiển đối thủ."
  },
  "260": {
    group: "YÊU CẦU & USE CASE",
    dur: 18,
    hook: "23 FR (+7 quy tắc dữ liệu) & 13 NFR → Use Case tổng quan 4 tác nhân → 26 sơ đồ thiết kế UML",
    breath: "Nêu gọn 3 ý: Số FR/NFR → Use Case tổng quan → 26 sơ đồ thiết kế.",
    speech:
      "Toàn hệ thống đặc tả 23 yêu cầu chức năng chính kèm 7 quy tắc dữ liệu và 13 yêu cầu phi chức năng. [Lấy hơi]\n" +
      "[Chỉ vào sơ đồ] Bốn tác nhân trên biểu đồ Use Case tổng quan được mô hình hóa chi tiết qua 26 sơ đồ thiết kế UML trong báo cáo."
  },
  "261": {
    group: "GAME 01/08",
    dur: 18,
    hook: "Phân hệ 1 (Thành) → ECS tập thưa 15 kho → Tách trạng thái bền vững & ý định ngắn hạn",
    breath: "Nhấn rõ 'ECS tập thưa kết hợp Data-driven'.",
    speech:
      "Đi vào phân hệ đầu tiên do em thực hiện là thư viện mô phỏng C++20 và ứng dụng Game. [Ngắt nhẹ]\n" +
      "[Chỉ vào sơ đồ] Thực thể trên sân được quản lý bằng 15 kho thành phần theo kiến trúc ECS tập thưa kết hợp Data-driven, [Lấy hơi] tách riêng trạng thái bền vững với ý định ngắn hạn mỗi nhịp và độc lập hoàn toàn khỏi Unity."
  },
  "262": {
    group: "GAME 02/08",
    dur: 18,
    hook: "Nhịp cố định 1/60s → 16 bước qua 3 khối (1. Sinh ý định → 2. Giải tham số → 3. Cập nhật tọa độ & chấm điểm)",
    breath: "Đọc mạch lạc 3 khối tuyến tính.",
    speech:
      "Mỗi nhịp cố định 1/60 giây thực thi 16 bước hệ thống qua 3 khối tuyến tính: [Ngắt nhẹ] khối 1 sinh ý định hợp lệ; khối 2 giải tham số chuyển động và quỹ đạo; [Lấy hơi] sau đó khối 3 mới cập nhật tọa độ và xét luật chấm điểm."
  },
  "263": {
    group: "GAME 03/08",
    dur: 19,
    hook: "Attack Serve 2 pha → Nhảy đạt 80% đập 3 mức lực → Thể lực gây văng bóng & Trượt cứu bóng",
    breath: "Lấy hơi sau 'đập 3 mức lực'.",
    speech:
      "Về cơ học cầu thủ, thư viện hoàn thiện giao bóng tấn công 2 pha, bật nhảy đạt từ 80% độ cao mới được đập 3 mức lực, [Lấy hơi] cùng cơ chế hao thể lực gây văng bóng khi đỡ đòn mạnh và trượt cứu bóng sát sàn bảo toàn thể lực."
  },
  "264": {
    group: "GAME 04/08",
    dur: 18,
    hook: "Parabol giải tích biết ngay điểm rơi → Quét ngang chống xuyên lưới mỏng → Nảy sàn 2 giai đoạn, biên 9m & Slow-Motion",
    breath: "Gói gọn vật lý bóng và máy trạng thái pha bóng.",
    speech:
      "Đường bay của bóng tính bằng hàm parabol giải tích giúp xác định tức thời điểm rơi, [Ngắt nhẹ] kết hợp quét đoạn ngang chống xuyên lưới mỏng giữa sân, [Lấy hơi] xử lý nảy sàn 2 giai đoạn, xét biên 9m và chuyển động chậm khi đập bóng."
  },
  "265": {
    group: "GAME 05/08",
    dur: 18,
    hook: "Cầu nối C-ABI 60 Hz → Gửi Input 36B xuống, nhận Snapshot 4.772B về → Bảng 2 vùng đệm 0 Byte GC",
    breath: "Nhấn rõ luồng 2 chiều Input xuống / Snapshot về không tốn GC.",
    speech:
      "[Chỉ vào sơ đồ] Để nối C++ với Unity 6 ở nhịp 60 Hz, em xây dựng cầu nối nhị phân C-ABI cùng bảng dữ liệu 2 vùng đệm tĩnh. [Ngắt nhẹ]\n" +
      "Mỗi nhịp, Unity gửi gói Input xuống lõi và nhận về bản chụp Snapshot toàn trận [Lấy hơi] với 0 Byte cấp phát thu gom rác."
  },
  "266": {
    group: "GAME 06/08",
    dur: 15,
    hook: "12 Scene liên thông → Sảnh chính ↔ Quản lý ngoài trận ↔ Sân hướng dẫn & sân thi đấu",
    breath: "Câu ngắn chuyển mượt sang giao diện thực tế.",
    speech:
      "Phía trên cầu nối đó, ứng dụng trên Unity 6 gồm 12 màn hình chức năng liên thông, [Ngắt nhẹ] nối từ sảnh chính, quản lý hồ sơ ngoài trận [Lấy hơi] đến các sân hướng dẫn và sân thi đấu."
  },
  "267": {
    group: "GAME 07/08",
    dur: 20,
    hook: "Trái: 3 sân Tutorial, 11 màn PvE, Đấu trường PvP → Phải: Gacha 18 cầu thủ, ghép đá 3:1 & lưu JSON .bak",
    breath: "Chỉ tay Trái → Phải khớp 2 cụm ảnh trên slide.",
    speech:
      "[Chỉ vào sơ đồ] Bên trái là 3 sân hướng dẫn tương tác, 11 màn Chiến dịch PvE và Đấu trường PvP đặt cược; [Lấy hơi] bên phải là Gacha 18 cầu thủ, nâng chỉ số, ghép đá 3 đổi 1 và lưu hồ sơ JSON nguyên tử kèm bản dự phòng .bak tự khôi phục."
  },
  "268": {
    group: "GAME 08/08",
    dur: 18,
    hook: "Sân 2,5D + Phím ngữ cảnh + Song ngữ Việt–Anh + Ghi log kép → Windows & 1 tệp APK Android",
    breath: "Chốt phần Game và bắc cầu sang Server.",
    speech:
      "Khép lại phần Game là sân đấu 2,5D với phím cảm ứng theo ngữ cảnh, song ngữ Việt – Anh và bộ ghi nhật ký kép. [Lấy hơi]\n" +
      "Sản phẩm đã đóng gói chạy ổn định trên Windows và xuất thành [Nhấn giọng] một tệp cài đặt APK duy nhất trên Android."
  },
  "269": {
    group: "SERVER 01/03",
    dur: 18,
    hook: "Phân hệ 2 (Chu Quang Vũ) → Java 17 trên VPS Ubuntu → HTTPS :8443 tách khóa Ghi và Đọc",
    breath: "Nêu rõ phần việc của bạn Chu Quang Vũ.",
    speech:
      "Từ nguồn nhật ký do Game gửi lên, em chuyển sang phân hệ Server do bạn Chu Quang Vũ thực hiện. [Ngắt nhẹ]\n" +
      "[Chỉ vào sơ đồ] Dịch vụ Java 17 trên VPS Ubuntu mở cổng HTTPS 8443 để kiểm định gói Start, Action, End [Lấy hơi] và cấp API chỉ đọc tách khóa riêng cho phía AI."
  },
  "298": {
    group: "SERVER 02/03",
    dur: 15,
    hook: "Xử lý gửi lại khi lỗi mạng/DB → Mã 503 để Game giữ gói gửi bù → Mã 200 ghi đè không nhân bản",
    breath: "Giải thích gọn cơ chế chịu lỗi gửi lại trên sơ đồ.",
    speech:
      "[Chỉ vào sơ đồ] Khi cơ sở dữ liệu tạm gián đoạn, máy chủ trả mã 503 để Game giữ gói trong hàng đợi và tự động gửi bù sau; [Lấy hơi] khi gửi lại gói trùng, máy chủ ghi đè an toàn và trả mã 200 để không bị nhân bản dữ liệu."
  },
  "270": {
    group: "SERVER 03/03 · CSDL",
    dur: 16,
    hook: "Thiết kế CSDL MongoDB → Mỗi trận 1 collection riêng → Khóa _id cố định (meta_start, frame_X, meta_end) chống trùng 100%",
    breath: "Khép trọn cặp Server + Thiết kế CSDL MongoDB trước khi sang AI.",
    speech:
      "Để đạt được tính chống trùng đó, cơ sở dữ liệu MongoDB lưu mỗi trận vào một collection riêng với khóa _id cố định cho đầu trận, từng nhịp và cuối trận, [Lấy hơi] đảm bảo toàn vẹn dù các gói tin đến lặp hay đảo thứ tự."
  },
  "299": {
    group: "AI 01/06",
    dur: 18,
    hook: "Phân hệ 3 (Lại Duy Đông) → Python spike_ai ↔ Lõi C++ qua 3 hợp đồng (CSV, 21 đặc trưng, tệp .bin)",
    breath: "Nêu rõ phần việc của bạn Lại Duy Đông.",
    speech:
      "Tiếp nối nguồn dữ liệu và lõi C++, phân hệ thứ ba do bạn Lại Duy Đông đảm nhận là hệ thống huấn luyện và đánh giá Bot AI. [Ngắt nhẹ]\n" +
      "[Chỉ vào sơ đồ] Phân hệ kết nối kho mã Python spike_ai với lõi C++ [Lấy hơi] qua 3 hợp đồng về nhật ký CSV, 21 đặc trưng và tệp mô hình nhị phân .bin."
  },
  "300": {
    group: "AI 02/06",
    dur: 19,
    hook: "Kiểm định log → 21 đặc trưng đối xứng qua lưới (trạng thái ngay trước cú đánh) → Chia theo trận → Random Forest 100 cây",
    breath: "Một câu gãy gọn theo 4 bước trên hình.",
    speech:
      "Đường ống tự động kiểm định nhật ký, trích xuất 21 đặc trưng đối xứng qua lưới ở trạng thái ngay trước cú đánh để chống rò rỉ nhãn, [Lấy hơi] rồi chia tập theo mã trận và huấn luyện mô hình Random Forest 100 cây quyết định."
  },
  "301": {
    group: "AI 03/06",
    dur: 20,
    hook: "MatchRunner không đồ họa → 20 trận / 4,2s (~49.600 nhịp/s, gấp 827×) → 15.600 trận / 21 phút trên 12 luồng",
    breath: "Nhấn rõ con số 20 trận trong 4,2 giây (~50.000 nhịp/giây).",
    speech:
      "[Chỉ vào sơ đồ] Lợi thế tách lõi C++ thể hiện rõ nhất qua công cụ không đồ họa MatchRunner: mô phỏng 20 trận chỉ mất 4,2 giây, đạt [Nhấn giọng] gần 50.000 nhịp/giây — nhanh gấp 827 lần thời gian thực. [Lấy hơi]\n" +
      "Nhờ đó, 15.600 trận đánh giá hoàn tất chỉ trong 21 phút trên 12 luồng song song."
  },
  "302": {
    group: "AI 04/06",
    dur: 18,
    hook: "Tự học DAgger cho Bot Hard → Chuyên gia quy tắc gắn nhãn sửa lỗi tình huống mới → Kiểm chứng qua 2 đợt hạt giống",
    breath: "Ngắn gọn, đi thẳng vào cách Bot Hard tiến bộ.",
    speech:
      "Dựa trên tốc độ đó, vòng tự học DAgger cho Bot tự đấu và dùng chuyên gia quy tắc sửa nhãn ở những tình huống mới phát sinh. [Lấy hơi]\n" +
      "Ứng viên mỗi vòng phải vượt qua 2 đợt đấu kiểm chứng độc lập theo hạt giống trước khi được chọn làm Bot Hard."
  },
  "303": {
    group: "AI 05/06",
    dur: 18,
    hook: "Bot lai trong trận: Random Forest chọn ý định phối hợp/nhảy đập + Vật lý đón điểm rơi & Mặt nạ lọc cú lỗi",
    breath: "Hai vế song song rất dễ nhớ.",
    speech:
      "Trong trận đấu, đối thủ vận hành theo kiến trúc Bot lai: [Ngắt nhẹ] mô hình Random Forest chọn thời điểm phối hợp và nhảy đập, [Lấy hơi] còn lõi vật lý dẫn đường đón điểm rơi và mặt nạ an toàn lọc bỏ các cú đánh mắc lưới hoặc ra ngoài sân."
  },
  "304": {
    group: "AI 06/06",
    dur: 19,
    hook: "Xuất .bin nhúng 20 Golden Test → Hoàn thiện 3 mức Easy / Medium / Hard + Bot Expert + Model xếp mức người chơi",
    breath: "Khép lại trọn vẹn phân hệ AI.",
    speech:
      "Mô hình huấn luyện xong được xuất sang tệp nhị phân .bin nhúng 20 mẫu Golden Test để khớp tuyệt đối giữa Python và C++. [Lấy hơi]\n" +
      "Kết quả đối đầu xác nhận 3 mức độ khó Dễ, Trung bình, Khó phân tầng rõ rệt, đi kèm mức chuyên gia và mô hình gợi ý độ khó."
  },
  "305": {
    group: "MÔI TRƯỜNG & VẬN HÀNH",
    dur: 20,
    hook: "Windows/Android · VPS 2GB RAM · Python/C++ → Game gửi log lên MongoDB VPS → ReplayRunner kéo về khớp từng Byte",
    breath: "Tóm gọn chu trình thực tế đã chạy thông.",
    speech:
      "[Chỉ vào sơ đồ] Hệ thống đã cài đặt và vận hành thực tế trên Windows, điện thoại Android, VPS Ubuntu 2 GB RAM và môi trường Python – C++. [Lấy hơi]\n" +
      "Chu trình từ Game gửi nhật ký trận đấu lên MongoDB VPS đến ReplayRunner tải về tái mô phỏng khớp từng Byte khi có hạt giống seed đều đã chạy thông."
  },
  "306": {
    group: "KIỂM THỬ & ĐÁNH GIÁ",
    dur: 30,
    hook: "Game: 1,13 µs/nhịp, 0B GC, 60 FPS | Server: 17/17 Test-Case & 20 client (10.140 HTTP 200) | AI: 20 Golden Test & 1.200 người chơi giả lập (79% → 68% → 23%)",
    breath: "Đọc 3 câu ứng với đúng 3 hàng Game → Server → AI trong bảng.",
    speech:
      "Về kết quả kiểm thử trực tiếp trên bảng: [Ngắt nhẹ] Phân hệ Game đạt 1,13 µs mỗi nhịp C++, 0 Byte GC, chạy bền 100.000 nhịp và giữ ổn định 60 FPS. [Lấy hơi]\n" +
      "Phân hệ Server vượt qua 17/17 kịch bản và chịu tải 20 máy khách đồng thời với 10.140 yêu cầu HTTP 200 không lỗi. [Lấy hơi]\n" +
      "Phân hệ AI khớp 100% 20 mẫu Golden Test, và đấu trên 1.200 người chơi giả lập cho thấy tỷ lệ điểm người chơi giảm rõ từ 79,1% ở mức Dễ xuống 68,2% ở Trung bình và 22,8% ở mức Khó."
  },
  "307": {
    group: "KẾT LUẬN & HƯỚNG PHÁT TRIỂN",
    dur: 24,
    hook: "Đạt 4 mục tiêu → 2 việc còn lại (thêm seed vào log Unity, nạp .bin trên Android APK) → Mở rộng 3v3 & Online Authoritative Server",
    breath: "Đủ 3 ý: Kết quả đạt được → Hạn chế hiện tại → Hướng mở rộng.",
    speech:
      "Tổng kết lại, đồ án đã hoàn thành cả 4 mục tiêu trên 3 phân hệ Game, Log Server và Bot AI. [Lấy hơi]\n" +
      "Hai hạn chế cần hoàn thiện tiếp là nhật ký trận thật từ Unity chưa đính kèm mã seed và tệp mô hình AI .bin hiện mới nạp trên bản Windows. [Ngắt nhẹ]\n" +
      "Hướng phát triển tới của nhóm là bổ sung seed vào log trận thật, mở cổng C-ABI nạp mô hình trên Android APK, nâng lên thể thức 3 đấu 3 và đưa lõi C++ lên Linux làm Authoritative Server cho chế độ Online."
  },
  "308": {
    group: "KẾT THÚC & CHUYỂN DEMO",
    dur: 12,
    hook: "Cảm ơn Hội đồng → Chuyển sang 5 phút trình diễn sản phẩm thực tế",
    breath: "Kết thúc đĩnh đạc dưới 10 phút, mời Hội đồng xem Demo.",
    speech:
      "Phần trình bày trên slide của nhóm em xin kết thúc tại đây. [Ngắt nhẹ]\n" +
      "Em xin trân trọng cảm ơn Quý Thầy Cô đã lắng nghe, [Lấy hơi] và ngay sau đây nhóm em xin phép chuyển sang phần trình diễn sản phẩm trong 5 phút ạ."
  }
};
