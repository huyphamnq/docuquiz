import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { gradeAttempt } from "@/lib/quiz/scoring";
import type { QuizQuestion } from "@/lib/quiz/schema";

// Nộp bài làm, chấm điểm tự động và lưu lịch sử
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập." },
      { status: 401 }
    );
  }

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

  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, questions")
    .eq("id", id)
    .single();

  if (examError || !exam) {
    return NextResponse.json(
      { error: "Không tìm thấy đề thi." },
      { status: 404 }
    );
  }

  const questions = (exam.questions ?? []) as QuizQuestion[];
  const result = gradeAttempt(questions, answers);

  const { data: attempt, error: insertError } = await supabase
    .from("attempts")
    .insert({
      exam_id: id,
      user_id: user.id,
      answers,
      score: result.score,
    })
    .select("id, score, answers, created_at")
    .single();

  if (insertError || !attempt) {
    return NextResponse.json(
      { error: "Không thể lưu kết quả làm bài." },
      { status: 500 }
    );
  }

  return NextResponse.json({ attempt, result }, { status: 201 });
}
