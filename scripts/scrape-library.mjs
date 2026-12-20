import fs from "node:fs";
const books = JSON.parse(fs.readFileSync("library/sources.json"));
for (const b of books) {
  try {
    const query = encodeURIComponent(b.title);
    const get = async (url) =>
      (await fetch(url, { signal: AbortSignal.timeout(6000) })).json();
    const records = await get(
      "https://openlibrary.org/search.json?limit=5&title=" + query,
    );
    const hit = records.docs.find(
      (d) =>
        d.title.toLowerCase() === b.title.toLowerCase() &&
        d.author_name?.some((a) => b.author.includes(a.split(" ").pop())),
    );
    if (hit?.cover_i) {
      const cover =
        "https://covers.openlibrary.org/b/id/" +
        hit.cover_i +
        "-L.jpg?default=false";
      if (
        (
          await fetch(cover, {
            method: "HEAD",
            signal: AbortSignal.timeout(6000),
          })
        ).headers
          .get("content-type")
          ?.startsWith("image/")
      )
        b.cover = cover;
    }
    if (b.access === "Catalogue" && hit)
      b.url = "https://openlibrary.org" + hit.key;
    if (b.url.includes("archive.org")) {
      const res = await get(
        "https://archive.org/advancedsearch.php?q=title%3A%22" +
          query +
          "%22%20AND%20mediatype%3Atexts&rows=1&output=json",
      );
      b.matches = res.response.numFound;
    }
  } catch {
    console.warn("Retaining search link", b.title);
  }
}
fs.writeFileSync("library/catalog.json", JSON.stringify(books, null, 2));
