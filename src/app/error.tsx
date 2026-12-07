"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

// Màn hình hiển thị khi có lỗi không mong muốn ở phía giao diện
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <div className="w-full rounded-2xl border border-hairline bg-surface p-8">
        <p className="font-serif text-sm font-medium text-danger">Sự cố</p>
        <h2 className="mt-2 font-serif text-xl font-medium text-ink">
          Đã xảy ra sự cố tạm thời
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Không thể tải trang này lúc này. Bạn có thể thử tải lại hoặc quay về
          thư viện tài liệu.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98]"
          >
            <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Thử lại</span>
          </button>
          <Link
            href="/documents"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-hairline-strong bg-surface px-4 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle"
          >
            Về thư viện
          </Link>
        </div>
      </div>
    </main>
  );
}
