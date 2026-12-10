"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { clampPageNumber, shouldRenderPdfPage } from "@/lib/pdf/page";
import { loadPreferences, type PdfViewMode } from "@/lib/preferences";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

interface PdfViewerProps {
  fileUrl: string;
  currentPage: number;
  onPageChange: (page: number) => void;
  onLoadSuccess?: (numPages: number) => void;
}

// Trình xem PDF trên nền bàn đọc giấy ấm, hỗ trợ chế độ Cuộn lướt và Từng trang
export default function PdfViewer({
  fileUrl,
  currentPage,
  onPageChange,
  onLoadSuccess,
}: PdfViewerProps) {
  const [numPages, setNumPages] = useState<number>(1);
  const [scale, setScale] = useState<number>(1.0);
  const [viewMode, setViewMode] = useState<PdfViewMode>("scroll");
  const [pageAspectRatio, setPageAspectRatio] = useState<number>(1.414);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pageInput, setPageInput] = useState<string>(String(currentPage));
  const [containerWidth, setContainerWidth] = useState<number>(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const lastScrollPageRef = useRef<number>(currentPage);
  const programmaticScrollUntilRef = useRef<number>(0);
  const prevViewModeRef = useRef<PdfViewMode>(viewMode);

  useEffect(() => {
    setViewMode(loadPreferences().defaultPdfViewMode);
  }, []);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      if (width > 0) setContainerWidth(Math.floor(width));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scrollToPage = useCallback((page: number, behavior: ScrollBehavior) => {
    const el = pageRefs.current[page];
    if (!el) return;
    programmaticScrollUntilRef.current = Date.now() + 500;
    lastScrollPageRef.current = page;
    el.scrollIntoView({ behavior, block: "start" });
  }, []);

  // Đồng bộ cuộn khi nhảy trang từ ChatPanel, nút Prev/Next, hoặc khi chuyển từ Từng trang sang Cuộn lướt
  useEffect(() => {
    const prevMode = prevViewModeRef.current;
    prevViewModeRef.current = viewMode;

    if (viewMode !== "scroll") return;
    const target = clampPageNumber(currentPage, numPages);

    if (prevMode === "single") {
      const raf = requestAnimationFrame(() => scrollToPage(target, "auto"));
      return () => cancelAnimationFrame(raf);
    }

    if (target !== lastScrollPageRef.current) {
      scrollToPage(target, "smooth");
    }
  }, [currentPage, viewMode, numPages, scrollToPage]);

  // Theo dõi trang đang xem khi người dùng cuộn lướt
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || viewMode !== "scroll" || numPages <= 1) return;

    let rafId = 0;
    function handleScroll() {
      if (Date.now() < programmaticScrollUntilRef.current) return;
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const el = scrollContainerRef.current;
        if (!el) return;
        const focusY = el.scrollTop + el.clientHeight * 0.3;
        let bestPage = lastScrollPageRef.current;
        let bestDist = Number.POSITIVE_INFINITY;

        for (let p = 1; p <= numPages; p++) {
          const node = pageRefs.current[p];
          if (!node) continue;
          const top = node.offsetTop - el.offsetTop;
          const bottom = top + node.offsetHeight;
          const dist =
            focusY >= top && focusY <= bottom
              ? 0
              : Math.min(Math.abs(focusY - top), Math.abs(focusY - bottom));
          if (dist < bestDist) {
            bestDist = dist;
            bestPage = p;
          }
        }

        if (bestPage !== lastScrollPageRef.current) {
          lastScrollPageRef.current = bestPage;
          onPageChange(bestPage);
        }
      });
    }

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [viewMode, numPages, onPageChange]);

  function handleDocumentLoad({ numPages: total }: { numPages: number }) {
    setNumPages(total);
    setLoadError(null);
    onLoadSuccess?.(total);
  }

  function handlePageLoad(page: { originalWidth?: number; originalHeight?: number; width?: number; height?: number }) {
    const w = page.originalWidth ?? page.width;
    const h = page.originalHeight ?? page.height;
    if (w && h && w > 0) {
      setPageAspectRatio(h / w);
    }
  }

  function goToPage(next: number) {
    const target = clampPageNumber(next, numPages);
    onPageChange(target);
    if (viewMode === "scroll") {
      scrollToPage(target, "smooth");
    }
  }

  function commitPageInput() {
    const parsed = Number.parseInt(pageInput, 10);
    if (Number.isFinite(parsed)) {
      goToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  }

  const renderedWidth =
    containerWidth > 32 ? Math.round((containerWidth - 32) * scale) : undefined;
  const estimatedHeight = Math.round((renderedWidth ?? 600) * pageAspectRatio);

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-hairline bg-surface">
      {/* Thanh công cụ 3 cụm: Điều hướng trang · Chế độ đọc · Thu phóng */}
      <div className="flex min-h-10 flex-wrap items-center justify-between gap-2 border-b border-hairline bg-surface px-2.5 py-1.5 text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => goToPage(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label="Trang trước"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>

          <div className="flex items-center gap-1">
            <input
              type="text"
              inputMode="numeric"
              value={pageInput}
              aria-label="Số trang hiện tại"
              onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))}
              onBlur={commitPageInput}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitPageInput();
                }
              }}
              className="h-7 w-10 rounded-md border border-hairline bg-canvas px-1 text-center font-medium tabular-nums text-ink focus:border-accent focus:bg-surface focus:outline-none"
            />
            <span className="tabular-nums text-ink-muted">/ {numPages}</span>
          </div>

          <button
            type="button"
            onClick={() => goToPage(currentPage + 1)}
            disabled={currentPage >= numPages}
            aria-label="Trang sau"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {/* Chuyển chế độ Cuộn lướt / Từng trang */}
        <div
          role="group"
          aria-label="Chế độ đọc PDF"
          className="flex items-center gap-0.5 rounded-lg border border-hairline bg-subtle p-0.5"
        >
          <button
            type="button"
            aria-pressed={viewMode === "scroll"}
            onClick={() => setViewMode("scroll")}
            className={`cursor-pointer rounded-md px-2 py-1 font-medium transition-colors duration-150 ${
              viewMode === "scroll"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Cuộn lướt
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "single"}
            onClick={() => setViewMode("single")}
            className={`cursor-pointer rounded-md px-2 py-1 font-medium transition-colors duration-150 ${
              viewMode === "single"
                ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-ink-secondary hover:text-ink"
            }`}
          >
            Từng trang
          </button>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={scale <= 0.6}
            onClick={() =>
              setScale((s) => Math.max(0.6, Number((s - 0.15).toFixed(2))))
            }
            aria-label="Thu nhỏ PDF"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomOut className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setScale(1.0)}
            disabled={scale === 1.0}
            title={scale !== 1.0 ? "Đặt lại tỷ lệ 100%" : undefined}
            aria-label={`Tỷ lệ hiển thị ${Math.round(scale * 100)}%, bấm để đặt lại 100%`}
            className="h-7 min-w-11 cursor-pointer rounded-md px-1.5 text-center font-medium tabular-nums text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-default disabled:hover:bg-transparent"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            disabled={scale >= 2.0}
            onClick={() =>
              setScale((s) => Math.min(2.0, Number((s + 0.15).toFixed(2))))
            }
            aria-label="Phóng to PDF"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ZoomIn className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Bàn đọc PDF màu giấy ấm dịu mắt */}
      <div ref={scrollContainerRef} className="flex-1 overflow-auto bg-desk p-2.5 sm:p-4">
        {loadError ? (
          <div className="rounded-xl border border-danger/25 bg-danger-soft p-4 text-sm text-danger">
            {loadError}
          </div>
        ) : (
          <div className="flex justify-center">
            <Document
              file={fileUrl}
              onLoadSuccess={handleDocumentLoad}
              onLoadError={() =>
                setLoadError(
                  "Không thể hiển thị file PDF này. Vui lòng thử tải lại trang."
                )
              }
              loading={
                <div className="flex items-center gap-2 py-16 text-sm text-ink-secondary">
                  <Loader2 className="h-4 w-4 animate-spin text-accent" strokeWidth={1.5} aria-hidden="true" />
                  <span>Đang tải tài liệu PDF</span>
                </div>
              }
            >
              {viewMode === "single" ? (
                <div className="overflow-hidden rounded-md bg-white shadow-md ring-1 ring-ink/10">
                  <Page
                    pageNumber={clampPageNumber(currentPage, numPages)}
                    width={renderedWidth}
                    scale={renderedWidth ? undefined : scale}
                    onLoadSuccess={handlePageLoad}
                    renderTextLayer
                    renderAnnotationLayer
                  />
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  {Array.from({ length: numPages }, (_, idx) => idx + 1).map(
                    (pageNum) => {
                      const activeRender = shouldRenderPdfPage(
                        pageNum,
                        currentPage,
                        numPages
                      );
                      return (
                        <div
                          key={pageNum}
                          ref={(el) => {
                            pageRefs.current[pageNum] = el;
                          }}
                          style={{
                            width: renderedWidth,
                            minHeight: activeRender ? undefined : estimatedHeight,
                          }}
                          className="overflow-hidden rounded-md bg-white shadow-md ring-1 ring-ink/10"
                        >
                          {activeRender ? (
                            <Page
                              pageNumber={pageNum}
                              width={renderedWidth}
                              scale={renderedWidth ? undefined : scale}
                              onLoadSuccess={
                                pageNum === 1 ? handlePageLoad : undefined
                              }
                              renderTextLayer
                              renderAnnotationLayer
                            />
                          ) : (
                            <div
                              style={{ height: estimatedHeight }}
                              className="flex items-center justify-center text-xs tabular-nums text-ink-muted"
                            >
                              Trang {pageNum}
                            </div>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              )}
            </Document>
          </div>
        )}
      </div>
    </div>
  );
}
