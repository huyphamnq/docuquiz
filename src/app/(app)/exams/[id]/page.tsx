import { notFound, redirect } from "next/navigation";
import { createServerSupabaseClient, getServerUser } from "@/lib/supabase/server";
import { ExamRunner, type AttemptItem } from "@/components/ExamRunner";
import type { QuizQuestion } from "@/lib/quiz/schema";

export const dynamic = "force-dynamic";

export default async function ExamPage(props: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, user] = await Promise.all([props.params, getServerUser()]);

  if (!user) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();
  const [{ data: exam, error }, { data: attemptRows }] = await Promise.all([
    supabase
      .from("exams")
      .select("id, document_id, settings, questions, share_token")
      .eq("id", id)
      .single(),
    supabase
      .from("attempts")
      .select("id, score, created_at")
      .eq("exam_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (error || !exam) {
    notFound();
  }

  const settings = exam.settings as {
    startPage: number;
    endPage: number;
    count: number;
    topic?: string;
  };
  const title = settings.topic
    ? `Đề trắc nghiệm: ${settings.topic}`
    : `Đề trắc nghiệm (Trang ${settings.startPage}–${settings.endPage})`;

  return (
    <ExamRunner
      examId={exam.id}
      documentId={exam.document_id}
      title={title}
      questions={(exam.questions ?? []) as QuizQuestion[]}
      initialAttempts={(attemptRows ?? []) as AttemptItem[]}
      initialShareToken={exam.share_token}
    />
  );
}
