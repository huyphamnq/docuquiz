export interface UsageSummary {
  plan: "free" | "paid";
  periodMonth: string;
  used: {
    documents: number;
    questions: number;
    exams: number;
  };
  limits: {
    documents: number | null;
    questions: number | null;
    exams: number | null;
  };
}

// Thanh hiển thị mức dùng gói miễn phí trong Sidebar
export function UsageBanner({
  plan,
  periodMonth,
  used,
  limits,
}: UsageSummary) {
  const items = [
    {
      label: "Tài liệu",
      used: used.documents,
      limit: limits.documents,
    },
    {
      label: "Hỏi đáp",
      used: used.questions,
      limit: limits.questions,
    },
    {
      label: "Đề thi",
      used: used.exams,
      limit: limits.exams,
    },
  ];

  return (
    <section
      aria-label="Mức sử dụng trong tháng"
      className="rounded-xl border border-hairline bg-surface p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-md bg-subtle px-2 py-0.5 text-xs font-medium text-ink">
          {plan === "paid" ? "Trả phí" : "Miễn phí"}
        </span>
        <span className="text-xs font-normal tabular-nums text-ink-muted">
          {periodMonth}
        </span>
      </div>

      <div className="mt-3 space-y-2.5">
        {items.map((item) => {
          const ratio =
            item.limit && item.limit > 0
              ? Math.min(1, item.used / item.limit)
              : 0;
          const pct = Math.round(ratio * 100);
          const barColor =
            pct >= 100
              ? "bg-danger"
              : pct >= 75
                ? "bg-warm"
                : "bg-accent";

          return (
            <div key={item.label} className="text-xs">
              <div className="flex items-center justify-between">
                <span className="font-normal text-ink-secondary">
                  {item.label}
                </span>
                <span className="font-medium tabular-nums text-ink">
                  {item.limit === null
                    ? `${item.used}`
                    : `${item.used}/${item.limit}`}
                </span>
              </div>
              {item.limit !== null && (
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    className={`h-full w-full origin-left rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${barColor}`}
                    style={{ transform: `scaleX(${ratio})` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
