import { useEffect, useRef, useState, RefObject } from "react";
import { Circle, Square } from "lucide-react";
import { type Session, clock, request, upload } from "./client";
import type { Tracks } from "./Conference";

type Capture = { stop: () => void; started: number };
export function Recorder({
  s,
  local,
  clean,
}: {
  s: Session;
  local: RefObject<Tracks>;
  clean: RefObject<HTMLCanvasElement>;
}) {
  const capture = useRef<Capture>(null),
    mounted = useRef(true);
  const [phase, set] = useState("Record"),
    [seconds, tick] = useState(0);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (capture.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => {
      mounted.current = false;
      window.removeEventListener("beforeunload", guard);
      capture.current?.stop();
    };
  }, []);
  async function start() {
    if (capture.current || phase !== "Record") return;
    const mime =
      typeof MediaRecorder !== "undefined" &&
      ["video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    if (!mime || !window.AudioContext) {
      s.warn("Recording requires a browser with MediaRecorder and Web Audio.");
      return;
    }
    if (
      !confirm(
        "I consent to recording my board, microphone, camera and any screen I share for enrolled learners. I have permission to share this material. Share only the teaching window. A shared screen can reveal student information. Replays stay available until I delete them.",
      )
    )
      return;
    set("Starting…");
    s.warn("");
    let id: string,
      cleanup = () => {};
    try {
      const audio = new AudioContext(),
        mix = audio.createMediaStreamDestination();
      cleanup = () => {
        void audio.close();
      };
      // An input-only device may never resolve resume() without an audio output sink.
      await Promise.race([
        audio.resume().catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 1250)),
      ]);
      const mixing = audio.state === "running",
        direct = local.current.mic;
      if (!mixing)
        s.warn(
          direct
            ? "Direct microphone capture. Changing the mic will stop this recording."
            : "Recording without sound. Unmute before starting to include your voice.",
        );
      const frame = document.createElement("canvas");
      frame.width = 1152;
      frame.height = 640;
      const ctx = frame.getContext("2d"),
        stream = frame.captureStream(12);
      if (mixing) stream.addTrack(mix.stream.getAudioTracks()[0]);
      else if (direct) stream.addTrack(direct.clone());
      cleanup = () => {
        stream.getTracks().forEach((t) => t.stop());
        void audio.close();
      };
      const recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: 920000,
        audioBitsPerSecond: 64000,
      });
      const camera = document.createElement("video"),
        screen = document.createElement("video");
      let mic: MediaStreamAudioSourceNode,
        micTrack: MediaStreamTrack,
        timer: ReturnType<typeof setInterval>;
      const video = (el: HTMLVideoElement, track: MediaStreamTrack) => {
        if (!track) {
          el.srcObject = null;
          return false;
        }
        if ((el.srcObject as MediaStream)?.getTracks()[0] !== track) {
          el.muted = true;
          el.playsInline = true;
          el.srcObject = new MediaStream([track]);
          void el.play().catch(() => {});
          return false;
        }
        return el.readyState >= 2 && !!el.videoWidth;
      };
      cleanup = () => {
        clearInterval(timer);
        camera.srcObject = screen.srcObject = null;
        stream.getTracks().forEach((t) => t.stop());
        void audio.close();
      };
      id = (
        await request(s.room, "", {
          act: "record",
          tab: s.tab,
          mime,
          consent: true,
        })
      ).id;
      if (!mounted.current) throw Error("Room closed");
      let queue = Promise.resolve(),
        index = 0,
        failed = false;
      const started = Date.now();
      function stop() {
        if (recorder.state !== "inactive") {
          set("Saving…");
          recorder.stop();
        }
      }
      function draw() {
        tick(Math.floor((Date.now() - started) / 1000));
        const devices = local.current;
        if (!mixing && direct !== devices.mic) {
          stop();
          return;
        }
        if (mixing && micTrack !== devices.mic) {
          mic?.disconnect();
          micTrack = devices.mic;
          if (micTrack) {
            mic = audio.createMediaStreamSource(new MediaStream([micTrack]));
            mic.connect(mix);
          }
        }
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 1152, 640);
        if (video(screen, devices.screen)) {
          const scale = Math.min(
              1152 / screen.videoWidth,
              640 / screen.videoHeight,
            ),
            w = screen.videoWidth * scale,
            h = screen.videoHeight * scale;
          ctx.drawImage(screen, (1152 - w) / 2, (640 - h) / 2, w, h);
        } else if (clean.current) ctx.drawImage(clean.current, 0, 0, 1152, 640);
        if (video(camera, devices.camera))
          ctx.drawImage(camera, 925, 506, 212, 120);
      }
      recorder.ondataavailable = (e) => {
        if (!e.data.size) return;
        queue = queue
          .then(async () => {
            if (failed) return;
            for (let p = 0; p < e.data.size; p += 1000000) {
              await upload(
                s,
                e.data.slice(p, p + 1000000),
                "&record=" + id + "&index=" + index,
              );
              index++;
            }
          })
          .catch(() => {
            failed = true;
            stop();
          });
      };
      recorder.onerror = () => {
        failed = true;
        stop();
      };
      recorder.onstop = async () => {
        cleanup();
        await queue;
        try {
          if (failed || !index)
            throw Error(
              "Recording interrupted. Check storage and remove the incomplete upload.",
            );
          await request(s.room, "", {
            act: "finish",
            tab: s.tab,
            id,
            parts: index,
          });
        } catch (e) {
          s.warn(e.message);
        } finally {
          capture.current = null;
          set("Record");
          tick(0);
        }
      };
      draw();
      timer = setInterval(draw, 84);
      recorder.start(1800);
      capture.current = { stop, started };
      set("Stop recording");
    } catch (e) {
      cleanup();
      if (id)
        await request(s.room, "", { act: "delete", id, tab: s.tab }).catch(
          () => {},
        );
      set("Record");
      s.warn(e.message || "Could not start recording");
    }
  }
  return (
    <button
      className={capture.current ? "danger" : "btn-ghost"}
      disabled={
        phase === "Saving…" ||
        phase === "Starting…" ||
        (phase === "Record" && s.state.recording)
      }
      onClick={() => (capture.current ? capture.current.stop() : start())}
    >
      {capture.current ? (
        <Square size={15} />
      ) : (
        <Circle size={15} color="#e54c56" fill="#e54c56" />
      )}
      {phase} {capture.current && clock(seconds)}
    </button>
  );
}
