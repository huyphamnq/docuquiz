// Kiểm tra đường dẫn có yêu cầu đăng nhập hay không
export function isProtectedRoute(pathname: string): boolean {
  return (
    pathname === "/documents" ||
    pathname.startsWith("/documents/") ||
    pathname === "/exams" ||
    pathname.startsWith("/exams/") ||
    pathname === "/profile" ||
    pathname.startsWith("/profile/")
  );
}

// Kiểm tra nhanh request có cookie phiên Supabase hay không để bỏ qua khởi tạo client khi chưa đăng nhập
export function hasSupabaseAuthCookie(cookieNames: string[]): boolean {
  return cookieNames.some(
    (name) => name.startsWith("sb-") && name.includes("-auth-token")
  );
}

// Chỉ cho phép đường dẫn nội bộ bắt đầu bằng một dấu / để chống Open Redirect
export function sanitizeRedirectPath(
  path: string | null | undefined,
  fallback = "/documents"
): string {
  if (!path) return fallback;
  const trimmed = path.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f]/.test(trimmed)
  ) {
    return fallback;
  }
  return trimmed;
}

// Lấy origin thực tế khi ứng dụng chạy sau reverse proxy (Render, Vercel)
export function getRequestOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();

  if (forwardedHost) {
    const forwardedProto = request.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim();
    const proto = forwardedProto || "https";
    return `${proto}://${forwardedHost}`;
  }

  return url.origin;
}
