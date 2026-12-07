import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { exportExamToDocx } from "@/lib/export/docx";
import { exportExamToPdf } from "@/lib/export/pdf";
import type { QuizQuestion } from "@/lib/quiz/schema";

export const runtime = "nodejs";

// Xuất đề thi ra file PDF hoặc Word (.docx), có lựa chọn kèm đáp án hoặc không
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const format = searchParams.get("format") === "docx" ? "docx" : "pdf";
  const includeAnswers = searchParams.get("answers") === "true";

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

  const { data: exam, error } = await supabase
    .from("exams")
    .select("id, settings, questions")
    .eq("id", id)
    .single();

  if (error || !exam) {
    return NextResponse.json(
      { error: "Không tìm thấy đề thi." },
      { status: 404 }
    );
  }

  const settings = exam.settings as {
    startPage: number;
    endPage: number;
    topic?: string;
  };
  const title = settings.topic
    ? `Đề trắc nghiệm: ${settings.topic}`
    : `Đề trắc nghiệm (Trang ${settings.startPage}–${settings.endPage})`;
  const questions = (exam.questions ?? []) as QuizQuestion[];

  const payload =
    format === "docx"
      ? await exportExamToDocx({ title, questions }, includeAnswers)
      : await exportExamToPdf({ title, questions }, includeAnswers);

  const fileName = includeAnswers
    ? `docuquiz-de-kem-dap-an.${format}`
    : `docuquiz-de-thi.${format}`;

  const contentType =
    format === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : "application/pdf";

  return new NextResponse(Buffer.from(payload), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `attachment; filename="${fileName}"`,
    },
  });
}
