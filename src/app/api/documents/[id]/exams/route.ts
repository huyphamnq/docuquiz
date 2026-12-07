import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { generateText } from "@/lib/gemini";
import { RAG_CONFIG } from "@/config/rag";
import { selectQuizChunks } from "@/lib/rag/retriever";
import { QuizSettingsSchema, type QuizQuestion } from "@/lib/quiz/schema";
import { generateQuizWithRetry } from "@/lib/quiz/generator";
import { checkUsageLimit, incrementUsage } from "@/lib/usage";
import { mapErrorToVietnamese } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 60;

// Lấy danh sách đề thi đã tạo của một tài liệu
export async function GET(
  _request: Request,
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

  const { data, error } = await supabase
    .from("exams")
    .select("id, settings, questions, share_token, created_at")
    .eq("document_id", id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json(
      { error: "Không thể tải danh sách đề thi." },
      { status: 500 }
    );
  }

  return NextResponse.json({ exams: data ?? [] });
}

// Tạo đề trắc nghiệm mới theo khoảng trang, số câu, độ khó và chủ đề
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

  const limitCheck = await checkUsageLimit(supabase, user.id, "exams");
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.error }, { status: 429 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = QuizSettingsSchema.safeParse({
    startPage: Number(body.startPage),
    endPage: Number(body.endPage),
    count: Number(body.count),
    difficulty: body.difficulty,
    topic: typeof body.topic === "string" ? body.topic : undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ||
          "Thông số tạo đề chưa hợp lệ. Vui lòng kiểm tra lại.",
      },
      { status: 400 }
    );
  }

  const settings = parsed.data;

  const { data: doc } = await supabase
    .from("documents")
    .select("id, page_count, status")
    .eq("id", id)
    .single();

  if (!doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu." },
      { status: 404 }
    );
  }

  if (doc.status !== "ready") {
    return NextResponse.json(
      { error: "Tài liệu chưa xử lý xong văn bản nên chưa thể tạo đề." },
      { status: 400 }
    );
  }

  if (doc.page_count > 0 && settings.endPage > doc.page_count) {
    return NextResponse.json(
      {
        error: `Trang kết thúc (${settings.endPage}) vượt quá số trang tài liệu (${doc.page_count}).`,
      },
      { status: 400 }
    );
  }

  try {
    const chunks = await selectQuizChunks({
      supabase,
      documentId: id,
      startPage: settings.startPage,
      endPage: settings.endPage,
      topic: settings.topic,
    });

    if (chunks.length === 0) {
      return NextResponse.json(
        {
          error:
            "Không tìm thấy nội dung văn bản trong khoảng trang đã chọn để tạo đề.",
        },
        { status: 400 }
      );
    }

    const totalChars = chunks.reduce((sum, c) => sum + c.content.length, 0);
    const minRequiredChars = Math.max(
      RAG_CONFIG.quizMinCharsFloor,
      settings.count * RAG_CONFIG.quizMinCharsPerQuestion
    );
    if (totalChars < minRequiredChars) {
      return NextResponse.json(
        {
          error:
            "Nội dung trong khoảng trang đã chọn quá ít để tạo đủ số câu hỏi. Vui lòng mở rộng khoảng trang hoặc giảm số câu.",
        },
        { status: 400 }
      );
    }

    // Lấy tối đa 50 câu hỏi đã tạo trước đó của tài liệu này để tránh trùng lặp
    const { data: prevExams } = await supabase
      .from("exams")
      .select("questions")
      .eq("document_id", id)
      .order("created_at", { ascending: false })
      .limit(5);

    const existingQuestions: string[] = [];
    for (const exam of prevExams ?? []) {
      const qs = Array.isArray(exam.questions)
        ? (exam.questions as QuizQuestion[])
        : [];
      for (const q of qs) {
        if (q?.question && existingQuestions.length < 50) {
          existingQuestions.push(q.question);
        }
      }
    }

    const questions = await generateQuizWithRetry(
      { chunks, settings, existingQuestions },
      ({ systemInstruction, prompt, responseSchema }) =>
        generateText({
          systemInstruction,
          prompt,
          jsonMode: true,
          responseSchema,
          temperature: RAG_CONFIG.quizTemperature,
        })
    );

    const { data: createdExam, error: insertError } = await supabase
      .from("exams")
      .insert({
        document_id: id,
        user_id: user.id,
        settings,
        questions,
      })
      .select("id, settings, questions, share_token, created_at")
      .single();

    if (insertError || !createdExam) {
      throw new Error("Không thể lưu đề thi vừa tạo.");
    }

    await incrementUsage(supabase, user.id, "exams");

    return NextResponse.json({ exam: createdExam }, { status: 201 });
  } catch (err) {
    const mapped = mapErrorToVietnamese(err);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}
