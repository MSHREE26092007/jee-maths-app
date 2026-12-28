"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  CalendarPlus,
  Clock3,
  Video,
  Mic,
  ArrowRight,
  Radio,
  Users,
} from "lucide-react";
import { request, download, date, clock, State, Session } from "./client";
import { People, Replays, Doubts, Quiz } from "./Panels";
import { Board } from "../Board";
type Learner = { id: string; name: string; email: string };
type Listing = {
  id: string;
  title: string;
  text: string;
  starts: number;
  minutes: number;
  private: boolean;
  started: number;
  ended: number;
  roster: string[];
  count: number;
  seconds: number;
  replays: number;
};
export function Roster({ students }: { students: Learner[] }) {
  return (
    <>
      <div className="row">
        <label>
          Starts in India · Leave blank for now
          <input name="starts" type="datetime-local" />
        </label>
        <label>
          Minutes
          <input
            type="number"
            name="minutes"
            defaultValue="60"
            min={10}
            max={240}
          />
        </label>
      </div>
      <label>
        Entry
        <select name="waiting">
          <option value="on">Teacher admits each learner</option>
          <option value="open">Enrolled learners can enter directly</option>
        </select>
      </label>
      <label>
        <input type="checkbox" name="private" /> Individual doubt session ·
        Choose one learner
      </label>
      <fieldset className="roster">
        <legend>Enroll students</legend>
        {students.length === 0 && (
          <small>
            No student accounts yet. Add learners from Live classes later.
          </small>
        )}
        {students.map((x) => (
          <label key={x.id}>
            <input type="checkbox" value={x.id} name="roster" /> {x.name} ·{" "}
            {x.email}
          </label>
        ))}
      </fieldset>
      <small>
        Only selected students can see this class. For a private session, choose
        one student.
      </small>
    </>
  );
}
function invite(r: Listing) {
  const stamp = (v: number) =>
    new Date(v).toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const title = r.title.replace(/[\r\n]/g, " ").replace(/[\\,;]/g, "\\$&");
  download(
    "ApexJEE.ics",
    [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//ApexJEE//Classes//EN",
      "BEGIN:VEVENT",
      "UID:" + r.id + "@apexjee",
      "DTSTAMP:" + stamp(Date.now()),
      "DTSTART:" + stamp(r.starts),
      "DTEND:" + stamp(r.starts + r.minutes * 60000),
      "SUMMARY:" + title,
      "URL:" + location.origin + "/live/" + r.id,
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      "DESCRIPTION:Live maths class starts in 10 minutes",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ].join("\r\n"),
    "text/calendar",
  );
}
export function Listings({
  items,
  students,
  teacher,
}: {
  items: Listing[];
  students: Learner[];
  teacher: boolean;
}) {
  const [error, warn] = useState(""),
    [now, set] = useState(0);
  useEffect(() => {
    set(Date.now());
    const t = setInterval(() => set(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="schedule stack">
      <div className="between">
        <p>
          {teacher
            ? "Schedule lessons, manage your roster and review attendance."
            : "Your schedule, lesson notes and class recordings. All times are in India."}
        </p>
        {teacher && (
          <a className="btn" href="/teacher/toolkit?tab=Class">
            <CalendarPlus size={18} />
            Schedule a class
          </a>
        )}
      </div>
      {!!error && <p role="alert">{error}</p>}
      {!items.length && (
        <div className="card">
          <Radio />
          <h3>{teacher ? "Plan your first lesson" : "No classes yet"}</h3>
          <p>
            {teacher
              ? "Invite learners by selecting them when you schedule a class."
              : "Ask your teacher to add your student account to their class."}
          </p>
        </div>
      )}
      {items.map((x) => (
        <article className="card" key={x.id}>
          <div className="between">
            <span className="chip">
              {x.ended
                ? "Completed"
                : x.started
                  ? "In session"
                  : x.starts > now && x.starts - now < 600000
                    ? "Starting soon"
                    : "Scheduled"}
            </span>
            <small>
              {x.private ? "One to one" : "Group class"} · {x.count} enrolled
            </small>
          </div>
          <h3>
            <a href={"/live/" + x.id}>{x.title}</a>
          </h3>
          <div className="row">
            <Clock3 size={17} />
            {date(x.starts)} · {x.minutes} min
          </div>
          {x.text && <p>{x.text}</p>}
          {x.ended && (
            <p>
              {x.replays} recordings{" "}
              {!teacher && " · Attendance " + clock(x.seconds)}
            </p>
          )}
          <div className="row">
            <a className="btn" href={"/live/" + x.id}>
              {x.ended
                ? "Review lesson"
                : teacher
                  ? "Open studio"
                  : "Join class"}
              <ArrowRight size={16} />
            </a>
            {!x.ended && (
              <button className="btn-ghost" onClick={() => invite(x)}>
                <CalendarPlus size={16} />
                Calendar reminder
              </button>
            )}
          </div>
          {teacher && (
            <details>
              <summary>
                <Users size={16} /> Manage enrollment
              </summary>
              <div className="roster">
                {students.map((student) => {
                  const enrolled = x.roster.includes(student.id);
                  return (
                    <div className="between" key={student.id}>
                      <span>
                        {student.name} · {student.email}
                      </span>
                      <button
                        className="btn-ghost"
                        onClick={async () => {
                          if (
                            enrolled &&
                            !confirm(
                              "Remove access to this lesson and its replays?",
                            )
                          )
                            return;
                          try {
                            await request(x.id, "", {
                              act: enrolled ? "unenroll" : "enroll",
                              target: student.id,
                            });
                            location.reload();
                          } catch (e) {
                            warn(e.message);
                          }
                        }}
                      >
                        {enrolled ? "Unenroll" : "Enroll"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </details>
          )}
        </article>
      ))}
    </div>
  );
}
function CheckDevices() {
  const camera = useRef<HTMLVideoElement>(null),
    audio = useRef<AudioContext>(null),
    meter = useRef<HTMLMeterElement>(null);
  const devices = useRef<MediaStream[]>([]),
    [status, set] = useState(""),
    [testing, check] = useState("");
  const alive = useRef(true),
    generation = useRef(0);
  function clear() {
    devices.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    devices.current = [];
    if (audio.current) void audio.current.close();
    audio.current = null;
    if (camera.current) camera.current.srcObject = null;
    if (meter.current) meter.current.value = 0;
  }
  useEffect(
    () => () => {
      alive.current = false;
      clear();
    },
    [],
  );
  async function test(mic: boolean) {
    const turn = ++generation.current;
    clear();
    set("");
    const name = mic ? "microphone" : "camera";
    if (testing === name) {
      check("");
      return;
    }
    check(name);
    try {
      const stream = await navigator.mediaDevices.getUserMedia(
        mic ? { audio: true } : { video: true },
      );
      if (!alive.current || turn !== generation.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      devices.current.push(stream);
      if (mic) {
        const ctx = new AudioContext(),
          analyser = ctx.createAnalyser();
        audio.current = ctx;
        setTimeout(() => {
          if (audio.current === ctx && ctx.state !== "running")
            set(
              "Microphone connected. Audio level preview unavailable on this device.",
            );
        }, 1200);
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        function read() {
          if (audio.current !== ctx) return;
          analyser.getByteTimeDomainData(data);
          meter.current.value = Math.max(...data) - Math.min(...data);
          requestAnimationFrame(read);
        }
        read();
        set("Speak to check your input level.");
      } else camera.current.srcObject = stream;
    } catch {
      if (turn !== generation.current) return;
      clear();
      check("");
      set("Allow device access on HTTPS or localhost, then try again.");
    }
  }
  return (
    <div className="device-test">
      <div className="device-frame">
        <video
          hidden={testing !== "camera"}
          ref={camera}
          autoPlay
          playsInline
          muted
        />
        {testing !== "camera" && (
          <>
            <div className="device-icon">
              {testing === "microphone" ? <Mic /> : <Video />}
            </div>
            <b>{testing ? "Microphone test" : "Your camera is off"}</b>
            <meter hidden={testing !== "microphone"} ref={meter} max="100" />
          </>
        )}
      </div>
      <div className="row">
        <button className="btn-ghost" onClick={() => test(false)}>
          <Video size={16} />
          {testing === "camera" ? "Stop camera" : "Test camera"}
        </button>
        <button className="btn-ghost" onClick={() => test(true)}>
          <Mic size={16} />
          {testing === "microphone" ? "Stop mic" : "Test microphone"}
        </button>
      </div>
      <small>
        {status || "Private preview · Your devices are off when you enter."}
      </small>
    </div>
  );
}
export default function Lobby({
  room,
  teacher,
  userId,
  title,
  starts,
}: {
  room: string;
  teacher: boolean;
  userId: string;
  title: string;
  starts: number;
}) {
  const [state, set] = useState<State>(),
    [tab, identify] = useState(""),
    [error, warn] = useState(""),
    [low, save] = useState(false),
    [busy, wait] = useState(false);
  const open = useRef(false);
  const sync = useCallback(
    async (act?: string, extra: object = {}) => {
      try {
        const result = await request(
          room,
          "&tab=" + tab,
          act ? { act, tab, ...extra } : undefined,
        );
        if (result.warning) warn(result.warning);
        set((prev) =>
          !prev || result.serverTime >= prev.serverTime ? result : prev,
        );
        if (act === "join") open.current = true;
        if (
          act === "exit" ||
          result.ended ||
          result.removed ||
          result.replaced ||
          (!result.joined && !result.waiting)
        )
          open.current = false;
        return true;
      } catch (e) {
        warn(e.message);
        return false;
      }
    },
    [room, tab],
  );
  useEffect(() => {
    identify(crypto.randomUUID());
  }, []);
  useEffect(() => {
    if (!tab) return;
    let alive = true,
      lastBeat = 0,
      lastSuccess = Date.now(),
      t: ReturnType<typeof setTimeout>;
    async function poll() {
      const beat = open.current && Date.now() - lastBeat > 9000;
      const ok = await sync(beat ? "beat" : undefined);
      if (ok) lastSuccess = Date.now();
      if (beat) lastBeat = Date.now();
      if (!ok && Date.now() - lastSuccess > 20000) {
        open.current = false;
        set(undefined);
      }
      if (alive) t = setTimeout(poll, open.current ? 1800 : 4000);
    }
    function exit() {
      if (open.current)
        void request(room, "", { act: "exit", tab }).catch(() => {});
    }
    poll();
    window.addEventListener("pagehide", exit);
    return () => {
      alive = false;
      clearTimeout(t);
      exit();
      window.removeEventListener("pagehide", exit);
    };
  }, [tab, sync, room]);
  const s: Session = {
    room,
    teacher,
    userId,
    title,
    tab,
    state,
    act: async (act, data) => {
      warn("");
      return sync(act, data);
    },
    warn,
  };
  return (
    <div className="class-studio">
      {state?.parent && !state.joined && (
        <a className="btn" href={"/live/" + state.parent}>
          Return to main class
        </a>
      )}
      {error && (
        <div role="alert" className="between">
          {error}
          <button onClick={() => warn("")}>Dismiss</button>
        </div>
      )}
      {!state ? (
        <p>Connecting to the classroom…</p>
      ) : state.ended ? (
        <>
          <div className="between">
            <h2>{title}</h2>
            <span className="chip">Completed</span>
          </div>
          <div className="split">
            <div className="card">
              <Replays s={s} />
            </div>
            <div className="stack">
              {teacher ? (
                <div className="card">
                  <People s={s} />
                </div>
              ) : (
                <b>Your attendance · {clock(state.seconds)}</b>
              )}
              <div className="card">
                <Doubts s={s} />
                <Quiz s={s} />
              </div>
            </div>
          </div>
        </>
      ) : state.joined ? (
        <Board
          {...{ room, teacher, userId }}
          session={s}
          low={low}
          setLow={save}
        />
      ) : (
        <div className="lobby card">
          {!state.waiting && <CheckDevices />}
          <div className="stack">
            <small>{date(starts)}</small>
            <h2>{title}</h2>
            {state.waiting ? (
              <>
                <b>Waiting for the teacher to admit you…</b>
                <button onClick={() => sync("exit")}>Cancel request</button>
              </>
            ) : (
              <>
                <p>
                  {state.removed
                    ? "The teacher removed you from this class."
                    : !teacher && state.locked
                      ? "The room is locked."
                      : !teacher && !state.started
                        ? "Waiting for your teacher to start. This page updates automatically."
                        : "Attendance starts when you enter. The teacher can record their own board, voice, camera and shared screen. Only enrolled learners and the teacher can access replays."}
                </p>
                {state.replaced && (
                  <small>Joining here will replace your other session.</small>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={low}
                    onChange={(e) => save(e.target.checked)}
                  />{" "}
                  Low data · Reduce outgoing video quality
                </label>
                <button
                  disabled={
                    busy ||
                    state.removed ||
                    (!teacher && (state.locked || !state.started))
                  }
                  onClick={async () => {
                    wait(true);
                    await s.act("join");
                    wait(false);
                  }}
                >
                  {teacher
                    ? state.started
                      ? "Enter studio"
                      : "Start class"
                    : "Join class"}
                  <ArrowRight size={18} />
                </button>
              </>
            )}
            <a className="accent" href="/live">
              All classes
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
