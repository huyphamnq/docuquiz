# DocuQuiz

Ứng dụng web đọc tài liệu PDF tiếng Việt, hỏi đáp có trích dẫn số trang (RAG) và tạo đề trắc nghiệm tự động bằng Gemini API.

## Tính năng chính

- **Thư viện & Trình xem PDF:** Tải lên PDF có lớp chữ (tối đa 20 MB, 300 trang theo cấu hình mặc định), xem chế độ cuộn lướt hoặc từng trang ngay cạnh khung hỏi đáp.
- **Hỏi đáp RAG chống bịa thông tin:** Tách văn bản theo trang và cấu trúc mục, lập chỉ mục Hybrid Search (`pgvector` + Postgres FTS `unaccent`), hỗ trợ công thức toán Markdown/KaTeX và bấm thẻ `[Trang X]` để nhảy thẳng tới đúng trang PDF.
- **Tạo đề trắc nghiệm có kiểm chứng:** Tùy chỉnh khoảng trang, số câu (1–30), độ khó, chủ đề; ép Structured Output JSON, đối chiếu bằng chứng `source_quote` trên đúng trang nguồn và tránh trùng lặp câu hỏi cũ.
- **Làm bài, chia sẻ & xuất file:** Đồng hồ đếm giờ, tự động lưu nháp trên trình duyệt, chấm điểm thang 10 kèm giải thích, chia sẻ liên kết làm bài không lộ tài liệu gốc (`/share/[token]`), xuất đề ra PDF (nhúng font Noto Sans tiếng Việt) hoặc Word (`.docx`).
- **Tài khoản & Hạn mức:** Đăng nhập Email/Google qua Supabase Auth, theo dõi hạn mức gói miễn phí theo tháng (`5` tài liệu, `50` câu hỏi, `10` đề thi).

## Công nghệ sử dụng

- **Framework:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Backend & Database:** Next.js API Routes (`Node.js` runtime), Supabase (Auth, Postgres, `pgvector`, Storage)
- **AI:** Google Gemini API (`@google/genai`: `gemini-2.5-flash`, `gemini-embedding-001`)
- **PDF, Word & Toán học:** `unpdf`, `react-pdf`, `pdf-lib`, `@pdf-lib/fontkit`, `docx`, `react-markdown`, `remark-math`, `rehype-katex`, `katex`
- **Kiểm thử:** Vitest

## Yêu cầu & Cài đặt Local

### 1. Yêu cầu môi trường

- Node.js `>= 20.9.0`
- Tài khoản [Supabase](https://supabase.com/) và API key [Google AI Studio](https://aistudio.google.com/apikey)

### 2. Cài đặt mã nguồn

```bash
npm install
cp .env.local.example .env.local
```

Điền đầy đủ 3 biến môi trường vào `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
GEMINI_API_KEY=
```

> Lưu ý: `GEMINI_API_KEY` chỉ sử dụng ở phía server, không gắn tiền tố `NEXT_PUBLIC_`.

### 3. Thiết lập Supabase

1. Chạy lần lượt 3 file migration trong `supabase/migrations/` qua Supabase SQL Editor:
   - `001_initial_schema.sql`
   - `002_shared_exam_rpc.sql`
   - `003_hybrid_rag.sql`
2. Tạo Storage bucket tên `pdfs` (chế độ **Private**, RLS được áp dụng qua policy).
3. Trong **Authentication → URL Configuration → Redirect URLs**, thêm:
   - `http://localhost:3000/auth/callback` (cho môi trường local)
   - `https://<ten-mien-cua-ban>/auth/callback` (khi deploy production)

### 4. Chạy ứng dụng & Kiểm thử

```bash
npm run dev        # Chạy server phát triển (http://localhost:3000)
npm run typecheck  # Kiểm tra kiểu TypeScript
npm test           # Chạy bộ unit test và kiểm tra bảo mật (Vitest)
npm run build      # Build production
npm start          # Chạy bản build production
npm run eval:rag   # Chạy đánh giá RAG live với Gemini API (cần GEMINI_API_KEY)
```

## Cấu trúc thư mục

```text
├── public/                 # Font NotoSans tiếng Việt và pdf.worker.min.mjs
├── supabase/migrations/    # Schema Postgres, RLS, RPC và Hybrid Search
├── src/
│   ├── app/
│   │   ├── (app)/          # Các trang yêu cầu đăng nhập (documents, exams, profile)
│   │   ├── api/            # Next.js API Routes (documents, exams, profile, share)
│   │   ├── auth/callback/  # Callback OAuth & xác nhận email
│   │   ├── login/          # Trang đăng nhập
│   │   ├── register/       # Trang đăng ký
│   │   └── share/[token]/  # Trang làm bài thi chia sẻ công khai
│   ├── components/         # Giao diện Workspace, PDF Viewer, Chat, Exam Runner
│   ├── config/             # Giới hạn gói miễn phí (limits.ts) và ngưỡng RAG (rag.ts)
│   └── lib/                # Logic RAG, tạo/chấm đề, xuất PDF/Word, Supabase helpers
└── tests/                  # Unit tests, static security audit và RAG eval
```

## Triển khai (Vercel & Render)

Dự án gộp chung Frontend và Backend API trong một ứng dụng Next.js duy nhất (không cần triển khai server backend riêng).

### Vercel

1. Push mã nguồn lên GitHub và import repository vào Vercel.
2. Thêm 3 biến môi trường (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `GEMINI_API_KEY`).
3. Thêm domain Vercel vào **Redirect URLs** trên Supabase Auth.
4. **Lưu ý gói Vercel Hobby:** Request body tới Serverless Function bị giới hạn tối đa **4.5 MB** (file PDF lớn hơn 4.5 MB sẽ gặp lỗi `413` dù `LIMITS.maxFileSizeMB` đặt `20`) và timeout tối đa **60 giây** cho mỗi API request.

### Render (Web Service)

- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm start`
- **Environment Variables:** Thêm đủ 3 biến môi trường giống trên và cập nhật **Redirect URLs** trên Supabase Auth.
- Render không bị giới hạn 4.5 MB payload hay 60 giây timeout như Vercel Hobby.
