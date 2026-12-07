import { redirect } from "next/navigation";
import { createServerSupabaseClient, getServerUser } from "@/lib/supabase/server";
import { DocumentList, type DocumentItem } from "@/components/DocumentList";

export const dynamic = "force-dynamic";

export default async function DocumentsPage() {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();
  const { data } = await supabase
    .from("documents")
    .select("id, title, page_count, status, error_message, created_at")
    .order("created_at", { ascending: false });

  const initialDocuments = (data ?? []) as DocumentItem[];

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-5 lg:px-14">
      <DocumentList initialDocuments={initialDocuments} />
    </main>
  );
}
