import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  profileNameSchema,
  profilePasswordSchema,
} from "@/lib/profile/helpers";

// Cập nhật tên hiển thị hoặc đổi mật khẩu cho tài khoản đang đăng nhập
export async function PATCH(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu gửi lên không hợp lệ." },
      { status: 400 }
    );
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Yêu cầu không hợp lệ." },
      { status: 400 }
    );
  }

  const action = (body as { action?: unknown }).action;

  if (action === "update_name") {
    const parsed = profileNameSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Tên hiển thị không hợp lệ." },
        { status: 400 }
      );
    }

    const { error } = await supabase.auth.updateUser({
      data: { full_name: parsed.data.fullName },
    });

    if (error) {
      return NextResponse.json(
        { error: "Không thể cập nhật tên hiển thị. Vui lòng thử lại." },
        { status: 400 }
      );
    }

    // Làm mới phiên để cookie JWT cập nhật ngay user_metadata.full_name
    await supabase.auth.refreshSession();

    return NextResponse.json({ fullName: parsed.data.fullName });
  }

  if (action === "change_password") {
    const parsed = profilePasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Thông tin mật khẩu không hợp lệ." },
        { status: 400 }
      );
    }

    if (!user.email) {
      return NextResponse.json(
        { error: "Tài khoản này chưa có email để xác thực mật khẩu." },
        { status: 400 }
      );
    }

    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: parsed.data.currentPassword,
    });

    if (verifyError) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không đúng." },
        { status: 400 }
      );
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: parsed.data.newPassword,
    });

    if (updateError) {
      return NextResponse.json(
        {
          error: updateError.message.includes("different from the old password")
            ? "Mật khẩu mới phải khác mật khẩu hiện tại."
            : "Không thể đổi mật khẩu. Vui lòng thử lại.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ updated: true });
  }

  return NextResponse.json(
    { error: "Yêu cầu không hợp lệ." },
    { status: 400 }
  );
}
