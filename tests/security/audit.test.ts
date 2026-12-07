import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

function walkFiles(dir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

describe("Security static audit", () => {
  it("bật RLS cho đủ 7 bảng trong migration SQL", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/001_initial_schema.sql"),
      "utf8"
    );
    for (const table of [
      "profiles",
      "documents",
      "chunks",
      "chat_messages",
      "exams",
      "attempts",
      "usage",
    ]) {
      expect(sql).toMatch(
        new RegExp(
          `alter\\s+table\\s+(public\\.)?${table}\\s+enable\\s+row\\s+level\\s+security`,
          "i"
        )
      );
    }
  });

  it("không dùng NEXT_PUBLIC_GEMINI_API_KEY hoặc lộ GEMINI_API_KEY trong components hoặc pages", () => {
    const compFiles = walkFiles(path.join(process.cwd(), "src/components"));
    const pageFiles = walkFiles(path.join(process.cwd(), "src/app")).filter(
      (f) => f.endsWith("page.tsx")
    );

    for (const file of [...compFiles, ...pageFiles]) {
      const content = fs.readFileSync(file, "utf8");
      expect(content).not.toContain("GEMINI_API_KEY");
    }
  });

  it("mọi API route (trừ /api/share/[token]) đều kiểm tra auth.getUser()", () => {
    const apiFiles = walkFiles(path.join(process.cwd(), "src/app/api")).filter(
      (f) => f.endsWith("route.ts")
    );

    for (const file of apiFiles) {
      if (file.replace(/\\/g, "/").endsWith("/api/share/[token]/route.ts")) {
        continue;
      }
      const content = fs.readFileSync(file, "utf8");
      expect(content).toContain("auth.getUser()");
    }
  });

  it("migration 003_hybrid_rag.sql dùng security invoker, bật unaccent, backfill fts và giữ nguyên match_chunks", () => {
    const initialSql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/001_initial_schema.sql"),
      "utf8"
    );
    expect(initialSql).toMatch(/create\s+or\s+replace\s+function\s+public\.match_chunks\b/i);

    const hybridSql = fs.readFileSync(
      path.join(process.cwd(), "supabase/migrations/003_hybrid_rag.sql"),
      "utf8"
    );
    expect(hybridSql).toMatch(/create\s+extension\s+if\s+not\s+exists\s+unaccent\s+with\s+schema\s+extensions/i);
    expect(hybridSql).toMatch(/chunks_sync_fts/i);
    expect(hybridSql).toMatch(/fts\s+is\s+null/i);
    expect(hybridSql).toMatch(/create\s+or\s+replace\s+function\s+public\.match_chunks_hybrid\b/i);
    expect(hybridSql).toMatch(/security\s+invoker/i);
    expect(hybridSql).toMatch(/set\s+search_path\s*=\s*public,\s*extensions/i);
    expect(hybridSql).toMatch(/cardinality|array_length/i);
  });

  it("chat/route.ts sắp xếp lịch sử chat có tie-breaker theo role khi trùng created_at", () => {
    const chatRoute = fs.readFileSync(
      path.join(process.cwd(), "src/app/api/documents/[id]/chat/route.ts"),
      "utf8"
    );
    expect(chatRoute).toMatch(/\.order\("created_at",\s*\{\s*ascending:\s*false\s*\}\)\s*\.order\("role"/);
  });
});
