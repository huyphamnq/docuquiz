"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { CircleHelp, X } from "lucide-react";
import { LIMITS } from "@/config/limits";

interface HelpDialogProps {
  open: boolean;
  onClose: () => void;
}

// Hộp thoại Trợ giúp & Hướng dẫn sử dụng nhanh hiển thị qua Portal
export function HelpDialog({ open, onClose }: HelpDialogProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    closeBtnRef.current?.focus();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-ink/40 p-4 backdrop-blur-[1px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-hairline bg-surface p-5 shadow-[0_16px_48px_rgba(28,25,23,0.16)] sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-subtle text-ink-secondary">
              <CircleHelp className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <div>
              <h2 id={titleId} className="font-serif text-lg font-medium text-ink">
                Trợ giúp sử dụng DocuQuiz
              </h2>
              <p className="text-xs text-ink-muted">
                Hướng dẫn nhanh và giới hạn gói miễn phí
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại trợ giúp"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
          >
            <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-5 space-y-4 text-sm text-ink-secondary">
          <section className="rounded-xl border border-hairline bg-canvas p-4">
            <h3 className="text-sm font-medium text-ink">
              Cách dùng nhanh (3 bước)
            </h3>
            <ol className="mt-2.5 list-decimal space-y-1.5 pl-4 text-xs leading-relaxed">
              <li>
                <strong className="font-medium text-ink">Tải lên PDF:</strong>{" "}
                Chọn file PDF có lớp chữ (không phải bản scan ảnh) trong Thư viện.
              </li>
              <li>
                <strong className="font-medium text-ink">Hỏi đáp có trích dẫn:</strong>{" "}
                Đặt câu hỏi ở cột phải; bấm vào thẻ{" "}
                <span className="font-medium text-accent">Trang X</span> để nhảy
                ngay tới đúng trang trên PDF.
              </li>
              <li>
                <strong className="font-medium text-ink">Tạo đề & làm bài:</strong>{" "}
                Chọn khoảng trang, số câu, độ khó hoặc chủ đề để tạo đề trắc
                nghiệm và làm bài trực tiếp.
              </li>
            </ol>
          </section>

          <section className="rounded-xl border border-hairline bg-canvas p-4">
            <h3 className="text-sm font-medium text-ink">
              Mẹo hữu ích
            </h3>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed">
              <li>
                Kéo thanh chia ở giữa phòng đọc (hoặc nhấn đúp để chia đều 50/50)
                để tùy chỉnh độ rộng khung PDF.
              </li>
              <li>
                Bài thi đang làm dở được tự động lưu nháp trên trình duyệt,
                không lo mất đáp án khi lỡ tải lại trang.
              </li>
              <li>
                Ở trang làm bài, bạn có thể sao chép liên kết chia sẻ hoặc xuất
                đề ra file PDF và Word (có/không kèm đáp án).
              </li>
            </ul>
          </section>

          <section className="rounded-xl border border-hairline bg-subtle p-4">
            <h3 className="text-sm font-medium text-ink">
              Giới hạn gói miễn phí
            </h3>
            <dl className="mt-2.5 grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-ink-muted">Dung lượng mỗi file</dt>
                <dd className="font-medium tabular-nums text-ink">
                  Tối đa {LIMITS.maxFileSizeMB} MB
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Số trang mỗi file</dt>
                <dd className="font-medium tabular-nums text-ink">
                  Tối đa {LIMITS.maxPages} trang
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Tài liệu / tháng</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {LIMITS.freeMonthlyDocuments} tài liệu
                </dd>
              </div>
              <div>
                <dt className="text-ink-muted">Hỏi đáp &amp; Tạo đề / tháng</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {LIMITS.freeMonthlyQuestions} câu hỏi · {LIMITS.freeMonthlyExams} đề
                </dd>
              </div>
            </dl>
          </section>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 cursor-pointer items-center justify-center rounded-lg bg-accent px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-hover"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
