import Papa from "papaparse";
import { z } from "zod";
const row = z.object({
  title: z.string().trim().min(1).max(500),
  url: z
    .url()
    .refine((v) => /^https?:/.test(v), "Use an HTTP or HTTPS problem URL"),
  difficulty: z.enum(["easy", "medium", "hard"]),
  topic: z.string().trim().min(1).max(500).default("Uncategorized"),
  patterns: z.array(z.string().max(500)).default([]),
  source: z.string().max(500).default("Manual import"),
});
export type ImportRow = z.infer<typeof row> & {
  canonical_key: string;
  sources: string[];
};
export function canonicalUrl(raw: string): string {
  const u = new URL(raw);
  if (!["http:", "https:"].includes(u.protocol))
    throw new Error("Only HTTP and HTTPS URLs are supported");
  u.protocol = "https:";
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
  u.hash = "";
  u.pathname = u.pathname.replace(/\/+$/, "") || "/";
  for (const key of [...u.searchParams.keys()])
    if (key.startsWith("utm_") || ["fbclid", "gclid"].includes(key))
      u.searchParams.delete(key);
  if (u.hostname === "leetcode.com") {
    const match = u.pathname.match(/^\/problems\/([^/]+)/);
    if (match) {
      u.pathname = `/problems/${match[1]}`;
      u.search = "";
    }
  }
  u.searchParams.sort();
  return u.toString();
}
export function previewImport(
  input: string,
  format: "json" | "csv",
): { rows: ImportRow[]; duplicates: number } {
  if (new TextEncoder().encode(input).length > 2_000_000)
    throw new Error(
      "Import is limited to 2 MB. Split this file into smaller batches.",
    );
  let data: unknown;
  if (format === "csv") {
    const parsed = Papa.parse<Record<string, string>>(input, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
    });
    if (parsed.errors.length)
      throw new Error(`CSV error: ${parsed.errors[0].message}`);
    data = parsed.data;
  } else {
    try {
      data = JSON.parse(input);
    } catch {
      throw new Error("Invalid JSON. Provide an array of problem records.");
    }
  }
  if (!Array.isArray(data) || data.length > 5000)
    throw new Error("Expected an array of at most 5,000 problems");
  const rows = new Map<string, ImportRow>();
  let duplicates = 0;
  data.forEach((v, i) => {
    if (!v || typeof v !== "object")
      throw new Error(`Row ${i + 1}: expected an object`);
    const normalized = {
      ...v,
      difficulty:
        typeof v.difficulty === "string"
          ? v.difficulty.toLowerCase()
          : v.difficulty,
      patterns:
        typeof v.patterns === "string"
          ? v.patterns
              .split("|")
              .map((s: string) => s.trim())
              .filter(Boolean)
          : v.patterns,
    };
    const parsed = row.safeParse(normalized);
    if (!parsed.success)
      throw new Error(
        `Row ${i + 1}: ${parsed.error.issues.map((e) => `${e.path.join(".")}: ${e.message}`).join("; ")}`,
      );
    const item = {
      ...parsed.data,
      canonical_key: canonicalUrl(parsed.data.url),
      sources: [parsed.data.source],
    };
    if (rows.has(item.canonical_key)) {
      duplicates++;
      const old = rows.get(item.canonical_key)!;
      old.sources = [...new Set([...old.sources, ...item.sources])];
    } else rows.set(item.canonical_key, item);
  });
  return { rows: [...rows.values()], duplicates };
}
