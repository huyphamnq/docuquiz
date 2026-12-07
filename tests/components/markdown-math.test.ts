import { describe, it, expect } from "vitest";
import { normalizeMathDelimiters } from "@/components/MarkdownContent";

describe("normalizeMathDelimiters", () => {
  it("chuyển đổi \\(...\\) và \\[...\\] sang $...$ và $$...$$", () => {
    const input = String.raw`Phương trình \(E = mc^2\) và khối \[a^2 + b^2 = c^2\]`;
    expect(normalizeMathDelimiters(input)).toBe(
      "Phương trình $E = mc^2$ và khối $$a^2 + b^2 = c^2$$"
    );
  });

  it("giữ nguyên cú pháp $...$ và $$...$$ có sẵn", () => {
    const input = "Công thức $x + y = 1$ và $$\\int_0^1 x\\,dx$$";
    expect(normalizeMathDelimiters(input)).toBe(input);
  });
});
