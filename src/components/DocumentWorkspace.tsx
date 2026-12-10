"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { clampPageNumber, clampSplitPercent } from "@/lib/pdf/page";
import { ChatPanel, type ChatMessage } from "@/components/ChatPanel";
import { QuizGeneratorPanel } from "@/components/QuizGeneratorPanel";

const PdfViewer = dynamic(() => import("./PdfViewer"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center gap-2 rounded-xl border border-hairline bg-surface text-sm text-ink-secondary">
      <Loader2 className="h-4 w-4 animate-spin text-accent" strokeWidth={1.5} aria-hidden="true" />
      <span>Đang khởi tạo trình xem PDF</span>
    </div>
  ),
});

interface DocumentWorkspaceProps {
  document: {
    id: string;
    title: string;
    page_count: number;
    status: "pending" | "processing" | "ready" | "error";
    error_message: string | null;
  };
  initialPage?: number;
  initialFileUrlPromise?: Promise<string | null>;
  initialChatMessages?: ChatMessage[];
}

// Giao diện phòng đọc chia đôi màn hình: kéo mép giữa để chỉnh tỷ lệ PDF và Thảo luận/Tạo đề
export function DocumentWorkspace({
  document,
  initialPage = 1,
  initialFileUrlPromise,
  initialChatMessages,
}: DocumentWorkspaceProps) {
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState<number>(
    Math.max(1, document.page_count)
  );
  const [currentPage, setCurrentPage] = useState<number>(
    clampPageNumber(initialPage, Math.max(1, document.page_count || initialPage))
  );
  const [rightTab, setRightTab] = useState<"chat" | "quiz">("chat");
  const [mobileTab, setMobileTab] = useState<"pdf" | "chat" | "quiz">("pdf");
  const [docStatus, setDocStatus] = useState(document.status);
  const [docErrorMessage, setDocErrorMessage] = useState<string | null>(
    document.error_message
  );

  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDocStatus(document.status);
    setDocErrorMessage(document.error_message);
  }, [document.id, document.status, document.error_message]);

  // Tự động kiểm tra lại trạng thái khi tài liệu đang xử lý để người dùng không phải tải lại trang
  useEffect(() => {
    if (docStatus !== "pending" && docStatus !== "processing") return;
    let active = true;

    async function checkStatus() {
      try {
        const res = await fetch(`/api/documents/${document.id}`, {
          cache: "no-store",
        });
        if (!res.ok || !active) return;
        const json = await res.json();
        const doc = json.document as
          | {
              status?: "pending" | "processing" | "ready" | "error";
              error_message?: string | null;
              page_count?: number;
            }
          | undefined;
        if (!doc || !active) return;

        if (doc.status) {
          setDocStatus(doc.status);
        }
        setDocErrorMessage(doc.error_message ?? null);
        if (typeof doc.page_count === "number" && doc.page_count > 0) {
          const nextCount = doc.page_count;
          setTotalPages((prev) =>
            prev <= 1 ? nextCount : Math.max(prev, nextCount)
          );
        }
      } catch {
        // Bỏ qua lỗi mạng tạm thời, vòng lặp sẽ thử lại ở chu kỳ sau
      }
    }

    const timer = setInterval(() => {
      void checkStatus();
    }, 3000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [document.id, docStatus]);

  useEffect(() => {
    let active = true;
    async function fetchSignedUrlFallback() {
      const res = await fetch(`/api/documents/${document.id}/file`);
      const json = await res.json();
      if (!active) return;
      if (!res.ok) {
        setFileError(json.error || "Không thể tải file PDF.");
        return;
      }
      setFileUrl(json.url);
    }

    async function loadFileUrl() {
      try {
        if (initialFileUrlPromise) {
          const resolvedUrl = await initialFileUrlPromise;
          if (!active) return;
          if (resolvedUrl) {
            setFileUrl(resolvedUrl);
            return;
          }
        }
        await fetchSignedUrlFallback();
      } catch {
        if (active) setFileError("Lỗi kết nối khi tải file PDF.");
      }
    }
    loadFileUrl();
    return () => {
      active = false;
    };
  }, [document.id, initialFileUrlPromise]);

  useEffect(() => {
    if (!isDragging) return;

    function handlePointerMove(e: PointerEvent) {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const raw = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(clampSplitPercent(raw, 32, 68));
    }

    function handlePointerUp() {
      setIsDragging(false);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [isDragging]);

  function handleJumpToPage(page: number) {
    setCurrentPage(clampPageNumber(page, totalPages));
    setMobileTab("pdf");
  }

  return (
    <div className="flex h-[calc(100dvh-56px)] flex-col px-3 py-2.5 sm:px-4 sm:py-3 lg:h-dvh">
      {/* Thanh tiêu đề tài liệu và tab chuyển (Mobile) */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 lg:pl-[var(--sidebar-peek-offset,0px)]">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/documents"
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:bg-hairline/70 hover:text-ink"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            <span>Thư viện</span>
          </Link>
          <span className="hidden text-ink-muted sm:inline">/</span>
          <h1 className="truncate font-serif text-sm font-medium text-ink sm:text-base">
            {document.title}
          </h1>
          <span className="hidden shrink-0 text-xs tabular-nums text-ink-muted sm:inline-block">
            {totalPages} trang
          </span>
        </div>

        {/* Thanh chuyển tab trên điện thoại & máy tính bảng */}
        <div
          role="tablist"
          aria-label="Chuyển vùng làm việc"
          className="grid w-full grid-cols-3 gap-1 rounded-lg border border-hairline bg-subtle p-1 text-xs sm:inline-flex sm:w-auto lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "pdf"}
            onClick={() => setMobileTab("pdf")}
            className={`cursor-pointer rounded-md px-3 py-1 font-medium transition-colors duration-150 ${
              mobileTab === "pdf"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            PDF
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "chat"}
            onClick={() => {
              setMobileTab("chat");
              setRightTab("chat");
            }}
            className={`cursor-pointer rounded-md px-3 py-1 font-medium transition-colors duration-150 ${
              mobileTab === "chat"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Hỏi đáp
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "quiz"}
            onClick={() => {
              setMobileTab("quiz");
              setRightTab("quiz");
            }}
            className={`cursor-pointer rounded-md px-3 py-1 font-medium transition-colors duration-150 ${
              mobileTab === "quiz"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Luyện đề
          </button>
        </div>
      </div>

      {/* Vùng chia đôi có thanh kéo ở giữa trên Desktop */}
      <div
        ref={splitContainerRef}
        className="flex min-h-0 flex-1 flex-col lg:flex-row"
      >
        {/* Cột trái: Trình xem PDF */}
        <div
          style={{ "--pdf-width": `${splitPercent}%` } as React.CSSProperties}
          className={`min-h-0 min-w-0 lg:w-[var(--pdf-width)] lg:shrink-0 lg:grow-0 ${
            mobileTab === "pdf" ? "block h-full" : "hidden lg:block"
          } ${isDragging ? "pointer-events-none select-none" : ""}`}
        >
          {fileError ? (
            <div className="rounded-xl border border-danger/25 bg-danger-soft p-4 text-sm text-danger">
              {fileError}
            </div>
          ) : fileUrl ? (
            <PdfViewer
              fileUrl={fileUrl}
              currentPage={currentPage}
              onPageChange={setCurrentPage}
              onLoadSuccess={(numPages) => {
                setTotalPages(numPages);
                setCurrentPage((p) => clampPageNumber(p, numPages));
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center gap-2 rounded-xl border border-hairline bg-surface text-sm text-ink-secondary">
              <Loader2 className="h-4 w-4 animate-spin text-accent" strokeWidth={1.5} aria-hidden="true" />
              <span>Đang tải đường dẫn PDF</span>
            </div>
          )}
        </div>

        {/* Mép kéo thay đổi tỷ lệ trên Desktop */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Kéo để thay đổi tỷ lệ khung đọc và khung thảo luận"
          aria-valuemin={32}
          aria-valuemax={68}
          aria-valuenow={Math.round(splitPercent)}
          tabIndex={0}
          title="Kéo để thay đổi tỷ lệ · Nhấn đúp để chia đều 50/50"
          onPointerDown={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDoubleClick={() => setSplitPercent(50)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setSplitPercent((p) => clampSplitPercent(p - 3, 32, 68));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              setSplitPercent((p) => clampSplitPercent(p + 3, 32, 68));
            }
          }}
          className="group hidden w-3 shrink-0 cursor-col-resize select-none items-center justify-center focus:outline-none lg:flex"
        >
          <span
            className={`h-10 w-1 rounded-full transition-colors duration-150 ${
              isDragging
                ? "bg-accent"
                : "bg-hairline-strong/80 group-hover:bg-accent/70"
            }`}
          />
        </div>

        {/* Cột phải: Hỏi đáp & Tạo đề */}
        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-hairline bg-surface ${
            mobileTab !== "pdf" ? "flex h-full" : "hidden lg:flex"
          } ${isDragging ? "pointer-events-none select-none" : ""}`}
        >
          <div
            role="tablist"
            aria-label="Công cụ tài liệu"
            className="hidden border-b border-hairline px-4 pt-1.5 lg:flex lg:gap-4"
          >
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "chat"}
              onClick={() => setRightTab("chat")}
              className={`cursor-pointer border-b-2 py-2.5 text-sm font-medium transition-colors duration-150 ${
                rightTab === "chat"
                  ? "border-accent text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              Hỏi đáp
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={rightTab === "quiz"}
              onClick={() => setRightTab("quiz")}
              className={`cursor-pointer border-b-2 py-2.5 text-sm font-medium transition-colors duration-150 ${
                rightTab === "quiz"
                  ? "border-accent text-ink"
                  : "border-transparent text-ink-secondary hover:text-ink"
              }`}
            >
              Tạo đề thi
            </button>
          </div>

          {/* Giữ nguyên cả 2 panel trong DOM để không mất kết quả đang tạo hoặc state form khi chuyển tab */}
          <div className="min-h-0 flex-1 p-3.5">
            <div
              role="tabpanel"
              hidden={rightTab !== "chat"}
              className={rightTab === "chat" ? "h-full" : "hidden"}
            >
              <ChatPanel
                documentId={document.id}
                documentStatus={docStatus}
                documentError={docErrorMessage}
                initialMessages={initialChatMessages}
                onJumpToPage={handleJumpToPage}
              />
            </div>
            <div
              role="tabpanel"
              hidden={rightTab !== "quiz"}
              className={rightTab === "quiz" ? "h-full" : "hidden"}
            >
              <QuizGeneratorPanel
                documentId={document.id}
                totalPages={totalPages}
                documentStatus={docStatus}
                documentError={docErrorMessage}
                active={rightTab === "quiz"}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
