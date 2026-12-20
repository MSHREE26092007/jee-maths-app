import books from "../../library/catalog.json";
export const LIBRARY = books;
export const SUBJECT_ACCENT = {
  Maths: "#5942ad",
  Physics: "#216d68",
  Chemistry: "#ae542d",
  Biology: "#435f37",
};
export const ACCESS = [...new Set(books.map((b) => b.access))];
export const getBook = (id: string) => books.find((b) => b.id === id);
export const filterLibrary = (s = "", q = "", a = "") =>
  books.filter(
    (b) =>
      (!s || b.subject === s) &&
      (!a || b.access === a) &&
      (b.title + " " + b.author).toLowerCase().includes(q.toLowerCase()),
  );
export const relatedBooks = (b: (typeof books)[number]) =>
  filterLibrary(b.subject)
    .filter((x) => x !== b)
    .slice(0, 4);
