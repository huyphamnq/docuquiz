import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="w-full rounded-2xl border border-hairline bg-surface p-8">
        <p className="font-serif text-sm font-medium tabular-nums text-ink-muted">
          404
        </p>
        <h1 className="mt-2 font-serif text-xl font-medium text-ink">
          Không tìm thấy trang
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Liên kết này không tồn tại hoặc tài liệu đã bị xóa khỏi thư viện.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link
            href="/documents"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-hover"
          >
            Về thư viện
          </Link>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Trang chủ
          </Link>
        </div>
      </div>
    </main>
  );
}
