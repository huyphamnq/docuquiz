export type PdfViewMode = "scroll" | "single";

export interface UserPreferences {
  defaultPdfViewMode: PdfViewMode;
  defaultExamTimer: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  defaultPdfViewMode: "scroll",
  defaultExamTimer: true,
};

const PREFERENCES_STORAGE_KEY = "docuquiz:user-preferences";

// Phân tích JSON tùy chọn từ localStorage, fallback về mặc định nếu thiếu hoặc sai kiểu
export function parsePreferences(raw: string | null): UserPreferences {
  if (!raw) {
    return { ...DEFAULT_PREFERENCES };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ...DEFAULT_PREFERENCES };
  }

  const record = parsed as Record<string, unknown>;
  const defaultPdfViewMode: PdfViewMode =
    record.defaultPdfViewMode === "single" || record.defaultPdfViewMode === "scroll"
      ? record.defaultPdfViewMode
      : DEFAULT_PREFERENCES.defaultPdfViewMode;

  const defaultExamTimer =
    typeof record.defaultExamTimer === "boolean"
      ? record.defaultExamTimer
      : DEFAULT_PREFERENCES.defaultExamTimer;

  return {
    defaultPdfViewMode,
    defaultExamTimer,
  };
}

export function loadPreferences(): UserPreferences {
  if (typeof window === "undefined") {
    return { ...DEFAULT_PREFERENCES };
  }
  try {
    return parsePreferences(window.localStorage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: UserPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Bỏ qua lỗi khi trình duyệt chặn hoặc đầy dung lượng localStorage
  }
}
