import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

// Tạo signed URL có thời hạn 1 giờ để trình duyệt đọc file PDF riêng tư của người dùng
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

  const { data: doc, error: docError } = await supabase
    .from("documents")
    .select("storage_path")
    .eq("id", id)
    .single();

  if (docError || !doc) {
    return NextResponse.json(
      { error: "Không tìm thấy tài liệu." },
      { status: 404 }
    );
  }

  const { data: signed, error: signError } = await supabase.storage
    .from("pdfs")
    .createSignedUrl(doc.storage_path, 3600);

  if (signError || !signed) {
    return NextResponse.json(
      { error: "Không thể tạo đường dẫn đọc tài liệu." },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: signed.signedUrl });
}
