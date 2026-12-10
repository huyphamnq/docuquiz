"use client";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  LayoutGrid,
  List,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LIMITS } from "@/config/limits";
import { validatePdfUpload } from "@/lib/pdf/validate";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export interface DocumentItem {
  id: string;
  title: string;
  page_count: number;
  status: "pending" | "processing" | "ready" | "error";
  error_message: string | null;
  created_at: string;
}

interface DocumentListProps {
  initialDocuments: DocumentItem[];
}

// Thư viện tài liệu với vùng kéo-thả PDF, bộ lọc trạng thái và chế độ xem Lưới / Danh sách
export function DocumentList({ initialDocuments }: DocumentListProps) {
  const router = useRouter();
  const [documents, setDocuments] = useState<DocumentItem[]>(initialDocuments);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "ready" | "processing" | "error"
  >("all");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [error, setError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDocuments(initialDocuments);
  }, [initialDocuments]);

  async function uploadFile(file: File) {
    setError(null);

    const validation = validatePdfUpload({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.ok) {
      setError(validation.error);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setUploading(true);

    try {
      const urlRes = await fetch("/api/documents/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: file.name,
          type: file.type,
          size: file.size,
        }),
      });
      const urlJson = await urlRes.json().catch(() => null);

      if (
        !urlRes.ok ||
        !urlJson?.docId ||
        !urlJson?.storagePath ||
        !urlJson?.token
      ) {
        setError(urlJson?.error || "Không thể khởi tạo phiên tải tài liệu.");
        return;
      }

      // Tải trực tiếp lên Supabase Storage để không bị giới hạn 4.5 MB của Vercel Serverless
      const supabase = createBrowserSupabaseClient();
      const { error: storageError } = await supabase.storage
        .from("pdfs")
        .uploadToSignedUrl(urlJson.storagePath, urlJson.token, file, {
          contentType: "application/pdf",
        });

      if (storageError) {
        setError("Không thể tải file PDF lên hệ thống lưu trữ.");
        return;
      }

      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docId: urlJson.docId,
          title: file.name,
          storagePath: urlJson.storagePath,
        }),
      });
      const json = await res.json().catch(() => null);

      if (!res.ok || !json?.document) {
        setError(
          json?.error ||
            (res.status === 413
              ? "File quá lớn so với giới hạn máy chủ."
              : "Tải lên thất bại.")
        );
        return;
      }

      const created: DocumentItem = json.document;
      setDocuments((prev) => [
        { ...created, status: "processing" },
        ...prev,
      ]);
      router.refresh();

      // Tự động gọi API xử lý tài liệu ngay sau khi upload thành công
      void processDocument(created.id);
    } catch {
      setError("Không thể kết nối máy chủ khi tải tài liệu.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await uploadFile(file);
  }

  async function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await uploadFile(file);
    }
  }

  async function processDocument(id: string) {
    setDocuments((prev) =>
      prev.map((d) =>
        d.id === id ? { ...d, status: "processing", error_message: null } : d
      )
    );
    try {
      const res = await fetch(`/api/documents/${id}/process`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === id
              ? {
                  ...d,
                  status: "error",
                  error_message: json.error || "Xử lý tài liệu thất bại.",
                }
              : d
          )
        );
        return;
      }
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: "ready",
                page_count: json.pageCount ?? d.page_count,
                error_message: null,
              }
            : d
        )
      );
    } catch {
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                status: "error",
                error_message: "Lỗi kết nối khi xử lý tài liệu.",
              }
            : d
        )
      );
    }
  }

  async function confirmDelete() {
    if (!pendingDelete || deleting) return;

    setError(null);
    setDeleting(true);
    try {
      const res = await fetch(`/api/documents/${pendingDelete.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Không thể xóa tài liệu.");
        return;
      }
      setDocuments((prev) => prev.filter((doc) => doc.id !== pendingDelete.id));
      router.refresh();
    } catch {
      setError("Lỗi kết nối khi xóa tài liệu.");
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  }

  function renderStatus(status: DocumentItem["status"]) {
    switch (status) {
      case "ready":
        return (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-success-soft px-2 py-0.5 text-xs font-medium text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            Sẵn sàng
          </span>
        );
      case "processing":
        return (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-warm-soft px-2 py-0.5 text-xs font-medium text-warm">
            <Loader2 className="h-3 w-3 animate-spin" strokeWidth={1.5} aria-hidden="true" />
            Đang xử lý
          </span>
        );
      case "error":
        return (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
            <span className="h-1.5 w-1.5 rounded-full bg-danger" />
            Lỗi
          </span>
        );
      default:
        return (
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-warm-soft px-2 py-0.5 text-xs font-medium text-warm">
            <span className="h-1.5 w-1.5 rounded-full bg-warm" />
            Chờ xử lý
          </span>
        );
    }
  }

  function getSpineColor(status: DocumentItem["status"]) {
    switch (status) {
      case "ready":
        return "border-l-accent";
      case "error":
        return "border-l-danger";
      default:
        return "border-l-warm";
    }
  }

  const readyCount = documents.filter((d) => d.status === "ready").length;
  const totalPages = documents.reduce((acc, d) => acc + (d.page_count || 0), 0);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredDocuments = documents.filter((d) => {
    const matchesQuery =
      !normalizedQuery || d.title.toLowerCase().includes(normalizedQuery);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "processing"
        ? d.status === "processing" || d.status === "pending"
        : d.status === statusFilter);
    return matchesQuery && matchesStatus;
  });

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setDragging(false);
        }
      }}
      onDrop={handleDrop}
      className="space-y-4"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={handleUpload}
        disabled={uploading}
        className="hidden"
        id="pdf-upload-input"
      />

      {/* Tiêu đề trang & nút tải lên */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-medium tracking-tight text-ink sm:text-3xl">
            Thư viện
          </h1>
          <p className="mt-1 text-xs tabular-nums text-ink-secondary">
            {documents.length > 0
              ? `${documents.length} tài liệu · ${readyCount} sẵn sàng · ${totalPages} trang`
              : "Tải PDF lên để hỏi đáp theo trang và tạo đề ôn tập"}
          </p>
        </div>

        {documents.length > 0 && (
          <div className="flex items-center gap-3">
            <span className="hidden text-xs tabular-nums text-ink-muted sm:inline">
              PDF ≤ {LIMITS.maxFileSizeMB} MB, {LIMITS.maxPages} trang
            </span>
            <label
              htmlFor="pdf-upload-input"
              className={`inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] ${
                uploading ? "pointer-events-none opacity-60" : ""
              }`}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <UploadCloud className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>{uploading ? "Đang tải lên" : "Tải PDF lên"}</span>
            </label>
          </div>
        )}
      </div>

      {/* Chỉ dẫn khi kéo thả file vào thư viện đang có tài liệu */}
      {documents.length > 0 && dragging && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-accent bg-accent-soft/70 px-4 py-3 text-sm font-medium text-accent">
          <UploadCloud className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span>Thả file PDF vào đây để tải lên</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Thanh bộ lọc trạng thái bên trái · Tìm kiếm & chế độ xem bên phải */}
      {documents.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="Lọc theo trạng thái"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-hairline bg-subtle p-1 text-xs"
          >
            {(
              [
                { id: "all", label: `Tất cả (${documents.length})` },
                { id: "ready", label: "Sẵn sàng" },
                { id: "processing", label: "Đang xử lý" },
                { id: "error", label: "Lỗi" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                aria-pressed={statusFilter === pill.id}
                onClick={() => setStatusFilter(pill.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                  statusFilter === pill.id
                    ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:w-64 sm:flex-none">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm tài liệu"
                aria-label="Tìm tài liệu"
                className="h-9 w-full rounded-lg border border-hairline bg-surface pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
            </div>

            <div
              role="group"
              aria-label="Chế độ hiển thị"
              className="flex h-9 shrink-0 items-center rounded-lg border border-hairline bg-subtle p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === "grid"}
                aria-label="Xem dạng lưới"
                onClick={() => setViewMode("grid")}
                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 ${
                  viewMode === "grid"
                    ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                <LayoutGrid className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "list"}
                aria-label="Xem dạng danh sách"
                onClick={() => setViewMode("list")}
                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors duration-150 ${
                  viewMode === "list"
                    ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                <List className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {documents.length === 0 ? (
        <div
          className={`rounded-2xl border border-dashed bg-surface p-8 text-center transition-colors duration-150 ${
            dragging
              ? "border-accent bg-accent-soft/60"
              : "border-hairline-strong hover:border-accent/60"
          }`}
        >
          <h2 className="font-serif text-lg font-medium text-ink">
            Thư viện của bạn đang trống
          </h2>
          <p className="mt-1.5 text-sm text-ink-secondary">
            Kéo thả file PDF vào đây hoặc chọn từ máy (tối đa{" "}
            <span className="font-medium tabular-nums text-ink">
              {LIMITS.maxFileSizeMB} MB
            </span>
            ,{" "}
            <span className="font-medium tabular-nums text-ink">
              {LIMITS.maxPages} trang
            </span>
            )
          </p>
          <div className="mt-5">
            <label
              htmlFor="pdf-upload-input"
              className={`inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] ${
                uploading ? "pointer-events-none opacity-60" : ""
              }`}
            >
              {uploading && (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
              )}
              <span>{uploading ? "Đang tải lên" : "Chọn file PDF"}</span>
            </label>
          </div>
        </div>
      ) : filteredDocuments.length === 0 ? (
        <div className="rounded-xl border border-hairline bg-surface p-8 text-center text-sm text-ink-secondary">
          Không có tài liệu nào phù hợp với bộ lọc hiện tại
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {filteredDocuments.map((doc) => (
            <article
              key={doc.id}
              className={`flex flex-col justify-between rounded-xl border border-hairline border-l-2 ${getSpineColor(
                doc.status
              )} bg-surface p-4 transition-colors duration-150 hover:border-hairline-strong`}
            >
              <div>
                <div className="flex items-start justify-between gap-2.5">
                  <Link
                    href={`/documents/${doc.id}`}
                    className="line-clamp-2 font-serif text-base font-medium leading-snug text-ink transition-colors duration-150 hover:text-accent"
                  >
                    {doc.title}
                  </Link>
                  {renderStatus(doc.status)}
                </div>

                <p className="mt-2 text-xs tabular-nums text-ink-muted">
                  {doc.page_count > 0
                    ? `${doc.page_count} trang`
                    : "Đang cập nhật"}{" "}
                  · {new Date(doc.created_at).toLocaleDateString("vi-VN")}
                </p>

                {doc.error_message && (
                  <p className="mt-2 rounded-md bg-danger-soft px-2.5 py-1.5 text-xs text-danger">
                    {doc.error_message}
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-hairline pt-3">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/documents/${doc.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-hairline-strong hover:bg-subtle"
                  >
                    <span>Mở tài liệu</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                  {doc.status === "error" && (
                    <button
                      type="button"
                      onClick={() => processDocument(doc.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-warm/25 bg-warm-soft px-2.5 py-1.5 text-xs font-medium text-warm transition-colors duration-150 hover:bg-warm/15"
                    >
                      <RefreshCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      <span>Thử lại</span>
                    </button>
                  )}
                  {doc.status === "ready" && (
                    <button
                      type="button"
                      onClick={() => processDocument(doc.id)}
                      title="Lập chỉ mục lại theo cấu trúc RAG mới"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-hairline-strong hover:text-ink"
                    >
                      <RefreshCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      <span>Lập chỉ mục lại</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setPendingDelete({ id: doc.id, title: doc.title })}
                  aria-label={`Xóa tài liệu ${doc.title}`}
                  className="inline-flex cursor-pointer items-center rounded-lg p-1.5 text-ink-muted transition-colors duration-150 hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-hairline bg-surface">
          <ul className="divide-y divide-hairline">
            {filteredDocuments.map((doc) => (
              <li
                key={doc.id}
                className={`flex flex-wrap items-center justify-between gap-3 border-l-2 ${getSpineColor(
                  doc.status
                )} px-4 py-3 transition-colors duration-150 hover:bg-canvas`}
              >
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/documents/${doc.id}`}
                    className="block truncate font-serif text-sm font-medium text-ink transition-colors duration-150 hover:text-accent"
                  >
                    {doc.title}
                  </Link>
                  <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
                    {doc.page_count > 0
                      ? `${doc.page_count} trang`
                      : "Đang cập nhật"}{" "}
                    · {new Date(doc.created_at).toLocaleDateString("vi-VN")}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {renderStatus(doc.status)}
                  {doc.status === "error" && (
                    <button
                      type="button"
                      onClick={() => processDocument(doc.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-warm/25 bg-warm-soft px-2.5 py-1.5 text-xs font-medium text-warm transition-colors duration-150 hover:bg-warm/15"
                    >
                      <RefreshCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      <span>Thử lại</span>
                    </button>
                  )}
                  {doc.status === "ready" && (
                    <button
                      type="button"
                      onClick={() => processDocument(doc.id)}
                      title="Lập chỉ mục lại theo cấu trúc RAG mới"
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-hairline bg-canvas px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-hairline-strong hover:text-ink"
                    >
                      <RefreshCw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      <span>Lập chỉ mục lại</span>
                    </button>
                  )}
                  <Link
                    href={`/documents/${doc.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-hairline bg-canvas px-3 py-1.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-hairline-strong hover:bg-subtle"
                  >
                    <span>Mở</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setPendingDelete({ id: doc.id, title: doc.title })}
                    aria-label={`Xóa tài liệu ${doc.title}`}
                    className="inline-flex cursor-pointer items-center rounded-lg p-1.5 text-ink-muted transition-colors duration-150 hover:bg-danger-soft hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa tài liệu?"
        description={
          <>
            Bạn có chắc muốn xóa tài liệu{" "}
            <strong className="font-medium text-ink">
              &ldquo;{pendingDelete?.title}&rdquo;
            </strong>
            ? Toàn bộ lịch sử chat và đề thi của tài liệu này cũng sẽ bị xóa.
          </>
        }
        confirmLabel="Xóa tài liệu"
        loading={deleting}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
