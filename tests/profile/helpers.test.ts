import { describe, it, expect } from "vitest";
import {
  computeAverageScore,
  formatExamTitle,
  getDisplayInitial,
  profileNameSchema,
  profilePasswordSchema,
} from "@/lib/profile/helpers";

describe("getDisplayInitial", () => {
  it("ưu tiên tên hiển thị tiếng Việt có dấu và fallback sang email", () => {
    expect(getDisplayInitial("Đặng Minh Anh", "user@example.com")).toBe("Đ");
    expect(getDisplayInitial("  nguyễn văn a ", "user@example.com")).toBe("N");
    expect(getDisplayInitial("", "huy@example.com")).toBe("H");
    expect(getDisplayInitial("   ", "")).toBe("U");
  });
});

describe("formatExamTitle", () => {
  it("hiển thị chủ đề nếu có, ngược lại hiển thị khoảng trang", () => {
    expect(
      formatExamTitle({ startPage: 1, endPage: 10, topic: "Kinh tế vĩ mô" })
    ).toBe("Kinh tế vĩ mô");
    expect(formatExamTitle({ startPage: 5, endPage: 18, topic: "   " })).toBe(
      "Đề trắc nghiệm (Trang 5–18)"
    );
    expect(formatExamTitle(null)).toBe("Đề trắc nghiệm");
    expect(formatExamTitle({})).toBe("Đề trắc nghiệm");
  });
});

describe("computeAverageScore", () => {
  it("tính đúng trung bình cho số và chuỗi numeric, bỏ qua giá trị rỗng", () => {
    expect(computeAverageScore([])).toBeNull();
    expect(computeAverageScore([null, undefined, ""])).toBeNull();
    expect(computeAverageScore([8, "9.5", null, 7.25])).toBe(8.25);
  });
});

describe("profile schemas", () => {
  it("kiểm tra tên hiển thị và mật khẩu hợp lệ", () => {
    expect(profileNameSchema.safeParse({ fullName: "Minh Anh" }).success).toBe(
      true
    );
    expect(profileNameSchema.safeParse({ fullName: "   " }).success).toBe(
      false
    );
    expect(
      profilePasswordSchema.safeParse({
        currentPassword: "old-password",
        newPassword: "new-password",
      }).success
    ).toBe(true);
    expect(
      profilePasswordSchema.safeParse({
        currentPassword: "old-password",
        newPassword: "123",
      }).success
    ).toBe(false);
  });
});
