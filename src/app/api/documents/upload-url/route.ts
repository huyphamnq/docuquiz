import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { validatePdfUpload } from "@/lib/pdf/validate";
import { checkUsageLimit } from "@/lib/usage";

export const runtime = "nodejs";

const uploadRequestSchema = z.object({
  name: z.string().min(1),
  type: z.string(),
  size: z.number().nonnegative(),
});

// Cấp signed upload URL để trình duyệt tải file PDF trực tiếp lên Supabase Storage (tránh giới hạn 4.5 MB của Vercel)
export async function POST(request: Request) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Vui lòng đăng nhập để tải tài liệu." },
      { status: 401 }
    );
  }

  const limitCheck = await checkUsageLimit(supabase, user.id, "documents");
  if (!limitCheck.allowed) {
    return NextResponse.json({ error: limitCheck.error }, { status: 429 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = uploadRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Thông tin file PDF tải lên không hợp lệ." },
      { status: 400 }
    );
  }

  const validation = validatePdfUpload(parsed.data);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const docId = crypto.randomUUID();
  const storagePath = `${user.id}/${docId}.pdf`;

  const { data: signed, error: signError } = await supabase.storage
    .from("pdfs")
    .createSignedUploadUrl(storagePath);

  if (signError || !signed) {
    return NextResponse.json(
      { error: "Không thể tạo đường dẫn tải file PDF lên hệ thống lưu trữ." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    docId,
    storagePath,
    token: signed.token,
  });
}
