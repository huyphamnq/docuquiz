import { z } from "zod";

export const profileNameSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, "Tên hiển thị không được để trống.")
    .max(80, "Tên hiển thị tối đa 80 ký tự."),
});

export const profilePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
  newPassword: z
    .string()
    .min(6, "Mật khẩu mới cần ít nhất 6 ký tự.")
    .max(128, "Mật khẩu tối đa 128 ký tự."),
});

// Lấy chữ cái đầu tiên (hỗ trợ tiếng Việt có dấu) để hiển thị trong avatar
export function getDisplayInitial(fullName: string, email: string): string {
  const source = fullName.trim() || email.trim();
  if (!source) return "U";
  const firstChar = Array.from(source)[0];
  return firstChar ? firstChar.toLocaleUpperCase("vi-VN") : "U";
}

// Tạo tiêu đề đề thi ngắn gọn từ cấu hình lưu trong bảng exams
export function formatExamTitle(settings: unknown): string {
  if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
    return "Đề trắc nghiệm";
  }

  const record = settings as Record<string, unknown>;
  if (typeof record.topic === "string" && record.topic.trim()) {
    return record.topic.trim();
  }

  const start = Number(record.startPage);
  const end = Number(record.endPage);
  if (Number.isFinite(start) && Number.isFinite(end) && start >= 1 && end >= start) {
    return `Đề trắc nghiệm (Trang ${start}–${end})`;
  }

  return "Đề trắc nghiệm";
}

// Tính điểm trung bình thang 10 từ danh sách điểm (có thể là number hoặc string từ Postgres numeric)
export function computeAverageScore(
  scores: (number | string | null | undefined)[]
): number | null {
  const valid: number[] = [];
  for (const item of scores) {
    if (item === null || item === undefined || item === "") continue;
    const num = typeof item === "number" ? item : Number(item);
    if (Number.isFinite(num)) {
      valid.push(num);
    }
  }

  if (valid.length === 0) return null;
  const total = valid.reduce((acc, value) => acc + value, 0);
  return Number((total / valid.length).toFixed(2));
}
