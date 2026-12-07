-- RPC cho phép người nhận link chia sẻ làm bài mà KHÔNG lộ tài liệu PDF gốc

create or replace function public.get_shared_exam(token text)
returns table (
  id uuid,
  settings jsonb,
  questions jsonb,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select e.id, e.settings, e.questions, e.created_at
  from public.exams e
  where e.share_token = token
  limit 1;
$$;

-- Lưu kết quả làm bài qua link chia sẻ nếu người làm bài đã đăng nhập
create or replace function public.submit_shared_attempt(
  token text,
  submitted_answers jsonb,
  computed_score numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  target_exam_id uuid;
  new_attempt_id uuid;
begin
  if auth.uid() is null then
    return null;
  end if;

  select e.id into target_exam_id
  from public.exams e
  where e.share_token = token
  limit 1;

  if target_exam_id is null then
    raise exception 'Không tìm thấy đề thi được chia sẻ.';
  end if;

  insert into public.attempts (exam_id, user_id, answers, score)
  values (target_exam_id, auth.uid(), submitted_answers, computed_score)
  returning id into new_attempt_id;

  return new_attempt_id;
end;
$$;
