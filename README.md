# Phòng Luyện Đọc & Thuyết Trình Bảo Vệ Đồ Án (`rehearsal-app`)

Toàn bộ mã nguồn web, bộ biên dịch PowerPoint `.pptx` trực tiếp, API đồng bộ thời gian thực trên Vercel và file slide gốc đều nằm gói gọn trong **duy nhất 1 thư mục này** (`Thesis_Defense_Slides/rehearsal-app`).

## 1. Cấu trúc thư mục duy nhất

- `slides.pptx` — **File PowerPoint gốc duy nhất**. Khi bạn hoặc thành viên trong nhóm mở file này bằng Microsoft PowerPoint để sửa nội dung/sơ đồ/bố cục, lưu lại rồi `git push`, trang web trên Vercel sẽ tự động biên dịch lại `slides.pptx` và cập nhật toàn bộ slide mới (mà **không làm mất** các đoạn lời thuyết trình đã sửa trên web nhờ gắn theo `sldId` cố định của PowerPoint).
- `scripts/compile-pptx.mjs` — Trình biên dịch OpenXML đọc trực tiếp `slides.pptx` trong bước `npm run build` trên Vercel, trích xuất hình ảnh và dựng sân khấu vector `16:9` (`1280×720`) sắc nét.
- `scripts/seed-scripts.mjs` — Lời thuyết trình mặc định ban đầu tự nhiên, dễ thuộc cho các slide chính (còn các slide Phụ lục hoặc slide mới thêm sẽ tự động lấy từ ô **Speaker Notes** của PowerPoint).
- `api/sync.mjs` — Vercel Function kết nối Upstash Redis (`sin1` Singapore) xử lý:
  1. **Sửa lời đọc trực tiếp đồng bộ thời gian thực** cho mọi người đang mở trang web.
  2. **Chế độ thuyết trình cùng nhau (`📡 Chế độ thuyết trình cùng nhau`)**:
     - **Khi BẬT (`☑`)**: Mọi thao tác chuyển slide (`← / →`) và bấm đồng hồ (`Bắt đầu / Tạm dừng / Reset`) đều đồng bộ trực tiếp lên Vercel để người xem cùng theo dõi và giám sát theo thời gian thực.
     - **Khi TẮT (`☐`)**: Người thuyết trình tự luyện độc lập, tiến độ slide và đồng hồ chỉ lưu ở `localStorage` và `Cookie` trên trình duyệt cá nhân.
- `public/` — Giao diện trình chiếu, khung sửa text trực tiếp và bộ dựng slide vector.

## 2. Quy trình cập nhật Slide trên repo riêng `SlideDefense`

Repo độc lập: **https://github.com/thanh551419a/SlideDefense.git** (nhánh `main`).

```bash
# Lần đầu lấy repo về máy:
git clone https://github.com/thanh551419a/SlideDefense.git
cd SlideDefense

# Mỗi lần mở slides.pptx bằng PowerPoint sửa xong (Ctrl+S):
git pull origin main
git add slides.pptx
git commit -m "Update slides.pptx"
git push origin main
```

Ngay khi `git push origin main`, web https://spike-defense-rehearsal.vercel.app tự động đọc commit mới nhất của `slides.pptx` trên repo `SlideDefense` và cập nhật toàn bộ slide sau vài giây (hoặc nhấp vào nhãn `📑 slides.pptx ... 🔄` ở góc trái trên khung slide).
