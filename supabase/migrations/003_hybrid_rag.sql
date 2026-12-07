-- Migration 003: Bổ sung Hybrid Search (Vector + Full-Text Search tiếng Việt không dấu theo RRF)
-- và metadata cấu trúc cho bảng chunks, tương thích ngược hoàn toàn với dữ liệu cũ.

-- 1. Bật extension unaccent trong schema extensions để chuẩn hóa từ khóa tiếng Việt
create extension if not exists unaccent with schema extensions;

-- 2. Bổ sung cột metadata cấu trúc và tsvector vào bảng chunks
alter table public.chunks
  add column if not exists chunk_index int not null default 0,
  add column if not exists page_end int,
  add column if not exists section_title text,
  add column if not exists fts tsvector;

create index if not exists chunks_document_chunk_idx
  on public.chunks(document_id, chunk_index);

create index if not exists chunks_fts_gin_idx
  on public.chunks using gin (fts);

-- 3. Trigger tự động đồng bộ cột fts (trọng số A cho tiêu đề mục, trọng số B cho nội dung)
create or replace function public.sync_chunk_fts()
returns trigger
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  new.fts :=
    setweight(
      to_tsvector('simple', extensions.unaccent(coalesce(new.section_title, ''))),
      'A'
    ) ||
    setweight(
      to_tsvector('simple', extensions.unaccent(coalesce(new.content, ''))),
      'B'
    );
  return new;
end;
$$;

drop trigger if exists chunks_sync_fts on public.chunks;
create trigger chunks_sync_fts
  before insert or update of content, section_title on public.chunks
  for each row execute function public.sync_chunk_fts();

-- 4. Backfill cột fts cho các dòng chunks đã tồn tại trước khi chạy migration
update public.chunks
set fts =
  setweight(
    to_tsvector('simple', extensions.unaccent(coalesce(section_title, ''))),
    'A'
  ) ||
  setweight(
    to_tsvector('simple', extensions.unaccent(coalesce(content, ''))),
    'B'
  )
where fts is null;

-- 5. Hàm RPC tìm kiếm lai Vector + Từ khóa (gộp theo Reciprocal Rank Fusion)
-- Lưu ý: giữ nguyên public.match_chunks cũ để tương thích ngược.
create or replace function public.match_chunks_hybrid(
  query_embedding vector(768),
  query_keywords text[],
  target_document_id uuid,
  match_count int default 8,
  min_page int default null,
  max_page int default null,
  min_similarity float default 0.35,
  rrf_k int default 60,
  vector_weight float default 0.6,
  fts_weight float default 0.4
)
returns table (
  id bigint,
  page int,
  page_end int,
  chunk_index int,
  section_title text,
  content text,
  vector_similarity float,
  fts_rank float,
  rrf_score float
)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  candidate_limit int := greatest(coalesce(match_count, 8) * 3, 24);
  cleaned_terms text[];
  ts_query_text text;
  built_ts_query tsquery;
begin
  -- Làm sạch từng từ khóa bằng unaccent và chỉ giữ chữ cái/số để dựng tsquery dạng OR an toàn
  if query_keywords is not null and cardinality(query_keywords) > 0 then
    select array_agg(distinct cleaned)
    into cleaned_terms
    from (
      select regexp_replace(extensions.unaccent(lower(trim(kw))), '[^a-z0-9]+', '', 'g') as cleaned
      from unnest(query_keywords) as kw
    ) t
    where cleaned <> '';

    if cleaned_terms is not null and cardinality(cleaned_terms) > 0 then
      ts_query_text := array_to_string(cleaned_terms, ' | ');
      built_ts_query := to_tsquery('simple', ts_query_text);
    end if;
  end if;

  return query
  with vector_hits as (
    select
      c.id,
      (1 - (c.embedding <=> query_embedding))::float as sim,
      row_number() over (order by c.embedding <=> query_embedding) as v_rank
    from public.chunks c
    where c.document_id = target_document_id
      and (min_page is null or coalesce(c.page_end, c.page) >= min_page)
      and (max_page is null or c.page <= max_page)
    order by c.embedding <=> query_embedding
    limit candidate_limit
  ),
  fts_hits as (
    select
      c.id,
      ts_rank_cd(c.fts, built_ts_query)::float as f_score,
      row_number() over (order by ts_rank_cd(c.fts, built_ts_query) desc, c.chunk_index asc) as f_rank
    from public.chunks c
    where built_ts_query is not null
      and c.document_id = target_document_id
      and (min_page is null or coalesce(c.page_end, c.page) >= min_page)
      and (max_page is null or c.page <= max_page)
      and c.fts @@ built_ts_query
    order by ts_rank_cd(c.fts, built_ts_query) desc, c.chunk_index asc
    limit candidate_limit
  ),
  combined as (
    select
      coalesce(v.id, f.id) as chunk_id,
      v.sim as vector_similarity,
      f.f_score as fts_rank,
      (
        coalesce(vector_weight / (rrf_k + v.v_rank), 0) +
        coalesce(fts_weight / (rrf_k + f.f_rank), 0)
      )::float as rrf_score
    from vector_hits v
    full outer join fts_hits f on v.id = f.id
    where coalesce(v.sim, 0) >= min_similarity
       or coalesce(f.f_score, 0) > 0
  )
  select
    c.id,
    c.page,
    c.page_end,
    c.chunk_index,
    c.section_title,
    c.content,
    combined.vector_similarity,
    combined.fts_rank,
    combined.rrf_score
  from combined
  join public.chunks c on c.id = combined.chunk_id
  order by combined.rrf_score desc, c.page asc, c.chunk_index asc
  limit match_count;
end;
$$;
