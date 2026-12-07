import { LIMITS } from "@/config/limits";

export type PdfValidationResult =
  | { ok: true }
  | { ok: false; error: string };

// Kiểm tra file tải lên trước khi lưu vào Storage
export function validatePdfUpload(file: {
  name: string;
  type: string;
  size: number;
}): PdfValidationResult {
  const isPdfName = file.name.toLowerCase().endsWith(".pdf");
  const isPdfMime = file.type === "application/pdf" || file.type === "";

  if (!isPdfName || !isPdfMime) {
    return {
      ok: false,
      error: "Chỉ hỗ trợ tải lên tài liệu định dạng PDF (.pdf).",
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      error: "File PDF bị rỗng, vui lòng chọn file khác.",
    };
  }

  const maxBytes = LIMITS.maxFileSizeMB * 1024 * 1024;
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `File quá lớn. Dung lượng tối đa cho phép là ${LIMITS.maxFileSizeMB} MB.`,
    };
  }

  return { ok: true };
}
