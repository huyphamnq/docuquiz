// Chuẩn hóa các lỗi kỹ thuật sang thông báo tiếng Việt thân thiện với người dùng
export function mapErrorToVietnamese(err: unknown): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : String(err ?? "");

  if (
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("503")
  ) {
    return {
      status: 503,
      message: "Hệ thống AI đang quá tải tạm thời. Vui lòng thử lại sau ít phút.",
    };
  }

  if (raw.includes("GEMINI_API_KEY")) {
    return {
      status: 500,
      message: raw,
    };
  }

  if (
    raw.includes("scan") ||
    raw.includes("vượt quá giới hạn") ||
    raw.includes("không khớp") ||
    raw.includes("trùng lặp")
  ) {
    return {
      status: 400,
      message: raw,
    };
  }

  return {
    status: 500,
    message: raw || "Đã xảy ra lỗi không mong muốn. Vui lòng thử lại.",
  };
}
