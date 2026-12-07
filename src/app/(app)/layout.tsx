import { redirect } from "next/navigation";
import { createServerSupabaseClient, getServerUser } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { getUserUsage } from "@/lib/usage";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getServerUser();
  if (!user) {
    redirect("/login");
  }

  const supabase = await createServerSupabaseClient();
  const [{ data: recentRows }, usage] = await Promise.all([
    supabase
      .from("documents")
      .select("id, title")
      .order("created_at", { ascending: false })
      .limit(8),
    getUserUsage(supabase, user.id),
  ]);

  return (
    <AppShell
      userEmail={user.email}
      userName={user.fullName}
      usage={usage}
      recentDocuments={(recentRows ?? []) as { id: string; title: string }[]}
    >
      {children}
    </AppShell>
  );
}
