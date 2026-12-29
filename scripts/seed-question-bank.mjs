// Print a transactional SQL seed for an empty Supabase bank. Read only the
// public archive. No access to app credentials or student storage is needed.
import { readFileSync } from "node:fs";
const read = (part) =>
  JSON.parse(
    readFileSync(
      new URL(`../public/past-papers/${part}.json`, import.meta.url),
    ),
  );

const { chapters, papers, entries } = read("index");
const buckets = chapters.map((_, i) => read(i));
const questions = entries.map(
  ([id, chapter, paper, mode, ordinal, topic], sequence_no) => {
    const item = buckets[chapter]?.[ordinal];
    if (!item || !papers[paper]) throw new Error("Broken reference " + id);
    return { id, sequence_no, chapter, ordinal, paper, mode, topic, item };
  },
);
if (questions.length !== buckets.flat().length)
  throw new Error("Inconsistent archive");

function insert(table, rows) {
  const json = JSON.stringify(rows).replaceAll("'", "''");
  console.log(`insert into public.${table}
    select * from jsonb_populate_recordset(null::public.${table}, '${json}'::jsonb);`);
}

console.log("begin;\nset local standard_conforming_strings = on;");
insert("apexjee_bank_metadata", [{ singleton: true, chapters, papers }]);
for (let i = 0; i < questions.length; i += 150) {
  insert("apexjee_questions", questions.slice(i, i + 150));
}
console.log("commit;");
