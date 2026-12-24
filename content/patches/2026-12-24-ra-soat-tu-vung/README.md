# Bản vá rà soát từ vựng (24/12/2026)

Chưa áp vào Google Sheet hay DB. Bản vá lập từ dữ liệu Sheet ngày 23/12/2026, `key` không đổi ở bất kỳ dòng nào.

- `sua.csv`: các ô cần sửa (`cu` → `moi`), gồm nghĩa, nghĩa phụ, loại từ, phiên âm, cấp, chủ đề và câu ví dụ.
- `bo.csv`: các dòng cần bỏ khỏi Sheet, kèm lý do. Với mục trùng, `giu_lai` là key được giữ.
- `phan-van.md`: các nhóm từng phân vân và quyết định (bỏ tên riêng nghĩa hiếm, giữ năm nhóm còn lại).
- `trung-en-pos-khac-nghia.txt`: các nhóm cùng từ, cùng loại từ nhưng khác nghĩa, đều giữ.

## Cách áp dụng

1. Tạo CSV đã vá từ Sheet hiện tại, rồi kiểm tra:

   ```bash
   npm run content:patch -- --patch content/patches/2026-12-24-ra-soat-tu-vung --out-dir content/import/da-va
   npm run content:validate -- --from-dir content/import/da-va
   ```

2. Sao lưu Sheet (Tệp → Tạo bản sao). Với các tab A1…C2 và `sentences`: mở tab, Tệp → Nhập → tải CSV cùng tên lên →
   "Thay thế trang tính hiện tại", và **tắt** "Chuyển đổi văn bản thành số, ngày và công thức". Không cần nhập các tab khác.
3. Xem trước rồi mới ghi vào DB:

   ```bash
   npm run content:sync -- --dry-run --retire-missing
   ```

Các dòng trong `bo.csv` chuyển sang `retired` khi sync có `--retire-missing`: từ bị ẩn khỏi bài học nhưng key và tiến độ vẫn
còn. Không có cờ đó thì từ đã xóa trên Sheet vẫn hiện trong app. `--retire-missing` áp dụng cho **mọi** key vắng trên Sheet, kể cả
525 key cũ có trong `content/backup` mà Sheet không còn. Nếu tổng vượt 2% thì lệnh dừng; hãy đọc danh sách trước khi thêm `--force`.
