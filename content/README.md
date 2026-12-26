# Nội dung (Google Sheet → Postgres)

Google Sheet là **nguồn sự thật** của mọi nội dung. Ứng dụng không đọc thẳng từ Sheet:
script `content:sync` (Bước 1) kéo CSV từng tab, kiểm tra định dạng rồi upsert vào Postgres.

## Các tab

| Tab | Cột bắt buộc | Cột tùy chọn |
|---|---|---|
| `A1` `A2` `B1` `B2` `C1` `C2` (từ vựng, mỗi cấp một tab) | `key, en, vi, pos, cefr, domain, topics` | `vi_alt, ipa, rank, note` |
| `sentences` | `key, en, words` | `vi, kind, cefr, source, note` |
| `grammar` | `key, level, question, options, answer` | `topic, explanation, note` |
| `passages` (bài đọc / bài nghe) | `key, skill, level, title, text` | `topic, audio, source, note` |
| `passage_questions` (câu hỏi của bài) | `key, passage, kind, question, options, answer` | `explanation, note` |
| `reading` (bài đọc, cột riêng) | `key, title, cefr, text` | `level_src, topic, words, source, license, note` |
| `reading_questions` (câu hỏi của `reading`) | `key, passage, type, question, options, answer` | `level, explanation, note` |
| `topics` | `slug, title, cefr, domain` | `emoji, sort` |
| `domains` | `code, title` | `emoji` |

Hàng 1 là tiêu đề; **tên cột là hợp đồng**. Cột thừa bị cảnh báo và bỏ qua; thiếu cột bắt buộc là lỗi.
Tab không có trong `content/sheet.config.json` (ví dụ `Nguon_va_ghi_chu`) không được nạp.
`domains` và `topics` là bắt buộc; `sentences`, `grammar`, `passages`, `passage_questions` có thể chưa có (chỉ cảnh báo).
**Trước khi chạy `content:sync` lần đầu sau khi có hai tab mới, hãy tạo hai tab `passages` và `passage_questions` trên Sheet** (chỉ cần hàng tiêu đề):
nếu tab không tồn tại, Google trả về tab đầu tiên thay vì báo lỗi, và việc kiểm tra sẽ báo thiếu cột.

## Quy ước từng cột (tab từ vựng)

- `key`: dạng `en:pos:n`, **chữ thường**, khoảng trắng trong `en` → `-` (vd `ice-cream:n:1`). Duy nhất xuyên mọi tab.
  Không gõ tay: chạy `npm run content:genkeys`. Chuyển từ sang cấp khác = chuyển dòng sang tab mới, sửa `cefr`, **giữ nguyên `key`**.
- `en`: dạng gốc của từ, không chứa dấu `:`.
- `vi`: **một nghĩa chính, ngắn gọn** (dùng làm đáp án trắc nghiệm). Nghĩa phụ → `vi_alt`, ngăn cách bằng `;`.
- `pos`: một trong `n v adj adv prep conj pron det interj num modal aux phr` (sửa danh sách ở `content/schema/constants.ts`).
- `cefr`: phải **khớp tên tab**.
- `domain`: đúng **một** `code` trong tab `domains` (`general` là bắt buộc; chỉ `general` tính cho điều kiện qua cấp).
- `topics`: một hoặc nhiều `slug` trong tab `topics`, ngăn cách bằng `,`.
- `rank`: số nguyên, thứ tự học trong cấp (nhỏ = học trước). Để trống → xếp sau cùng.

`sentences.words`: các `key` từ xuất hiện trong câu, ngăn cách bằng `,`.
`grammar.options`: các lựa chọn ngăn cách bằng `|`; `answer` là số thứ tự (từ 1) hoặc đúng văn bản của một lựa chọn.

## Bài đọc và bài nghe (`passages`, `passage_questions`)

Một đoạn văn (`passages`) có nhiều câu hỏi (`passage_questions`), nối nhau bằng cột `passage` = `key` của đoạn.

