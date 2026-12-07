import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getRequestOrigin } from "@/lib/auth/routes";

export const runtime = "nodejs";

// Tạo hoặc lấy lại link chia sẻ đề thi
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập." },
      { status: 401 }
    );
  }

  const { data: exam, error: findError } = await supabase
    .from("exams")
    .select("id, share_token")
    .eq("id", id)
    .single();

  if (findError || !exam) {
    return NextResponse.json(
      { error: "Không tìm thấy đề thi." },
      { status: 404 }
    );
  }

  let token = exam.share_token;
  if (!token) {
    token = crypto.randomBytes(16).toString("base64url");
    const { error: updateError } = await supabase
      .from("exams")
      .update({ share_token: token })
      .eq("id", id);

    if (updateError) {
      return NextResponse.json(
        { error: "Không thể tạo link chia sẻ." },
        { status: 500 }
      );
    }
  }

  const origin = getRequestOrigin(request);
  return NextResponse.json({
    token,
    shareUrl: `${origin}/share/${token}`,
  });
}
