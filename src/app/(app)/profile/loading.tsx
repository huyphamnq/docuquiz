import { Loader2 } from "lucide-react";

// Khung chờ tải tĩnh cho trang Hồ sơ cá nhân
export default function ProfileLoading() {
  return (
    <main className="mx-auto max-w-5xl space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-10">
      <div className="flex items-center justify-between rounded-2xl border border-hairline bg-surface p-6">
        <div className="flex items-center gap-4">
          <div className="h-14 w-14 rounded-full bg-hairline/70" />
          <div className="space-y-2">
            <div className="h-6 w-48 rounded-lg bg-hairline/70" />
            <div className="h-4 w-36 rounded bg-hairline/50" />
          </div>
        </div>
        <div className="inline-flex items-center gap-2 text-xs text-ink-muted">
          <Loader2
            className="h-4 w-4 animate-spin text-accent"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>Đang tải hồ sơ</span>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 rounded-xl border border-hairline bg-surface" />
        <div className="h-24 rounded-xl border border-hairline bg-surface" />
        <div className="h-24 rounded-xl border border-hairline bg-surface" />
        <div className="h-24 rounded-xl border border-hairline bg-surface" />
      </div>

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="h-72 rounded-2xl border border-hairline bg-surface lg:col-span-7" />
        <div className="h-72 rounded-2xl border border-hairline bg-surface lg:col-span-5" />
      </div>
    </main>
  );
}
