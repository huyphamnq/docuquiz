import type { SupabaseClient } from "@supabase/supabase-js";
import { LIMITS } from "@/config/limits";

export type UsageMetric = "documents" | "questions" | "exams";
export type PlanType = "free" | "paid";

const METRIC_LIMIT: Record<UsageMetric, number> = {
  documents: LIMITS.freeMonthlyDocuments,
  questions: LIMITS.freeMonthlyQuestions,
  exams: LIMITS.freeMonthlyExams,
};

const METRIC_COLUMN: Record<UsageMetric, string> = {
  documents: "documents_count",
  questions: "questions_count",
  exams: "exams_count",
};

const METRIC_LABEL: Record<UsageMetric, string> = {
  documents: "tải tài liệu",
  questions: "câu hỏi đáp",
  exams: "tạo đề thi",
};

// Trả về kỳ tính theo tháng định dạng YYYY-MM
export function getCurrentMonthKey(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

// Kiểm tra số lượt đã dùng so với giới hạn gói
export function evaluateLimit(
  plan: PlanType,
  metric: UsageMetric,
  currentCount: number
): {
  allowed: boolean;
  limit: number | null;
  remaining: number | null;
  error?: string;
} {
  if (plan === "paid") {
    return { allowed: true, limit: null, remaining: null };
  }

  const limit = METRIC_LIMIT[metric];
  const remaining = Math.max(0, limit - currentCount);

  if (currentCount >= limit) {
    return {
      allowed: false,
      limit,
      remaining: 0,
      error: `Bạn đã dùng hết ${limit} lượt ${METRIC_LABEL[metric]} miễn phí trong tháng này.`,
    };
  }

  return { allowed: true, limit, remaining };
}

// Lấy thông tin gói và số lượt đã dùng trong tháng hiện tại
export async function getUserUsage(supabase: SupabaseClient, userId: string) {
  const periodMonth = getCurrentMonthKey();

  const [{ data: profile }, { data: usageRow }] = await Promise.all([
    supabase.from("profiles").select("plan").eq("id", userId).single(),
    supabase
      .from("usage")
      .select("documents_count, questions_count, exams_count")
      .eq("user_id", userId)
      .eq("period_month", periodMonth)
      .maybeSingle(),
  ]);

  const plan: PlanType = profile?.plan === "paid" ? "paid" : "free";
  const used = {
    documents: usageRow?.documents_count ?? 0,
    questions: usageRow?.questions_count ?? 0,
    exams: usageRow?.exams_count ?? 0,
  };

  return {
    plan,
    periodMonth,
    used,
    limits:
      plan === "paid"
        ? { documents: null, questions: null, exams: null }
        : {
            documents: LIMITS.freeMonthlyDocuments,
            questions: LIMITS.freeMonthlyQuestions,
            exams: LIMITS.freeMonthlyExams,
          },
  };
}

// Kiểm tra giới hạn trước khi chạy tác vụ tốn chi phí
export async function checkUsageLimit(
  supabase: SupabaseClient,
  userId: string,
  metric: UsageMetric
) {
  const summary = await getUserUsage(supabase, userId);
  return evaluateLimit(summary.plan, metric, summary.used[metric]);
}

// Cộng thêm 1 lượt dùng sau khi thao tác thành công
export async function incrementUsage(
  supabase: SupabaseClient,
  userId: string,
  metric: UsageMetric
): Promise<void> {
  const periodMonth = getCurrentMonthKey();
  const column = METRIC_COLUMN[metric];

  const { data: existing } = await supabase
    .from("usage")
    .select("id, documents_count, questions_count, exams_count")
    .eq("user_id", userId)
    .eq("period_month", periodMonth)
    .maybeSingle();

  if (!existing) {
    await supabase.from("usage").insert({
      user_id: userId,
      period_month: periodMonth,
      documents_count: metric === "documents" ? 1 : 0,
      questions_count: metric === "questions" ? 1 : 0,
      exams_count: metric === "exams" ? 1 : 0,
    });
    return;
  }

  const nextValue =
    (existing[column as keyof typeof existing] as number) + 1;

  await supabase
    .from("usage")
    .update({
      [column]: nextValue,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existing.id);
}
