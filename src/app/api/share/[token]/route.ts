import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { gradeAttempt } from "@/lib/quiz/scoring";
import type { QuizQuestion } from "@/lib/quiz/schema";

// Chấm điểm bài làm từ link chia sẻ (lưu kết quả nếu người dùng đã đăng nhập, ẩn danh thì không lưu)
export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const body = await request.json().catch(() => ({}));
  const answers = Array.isArray(body.answers)
    ? (body.answers as (number | null)[])
    : null;

  if (!answers) {
    return NextResponse.json(
      { error: "Dữ liệu câu trả lời không hợp lệ." },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("get_shared_exam", { token });
  const exam = Array.isArray(data) ? data[0] : data;

  if (error || !exam) {
    return NextResponse.json(
      { error: "Link chia sẻ không hợp lệ hoặc đề thi đã bị xóa." },
      { status: 404 }
    );
  }

  const questions = (exam.questions ?? []) as QuizQuestion[];
  const result = gradeAttempt(questions, answers);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let attempt = null;
  if (user) {
    const { data: attemptId } = await supabase.rpc("submit_shared_attempt", {
      token,
      submitted_answers: answers,
      computed_score: result.score,
    });
    if (attemptId) {
      attempt = {
        id: attemptId,
        score: result.score,
        created_at: new Date().toISOString(),
      };
    }
  }

  return NextResponse.json({ attempt, result, saved: Boolean(attempt) });
}
