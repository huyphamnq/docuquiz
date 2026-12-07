import { Loader2 } from "lucide-react";

// Khung chờ tải tĩnh cho trang Làm bài trắc nghiệm (Sidebar ẩn mặc định)
export default function ExamLoading() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5 lg:px-14">
        <div className="mb-4 flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-4 w-32 rounded bg-hairline/70" />
            <div className="h-8 w-72 rounded-lg bg-hairline/70" />
          </div>
          <div className="inline-flex items-center gap-2 text-xs text-ink-muted">
            <Loader2
              className="h-4 w-4 animate-spin text-accent"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Đang tải đề thi</span>
          </div>
        </div>
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="h-96 rounded-2xl border border-hairline bg-surface lg:col-span-8" />
          <div className="h-72 rounded-xl border border-hairline bg-surface lg:col-span-4" />
        </div>
      </div>
    </div>
  );
}
