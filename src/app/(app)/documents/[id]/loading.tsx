import { Loader2 } from "lucide-react";

// Khung chờ tải tĩnh cho trang Phòng đọc tài liệu (Sidebar ẩn mặc định)
export default function DocumentDetailLoading() {
  return (
    <div className="flex h-screen flex-col bg-canvas px-3 py-2.5 sm:px-4 sm:py-3">
      <div className="mb-2.5 flex items-center justify-between gap-3 lg:pl-[44px]">
        <div className="h-8 w-64 rounded-lg bg-hairline/70" />
        <div className="inline-flex items-center gap-2 text-xs text-ink-muted">
          <Loader2
            className="h-4 w-4 animate-spin text-accent"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>Đang mở phòng đọc</span>
        </div>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-hairline bg-surface" />
        <div className="rounded-2xl border border-hairline bg-surface" />
      </div>
    </div>
  );
}
