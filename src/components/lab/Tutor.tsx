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
import { Lesson } from "@/lib/tutor";
import MathRenderer from "../MathRenderer";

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
  const [running, status] = useState("");
  const [ready, setReady] = useState(false);
  const device = useRef<AbortController | null>(null);
  const last = turns.at(-1);
  useEffect(
    () => () => {
      device.current?.abort();
      if (device.current)
        void import("@/lib/teacher/device").then((m) => m.release());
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
    r.lang = "en-IN";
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
    utterance.onend = () => speak(false);
    utterance.onerror = () => speak(false);
    speak(true);
    speechSynthesis.speak(utterance);
  }
  async function solveOnDevice() {
    if (
      !signed ||
      facultyAI ||
      busy ||
      loading ||
      listening ||
      !question.trim()
    )
      return;
    const controller = new AbortController();
    device.current = controller;
    warn("");
    wait(true);
    status("Preparing the on-device tutor…");
    window.speechSynthesis?.cancel();
    try {
      const storage = await navigator.storage?.estimate?.().catch(() => null);
      if (!ready && storage?.quota && storage.quota < 1400000000) {
        warn(
          "The browser allows too little storage for this model. Try a regular browser window with 1.4 GB free, or use Ask.",
        );
        return;
      }
      const { deviceLesson } = await import("@/lib/teacher/device");
      const lesson = await deviceLesson(
        question,
        turns,
        controller.signal,
        status,
      );
      controller.signal.throwIfAborted();
      update([...turns, { question, lesson }]);
      ask("");
      onLesson(lesson);
      setReady(true);
    } catch (e) {
      if (!controller.signal.aborted)
        warn(
          e instanceof Error && e.message === "incomplete"
            ? "The model did not finish. Try a shorter question."
            : "Device AI could not start or finish. Check storage and browser support, or use Ask for the online solver.",
        );
    } finally {
      status("");
      wait(false);
    }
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
    wait(true);
    warn("");
    window.speechSynthesis?.cancel();
    try {
      const history = turns
        .filter((t) => t.lesson.source !== "device")
        .slice(-6)
        .map((t) =>
          JSON.stringify(facultyAI ? t : { question: t.question }).slice(
            0,
            6000,
          ),
        );
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          facultyAI
            ? { question, image, history, adultConfirmed }
            : { question, history },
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
      onLesson(lesson);
    } catch {
      warn("Connection interrupted. Please try again.");
    } finally {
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
          <p className="pulse" role="status">
            {running || "Checking your problem and working through the steps…"}
          </p>
          {running && (
            <button
              type="button"
              className="glass"
              onClick={() => device.current?.abort()}
            >
              Cancel
            </button>
          )}
        </div>
      ) : last ? (
        <div key={turns.length} aria-live="polite">
          <p>{last.question}</p>
          {last.lesson.source === "example" && (
            <strong>Concept lesson · Worked example</strong>
          )}
          {last.lesson.source === "device" && (
            <strong>Qwen on this device · Check the result</strong>
          )}
          {[
            last.lesson.concept,
            last.lesson.formula,
            ...last.lesson.steps,
            last.lesson.answer,
          ].map((s, i, all) => (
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
                    ? last.lesson.source === "device"
                      ? "Check"
                      : "Formula"
                    : i === all.length - 1
                      ? last.lesson.source === "device"
                        ? "Suggested answer"
                        : last.lesson.source === "example"
                          ? "Example result"
                          : "Final answer"
                      : "Step " + (i - 1)}
              </small>
              <MathRenderer content={s} />
            </motion.div>
          ))}
          <div className="row">
            <button className="glass" onClick={read}>
              {speaking ? <Square size={16} /> : <Volume2 size={16} />}
              {speaking ? "Stop" : "Read aloud"}
            </button>
            <button
              className="glass"
              onClick={() => {
                window.speechSynthesis?.cancel();
                update([]);
                onLesson(null);
                ask("");
                attach("");
              }}
            >
              New question
            </button>
          </div>
        </div>
      ) : (
        <>
          <p>
            {facultyAI
              ? "Type a problem or add a photo of your working."
              : "Ask a maths question, scan a printed problem or try an example."}
          </p>
          {!facultyAI && signed && (
            <div className="tutor-examples">
              {[
                "Solve x² − 5x + 6 = 0",
                "Differentiate x³ + 2x at x = 3",
                "Find the limit of sin(x)/x as x tends to 0",
                "Explain Bayes’ theorem",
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
      {loading && (
        <p role="status">
          {facultyAI
            ? "Preparing photo…"
            : "Reading printed text on this device…"}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {signed && !facultyAI && (
        <div className="device-help">
          <strong>Have a word problem or proof?</strong>
          <small>
            {ready
              ? "The model is ready on this device."
              : "Try Qwen3.5 on this device. The first use downloads 1.28 GB from Hugging Face. Use Wi-Fi and a regular browser window with at least 1.4 GB of free storage. It may take several minutes."}{" "}
            Your prompt stays in this browser when you use device AI. Check its
            answers.
          </small>
          <button
            type="button"
            className="glass"
            disabled={!question.trim() || listening || busy || loading}
            onClick={solveOnDevice}
          >
            {ready ? "Solve with device AI" : "Download & solve on device"}
          </button>
        </div>
      )}
      <small>
        {!facultyAI
          ? "Ask uses ApexJEE’s server to solve maths and explain concepts. Photos stay on your device. Check scanned text and leave out personal details."
          : "Google Gemini receives your question, photo and recent turns. On the free tier, Google may review them and use them to improve its products. Omit personal or confidential details. Check the solution."}
      </small>
    </div>
  );
}
