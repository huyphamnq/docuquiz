-- Schema khởi tạo cho DocuQuiz (chạy trong Supabase SQL Editor)

-- 1. Bật extension pgvector để lưu và tìm kiếm vector ngữ nghĩa
create extension if not exists vector;

-- 2. Bảng hồ sơ người dùng (gắn với auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  plan text not null default 'free' check (plan in ('free', 'paid')),
  created_at timestamptz not null default now()
);

-- 3. Bảng tài liệu PDF
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  storage_path text not null,
  page_count int not null default 0,
  status text not null default 'pending' check (status in ('pending', 'processing', 'ready', 'error')),
  error_message text,
  created_at timestamptz not null default now()
);

-- 4. Bảng các đoạn văn bản (chunk) kèm số trang và vector embedding 768 chiều
create table if not exists public.chunks (
  id bigserial primary key,
  document_id uuid not null references public.documents(id) on delete cascade,
  page int not null check (page >= 1),
  content text not null,
  embedding vector(768) not null,
  created_at timestamptz not null default now()
);

create index if not exists chunks_document_page_idx on public.chunks(document_id, page);
create index if not exists chunks_embedding_hnsw_idx
  on public.chunks using hnsw (embedding vector_cosine_ops);

-- 5. Bảng lịch sử hỏi đáp theo từng tài liệu
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations int[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 6. Bảng đề thi trắc nghiệm
create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  settings jsonb not null,
  questions jsonb not null,
  share_token text unique,
  created_at timestamptz not null default now()
);

-- 7. Bảng lịch sử làm bài thi
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  answers jsonb not null,
  score numeric(5, 2) not null,
  created_at timestamptz not null default now()
);

-- 8. Bảng đếm mức dùng theo tháng (định dạng period_month: YYYY-MM)
create table if not exists public.usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_month text not null,
  documents_count int not null default 0,
  questions_count int not null default 0,
  exams_count int not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, period_month)
);

-- Trigger tự động tạo dòng trong profiles khi người dùng đăng ký mới
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, coalesce(new.email, ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bật Row Level Security (RLS) trên toàn bộ 7 bảng
alter table public.profiles enable row level security;
alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.chat_messages enable row level security;
alter table public.exams enable row level security;
alter table public.attempts enable row level security;
alter table public.usage enable row level security;

-- Chính sách RLS: mỗi người chỉ đọc/ghi dữ liệu của chính mình
create policy "profiles_owner_select" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles_owner_update" on public.profiles
  for update using (auth.uid() = id);

create policy "documents_owner_all" on public.documents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "chunks_owner_all" on public.chunks
  for all
  using (
    exists (
      select 1 from public.documents d
      where d.id = chunks.document_id and d.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.documents d
      where d.id = chunks.document_id and d.user_id = auth.uid()
    )
  );

create policy "chat_messages_owner_all" on public.chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "exams_owner_all" on public.exams
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "attempts_owner_all" on public.attempts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "usage_owner_all" on public.usage
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Tạo bucket Storage riêng tư 'pdfs' để lưu file PDF người dùng
insert into storage.buckets (id, name, public)
values ('pdfs', 'pdfs', false)
on conflict (id) do nothing;

-- Chính sách Storage: chỉ cho phép truy cập thư mục {user_id}/ của chính mình
create policy "pdfs_owner_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "pdfs_owner_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "pdfs_owner_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);

-- Hàm tìm kiếm ngữ nghĩa theo tài liệu (tùy chọn lọc theo khoảng trang)
create or replace function public.match_chunks(
  query_embedding vector(768),
  target_document_id uuid,
  match_count int default 6,
  min_page int default null,
  max_page int default null
)
returns table (
  id bigint,
  page int,
  content text,
  similarity float
)
language sql
stable
security invoker
as $$
  select
    c.id,
    c.page,
    c.content,
    1 - (c.embedding <=> query_embedding) as similarity
  from public.chunks c
  where c.document_id = target_document_id
    and (min_page is null or c.page >= min_page)
    and (max_page is null or c.page <= max_page)
  order by c.embedding <=> query_embedding
  limit match_count;
$$;
