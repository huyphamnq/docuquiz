import { cache } from "react";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

export type ServerUser = {
  id: string;
  email: string;
  fullName: string;
  hasPasswordAuth: boolean;
};

// Tạo Supabase client chạy phía server (API Route, Server Component) có đọc/ghi cookie phiên đăng nhập
export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: { name: string; value: string; options: CookieOptions }[]
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Bỏ qua nếu gọi từ Server Component (không cho phép sửa cookie trực tiếp)
          }
        },
      },
    }
  );
}

// Xác thực JWT qua getClaims() và cache theo từng request để layout và page dùng chung không gọi trùng
export const getServerUser = cache(async (): Promise<ServerUser | null> => {
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.getClaims();

  if (error || !data?.claims?.sub) {
    return null;
  }

  const meta = data.claims.user_metadata as Record<string, unknown> | undefined;
  const rawName =
    typeof meta?.full_name === "string"
      ? meta.full_name
      : typeof meta?.name === "string"
        ? meta.name
        : "";

  const appMeta = data.claims.app_metadata as
    | { provider?: unknown; providers?: unknown }
    | undefined;
  const providers = Array.isArray(appMeta?.providers)
    ? appMeta.providers.filter((p): p is string => typeof p === "string")
    : [];
  const hasPasswordAuth =
    providers.length > 0
      ? providers.includes("email")
      : appMeta?.provider !== "google";

  return {
    id: data.claims.sub,
    email: typeof data.claims.email === "string" ? data.claims.email : "",
    fullName: rawName.trim(),
    hasPasswordAuth,
  };
});
