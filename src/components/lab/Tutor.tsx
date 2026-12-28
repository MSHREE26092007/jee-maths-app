"use client";
import { useEffect, useState, useRef } from "react";
import {
  Camera,
  ImagePlus,
  Mic,
  Send,
  Volume2,
  Square,
  AudioLines,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { exercise, relatedUnit, syllabus } from "@/lib/learn/topics";
import { Lesson } from "@/lib/tutor";
import MathRenderer from "../MathRenderer";

function Working() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, []);
  return (
    <p className="pulse" role="status">
      {seconds < 8
        ? "Working through your question…"
        : "Still solving. Longer solutions can take a few minutes. Keep this tab open."}
      {seconds >= 8 && <span aria-hidden="true"> · {seconds}s</span>}
    </p>
  );
}

async function compress(file: File) {
  if (file.size > 16000000) throw Error();
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = canvas.toDataURL("image/jpeg", 0.85);
  if (data.length > 3000000) throw Error();
  return data;
}
async function scan(data: string) {
  const { createWorker, OEM } = await import("tesseract.js");
  const base = location.origin + "/ocr/";
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: base + "worker.min.js",
    corePath: base + "tesseract-core-lstm.wasm.js",
    langPath: base,
    workerBlobURL: false,
  });
  try {
    const {
      data: { text },
    } = await worker.recognize(data);
    return text.trim();
  } finally {
    await worker.terminate();
  }
}

