import { Loader2 } from "lucide-react";

// Khung chờ tải tĩnh cho vùng nội dung Thư viện tài liệu (Sidebar đã giữ nguyên ở layout chung)
export default function DocumentsLoading() {
  return (
    <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-4 sm:px-6 sm:py-5 lg:px-14">
      <div className="flex items-center justify-between">
        <div className="h-9 w-40 rounded-lg bg-hairline/70" />
        <div className="inline-flex items-center gap-2 text-xs text-ink-muted">
          <Loader2
            className="h-4 w-4 animate-spin text-accent"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>Đang tải thư viện</span>
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        <div className="h-36 rounded-xl border border-hairline bg-surface" />
        <div className="h-36 rounded-xl border border-hairline bg-surface" />
        <div className="h-36 rounded-xl border border-hairline bg-surface" />
        <div className="h-36 rounded-xl border border-hairline bg-surface" />
      </div>
    </main>
  );
}
