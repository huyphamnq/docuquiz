"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RotateCcw,
  Share2,
} from "lucide-react";
import type { QuizQuestion } from "@/lib/quiz/schema";
import type { GradeResult } from "@/lib/quiz/scoring";
import {
  buildExamDraftKey,
  clearExamDraft,
  loadExamDraft,
  saveExamDraft,
} from "@/lib/quiz/draft";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MarkdownContent } from "@/components/MarkdownContent";
import { loadPreferences } from "@/lib/preferences";

export interface AttemptItem {
  id: string;
  score: number;
  created_at: string;
}

interface ExamRunnerProps {
  examId: string;
  documentId?: string;
  title: string;
  questions: QuizQuestion[];
  initialAttempts?: AttemptItem[];
  sharedMode?: boolean;
  shareToken?: string;
  initialShareToken?: string | null;
}

const OPTION_LABELS = ["A", "B", "C", "D"];

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

// Giao diện làm bài thi 2 cột: Cột chính bài thi trên giấy trắng + Cột phải dính đồng hồ, bản đồ câu & xuất/chia sẻ
export function ExamRunner({
  examId,
  documentId,
  title,
  questions,
  initialAttempts = [],
  sharedMode = false,
  shareToken,
  initialShareToken = null,
}: ExamRunnerProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() =>
    questions.map(() => null)
  );
  const [timerEnabled, setTimerEnabled] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<GradeResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<"all" | "wrong" | "correct">(
    "all"
  );
  const [attempts, setAttempts] = useState<AttemptItem[]>(initialAttempts);
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const draftKey = buildExamDraftKey(examId, sharedMode ? shareToken : undefined);

  useEffect(() => {
    setTimerEnabled(loadPreferences().defaultExamTimer);
  }, []);

  useEffect(() => {
    if (initialShareToken) {
      setShareUrl(`${window.location.origin}/share/${initialShareToken}`);
    }
  }, [initialShareToken]);

  async function handleShare() {
    setError(null);
    setCopySuccess(false);
    try {
      const res = await fetch(`/api/exams/${examId}/share`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Không thể tạo liên kết chia sẻ.");
        return;
      }
      setShareUrl(json.shareUrl);
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(json.shareUrl);
        setCopySuccess(true);
      }
    } catch {
      setError("Lỗi kết nối khi tạo liên kết chia sẻ.");
    }
  }

  useEffect(() => {
    if (!timerEnabled || result) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [timerEnabled, result]);

  const currentQuestion = questions[currentIndex];
  const answeredCount = answers.filter((a) => a !== null).length;
  const progressRatio =
    questions.length > 0 ? answeredCount / questions.length : 0;
  const progressPercent = Math.round(progressRatio * 100);

  // Khôi phục nháp bài làm sau khi mount để tránh lệch SSR/hydration
  useEffect(() => {
    const draft = loadExamDraft(draftKey, questions.length);
    if (draft) {
      setAnswers(draft.answers);
      setCurrentIndex(draft.currentIndex);
      setElapsedSeconds(draft.elapsedSeconds);
    }
    setDraftHydrated(true);
  }, [draftKey, questions.length]);

  // Tự động lưu hoặc xóa nháp khi đáp án/vị trí câu thay đổi
  useEffect(() => {
    if (!draftHydrated) return;
    if (result || answeredCount === 0) {
      clearExamDraft(draftKey);
      return;
    }
    saveExamDraft(draftKey, { answers, currentIndex, elapsedSeconds });
  }, [
    draftHydrated,
    draftKey,
    result,
    answers,
    answeredCount,
    currentIndex,
    elapsedSeconds,
  ]);

  // Cảnh báo khi người dùng đóng tab hoặc tải lại trang trong lúc đang làm bài
  useEffect(() => {
    if (result || answeredCount === 0 || submitting) return;
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [result, answeredCount, submitting]);

  function selectOption(optionIdx: number) {
    if (result) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIndex] = optionIdx;
      return next;
    });
  }

  function requestSubmit() {
    if (answeredCount < questions.length) {
      setShowSubmitConfirm(true);
      return;
    }
    void submitAttempt();
  }

  async function submitAttempt() {
    setError(null);
    setSubmitting(true);
    try {
      const endpoint =
        sharedMode && shareToken
          ? `/api/share/${shareToken}`
          : `/api/exams/${examId}/attempts`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Không thể nộp bài.");
        return;
      }

      clearExamDraft(draftKey);
      setResult(json.result);
      setReviewFilter("all");
      if (json.attempt) {
        setAttempts((prev) => [json.attempt, ...prev]);
      }
    } catch {
      setError("Lỗi kết nối khi nộp bài.");
    } finally {
      setSubmitting(false);
      setShowSubmitConfirm(false);
    }
  }

  function handleRetry() {
    clearExamDraft(draftKey);
    setAnswers(questions.map(() => null));
    setCurrentIndex(0);
    setElapsedSeconds(0);
    setResult(null);
    setReviewFilter("all");
    setShowSubmitConfirm(false);
    setError(null);
  }

  const accuracyPercent =
    result && result.total > 0
      ? Math.round((result.correctCount / result.total) * 100)
      : 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-5 lg:px-14">
      {/* Tiêu đề bài thi */}
      <div className="mb-4">
        {!sharedMode && documentId && (
          <Link
            href={`/documents/${documentId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>Quay lại tài liệu</span>
          </Link>
        )}
        <h1 className="mt-1 font-serif text-2xl font-medium tracking-tight text-ink sm:text-3xl">
          {title}
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Cột chính bên trái (8 cột): Câu hỏi hoặc Kết quả */}
        <div className="min-w-0 lg:col-span-8">
          {!result && currentQuestion ? (
            <div className="rounded-2xl border border-hairline bg-surface p-4 sm:p-6">
              <div className="mb-5">
                <div className="mb-2 flex items-center justify-between text-xs font-medium tabular-nums text-ink-secondary">
                  <span>
                    Câu {currentIndex + 1} / {questions.length}
                  </span>
                  <span>
                    Đã trả lời {answeredCount}/{questions.length} ({progressPercent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                  <div
                    className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{ transform: `scaleX(${progressRatio})` }}
                  />
                </div>
              </div>

              <h2 className="font-serif text-lg font-medium leading-relaxed text-ink sm:text-xl">
                <MarkdownContent content={currentQuestion.question} inline />
              </h2>

              <div className="mt-5 space-y-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const selected = answers[currentIndex] === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => selectOption(idx)}
                      className={`flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-left text-sm transition-colors duration-150 ${
                        selected
                          ? "border-accent bg-accent-soft text-ink"
                          : "border-hairline bg-canvas text-ink-secondary hover:border-hairline-strong hover:bg-surface hover:text-ink"
                      }`}
                    >
                      <span className="flex items-start gap-3">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${
                            selected
                              ? "bg-accent text-white"
                              : "border border-hairline bg-surface text-ink-secondary"
                          }`}
                        >
                          {OPTION_LABELS[idx]}
                        </span>
                        <span className="pt-0.5 leading-relaxed">
                          <MarkdownContent content={opt} inline />
                        </span>
                      </span>
                      {selected && (
                        <Check
                          className="h-4 w-4 shrink-0 text-accent"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-hairline pt-4">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  disabled={currentIndex === 0}
                  className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-hairline-strong bg-surface px-3 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Câu trước</span>
                </button>

                {currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) =>
                        Math.min(questions.length - 1, i + 1)
                      )
                    }
                    className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-pine px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent sm:px-5"
                  >
                    <span>Câu tiếp</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={requestSubmit}
                    disabled={submitting}
                    className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:px-5"
                  >
                    {submitting && (
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
                    )}
                    <span>{submitting ? "Đang chấm bài" : "Nộp bài"}</span>
                  </button>
                )}
              </div>
            </div>
          ) : result ? (
            <div className="space-y-5">
              {/* Thẻ tổng kết điểm số */}
              <div className="rounded-2xl border border-hairline bg-surface p-6 text-center">
                <p className="text-xs font-medium text-ink-muted">
                  Kết quả bài làm
                </p>
                <p className="mt-2 font-serif text-5xl font-medium tabular-nums text-accent">
                  {result.score}{" "}
                  <span className="text-2xl font-normal text-ink-muted">
                    / 10
                  </span>
                </p>

                <div className="mx-auto mt-5 grid max-w-md grid-cols-3 gap-2 text-left sm:gap-3">
                  <div className="rounded-xl border border-hairline bg-canvas p-2.5 sm:p-3">
                    <p className="text-xs text-ink-muted">Số câu đúng</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-ink sm:text-base">
                      {result.correctCount} / {result.total}
                    </p>
                  </div>
                  <div className="rounded-xl border border-hairline bg-canvas p-2.5 sm:p-3">
                    <p className="text-xs text-ink-muted">Chính xác</p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-success sm:text-base">
                      {accuracyPercent}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-hairline bg-canvas p-2.5 sm:p-3">
                    <p className="text-xs text-ink-muted">Thời gian</p>
                    <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-ink sm:text-base">
                      {formatSeconds(elapsedSeconds)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRetry}
                  className="mt-5 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98]"
                >
                  <RotateCcw className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                  <span>Làm lại</span>
                </button>
              </div>

              {/* Bộ lọc xem lại câu đúng / sai */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-serif text-lg font-medium text-ink">
                  Đáp án và giải thích
                </h2>
                <div
                  role="group"
                  aria-label="Lọc câu trả lời"
                  className="flex gap-1 rounded-lg border border-hairline bg-subtle p-1 text-xs"
                >
                  {(
                    [
                      { id: "all", label: `Tất cả (${questions.length})` },
                      {
                        id: "wrong",
                        label: `Câu sai (${result.total - result.correctCount})`,
                      },
                      {
                        id: "correct",
                        label: `Câu đúng (${result.correctCount})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={reviewFilter === tab.id}
                      onClick={() => setReviewFilter(tab.id)}
                      className={`cursor-pointer rounded-md px-2.5 py-1 font-medium transition-colors duration-150 ${
                        reviewFilter === tab.id
                          ? "bg-surface text-ink shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                          : "text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {questions.map((q, idx) => {
                  const detail = result.details[idx];
                  if (reviewFilter === "wrong" && detail?.isCorrect) return null;
                  if (reviewFilter === "correct" && !detail?.isCorrect)
                    return null;

                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border border-hairline border-l-2 bg-surface p-4 sm:p-5 ${
                        detail?.isCorrect
                          ? "border-l-success"
                          : "border-l-danger"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-serif text-base font-medium leading-relaxed text-ink">
                          Câu {idx + 1}:{" "}
                          <MarkdownContent
                            content={q.question}
                            inline
                            className="inline"
                          />
                        </h3>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${
                            detail?.isCorrect
                              ? "bg-success-soft text-success"
                              : "bg-danger-soft text-danger"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              detail?.isCorrect ? "bg-success" : "bg-danger"
                            }`}
                          />
                          {detail?.isCorrect ? "Đúng" : "Sai"}
                        </span>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-sm">
                        {q.options.map((opt, optIdx) => {
                          const isCorrectOpt = optIdx === q.correct_index;
                          const isChosen = detail?.selected === optIdx;
                          return (
                            <li
                              key={optIdx}
                              className={`rounded-lg px-3.5 py-2 ${
                                isCorrectOpt
                                  ? "bg-success-soft font-medium text-ink"
                                  : isChosen
                                    ? "bg-danger-soft text-danger"
                                    : "text-ink-secondary"
                              }`}
                            >
                              {OPTION_LABELS[optIdx]}.{" "}
                              <MarkdownContent
                                content={opt}
                                inline
                                className="inline"
                              />
                              {isCorrectOpt && " (Đáp án đúng)"}
                              {isChosen && !isCorrectOpt && " (Bạn đã chọn)"}
                            </li>
                          );
                        })}
                      </ul>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-hairline bg-subtle px-3.5 py-2.5 text-xs text-ink">
                        <span className="leading-relaxed">
                          <strong className="font-medium">Giải thích:</strong>{" "}
                          <MarkdownContent
                            content={q.explanation}
                            inline
                            className="inline"
                          />
                        </span>
                        {!sharedMode && documentId && (
                          <Link
                            href={`/documents/${documentId}?page=${q.page}`}
                            className="shrink-0 font-medium text-accent hover:underline"
                          >
                            Xem trang {q.page} →
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        {/* Cột phải dính (4 cột): Đồng hồ, Bản đồ câu hỏi, Chia sẻ/Xuất file & Lịch sử */}
        <aside className="space-y-3 lg:sticky lg:top-5 lg:col-span-4 lg:self-start">
          {/* Đồng hồ & tiến độ */}
          <div className="rounded-xl border border-hairline bg-surface p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-ink-secondary">
                Tiến độ làm bài
              </span>
              <span className="text-xs font-semibold tabular-nums text-ink">
                {answeredCount} / {questions.length} câu
              </span>
            </div>

            <div className="mt-2.5 flex items-center justify-between border-t border-hairline pt-2.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink-secondary">
                <input
                  type="checkbox"
                  checked={timerEnabled}
                  onChange={(e) => setTimerEnabled(e.target.checked)}
                  className="rounded border-hairline-strong accent-accent"
                />
                <span>Tính giờ</span>
              </label>
              {timerEnabled && (
                <span className="rounded-md bg-subtle px-2.5 py-1 font-mono text-xs font-medium tabular-nums text-ink">
                  {formatSeconds(elapsedSeconds)}
                </span>
              )}
            </div>
          </div>

          {/* Bản đồ câu hỏi (khi đang làm bài) */}
          {!result && (
            <div className="rounded-xl border border-hairline bg-surface p-3.5">
              <h2 className="text-xs font-medium text-ink-muted">
                Mục lục câu
              </h2>
              <nav
                aria-label="Mục lục câu"
                className="mt-2.5 grid grid-cols-5 gap-1.5 sm:grid-cols-8 lg:grid-cols-5"
              >
                {questions.map((_, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = answers[idx] !== null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Chuyển tới câu ${idx + 1}`}
                      aria-current={isCurrent ? "step" : undefined}
                      className={`h-9 cursor-pointer rounded-lg text-xs font-medium tabular-nums transition-colors duration-150 ${
                        isCurrent
                          ? "bg-accent text-white"
                          : isAnswered
                            ? "bg-pine text-white"
                            : "border border-hairline bg-canvas text-ink-secondary hover:bg-subtle"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </nav>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-hairline pt-2.5 text-xs text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-accent" />
                  Đang xem
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs bg-pine" />
                  Đã làm
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-xs border border-hairline-strong bg-canvas" />
                  Chưa làm
                </span>
              </div>
            </div>
          )}

          {/* Chia sẻ liên kết & Xuất file */}
          {!sharedMode && (
            <div className="rounded-xl border border-hairline bg-surface p-3.5">
              <h2 className="text-xs font-medium text-ink-muted">
                Chia sẻ và tải về
              </h2>

              <button
                type="button"
                onClick={handleShare}
                className="mt-2.5 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-hairline-strong bg-canvas px-3 text-xs font-medium text-ink transition-colors duration-150 hover:bg-subtle"
              >
                {copySuccess ? (
                  <Check className="h-4 w-4 text-success" strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <Share2 className="h-4 w-4 text-accent" strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>
                  {copySuccess
                    ? "Đã sao chép liên kết"
                    : "Sao chép liên kết làm bài"}
                </span>
              </button>

              {shareUrl && (
                <a
                  href={shareUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 block truncate text-xs text-accent hover:underline"
                >
                  {shareUrl}
                </a>
              )}

              <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-hairline pt-2.5 text-xs sm:grid-cols-4 lg:grid-cols-2">
                <a
                  href={`/api/exams/${examId}/export?format=pdf&answers=false`}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-hairline bg-canvas px-2.5 font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink"
                >
                  PDF · Đề
                </a>
                <a
                  href={`/api/exams/${examId}/export?format=pdf&answers=true`}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-hairline bg-canvas px-2.5 font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink"
                >
                  PDF · Đáp án
                </a>
                <a
                  href={`/api/exams/${examId}/export?format=docx&answers=false`}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-hairline bg-canvas px-2.5 font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink"
                >
                  Word · Đề
                </a>
                <a
                  href={`/api/exams/${examId}/export?format=docx&answers=true`}
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-hairline bg-canvas px-2.5 font-medium text-ink-secondary transition-colors duration-150 hover:bg-subtle hover:text-ink"
                >
                  Word · Đáp án
                </a>
              </div>
            </div>
          )}

          {/* Lịch sử làm bài */}
          {attempts.length > 0 && (
            <div className="rounded-xl border border-hairline bg-surface p-3.5">
              <h3 className="text-xs font-medium text-ink-muted">
                Lịch sử làm bài ({attempts.length})
              </h3>
              <ul className="mt-2.5 divide-y divide-hairline text-xs">
                {attempts.map((a) => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between py-2 text-ink-secondary"
                  >
                    <span className="tabular-nums">
                      {new Date(a.created_at).toLocaleString("vi-VN")}
                    </span>
                    <span className="font-semibold tabular-nums text-ink">
                      {a.score} / 10
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={showSubmitConfirm}
        variant="accent"
        title="Nộp bài khi chưa làm hết?"
        description={
          <>
            Bạn còn{" "}
            <strong className="font-medium text-ink">
              {questions.length - answeredCount} câu
            </strong>{" "}
            chưa chọn đáp án. Các câu bỏ trống sẽ tính là sai. Bạn vẫn muốn nộp
            bài chứ?
          </>
        }
        confirmLabel="Vẫn nộp bài"
        cancelLabel="Làm tiếp"
        loading={submitting}
        loadingLabel="Đang chấm bài"
        onConfirm={() => void submitAttempt()}
        onCancel={() => setShowSubmitConfirm(false)}
      />
    </div>
  );
}