- `key`: tự đặt, duy nhất, không chứa khoảng trắng (gợi ý `p:r:a1:1` = bài đọc A1 số 1, `p:l:b1:2` = bài nghe B1 số 2; câu hỏi `pq:r:a1:1:3`).
- `skill`: `reading` hoặc `listening`. `level`: một cấp CEFR (A1…C2).
- `text`: bài đọc thì hiển thị cho người học; **bài nghe thì là lời thoại để đọc to** (giọng đọc của trình duyệt), chỉ lộ sau khi nộp bài.
  Nhiều người nói: mỗi người một dòng (`A: …` / `B: …`), xuống dòng ngay trong ô.
- `audio` (tùy chọn): tên file / URL audio. Để trống thì dùng giọng đọc của trình duyệt.
- `kind`: `mcq` (chọn đáp án) hoặc `tf` (đúng/sai).
  - `mcq`: `options` 2–6 lựa chọn ngăn cách bằng `|`; `answer` là số thứ tự (từ 1) hoặc đúng văn bản của một lựa chọn.
  - `tf`: để trống `options`; `answer` là `true`/`false` (hoặc `đúng`/`sai`).
- Thứ tự câu hỏi trong một bài theo thứ tự dòng trên Sheet.
- Bài chưa có câu hỏi hợp lệ nào chỉ bị cảnh báo (`NO_QUESTIONS`) và sẽ không được dùng ra đề.
- Hai bảng này chứa đáp án nên giống `grammar_questions`: trình duyệt không đọc trực tiếp, chỉ server.
- Bộ mẫu để dán vào Sheet: `content/seed/passages.csv` và `content/seed/passage_questions.csv` (mỗi cấp A1–C1 một bài đọc và một bài nghe).

## Tab `reading` / `reading_questions` (bài đọc có cột riêng)

Hai tab này là nơi nhập bài đọc dài (ví dụ từ OneStopEnglish). Cột khác `passages`, nhưng lúc đọc Sheet code tự chuyển
chúng thành bài đọc (`skill = reading`) và gộp chung với `passages` / `passage_questions`: cùng bảng DB, cùng bài thi,
cùng `content:validate` / `content:sync`. Không cần nhập hai lần. Tab không có trên Sheet thì bị bỏ qua.

- `reading`: `cefr` → cấp (A1…C2); `license` được nối vào `source` (giữ ghi công CC BY-SA); `level_src`, `words` chỉ để tham khảo.
- `reading_questions`: `type` = `mcq` hoặc `tf`. Câu `tf` ghi `answer` là `true`/`false`, không cần `options`.
- `answer` của `mcq`: ghi **đúng chữ của lựa chọn** (kể cả số như `1949`) hoặc số thứ tự từ 1. Chữ được ưu tiên; nếu một số vừa là chữ
  của lựa chọn này vừa là số thứ tự của lựa chọn khác thì có cảnh báo `AMBIGUOUS_ANSWER`.
- `key` của `reading` / `reading_questions` không được trùng `key` trong `passages` / `passage_questions` (dùng chung một không gian key).
- Lỗi được báo theo tab gốc (`reading dòng 7`).

## Thư viện bài đọc (`content/reading`, trang `/read`)

189 bài báo từ OneStopEnglish corpus (Vajjala & Lucic, 2018, **CC BY-SA 4.0**: phải giữ dòng ghi nguồn trên trang), mỗi bài có bản
Dễ (B1), Vừa (B2), Khó (C1). Đây là nội dung **trong repo**, không qua Sheet và **không nằm trong bảng `passages`**: bảng đó là kho ra đề thi,
nạp hàng trăm đoạn chưa có câu hỏi vào sẽ làm đề hay bốc trúng đoạn không dùng được và mất phần đọc.