type Turn = { question: string; lesson: Lesson };
export default function Tutor({
  signed,
  facultyAI,
  onLesson,
  doubt,
}: {
  signed: boolean;
  facultyAI: boolean;
  onLesson: (l: Lesson | null) => void;
  doubt: boolean;
}) {
  const [adultConfirmed, confirmAdult] = useState(false);
  const [turns, update] = useState<Turn[]>([]),
    [question, ask] = useState(""),
    [image, attach] = useState(""),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [loading, load] = useState(false);
  const reduced = useReducedMotion(),
    [listening, listen] = useState(false),
    [speaking, speak] = useState(false);
  const mic = useRef<{ abort: () => void }>(null);
  const request = useRef<AbortController | null>(null);
  const last = turns.at(-1);
  const [language, languageTo] = useState("English"),
    [mode, choose] = useState("Solution"),
    [work, edit] = useState(""),
    [remember, save] = useState(false),
    [shown, reveal] = useState(99);
  const [saved, restore] = useState<Turn[]>([]),
    [unit, setUnit] = useState(-1),
    [variant, practice] = useState<ReturnType<typeof exercise>>();
  const hidden = last && shown < last.lesson.steps.length + 3;
  async function historyRequest(clear = false) {
    try {
      const r = await fetch(
        "/api/learn?history=1",
        clear
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "clearHistory" }),
            }
          : { cache: "no-store" },
      );
      if (!r.ok) throw Error();
      const rows = (await r.json()).items || [];
      restore(rows);
      warn(
        clear
          ? "Saved history cleared."
          : rows.length
            ? ""
            : "No saved questions yet.",
      );
    } catch {
      warn("Could not access your saved questions.");
    }
  }
  function similar(index: number) {
    setUnit(index);
    practice(
      index < 0
        ? undefined
        : exercise(
            index,
            2 + Math.floor(Math.random() * 28),
            2 + Math.floor(Math.random() * 12),
          ),
    );
  }
  function reset() {
    window.speechSynthesis?.cancel();
    update([]);
    onLesson(null);
    ask("");
    attach("");
    edit("");
    warn("");
    practice(undefined);
    reveal(99);
  }
  useEffect(
    () => () => {
      request.current?.abort();
      mic.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  function dictate() {
    if (listening) {
      mic.current?.abort();
      return;
    }
    const Recognition =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!Recognition)
      return warn("Voice input is unavailable here. Try keyboard dictation.");
    const r = new Recognition();
    mic.current = r;
    r.lang = language === "English" ? "en-IN" : "hi-IN";
    r.onresult = (e) =>
      ask((q) => (q + " " + e.results[0][0].transcript).trim().slice(0, 2400));
    r.onerror = () =>
      warn("Dictation stopped. Check microphone access or type instead.");
    r.onend = () => listen(false);
    try {
      warn("");
      r.start();
      listen(true);
    } catch {
      warn("Microphone unavailable.");
    }
  }
  function read() {
    if (!window.speechSynthesis)
      return warn("Read aloud is unavailable in this browser.");
    if (speaking) {
      speechSynthesis.cancel();
      speak(false);
      return;
    }
    const l = last.lesson;
    const utterance = new SpeechSynthesisUtterance(
      [l.concept, l.formula, ...l.steps, l.answer]
        .join(". ")
        .replace(/[$\\{}]/g, " "),
    );
    utterance.lang = l.language === "Hindi" ? "hi-IN" : "en-IN";
    utterance.onend = () => speak(false);
    utterance.onerror = () => speak(false);
    speak(true);
    speechSynthesis.speak(utterance);
  }
  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (
      !signed ||
      (facultyAI && !adultConfirmed) ||
      busy ||
      loading ||
      (!image && !question.trim())
    )
      return;
    if (mode === "Check my work" && !work.trim())
      return warn("Add your steps or scan your working first.");
    const controller = new AbortController();
    request.current = controller;
    wait(true);
    warn("");
    window.speechSynthesis?.cancel();
    try {
      const history = turns
        .slice(-6)
        .map((t) =>
          JSON.stringify(facultyAI ? t : { question: t.question }).slice(
            0,
            6000,
          ),
        );
      const response = await fetch("/api/tutor", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          facultyAI
            ? { question, image, history, adultConfirmed }
            : {
                question,
                history,
                ...(language !== "English" ? { language } : {}),
                ...(remember ? { remember: true } : {}),
                ...(mode === "Check my work" ? { work } : {}),
                ...(mode === "Verify answer" ? { verify: true } : {}),
              },
        ),
      });
      const lesson = await response.json();
      if (!response.ok) {
        warn(lesson.error);
        return;
      }
      update([
        ...turns,
        {
          question: question || (image ? "Photographed question" : ""),
          lesson,
        },
      ]);
      ask("");
      attach("");
      const hints = mode === "Hints";
      reveal(hints ? 1 : 99);
      setUnit(relatedUnit(question + " " + lesson.concept));
      practice(undefined);
      edit("");
      if (remember) restore([]);
      onLesson(hints ? null : lesson);
    } catch {
      if (!controller.signal.aborted)
        warn("Connection interrupted. Please try again.");
    } finally {
      request.current = null;
      wait(false);
    }
  }
  return (
    <div className="panel tutor">
      <div className="row">
        <div className={"voice " + (busy || speaking ? "pulse" : "")}>
          <AudioLines />
        </div>
        <div>
          <strong>Apex AI</strong>
          <br />
          <small>
            {listening
              ? "Listening…"
              : busy
                ? "Analysing…"
                : doubt
                  ? "Instant doubts"
                  : "Maths tutor"}
          </small>
        </div>
      </div>
      {turns.length > 1 && (
        <details>
          <summary>Earlier questions ({turns.length - 1})</summary>
          {turns.slice(0, -1).map(({ question, lesson }, i) => (
            <div key={i}>
              <b>{question}</b>
              {[
                lesson.concept,
                lesson.formula,
                ...lesson.steps,
                lesson.answer,
              ].map((s, j) => (
                <p key={j}>
                  <MathRenderer content={s} />
                </p>
              ))}
            </div>
          ))}
        </details>
      )}
      {busy ? (
        <div>
          <Working />
          <button
            type="button"
            className="glass"
            onClick={() => request.current?.abort()}
          >
            Cancel
          </button>
        </div>
      ) : last ? (
        <div key={turns.length} aria-live="polite">
          <p>{last.question}</p>
          {last.lesson.translated === false && (
            <p>Translation unavailable. Showing the original explanation.</p>
          )}
          {last.lesson.translated && (
            <small>AI-translated steps · Check the working.</small>
          )}
          {last.lesson.review?.map((line, i) => (
            <p key={i} className="audit-line">
              {line}
            </p>
          ))}
          {last.lesson.source === "example" && (
            <strong>Concept lesson · Worked example</strong>
          )}
          {last.lesson.source === "generated" && (
            <strong>AI-generated solution · Check the result</strong>
          )}
          {[
            last.lesson.concept,
            last.lesson.formula,
            ...last.lesson.steps,
            last.lesson.answer,
          ].map(
            (s, i, all) =>
              i < shown && (
                <motion.div
                  className={i === all.length - 1 ? "result" : "step"}
                  key={i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{
                    delay: reduced ? 0 : i * 0.26,
                    duration: reduced ? 0 : 0.25,
                  }}
                >
                  <small>
                    {i === 0
                      ? "Concept"
                      : i === 1
                        ? "Formula"
                        : i === all.length - 1
                          ? last.lesson.source === "generated"
                            ? "Suggested answer"
                            : last.lesson.source === "example"
                              ? "Example result"
                              : "Final answer"
                          : "Step " + (i - 1)}
                  </small>
                  <MathRenderer content={s} />
                </motion.div>
              ),
          )}
          <div className="row">
            {hidden && (
              <>
                {shown < last.lesson.steps.length + 2 && (
                  <button
                    type="button"
                    className="glass"
                    onClick={() => reveal(shown + 1)}
                  >
                    Next hint
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    reveal(99);
                    onLesson(last.lesson);
                  }}
                >
                  Reveal solution
                </button>
              </>
            )}
            {!hidden && (
              <button className="glass" onClick={read}>
                {speaking ? <Square size={16} /> : <Volume2 size={16} />}
                {speaking ? "Stop" : "Read aloud"}
              </button>
            )}
            <button className="glass" onClick={reset}>
              New question
            </button>
          </div>
          {!facultyAI && !hidden && (
            <details className="tutor-tools">
              <summary>Try a similar question</summary>
              <small>
                Generate a new practice problem in a related chapter.
              </small>
              <select
                value={unit}
                aria-label="Related chapter"
                onChange={(e) => similar(+e.target.value)}
              >
                <option value={-1}>Choose chapter</option>
                {syllabus.map(([, name], i) => (
                  <option key={i} value={i}>
                    {name}
                  </option>
                ))}
              </select>
              <button disabled={unit < 0} onClick={() => similar(unit)}>
                Generate question
              </button>
              {variant && (
                <div key={variant.id}>
                  <MathRenderer content={variant.front} />
                  <details>
                    <summary>Check practice answer</summary>
                    <p>{variant.formula}</p>
                    <p>{variant.solution}</p>
                    <b>{variant.answer}</b>
                  </details>
                </div>
              )}
            </details>
          )}
        </div>
      ) : (
        <>
          <p>
            {facultyAI
              ? "Type a problem or add a photo of your working."
              : "Ask a JEE maths question or scan a printed problem for a step-by-step solution."}
          </p>
          {!facultyAI && signed && (
            <div className="tutor-examples">
              {[
                "Solve x² − 5x + 6 = 0",
                "Differentiate x³ + 2x at x = 3",
                "Find the limit of sin(x)/x as x tends to 0",
                "Explain Bayes’ theorem",
                "Two positive numbers have sum 14 and product 45. Find both numbers.",
              ].map((text) => (
                <button
                  className="glass"
                  key={text}
                  type="button"
                  disabled={busy || loading}
                  onClick={() => {
                    ask(text);
                    warn("");
                  }}
                >
                  {text}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      <form onSubmit={send}>
        <fieldset disabled={busy || loading}>
          {signed && !facultyAI && (
            <div className="tutor-tools">
              <div className="row">
                <select
                  value={mode}
                  aria-label="Tutor mode"
                  onChange={(e) => choose(e.target.value)}
                >
                  {["Solution", "Hints", "Check my work", "Verify answer"].map(
                    (m) => (
                      <option key={m}>{m}</option>
                    ),
                  )}
                </select>
                <select
                  value={language}
                  aria-label="Explanation language"
                  onChange={(e) => languageTo(e.target.value)}
                >
                  {["English", "Hindi", "Hinglish"].map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
              {mode === "Check my work" && (
                <>
                  <small>
                    Enter the original problem below. Add up to ten lines of
                    arithmetic or equations in x here. Check scans carefully,
                    especially handwriting and fractions.
                  </small>
                  <textarea
                    aria-label="Your steps"
                    placeholder={"2x + 3 = 11\\n2x = 8\\nx = 4"}
                    rows={4}
                    maxLength={1600}
                    value={work}
                    onChange={(e) => edit(e.target.value)}
                  />
                  <label className="glass">
                    Scan working
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/*"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        load(true);
                        try {
                          const text = await scan(await compress(file));
                          edit(text.slice(0, 1600));
                          warn(
                            text
                              ? "Review the scanned steps and correct transcription errors."
                              : "Could not read the working. Type the steps instead.",
                          );
                        } catch {
                          warn("Choose a clear image under 16 MB.");
                        } finally {
                          load(false);
                        }
                      }}
                    />
                  </label>
                </>
              )}
              {mode === "Verify answer" && (
                <small>
                  Checks arithmetic and polynomial roots by independent
                  calculation when supported.
                </small>
              )}
            </div>
          )}
          {facultyAI && signed && (
            <label className="tutor-consent">
              <input
                type="checkbox"
                checked={adultConfirmed}
                onChange={(e) => confirmAdult(e.target.checked)}
              />
              I’m 18 or older and using this private test environment.
            </label>
          )}
          {signed && (
            <textarea
              aria-label="Maths question"
              autoFocus={doubt}
              maxLength={2400}
              rows={3}
              placeholder={
                last ? "Ask a follow-up…" : "Try “Integrate x² from 0 to 3”"
              }
              value={question}
              onChange={(e) => ask(e.target.value)}
            />
          )}
          {image && (
            <div className="row">
              <img width="92" alt="Attached question" src={image} />
              <button
                className="glass"
                type="button"
                onClick={() => attach("")}
              >
                Remove
              </button>
            </div>
          )}
          <div className="row">
            {signed &&
              [false, true].map((camera) => (
                <label
                  key={String(camera)}
                  className="glass"
                  title={camera ? "Take photo" : "Upload image"}
                >
                  {camera ? <Camera size={18} /> : <ImagePlus size={18} />}
                  <input
                    className="sr-only"
                    type="file"
                    aria-label={camera ? "Take photo" : "Upload image"}
                    accept="image/*"
                    capture={camera ? "environment" : undefined}
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      load(true);
                      warn("");
                      attach("");
                      try {
                        const data = await compress(file);
                        if (facultyAI) {
                          attach(data);
                        } else {
                          const text = await scan(data);
                          if (!text)
                            warn(
                              "I couldn’t read this photo. Try a clearer crop or type the problem.",
                            );
                          else {
                            ask((q) => (q + " " + text).trim().slice(0, 2400));
                            warn(
                              "Check the scanned text, especially powers and signs, before asking.",
                            );
                          }
                        }
                      } catch {
                        warn("Choose a readable photo under 16 MB.");
                      } finally {
                        load(false);
                      }
                    }}
                  />
                </label>
              ))}
            {signed && (
              <button
                type="button"
                aria-label="Dictate question"
                aria-pressed={listening}
                className="glass"
                onClick={dictate}
              >
                <Mic size={18} />
              </button>
            )}
            {signed ? (
              <button
                disabled={
                  (facultyAI && !adultConfirmed) ||
                  listening ||
                  (!question.trim() && !image)
                }
              >
                Ask <Send size={16} />
              </button>
            ) : (
              <>
                <a className="glass btn" href="/enroll?tutor=1">
                  Create account
                </a>
                <a className="btn" href="/login?tutor=1">
                  Log in to ask
                </a>
              </>
            )}
          </div>
        </fieldset>
      </form>
      {signed && !facultyAI && (
        <details className="tutor-tools">
          <summary>Saved questions</summary>
          <label className="tutor-consent">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => save(e.target.checked)}
            />
            Save future questions and solutions to my student account (latest
            20).
          </label>
          <div className="row">
            <button
              disabled={busy}
              className="glass"
              onClick={() => historyRequest()}
            >
              Load saved
            </button>
            <button
              disabled={busy}
              className="glass"
              onClick={() => {
                if (
                  confirm("Clear all saved tutor questions for this account?")
                )
                  historyRequest(true);
              }}
            >
              Clear saved
            </button>
          </div>
          {saved.map((x, i) => (
            <button
              key={i}
              disabled={busy}
              className="glass"
              onClick={() => {
                reset();
                update([x]);
                onLesson(x.lesson);
                setUnit(relatedUnit(x.question));
              }}
            >
              {x.question}
            </button>
          ))}
        </details>
      )}
      {loading && (
        <p role="status">
          {facultyAI
            ? "Preparing photo…"
            : "Reading printed text on this device…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <small>
        {!facultyAI
          ? "ApexJEE solves questions on the server. No model download is needed. Photos stay on your device. Check scanned text and leave out personal details."
          : "Google Gemini receives your question, photo and recent turns. On the free tier, Google may review them and use them to improve its products. Omit personal or confidential details. Check the solution."}
      </small>
    </div>
  );
}
