import { describe, it, expect } from "vitest";
import {
  getRequestOrigin,
  hasSupabaseAuthCookie,
  isProtectedRoute,
  sanitizeRedirectPath,
} from "@/lib/auth/routes";

describe("isProtectedRoute", () => {
  it("bảo vệ /documents, /exams và /profile", () => {
    expect(isProtectedRoute("/documents")).toBe(true);
    expect(isProtectedRoute("/documents/abc-123")).toBe(true);
    expect(isProtectedRoute("/exams/xyz")).toBe(true);
    expect(isProtectedRoute("/profile")).toBe(true);
  });

  it("cho phép truy cập /login, /register, /auth/callback và /share", () => {
    expect(isProtectedRoute("/login")).toBe(false);
    expect(isProtectedRoute("/register")).toBe(false);
    expect(isProtectedRoute("/auth/callback")).toBe(false);
    expect(isProtectedRoute("/share/tok123")).toBe(false);
  });
});

describe("hasSupabaseAuthCookie", () => {
  it("nhận diện cookie phiên Supabase dạng đơn và dạng chunk", () => {
    expect(hasSupabaseAuthCookie(["sb-proj-auth-token"])).toBe(true);
    expect(hasSupabaseAuthCookie(["other", "sb-proj-auth-token.0"])).toBe(true);
    expect(hasSupabaseAuthCookie(["session", "theme"])).toBe(false);
    expect(hasSupabaseAuthCookie([])).toBe(false);
  });
});

describe("sanitizeRedirectPath", () => {
  it("giữ nguyên đường dẫn nội bộ hợp lệ kèm query string", () => {
    expect(sanitizeRedirectPath("/documents/abc?page=3")).toBe(
      "/documents/abc?page=3"
    );
    expect(sanitizeRedirectPath("/profile?tab=settings")).toBe(
      "/profile?tab=settings"
    );
  });

  it("chặn open redirect hoặc giá trị rỗng và trả về fallback", () => {
    expect(sanitizeRedirectPath("//evil.com")).toBe("/documents");
    expect(sanitizeRedirectPath("https://evil.com")).toBe("/documents");
    expect(sanitizeRedirectPath("/\\evil.com")).toBe("/documents");
    expect(sanitizeRedirectPath(null)).toBe("/documents");
    expect(sanitizeRedirectPath("")).toBe("/documents");
  });
});

describe("getRequestOrigin", () => {
  it("ưu tiên x-forwarded-host và x-forwarded-proto khi chạy sau proxy", () => {
    const req = new Request("http://0.0.0.0:10000/auth/callback", {
      headers: {
        "x-forwarded-host": "docuquiz.onrender.com, proxy.internal",
        "x-forwarded-proto": "https, http",
      },
    });
    expect(getRequestOrigin(req)).toBe("https://docuquiz.onrender.com");
  });

  it("mặc định https khi chỉ có x-forwarded-host và fallback về url.origin khi không có proxy header", () => {
    const proxied = new Request("http://localhost:3000/login", {
      headers: { "x-forwarded-host": "docuquiz.vercel.app" },
    });
    expect(getRequestOrigin(proxied)).toBe("https://docuquiz.vercel.app");

    const direct = new Request("http://localhost:3000/login");
    expect(getRequestOrigin(direct)).toBe("http://localhost:3000");
  });
});
