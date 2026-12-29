import { bankDigest } from "./bank-digest";

// The release's bundled files are the integrity reference and outage fallback.
// Never serve a partial chapter or combine different releases of the index and keys.
export async function publicBank(
  part: string,
  hashes: Record<string, string>,
  url: string | undefined,
  key: string | undefined,
  request = fetch,
) {
  if (!Object.hasOwn(hashes, part)) return new Response(null, { status: 404 });
  const fallback = () =>
    new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store", "X-ApexJEE-Source": "archive" },
    });
  if (!url || !key) return fallback();

  const index = part === "index";
  const query = index
    ? "apexjee_question_index?select=chapters,papers,entries&limit=1"
    : "apexjee_questions?select=item&chapter=eq." + part + "&order=ordinal.asc";
  try {
    const response = await request(new URL("/rest/v1/" + query, url), {
      headers: { apikey: key },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Data API unavailable");
    const rows = await response.json();
    const data = index ? rows[0] : rows.map((row) => row.item);
    if (bankDigest(data) !== hashes[part]) throw new Error("Archive mismatch");
    return Response.json(data, {
      headers: {
        "Cache-Control":
          "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400",
        "X-ApexJEE-Source": "supabase",
      },
    });
  } catch {
    console.warn("Serving the bundled question archive for", part);
    return fallback();
  }
}
