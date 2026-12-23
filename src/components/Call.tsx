"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  PhoneOff,
} from "lucide-react";

const slots = ["mic", "camera", "screen"] as const;
type Slot = (typeof slots)[number];
type Tracks = Partial<Record<Slot, MediaStreamTrack>>;
type Person = { id: string; name: string } & Record<Slot, boolean>;
type Post = (kind: string, text?: string, extra?: object) => Promise<boolean>;
type Peer = {
  pc: RTCPeerConnection;
  senders: RTCRtpSender[];
  tracks: Tracks;
  incoming: Promise<void>;
  candidates: RTCIceCandidateInit[];
  noRoute?: boolean;
  delayed?: boolean;
  timeout?: ReturnType<typeof setTimeout>;
};
function Media({
  track,
  label,
  audio = false,
}: {
  track: MediaStreamTrack;
  label: string;
  audio?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const el = ref.current;
    el.srcObject = new MediaStream([track]);
    el.play()
      .then(() => setBlocked(false))
      .catch(() => setBlocked(true));
    return () => {
      el.srcObject = null;
    };
  }, [track]);
  return (
    <>
      <video
        ref={ref}
        aria-label={label}
        hidden={audio}
        muted={!audio}
        playsInline
        autoPlay
        controls={label === "Shared screen"}
      />
      {blocked && (
        <button
          onClick={async () => {
            await ref.current.play();
            setBlocked(false);
          }}
        >
          Play {label}
        </button>
      )}
    </>
  );
}

