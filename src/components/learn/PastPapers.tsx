"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronRight,
  GraduationCap,
  Library,
  Link2,
  RotateCcw,
} from "lucide-react";
import MathRenderer from "../MathRenderer";
import {
  grade,
  keyText,
  type Entry,
  type Index,
  type Paper,
  type Item,
} from "@/lib/pyq";
type History = Record<
  string,
  { saved?: boolean; result?: "correct" | "retry" | "read" }
>;
const officialKeys = {
  june: "https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2022/07/2022070665.pdf",
  july: "https://cdnbbsr.s3waas.gov.in/s3f8e59f4b2fe7c5705bf878bbd494ccdf/uploads/2022/08/2022080776.pdf",
};
const labels = {
  multi: "One or more correct",
  numeric: "Numerical answer",
  review: "Unscored · review only",
  single: "Single correct",
};
function Maths({ text }: { text: string }) {
  return (
    <div className="pq-text">
      {text
        .split(/(\[\[[a-f0-9]{16}\]\])/g)
        .map((v, k) =>
          /^\[\[[a-f0-9]{16}\]\]$/.test(v) ? (
            <img
              key={k}
              alt="Mathematics diagram"
              loading="lazy"
              src={"/past-papers/fig/" + v.slice(2, -2) + ".webp"}
            />
          ) : v.trim() ? (
            <MathRenderer key={k} content={v.trim()} />
          ) : null,
        )}
    </div>
  );
}
async function read<T>(part: string | number): Promise<T> {
  try {
    const result = await fetch("/api/question-bank/" + part, {
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    if (result.status === 200) return await result.json();
  } catch {
    // The public archive also works during an API or database outage.
  }
  const r = await fetch("/past-papers/" + part + ".json");
  if (!r.ok) throw Error();
  return r.json();
}
function Question({
  item,
  entry,
  paper,
  history,
  record,
}: {
  item: Item;
  entry: Entry;
  paper: Paper;
  history: History;
  record: (x: History[string]) => void;
}) {
  const [id, , , type, , topic] = entry;
  const [answer, enter] = useState(""),
    [checked, mark] = useState<boolean | null>(null),
    [shown, show] = useState(0),
    [msg, message] = useState("");
  const saved = !!history[id]?.saved,
    complete = shown === item.steps.length,
    letters = "ABCDEFGHI";
  const ready = grade(item.answer, answer);
  function reveal(n: number) {
    show(n);
    if (!history[id]?.result) record({ result: "read" });
  }
  const source =
    "https://questions.examside.com/past-years/year-wise/jee/" +
    (paper.exam === "Main" ? "jee-main/" : "jee-advanced/") +
    paper.key +
    "/" +
    id;
  return (
    <>
      <div className="pq-meta">
        <div>
          <strong>{paper.name}</strong>
          <small>
            {labels[type]}
            {topic && " · " + topic}
          </small>
        </div>
        <div className="pq-tools">
          <button
            aria-pressed={saved}
            title={saved ? "Remove bookmark" : "Save question"}
            aria-label={saved ? "Remove bookmark" : "Save question"}
            onClick={() => record({ saved: !saved })}
          >
            <Bookmark size={19} fill={saved ? "currentColor" : "none"} />
          </button>
          <button
            title="Copy question link"
            aria-label="Copy question link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  location.origin + "/pyq?q=" + encodeURIComponent(id),
                );
                message("Link copied.");
              } catch {
                message("Copy the current address to share this question.");
              }
            }}
          >
            <Link2 size={19} />
          </button>
        </div>
      </div>
      {msg && <small role="status">{msg}</small>}
      <div className="pq-stem">
        <Maths text={item.stem} />
      </div>
      {item.options.length > 0 ? (
        <div className="pq-options">
          {item.options.map((v, i) => {
            const a = letters[i],
              sel = answer.includes(a),
              right =
                (checked !== null || complete) &&
                Array.isArray(item.answer) &&
                item.answer.some((c) => c === a);
            return (
              <button
                key={a}
                disabled={type === "review" || checked !== null || complete}
                aria-pressed={sel}
                data-grade={
                  right ? "yes" : sel && checked === false ? "no" : ""
                }
                onClick={() =>
                  enter(
                    type === "single"
                      ? a
                      : sel
                        ? answer.replace(a, "")
                        : answer + a,
                  )
                }
              >
                <b>{a}</b>
                <Maths text={v} />
                {right && <Check size={17} aria-label="Correct option" />}
              </button>
            );
          })}
        </div>
      ) : (
        type !== "review" && (
          <input
            className="pq-num"
            aria-label="Numerical answer"
            inputMode="decimal"
            placeholder="Type your answer"
            value={answer}
            maxLength={36}
            onChange={(e) => enter(e.target.value.replace("−", "-"))}
            disabled={checked !== null || complete}
          />
        )
      )}
      {type === "review" && (
        <p className="pq-review">
          This question does not count toward your score. Open the solution to
          see why.
        </p>
      )}
      <div className="pq-actions">
        {checked === null && !complete && type !== "review" ? (
          <button
            disabled={ready === null}
            onClick={() => {
              mark(ready);
              record({ result: ready ? "correct" : "retry" });
            }}
          >
            Check answer
          </button>
        ) : (
          (checked !== null || shown > 0) && (
            <button
              className="btn-ghost"
              onClick={() => {
                enter("");
                show(0);
                mark(null);
                message("");
              }}
            >
              <RotateCcw size={16} />
              Try again
            </button>
          )
        )}
        {!complete && (
          <button className="btn-ghost" onClick={() => reveal(shown + 1)}>
            {!shown ? "Show first step" : "Next step"}
            <ChevronRight size={16} />
          </button>
        )}
        {!complete && item.steps.length > 1 && (
          <button className="pq-all" onClick={() => reveal(item.steps.length)}>
            Full solution
          </button>
        )}
      </div>
      <div aria-live="polite">
        {checked !== null && (
          <div className={checked ? "pq-good" : "pq-again"}>
            {checked ? "Correct." : "That answer needs another look."}{" "}
            {item.answer && "Answer · " + keyText(item.answer)}
          </div>
        )}
        {shown > 0 && (
          <div className="pq-solution">
            <div className="between">
              <h3>Worked solution</h3>
              <small>
                {shown} of {item.steps.length}
              </small>
            </div>
            {item.decision && (
              <div className="pq-decision">
                <strong>{item.decision}</strong>
                <small>Review only · Original wording or key disputed</small>
              </div>
            )}
            {item.figure && (
              <figure className="pq-figure">
                <a
                  href={"/past-papers/fig/" + item.figure.id + ".webp"}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={"Enlarge diagram · " + item.figure.title}
                >
                  <img
                    src={"/past-papers/fig/" + item.figure.id + ".webp"}
                    alt={item.figure.title}
                  />
                </a>
                <figcaption>
                  <Maths text={item.figure.caption} />
                  <small>Redrawn for study · Open image to enlarge</small>
                </figcaption>
              </figure>
            )}
            {item.steps.slice(0, shown).map((v, i) => (
              <div className="pq-step" key={i}>
                <b>{i + 1}</b>
                <Maths text={v} />
              </div>
            ))}
            {complete && item.answer && (
              <>
                <strong>Answer · {keyText(item.answer)}</strong>
                {item.check ? (
                  <div className="pq-check">
                    <strong>Answer check</strong>
                    <Maths text={item.check} />
                    {item.nta && (
                      <a
                        href={officialKeys[item.nta]}
                        target="_blank"
                        rel="noreferrer"
                      >
                        NTA shift key (PDF) ↗
                      </a>
                    )}
                  </div>
                ) : (
                  <small>
                    {item.keyMatched
                      ? "The final answer matches a second reference."
                      : "ApexJEE worked answer. See the derivation above."}
                  </small>
                )}
              </>
            )}
            {!complete && (
              <button onClick={() => reveal(shown + 1)}>
                Continue solution <ArrowRight size={16} />
              </button>
            )}
          </div>
        )}
      </div>
      <div className="pq-source">
        <span>Ref. {id}</span>
        {item.source !== 1 && item.source !== 3 && (
          <a href={source} target="_blank" rel="noreferrer">
            Check source ↗
          </a>
        )}
        {item.source === 3 && (
          <a href="/past-papers/sources.txt" target="_blank" rel="noreferrer">
            Transcription credits ↗
          </a>
        )}
        {(item.source === 1 || item.source === 2) && (
          <a
            href={
              "https://huggingface.co/datasets/archit11/jee_math/viewer/default/train?search=" +
              encodeURIComponent(id)
            }
            target="_blank"
            rel="noreferrer"
          >
            Dataset ↗
          </a>
        )}
        <a
          target="_blank"
          rel="noreferrer"
          href={
            paper.exam === "Main"
              ? "https://jeemain.nta.nic.in/"
              : "https://jeeadv.ac.in/archive.html"
          }
        >
          Exam authority ↗
        </a>
      </div>
    </>
  );
}
export default function PastPapers({ owner }: { owner: string }) {
  const [index, set] = useState<Index | null>(null),
    [failure, fail] = useState(false);
  useEffect(() => {
    read<Index>("index")
      .then(set)
      .catch(() => fail(true));
  }, []);
  return index ? (
    <Archive index={index} owner={owner} />
  ) : failure ? (
    <div role="alert">
      Unable to open the archive.{" "}
      <a className="accent" href="/pyq">
        Reload
      </a>
    </div>
  ) : (
    <p role="status">Opening the question bank…</p>
  );
}
function Archive({ index, owner }: { index: Index; owner: string }) {
  const { entries, chapters, papers } = index,
    key = "apex-pyq-v1:" + owner;
  const [history, save] = useState<History>({}),
    [notice, tell] = useState("");
  const [exam, pick] = useState("Both"),
    [year, choose] = useState(""),
    [paper, shift] = useState(""),
    [chapter, open] = useState(-1),
    [search, query] = useState(""),
    [list, filter] = useState("All"),
    [id, go] = useState("");
  const [chunk, load] = useState<{ c: number; data: Item[] } | null>(null),
    [error, fail] = useState(false),
    [tries, again] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try {
      save(JSON.parse(localStorage.getItem(key) || "{}") || {});
    } catch {
      tell("Device storage unavailable. Progress lasts for this visit.");
    }
    function restore() {
      const params = new URLSearchParams(location.search),
        e = entries.find((x) => x[0] === params.get("q"));
      pick(
        e
          ? papers[e[2]].exam
          : params.get("exam") === "Advanced"
            ? "Advanced"
            : params.get("exam") === "Main"
              ? "Main"
              : "Both",
      );
      open(e ? e[1] : chapters.indexOf(params.get("chapter") || ""));
      go(e?.[0] || "");
      choose("");
      shift("");
      query("");
      filter(!e && params.get("status") === "review" ? "Review only" : "All");
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    if (chapter < 0) return;
    let current = true;
    fail(false);
    read<Item[]>(chapter)
      .then((data) => {
        if (current) load({ c: chapter, data });
      })
      .catch(() => {
        if (current) fail(true);
      });
    return () => {
      current = false;
    };
  }, [chapter, tries]);
  const totals = papers.map(() => 0);
  for (const [, , i] of entries) totals[i]++;
  const examOK = (p: Paper) => exam === "Both" || p.exam === exam;
  const years = [...new Set(papers.filter(examOK).map((p) => p.year))];
  const paperOK = (p: Paper) => examOK(p) && (!year || String(p.year) === year);
  const scoped = entries.filter(
    ([i, c, p, t, n, topic]) =>
      paperOK(papers[p]) &&
      (!paper || p === Number(paper)) &&
      (i === id ||
        list === "All" ||
        (list === "Saved"
          ? history[i]?.saved
          : list === "Review only"
            ? t === "review"
            : list === "Retry"
              ? history[i]?.result === "retry"
              : !history[i]?.result)) &&
      (!search.trim() ||
        (chapters[c] + " " + topic + " " + i)
          .toLowerCase()
          .includes(search.trim().toLowerCase())),
  );
  const counts = chapters.map(
    (_, i) => scoped.filter((x) => x[1] === i).length,
  );
  const rows = scoped.filter((x) => x[1] === chapter),
    pos = Math.max(
      0,
      rows.findIndex((e) => e[0] === id),
    ),
    current = rows[pos];
  const item = chunk?.c === chapter && current && chunk.data[current[4]];
  const done = entries.filter(
    ([k, , , type]) => type !== "review" && history[k]?.result === "correct",
  ).length;
  function change(c = -1, e?: Entry, push = false) {
    open(c);
    go(e?.[0] || "");
    const u = new URL(location.href);
    u.search = "";
    if (e) u.searchParams.set("q", e[0]);
    else if (c >= 0) u.searchParams.set("chapter", chapters[c]);
    if (exam !== "Both") u.searchParams.set("exam", exam);
    window.history[push ? "pushState" : "replaceState"](null, "", u);
    if (push || e) top.current?.scrollIntoView({ block: "start" });
  }
  function record(s: History[string]) {
    const i = current[0],
      h = { ...history, [i]: { ...history[i], ...s } };
    save(h);
    try {
      localStorage.setItem(key, JSON.stringify(h));
    } catch {
      tell("Storage is full or unavailable. Progress lasts for this visit.");
    }
  }
  function reset() {
    pick("Both");
    choose("");
    shift("");
    filter("All");
    query("");
    open(-1);
    go("");
    window.history.replaceState(null, "", "/pyq");
  }
  return (
    <div className="pq">
      <div className="pq-heading">
        <p>
          Choose a chapter, attempt a question and reveal the solution at your
          own pace.
        </p>
        <div className="pq-kpis">
          <strong>{entries.length.toLocaleString("en-IN")} questions</strong>
          <span>{chapters.length} chapters</span>
          <span>{papers.length} papers</span>
          <span>
            {years.at(-1)}–{years[0]}
          </span>
        </div>
      </div>
      <div ref={top} className="pq-top">
        <div className="pq-header">
          <div className="pq-switch">
            {["Both", "Main", "Advanced"].map((e) => (
              <button
                key={e}
                aria-pressed={exam === e}
                onClick={() => {
                  pick(e);
                  choose("");
                  shift("");
                  go("");
                  open(-1);
                  window.history.replaceState(
                    null,
                    "",
                    "/pyq" + (e === "Both" ? "" : "?exam=" + e),
                  );
                }}
              >
                {e === "Both" ? "All exams" : "JEE " + e}
              </button>
            ))}
          </div>
          <small>
            {done} correct ·{" "}
            {Object.values(history).filter((x) => x?.saved).length} saved on
            this device
          </small>
        </div>
        <div className="pq-filter">
          <label>
            {chapter < 0 ? "Chapter or topic" : "Chapter"}
            {chapter < 0 ? (
              <input
                type="search"
                placeholder="Find a chapter or topic"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            ) : (
              <select value={chapter} onChange={(e) => change(+e.target.value)}>
                {chapters.map((c, i) => (
                  <option key={i} value={i}>
                    {c} ({counts[i]})
                  </option>
                ))}
              </select>
            )}
          </label>
          <label>
            Year
            <select
              value={year}
              onChange={(e) => {
                choose(e.target.value);
                shift("");
                change(chapter);
              }}
            >
              <option value="">All years</option>
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
          <label>
            Paper or shift
            <select
              value={paper}
              onChange={(e) => {
                shift(e.target.value);
                change(chapter);
              }}
            >
              <option value="">All papers</option>
              {papers.map(
                (p, i) =>
                  paperOK(p) && (
                    <option value={i} key={i}>
                      {p.name}
                      {totals[i] < p.expected
                        ? " · " + totals[i] + "/" + p.expected
                        : ""}
                    </option>
                  ),
              )}
            </select>
          </label>
          <label>
            Progress
            <select
              value={list}
              onChange={(e) => {
                filter(e.target.value);
                change(chapter);
              }}
            >
              {["All", "Unseen", "Saved", "Retry", "Review only"].map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
        </div>
        {notice && <small role="status">{notice}</small>}
      </div>
      {chapter < 0 ? (
        <>
          <div className="pq-bar">
            <h2>Browse chapters</h2>
            <span>{scoped.length.toLocaleString("en-IN")} questions</span>
            <button className="pq-all" onClick={reset}>
              Reset filters
            </button>
          </div>
          <div className="pq-grid">
            {chapters.map((name, i) => {
              if (!counts[i]) return null;
              const matches = scoped.filter((q) => q[1] === i),
                main = matches.filter(
                  (q) => papers[q[2]].exam === "Main",
                ).length;
              return (
                <button
                  className="pq-chapter"
                  key={i}
                  onClick={() => change(i, matches[0], true)}
                >
                  <div className="pq-badge">
                    {i % 2 ? (
                      <Library size={18} />
                    ) : (
                      <GraduationCap size={19} />
                    )}
                  </div>
                  <div>
                    <b>{name}</b>
                    <small>
                      {[
                        main > 0 && main + " Main",
                        counts[i] > main && counts[i] - main + " Advanced",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <ChevronRight size={19} />
                </button>
              );
            })}
          </div>
        </>
      ) : (
        <div>
          <div className="pq-bar">
            <button
              className="pq-all"
              onClick={() => {
                query("");
                change(-1);
              }}
            >
              <ArrowLeft size={16} />
              All chapters
            </button>
            {search && (
              <button className="btn-ghost" onClick={() => query("")}>
                Clear “{search}” ×
              </button>
            )}
            <h2>{chapters[chapter]}</h2>
          </div>
          {current && (
            <div className="pq-card">
              <div className="pq-pager">
                <button
                  className="btn-ghost"
                  aria-label="Previous question"
                  disabled={!pos}
                  onClick={() => change(chapter, rows[pos - 1])}
                >
                  <ArrowLeft size={18} />
                </button>
                <label>
                  Question{" "}
                  <select
                    aria-label="Jump to question"
                    value={pos}
                    onChange={(e) => change(chapter, rows[+e.target.value])}
                  >
                    {rows.map((r, i) => (
                      <option value={i} key={i}>
                        {i + 1}
                        {history[r[0]]?.result === "correct" ? " ✓" : ""}
                      </option>
                    ))}
                  </select>{" "}
                  of {rows.length}
                </label>
                <button
                  aria-label="Next question"
                  disabled={pos === rows.length - 1}
                  onClick={() => change(chapter, rows[pos + 1])}
                >
                  Next <ArrowRight size={16} />
                </button>
              </div>
              {item ? (
                <Question
                  key={current[0]}
                  history={history}
                  record={record}
                  entry={current}
                  paper={papers[current[2]]}
                  item={item}
                />
              ) : error ? (
                <button onClick={() => again(tries + 1)}>
                  Retry loading chapter
                </button>
              ) : (
                <p role="status">Loading question…</p>
              )}
            </div>
          )}
        </div>
      )}
      {(!scoped.length || (chapter >= 0 && !rows.length)) && (
        <div className="card stack">
          <h3>No questions match this selection</h3>
          <p>Try a different chapter, year or progress filter.</p>
          <button onClick={reset}>Show all chapters</button>
        </div>
      )}
      <details className="pq-info">
        <summary>Coverage and sources</summary>
        <p>
          Counts cover the maths sections of indexed papers, including
          review-only questions and historical topics. Some diagrams have been
          redrawn and are schematic. Reference checks compare final answers, not
          every step of a derivation. For disputes, use the official paper and
          final key. Choose “Review only” under Progress to see questions
          excluded from scoring and the reason for each decision.
        </p>
        {papers.map((p, i) =>
          paperOK(p) && totals[i] < p.expected ? (
            <p key={p.key}>
              <strong>{p.name}</strong> · {totals[i]} of {p.expected} questions
              available.{" "}
              {p.key.includes("june")
                ? "One numerical question is missing."
                : "Eight multiple-choice questions are missing."}{" "}
              <a
                className="accent"
                target="_blank"
                rel="noreferrer"
                href={officialKeys[p.key.includes("june") ? "june" : "july"]}
              >
                NTA shift key (PDF) ↗
              </a>
            </p>
          ) : null,
        )}
        <div className="pq-years">
          {years.map((y) => (
            <span key={y}>
              {y} ·{" "}
              {
                entries.filter(
                  (e) => papers[e[2]].year === y && examOK(papers[e[2]]),
                ).length
              }
            </span>
          ))}
        </div>
        <p>
          Sources include PYQ Studio, ExamSIDE, archit11/jee_math and Exam
          Engineer.{" "}
          <a className="accent" href="/past-papers/sources.txt">
            Credits & terms ↗
          </a>
          {" · "}
          <a className="accent" href="/past-papers/coverage.csv" download>
            Paper counts and key checks (CSV)
          </a>
          {" · "}
          <a className="accent" href="/past-papers/review.csv" download>
            Question review (CSV)
          </a>
        </p>
      </details>
    </div>
  );
}
