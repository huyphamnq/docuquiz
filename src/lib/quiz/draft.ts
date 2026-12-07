export interface ExamDraft {
  answers: (number | null)[];
  currentIndex: number;
  elapsedSeconds: number;
}

const DRAFT_KEY_PREFIX = "docuquiz:exam-draft";

// Tạo khóa lưu nháp riêng cho chế độ làm bài thường và chế độ chia sẻ
export function buildExamDraftKey(examId: string, shareToken?: string): string {
  return shareToken
    ? `${DRAFT_KEY_PREFIX}:share:${shareToken}`
    : `${DRAFT_KEY_PREFIX}:${examId}`;
}

// Kiểm tra và chuẩn hóa dữ liệu nháp từ localStorage để tránh lỗi khi đề thay đổi hoặc JSON hỏng
export function parseExamDraft(
  raw: string | null,
  questionCount: number
): ExamDraft | null {
  if (!raw || !Number.isInteger(questionCount) || questionCount <= 0) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  if (!Array.isArray(record.answers) || record.answers.length !== questionCount) {
    return null;
  }

  const answers: (number | null)[] = [];
  for (const item of record.answers) {
    if (item === null) {
      answers.push(null);
    } else if (
      typeof item === "number" &&
      Number.isInteger(item) &&
      item >= 0 &&
      item <= 3
    ) {
      answers.push(item);
    } else {
      return null;
    }
  }

  if (answers.every((a) => a === null)) {
    return null;
  }

  const rawIndex = record.currentIndex;
  const currentIndex =
    typeof rawIndex === "number" && Number.isInteger(rawIndex)
      ? Math.min(Math.max(rawIndex, 0), questionCount - 1)
      : 0;

  const rawElapsed = record.elapsedSeconds;
  const elapsedSeconds =
    typeof rawElapsed === "number" &&
    Number.isFinite(rawElapsed) &&
    Number.isInteger(rawElapsed) &&
    rawElapsed >= 0
      ? rawElapsed
      : 0;

  return { answers, currentIndex, elapsedSeconds };
}

export function loadExamDraft(
  key: string,
  questionCount: number
): ExamDraft | null {
  if (typeof window === "undefined") return null;
  try {
    return parseExamDraft(window.localStorage.getItem(key), questionCount);
  } catch {
    return null;
  }
}

export function saveExamDraft(key: string, draft: ExamDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Bỏ qua lỗi khi trình duyệt chặn hoặc đầy dung lượng localStorage
  }
}

export function clearExamDraft(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Bỏ qua lỗi khi trình duyệt chặn localStorage
  }
}