- `titles.psv`: tên file gốc, chủ đề, tiêu đề (web tự đặt). Sửa tiêu đề ở đây rồi nhập lại. Đổi tiêu đề là đổi slug, nên dấu "đã đọc" cũ của bài đó sẽ mất.
- `catalog.json`, `texts/*.json`: **sinh tự động**, không sửa tay: `npm run reading:import -- "<thư mục chứa Ele-Txt, Int-Txt, Adv-Txt>"`.
- Ba bài chỉ có mức Vừa và Khó vì file Elementary trong bộ gốc chứa nhầm bài khác: *A royal baby is born*, *Ramadan where the sun never sets*, *Millennials and their phones*.
- "Từ nên biết" chọn từ `backup/words.jsonl` lúc nhập; nghĩa hiển thị lấy từ DB theo `key`.
- Bài đã đọc lưu ở bảng `reading_progress` (migration `0022`). Chưa áp migration thì vẫn đọc và tra từ được, chỉ không lưu được dấu đã đọc.

## Lệnh

```bash
npm run content:probe                     # thử tải CSV từng tab từ Sheet: kích thước, số dòng, thời gian
npm run content:validate                  # kiểm tra định dạng, báo tab + số dòng; mã thoát 1 nếu có lỗi
npm run content:stats                     # đếm từ theo cefr × domain × pos
npm run content:genkeys                   # sinh key cho dòng mới → content/import/keys-<tab>.txt
npm run content:patch -- --patch <thư mục> --out-dir <thư mục>   # áp bản vá lên bản sao CSV, không ghi Sheet/DB

# Dùng CSV tải tay thay vì gọi Sheet (mỗi tab một file <tên-tab>.csv, UTF-8):
npm run content:validate -- --from-dir content/import
npm run content:genkeys  -- --from-dir content/import --write   # điền key thẳng vào CSV
```

Đặt ID Sheet trong `content/sheet.config.json` (`sheetId`) hoặc biến môi trường `CONTENT_SHEET_ID` (`.env.local`).
Sheet cần chia sẻ **"ai có link: chỉ đọc"**. Nếu một tab có `gid` thì điền vào `sheet.config.json` (tải ổn định hơn theo tên tab). **Tab có cột lẫn kiểu — `passage_questions` và `reading_questions` (cột `answer` có cả số lẫn TRUE/FALSE) — bắt buộc phải điền `gid`**: tải theo tên tab thì Google để trống các ô khác kiểu và câu đúng/sai mất đáp án. `gid` là số sau `#gid=` trên URL khi bạn mở tab đó.

## Đồng bộ vào Postgres

```bash
npm run content:sync -- --dry-run                 # xem trước: thêm / sửa / vắng, không ghi gì
npm run content:sync                              # ghi vào DB local (DATABASE_URL_LOCAL)
npm run content:sync -- --retire-missing          # key vắng trên Sheet → status 'retired' (không xóa)
npm run content:sync -- --target prod --yes       # ghi vào prod (DATABASE_URL_PROD)
npm run content:export                            # DB → content/backup/*.jsonl (sao lưu, commit được)
```

- Chỉ ghi dòng thêm/đổi (so băm nội dung theo `key`); `rand` của từ cũ giữ nguyên; mọi thứ trong **một giao dịch**.
- Từ vắng trên Sheet: chỉ cảnh báo. Có `--retire-missing` thì đổi sang `retired`; nếu hơn 2% mục active sẽ bị retire thì dừng (thêm `--force` khi chắc chắn).
- Đổi cấp = chuyển dòng sang tab mới, sửa `cefr`, giữ `key`: tiến độ người dùng và bộ đếm được sửa theo.
- Có lỗi định dạng thì dừng, không ghi gì.

## Thư mục

- `taxonomy/levels.yml`: ngưỡng số từ để được thi, cấu hình bài kiểm tra lên cấp.
- `sheet.config.json`: ID Sheet, tên tab, `gid` (không chứa khóa bí mật).
- `schema/`: hợp đồng cột và Zod schema cho cấu hình.
- `reading/`: thư viện bài đọc (xem trên), có commit.
- `seed/`: bộ bài đọc/bài nghe mẫu (CSV), có commit.
- `import/`, `sources/`, `media/`: không commit. `backup/`: JSONL do `export.ts` (Bước 1) dump, có commit.