export function useCall(
  post: Post,
  teacher: boolean,
  warn: (text: string) => void,
) {
  const self = useRef(""),
    ice = useRef<RTCIceServer[]>([]),
    peers = useRef(new Map<string, Peer>()),
    local = useRef<Tracks>({});
  const [people, setPeople] = useState<Person[]>([]);
  const [retry, rejoin] = useState(0);
  const [busy, setBusy] = useState(false);
  const [, render] = useState(0);
  const refresh = useCallback(() => render((x) => x + 1), []);
  const disconnect = useCallback(() => {
    const from = self.current;
    self.current = "";
    if (from) void post("leave", "", { from });
    for (const p of peers.current.values()) {
      clearTimeout(p.timeout);
      p.pc.close();
    }
    peers.current.clear();
    Object.values(local.current).forEach((t) => t.stop());
    local.current = {};
    setPeople([]);
  }, [post]);
  useEffect(() => {
    window.addEventListener("pagehide", disconnect);
    return () => window.removeEventListener("pagehide", disconnect);
  }, [disconnect]);

  const receive = useCallback(
    (m: any) => {
      if (m.kind === "welcome") {
        disconnect();
        self.current = m.id;
        ice.current = m.iceServers;
        return;
      }
      const from = self.current;
      if (!from) return;
      if (typeof RTCPeerConnection === "undefined") {
        warn("This browser does not support WebRTC.");
        return;
      }
      function create(id: string) {
        const pc = new RTCPeerConnection({ iceServers: ice.current });
        const p: Peer = {
          pc,
          senders: [],
          tracks: {},
          incoming: Promise.resolve(),
          candidates: [],
        };
        peers.current.set(id, p);
        const signal = (data: object) =>
          post("signal", JSON.stringify(data), { from, target: id });
        const caller = from < id;
        pc.onicecandidate = (e) => {
          if (e.candidate) void signal({ candidate: e.candidate });
        };
        function checkConnection() {
          clearTimeout(p.timeout);
          p.noRoute =
            pc.iceGatheringState === "complete" &&
            pc.connectionState !== "connected" &&
            !pc.localDescription?.sdp.includes("a=candidate:");
          p.delayed = p.noRoute || pc.connectionState === "failed";
          if (!p.delayed && !["connected", "closed"].includes(pc.connectionState)) {
            p.timeout = setTimeout(() => {
              p.delayed = true;
              refresh();
            }, 12000);
          }
          refresh();
        }
        pc.onconnectionstatechange = checkConnection;
        pc.onicegatheringstatechange = checkConnection;
        checkConnection();
        pc.ontrack = (e) => {
          const slot = slots[pc.getTransceivers().indexOf(e.transceiver)];
          if (slot) {
            p.tracks[slot] = e.track;
            refresh();
          }
        };
        // The lower connection ID makes the only offer. Both ends reserve the
        // same three slots so device toggles never need another negotiation.
        if (caller) {
          p.senders = slots.map(
            (slot) =>
              pc.addTransceiver(slot === "mic" ? "audio" : "video", {
                direction: "sendrecv",
              }).sender,
          );
        }
        async function describe() {
          await pc.setLocalDescription();
          await signal({ description: pc.localDescription });
        }
        async function attach() {
          await Promise.all(
            p.senders.map((sender, i) =>
              sender.replaceTrack(local.current[slots[i]] || null),
            ),
          );
        }
        const failed = () => {
          if (pc.signalingState !== "closed")
            warn("Unable to establish media. Rejoin the classroom.");
        };
        if (caller) p.incoming = attach().then(describe).catch(failed);
        return Object.assign(p, {
          handle: (text: string) => {
            p.incoming = p.incoming
              .then(async () => {
                const { description, candidate } = JSON.parse(text);
                if (candidate) {
                  if (pc.remoteDescription) await pc.addIceCandidate(candidate);
                  else p.candidates.push(candidate);
                } else if (
                  description?.type === (caller ? "answer" : "offer")
                ) {
                  await pc.setRemoteDescription(description);
                  if (!caller) {
                    p.senders = pc.getTransceivers().map((t) => {
                      t.direction = "sendrecv";
                      return t.sender;
                    });
                    await attach();
                    await describe();
                  }
                  for (const c of p.candidates.splice(0))
                    await pc.addIceCandidate(c);
                }
              })
              .catch(failed);
          },
        });
      }
      if (m.kind === "roster") {
        const others: Person[] = m.peers.filter((x: Person) => x.id !== from);
        for (const [id, p] of peers.current)
          if (!others.some((x) => x.id === id)) {
            clearTimeout(p.timeout);
            p.pc.close();
            peers.current.delete(id);
          }
        for (const x of others) if (!peers.current.has(x.id)) create(x.id);
        setPeople(others);
      }
      if (m.kind === "signal") {
        const p = peers.current.get(m.from) as ReturnType<typeof create>;
        p?.handle(m.text);
      }
    },
    [disconnect, post, refresh],
  );

  async function change(slot: Slot, track?: MediaStreamTrack) {
    const from = self.current;
    const prior = local.current[slot];
    if (prior) {
      prior.onended = null;
      prior.stop();
      delete local.current[slot];
    }
    if (track) {
      local.current[slot] = track;
      track.onended = () => {
        if (local.current[slot] === track) void change(slot);
      };
    }
    refresh();
    const ok = await post("media", "", {
      from,
      mic: !!local.current.mic,
      camera: !!local.current.camera,
      screen: !!local.current.screen,
    });
    if (from !== self.current || local.current[slot] !== track) return;
    if (!ok && track) {
      track.stop();
      delete local.current[slot];
      refresh();
      return;
    }
    await Promise.all(
      Array.from(peers.current.values(), async (p) => {
        const sender = p.senders[slots.indexOf(slot)];
        if (sender) await sender.replaceTrack(track || null);
      }),
    );
  }
  async function toggle(slot: Slot) {
    const id = self.current;
    warn("");
    setBusy(true);
    try {
      if (local.current[slot]) {
        await change(slot);
        return;
      }
      const stream =
        slot === "screen"
          ? await navigator.mediaDevices.getDisplayMedia({
              video: {
                frameRate: { ideal: 30, max: 30 },
                width: { ideal: 1920 },
                height: { ideal: 1080 },
              },
              audio: false,
            })
          : await navigator.mediaDevices.getUserMedia(
              slot === "mic"
                ? {
                    audio: {
                      echoCancellation: true,
                      noiseSuppression: true,
                      autoGainControl: true,
                    },
                  }
                : {
                    video: {
                      width: { ideal: 640 },
                      height: { ideal: 360 },
                      frameRate: { ideal: 24 },
                    },
                  },
            );
      const track = stream.getTracks()[0];
      if (self.current !== id) {
        track.stop();
        return;
      }
      if (slot === "screen") track.contentHint = "motion";
      await change(slot, track);
    } catch {
      warn(
        "Could not start " +
          slot +
          ". Check device access and browser permissions on HTTPS or localhost.",
      );
    } finally {
      setBusy(false);
    }
  }
  const tracks = local.current;
  const ready = !!self.current && !busy;
  const noRoute = people.some((x) => peers.current.get(x.id)?.noRoute);
  const hasRelay = ice.current.some((server) =>
    [server.urls].flat().some((url) => /^turns?:/i.test(url)),
  );
  const panel = (
    <div className="call">
      <div className="row">
        <button
          className={tracks.mic ? "" : "btn-ghost"}
          disabled={!ready}
          onClick={() => toggle("mic")}
        >
          {tracks.mic ? <Mic size={17} /> : <MicOff size={17} />}
          {tracks.mic ? "Mute" : "Unmute"}
        </button>
        <button
          className={tracks.camera ? "" : "btn-ghost"}
          disabled={!ready}
          onClick={() => toggle("camera")}
        >
          {tracks.camera ? <Video size={17} /> : <VideoOff size={17} />}
          {tracks.camera ? "Camera off" : "Camera on"}
        </button>
        {teacher && (
          <button disabled={!ready} onClick={() => toggle("screen")}>
            <MonitorUp size={17} />
            {tracks.screen ? "Stop sharing" : "Share screen"}
          </button>
        )}
        <a href="/live" className="btn btn-ghost" onClick={disconnect}>
          <PhoneOff size={16} />
          Leave
        </a>
      </div>
      <small>
        {people.length + 1} in room · {tracks.mic ? "Mic on" : "Mic off"} ·{" "}
        {tracks.camera ? "Camera on" : "Camera off"}
      </small>
      {people.some((x) => peers.current.get(x.id)?.delayed) && (
        <div role="alert">
          <p>
            {noRoute
              ? hasRelay
                ? "No media connection is available. Check the network and TURN relay."
                : "No media connection is available. Try another network or ask the administrator to configure a TURN relay."
              : "Media could not connect to everyone. A restricted network may require a TURN relay."}{" "}
            You can still use chat and the whiteboard. Retrying turns your devices off.
          </p>
          <button
            onClick={() => {
              disconnect();
              warn("");
              rejoin((n) => n + 1);
            }}
          >
            Retry connection
          </button>
        </div>
      )}
      <div className="tiles">
        {tracks.camera && (
          <figure>
            <Media track={tracks.camera} label="Your camera" />
            <figcaption>You</figcaption>
          </figure>
        )}
        {people.map((x) => {
          const p = peers.current.get(x.id);
          if (!p) return null;
          return (
            <figure key={x.id}>
              {x.camera && p.tracks.camera && (
                <Media track={p.tracks.camera} label={x.name + " camera"} />
              )}
              {x.mic && p.tracks.mic && (
                <Media track={p.tracks.mic} label={x.name + " audio"} audio />
              )}
              <figcaption>
                {x.name} ·{" "}
                {p.pc.connectionState === "connected"
                  ? x.mic
                    ? "Mic on"
                    : "Muted"
                  : p.delayed
                    ? "Unavailable"
                    : "Connecting…"}
              </figcaption>
            </figure>
          );
        })}
      </div>
      {tracks.screen && <Media track={tracks.screen} label="Your screen" />}
      {people.map((x) => {
        const track = peers.current.get(x.id)?.tracks.screen;
        return x.screen && track ? (
          <Media key={x.id} track={track} label="Shared screen" />
        ) : null;
      })}
    </div>
  );
  return { panel, receive, disconnect, retry };
}
