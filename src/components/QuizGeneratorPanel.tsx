"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, Loader2 } from "lucide-react";

interface ExamListItem {
  id: string;
  settings: {
    startPage: number;
    endPage: number;
    count: number;
    difficulty: "de" | "trung_binh" | "kho";
    topic?: string;
  };
  created_at: string;
}

interface QuizGeneratorPanelProps {
  documentId: string;
  totalPages: number;
  documentStatus: "pending" | "processing" | "ready" | "error";
  documentError?: string | null;
  active?: boolean;
}

const DIFFICULTIES: {
  value: "de" | "trung_binh" | "kho";
  label: string;
  badgeClass: string;
}[] = [
  {
    value: "de",
    label: "Dễ",
    badgeClass: "bg-success-soft text-success border-success/20",
  },
  {
    value: "trung_binh",
    label: "Trung bình",
    badgeClass: "bg-warm-soft text-warm border-warm/25",
  },
  {
    value: "kho",
    label: "Khó",
    badgeClass: "bg-danger-soft text-danger border-danger/20",
  },
];

const QUICK_COUNTS = [5, 10, 15, 20];

// Form tùy chỉnh tạo đề trắc nghiệm và danh sách các đề đã tạo
export function QuizGeneratorPanel({
  documentId,
  totalPages,
  documentStatus,
  documentError,
  active = true,
}: QuizGeneratorPanelProps) {
  const maxPage = Math.max(1, totalPages);
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(maxPage);
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState<"de" | "trung_binh" | "kho">(
    "trung_binh"
  );
  const [topic, setTopic] = useState("");
  const [exams, setExams] = useState<ExamListItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedDocIdRef = useRef<string | null>(null);

  useEffect(() => {
    setEndPage((prev) =>
      prev === 1 && maxPage > 1 ? maxPage : Math.min(prev, maxPage)
    );
  }, [maxPage]);

  useEffect(() => {
    if (!active || loadedDocIdRef.current === documentId) return;
    let mounted = true;
    loadedDocIdRef.current = documentId;

    async function loadExams() {
      try {
        const res = await fetch(`/api/documents/${documentId}/exams`);
        const json = await res.json();
        if (mounted && res.ok) {
          setExams(json.exams ?? []);
        } else if (mounted) {
          loadedDocIdRef.current = null;
        }
      } catch {
        if (mounted) {
          loadedDocIdRef.current = null;
        }
      }
    }
    loadExams();
    return () => {
      mounted = false;
    };
  }, [active, documentId]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (startPage < 1 || endPage < startPage || endPage > maxPage) {
      setError(`Khoảng trang phải hợp lệ trong phạm vi 1–${maxPage}.`);
      return;
    }
    if (count < 1 || count > 30) {
      setError("Số câu hỏi phải từ 1 đến 30.");
      return;
    }
    setError(null);
    setGenerating(true);

    try {
      const res = await fetch(`/api/documents/${documentId}/exams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startPage,
          endPage,
          count,
          difficulty,
          topic: topic.trim() || undefined,
        }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Không thể tạo đề trắc nghiệm.");
        return;
      }

      setExams((prev) => [json.exam, ...prev]);
    } catch {
      setError("Lỗi kết nối khi tạo đề trắc nghiệm.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      {documentStatus === "error" ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>
            {documentError ||
              "Tài liệu xử lý gặp lỗi. Vui lòng quay lại Thư viện để thử xử lý lại."}
          </span>
        </div>
      ) : (
        documentStatus !== "ready" && (
          <div className="flex items-center gap-2 rounded-lg border border-warm/25 bg-warm-soft px-3 py-2 text-xs text-warm">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>Tài liệu chưa xử lý xong, chưa thể tạo đề</span>
          </div>
        )
      )}

      <form
        onSubmit={handleGenerate}
        className="space-y-3 rounded-xl border border-hairline bg-subtle p-3.5"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-base font-medium text-ink">
            Tạo đề ôn tập
          </h2>
          <span className="text-xs font-normal tabular-nums text-ink-muted">
            Tổng {maxPage} trang
          </span>
        </div>

        {/* Khoảng trang */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="quiz-start-page"
              className="block text-xs font-medium text-ink-secondary"
            >
              Từ trang
            </label>
            <input
              id="quiz-start-page"
              type="number"
              min={1}
              max={maxPage}
              value={startPage}
              onChange={(e) => setStartPage(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded-lg border border-hairline bg-surface px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="quiz-end-page"
              className="block text-xs font-medium text-ink-secondary"
            >
              Đến trang
            </label>
            <input
              id="quiz-end-page"
              type="number"
              min={1}
              max={maxPage}
              value={endPage}
              onChange={(e) => setEndPage(Number(e.target.value))}
              className="mt-1 h-9 w-full rounded-lg border border-hairline bg-surface px-3 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Số câu hỏi */}
        <div>
          <label
            htmlFor="quiz-count"
            className="block text-xs font-medium text-ink-secondary"
          >
            Số câu hỏi (1–30)
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {QUICK_COUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={count === preset}
                onClick={() => setCount(preset)}
                className={`h-8 cursor-pointer rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 ${
                  count === preset
                    ? "border-accent bg-accent-soft text-accent"
                    : "border-hairline bg-surface text-ink-secondary hover:bg-canvas"
                }`}
              >
                {preset}
              </button>
            ))}
            <input
              id="quiz-count"
              type="number"
              min={1}
              max={30}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="h-8 w-16 rounded-lg border border-hairline bg-surface px-2 text-sm tabular-nums text-ink focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Độ khó */}
        <div>
          <span className="block text-xs font-medium text-ink-secondary">
            Độ khó
          </span>
          <div
            role="group"
            aria-label="Chọn độ khó"
            className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-hairline bg-surface p-1"
          >
            {DIFFICULTIES.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={difficulty === item.value}
                onClick={() => setDifficulty(item.value)}
                className={`cursor-pointer rounded-md py-1.5 text-xs font-medium transition-colors duration-150 ${
                  difficulty === item.value
                    ? "bg-subtle text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chủ đề */}
        <div>
          <label
            htmlFor="quiz-topic"
            className="block text-xs font-medium text-ink-secondary"
          >
            Chủ đề trọng tâm (tuỳ chọn)
          </label>
          <input
            id="quiz-topic"
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Ví dụ: Chương 2, định luật Newton"
            className="mt-1 h-9 w-full rounded-lg border border-hairline bg-surface px-3 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={generating || documentStatus !== "ready"}
          className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {generating && (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
          )}
          <span>{generating ? "Đang tạo đề" : "Tạo đề ngay"}</span>
        </button>
      </form>

      {/* Danh sách đề đã tạo */}
      <div className="space-y-2">
        <h3 className="text-xs font-medium text-ink-muted">
          Danh sách đề ({exams.length})
        </h3>

        {exams.length === 0 ? (
          <p className="rounded-xl border border-dashed border-hairline p-4 text-center text-xs text-ink-muted">
            Chưa có đề nào cho tài liệu này
          </p>
        ) : (
          <ul className="space-y-2">
            {exams.map((exam) => {
              const diffInfo =
                DIFFICULTIES.find((d) => d.value === exam.settings.difficulty) ??
                DIFFICULTIES[1];
              return (
                <li
                  key={exam.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-surface px-3.5 py-2.5 text-xs transition-colors duration-150 hover:border-hairline-strong"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium tabular-nums text-ink">
                        {exam.settings.count} câu
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${diffInfo.badgeClass}`}
                      >
                        {diffInfo.label}
                      </span>
                      <span className="tabular-nums text-ink-muted">
                        Trang {exam.settings.startPage}–{exam.settings.endPage}
                      </span>
                    </div>
                    {exam.settings.topic && (
                      <p className="mt-1 truncate text-ink-secondary">
                        Chủ đề: {exam.settings.topic}
                      </p>
                    )}
                  </div>
                  <Link
                    href={`/exams/${exam.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-hairline bg-canvas px-3 py-1.5 font-medium text-ink transition-colors duration-150 hover:border-hairline-strong hover:bg-subtle"
                  >
                    <span>Làm bài</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
