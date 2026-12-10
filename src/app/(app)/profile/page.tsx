import { redirect } from "next/navigation";
import { createServerSupabaseClient, getServerUser } from "@/lib/supabase/server";
import { getUserUsage } from "@/lib/usage";
import { computeAverageScore, formatExamTitle } from "@/lib/profile/helpers";
import {
  ProfilePanel,
  type RecentAttemptItem,
} from "@/components/ProfilePanel";

export const dynamic = "force-dynamic";

export default async function ProfilePage(props: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const [{ tab }, user] = await Promise.all([
    props.searchParams,
    getServerUser(),
  ]);
  if (!user) {
    redirect("/login");
  }
  const initialTab = tab === "settings" ? "settings" : "account";

  const supabase = await createServerSupabaseClient();
  const [
    { data: profile },
    usage,
    { count: documentCount },
    { count: examCount },
    { data: allAttemptScores },
    { data: recentAttemptRows },
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("plan, created_at")
      .eq("id", user.id)
      .maybeSingle(),
    getUserUsage(supabase, user.id),
    supabase.from("documents").select("id", { count: "exact", head: true }),
    supabase.from("exams").select("id", { count: "exact", head: true }),
    supabase.from("attempts").select("score"),
    supabase
      .from("attempts")
      .select("id, exam_id, score, created_at, exams(settings)")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const scores = (allAttemptScores ?? []) as { score: number | string | null }[];
  const recentAttempts: RecentAttemptItem[] = (recentAttemptRows ?? []).map(
    (row) => {
      const typed = row as {
        id: string;
        exam_id: string;
        score: number | string;
        created_at: string;
        exams: { settings: unknown } | { settings: unknown }[] | null;
      };
      const examRecord = Array.isArray(typed.exams)
        ? typed.exams[0]
        : typed.exams;
      return {
        id: typed.id,
        examId: typed.exam_id,
        title: formatExamTitle(examRecord?.settings),
        score: Number(typed.score),
        createdAt: typed.created_at,
      };
    }
  );

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-5 lg:px-14">
      <ProfilePanel
        email={user.email}
        initialFullName={user.fullName}
        hasPasswordAuth={user.hasPasswordAuth}
        plan={profile?.plan === "paid" ? "paid" : "free"}
        createdAt={profile?.created_at ?? null}
        usage={usage}
        stats={{
          totalDocuments: documentCount ?? 0,
          totalExams: examCount ?? 0,
          totalAttempts: scores.length,
          averageScore: computeAverageScore(scores.map((s) => s.score)),
        }}
        recentAttempts={recentAttempts}
        initialTab={initialTab}
      />
    </main>
  );
}
