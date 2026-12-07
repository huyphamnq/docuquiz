import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const renameSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Tên tài liệu không được để trống.")
    .max(200, "Tên tài liệu tối đa 200 ký tự."),
});

// Lấy thông tin chi tiết một tài liệu
export async function GET(
  _request: Request,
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

  const { data: doc, error } = await supabase
    .from("documents")
    .select("id, title, storage_path, page_count, status, error_message, created_at")
    .eq("id", id)
    .single();

  if (error || !doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu." },
      { status: 404 }
    );
  }

  return NextResponse.json({ document: doc });
}

// Đổi tên tài liệu
export async function PATCH(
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Dữ liệu gửi lên không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = renameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Tên tài liệu không hợp lệ." },
      { status: 400 }
    );
  }

  const { data: doc, error } = await supabase
    .from("documents")
    .update({ title: parsed.data.title })
    .eq("id", id)
    .select("id, title")
    .single();

  if (error) {
    if (error.code === "PGRST116") {
      return NextResponse.json(
        { error: "Không tìm thấy tài liệu." },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Không thể đổi tên tài liệu. Vui lòng thử lại." },
      { status: 500 }
    );
  }

  if (!doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu." },
      { status: 404 }
    );
  }

  return NextResponse.json({ document: doc });
}

// Xóa tài liệu (xóa cả file PDF trong Storage và mọi dữ liệu liên quan qua ON DELETE CASCADE)
export async function DELETE(
  _request: Request,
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

  const { data: doc, error: findError } = await supabase
    .from("documents")
    .select("id, storage_path")
    .eq("id", id)
    .single();

  if (findError || !doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu cần xóa." },
      { status: 404 }
    );
  }

  await supabase.storage.from("pdfs").remove([doc.storage_path]);

  const { error: deleteError } = await supabase
    .from("documents")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return NextResponse.json(
      { error: "Không thể xóa tài liệu. Vui lòng thử lại." },
      { status: 500 }
    );
  }

  return NextResponse.json({ deleted: true });
}
