import Link from "next/link";
import { notFound } from "next/navigation";
import { createServerSupabaseClient, getServerUser } from "@/lib/supabase/server";
import { ExamRunner } from "@/components/ExamRunner";
import { BrandMark } from "@/components/BrandMark";
import type { QuizQuestion } from "@/lib/quiz/schema";

export const dynamic = "force-dynamic";

export default async function SharedExamPage(props: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await props.params;
  const supabase = await createServerSupabaseClient();

  const [{ data }, user] = await Promise.all([
    supabase.rpc("get_shared_exam", { token }),
    getServerUser(),
  ]);

  const exam = Array.isArray(data) ? data[0] : data;
  if (!exam) {
    notFound();
  }

  const settings = exam.settings as {
    startPage: number;
    endPage: number;
    topic?: string;
  };
  const title = settings.topic
    ? `Đề chia sẻ: ${settings.topic}`
    : `Đề chia sẻ (Trang ${settings.startPage}–${settings.endPage})`;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 h-14 border-b border-hairline bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="inline-flex items-center">
            <BrandMark />
          </Link>

          {user ? (
            <span
              title={user.email || undefined}
              className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary"
            >
              <span className="h-2 w-2 rounded-full bg-success" />
              <span>Đã đăng nhập · Kết quả được lưu</span>
            </span>
          ) : (
            <Link
              href={`/login?next=/share/${token}`}
              className="rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
            >
              Đăng nhập để lưu kết quả
            </Link>
          )}
        </div>
      </header>
      <ExamRunner
        examId={exam.id}
        title={title}
        questions={(exam.questions ?? []) as QuizQuestion[]}
        sharedMode
        shareToken={token}
      />
    </div>
  );
}
