import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  getRequestOrigin,
  hasSupabaseAuthCookie,
  isProtectedRoute,
} from "@/lib/auth/routes";

// Middleware làm mới phiên đăng nhập Supabase khi cần và chặn truy cập chưa đăng nhập ở route cần bảo vệ
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const cookieNames = request.cookies.getAll().map((c) => c.name);

  if (!hasSupabaseAuthCookie(cookieNames)) {
    if (isProtectedRoute(pathname)) {
      const loginUrl = new URL("/login", getRequestOrigin(request));
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Chỉ dùng getSession để làm mới token cục bộ/tự động khi hết hạn; xác thực JWT chặt chẽ thực hiện tại Server Component qua getClaims()
  const { data } = await supabase.auth.getSession();
  const hasSession = Boolean(data.session?.access_token);

  if (!hasSession && isProtectedRoute(pathname)) {
    const loginUrl = new URL("/login", getRequestOrigin(request));
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mjs|ttf)$).*)",
  ],
};
