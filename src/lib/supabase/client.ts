import { createBrowserClient } from "@supabase/ssr";

// Tạo Supabase client chạy trên trình duyệt (chỉ dùng anon key công khai)
export function createBrowserSupabaseClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
