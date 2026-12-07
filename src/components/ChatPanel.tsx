"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Loader2, Send } from "lucide-react";
import { MarkdownContent } from "@/components/MarkdownContent";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: number[];
  created_at: string;
}

interface ChatPanelProps {
  documentId: string;
  documentStatus: "pending" | "processing" | "ready" | "error";
  documentError?: string | null;
  initialMessages?: ChatMessage[];
  onJumpToPage: (page: number) => void;
}

const STATUS_LABEL: Record<ChatPanelProps["documentStatus"], string> = {
  pending: "đang chờ xử lý",
  processing: "đang xử lý",
  ready: "sẵn sàng",
  error: "gặp lỗi",
};

const STARTER_PROMPTS = [
  "Tóm tắt các ý chính của tài liệu này",
  "Những khái niệm quan trọng nhất được đề cập là gì?",
  "Tài liệu này có nêu ví dụ hoặc bài tập nào không?",
];

// Khung chat hỏi đáp kiểu sổ tay học thuật kèm thẻ trích dẫn nhảy trang PDF
export function ChatPanel({
  documentId,
  documentStatus,
  documentError,
  initialMessages,
  onJumpToPage,
}: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialMessages ?? []
  );
  const [question, setQuestion] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(
    initialMessages === undefined
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialMessages !== undefined) {
      setMessages(initialMessages);
      setLoadingHistory(false);
      return;
    }

    let active = true;
    setLoadingHistory(true);
    async function loadHistory() {
      try {
        const res = await fetch(`/api/documents/${documentId}/chat`);
        const json = await res.json();
        if (active && res.ok) {
          setMessages(json.messages ?? []);
        }
      } catch {
        // Bỏ qua lỗi tải lịch sử ban đầu để người dùng vẫn có thể hỏi mới
      } finally {
        if (active) setLoadingHistory(false);
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [documentId, initialMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, sending]);

  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending || documentStatus !== "ready") return;

    setError(null);
    setSending(true);
    try {
      const res = await fetch(`/api/documents/${documentId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || "Không thể gửi câu hỏi.");
        return;
      }

      setMessages((prev) => [...prev, json.userMessage, json.assistantMessage]);
      setQuestion("");
    } catch {
      setError("Lỗi kết nối khi gửi câu hỏi.");
    } finally {
      setSending(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    await submitQuestion(question);
  }

  return (
    <div className="flex h-full flex-col">
      {documentStatus === "error" ? (
        <div
          role="alert"
          className="mb-2.5 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>
            {documentError ||
              "Tài liệu xử lý gặp lỗi. Vui lòng quay lại Thư viện để thử xử lý lại."}
          </span>
        </div>
      ) : (
        documentStatus !== "ready" && (
          <div className="mb-2.5 flex items-center gap-2 rounded-lg border border-warm/25 bg-warm-soft px-3 py-2 text-xs text-warm">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>
              Tài liệu hiện <strong>{STATUS_LABEL[documentStatus]}</strong>. Vui
              lòng đợi xử lý xong trước khi hỏi đáp.
            </span>
          </div>
        )
      )}

      <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
        {loadingHistory ? (
          <div className="flex items-center gap-2 py-6 text-sm text-ink-muted">
            <Loader2 className="h-4 w-4 animate-spin text-accent" strokeWidth={1.5} aria-hidden="true" />
            <span>Đang tải lịch sử</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-hairline bg-canvas p-4">
            <h2 className="font-serif text-base font-medium text-ink">
              Hỏi đáp với tài liệu
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              Đặt câu hỏi bất kỳ — câu trả lời luôn bám sát nội dung PDF kèm số
              trang trích dẫn để bạn đối chiếu ngay.
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={documentStatus !== "ready" || sending}
                  onClick={() => submitQuestion(prompt)}
                  className="cursor-pointer rounded-lg border border-hairline bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink-secondary transition-colors duration-150 hover:border-accent/40 hover:bg-accent-soft hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${
                msg.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-sm ${
                  msg.role === "user"
                    ? "rounded-br-sm bg-pine text-white"
                    : "rounded-bl-sm border border-hairline border-l-2 border-l-accent bg-canvas text-ink"
                }`}
              >
                {msg.role === "assistant" ? (
                  <MarkdownContent content={msg.content} />
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {msg.content}
                  </p>
                )}
                {msg.role === "assistant" && msg.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-hairline pt-2">
                    <span className="text-xs font-normal text-ink-muted">
                      Trích dẫn:
                    </span>
                    {msg.citations.map((page) => (
                      <button
                        key={page}
                        type="button"
                        onClick={() => onJumpToPage(page)}
                        className="cursor-pointer rounded-md border border-accent/25 bg-accent-soft px-2 py-0.5 text-xs font-medium tabular-nums text-accent transition-colors duration-150 hover:bg-accent/15"
                      >
                        Trang {page}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-xl rounded-bl-sm border border-hairline bg-canvas px-3.5 py-2 text-xs font-medium text-ink-secondary">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" strokeWidth={1.5} aria-hidden="true" />
              <span>Đang đọc tài liệu</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSend}
        className="mt-2.5 flex gap-2 border-t border-hairline pt-2.5"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Đặt câu hỏi về tài liệu"
          aria-label="Đặt câu hỏi về tài liệu"
          disabled={sending || documentStatus !== "ready"}
          className="h-10 flex-1 rounded-lg border border-hairline-strong bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={sending || !question.trim() || documentStatus !== "ready"}
          aria-label="Gửi câu hỏi"
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-accent-hover active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          )}
          <span className="hidden sm:inline">Gửi</span>
        </button>
      </form>
    </div>
  );
}
