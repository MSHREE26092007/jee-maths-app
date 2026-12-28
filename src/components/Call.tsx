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

import { connectConference } from "./live/Conference";
import type { Session } from "./live/client";
const slots = ["mic", "camera", "screen"] as const;
type Slot = (typeof slots)[number];
type Tracks = Partial<Record<Slot, MediaStreamTrack>>;
type Person = {
  id: string;
  userId: string;
  teacher: boolean;
  name: string;
} & Record<Slot, boolean>;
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
  session?: Session,
  low = false,
) {
  const room = session?.room,
    tab = session?.tab,
    sfu = !!session?.state.conference;
  const bridge = useRef<Awaited<ReturnType<typeof connectConference>>>(null);
  const [offline, setOffline] = useState(false),
    [spotlight, focus] = useState(true);
  const canSpeak = !session || session.state.canSpeak;
  const lowRef = useRef(low);
  lowRef.current = low;
  useEffect(() => {
    bridge.current?.bandwidth(low);
  }, [low]);
  const allowed = useRef(canSpeak);
  allowed.current = canSpeak;
  const self = useRef(""),
    ice = useRef<RTCIceServer[]>([]),
    peers = useRef(new Map<string, Peer>()),
    local = useRef<Tracks>({});
  const [people, setPeople] = useState<Person[]>([]);
  const [retry, rejoin] = useState(0);
  const [busy, setBusy] = useState(false);
  const [, render] = useState(0);
  const refresh = useCallback(() => render((x) => x + 1), []);
  useEffect(() => {
    if (!sfu) return;
    let dead = false;
    setOffline(false);
    connectConference(room, tab, refresh, () => {
      if (!dead) setOffline(true);
    })
      .then((c) => {
        if (dead) {
          c.close();
          return;
        }
        bridge.current = c;
        c.bandwidth(lowRef.current);
        refresh();
      })
      .catch(() => {
        if (!dead) setOffline(true);
      });
    return () => {
      dead = true;
      bridge.current?.close();
      bridge.current = null;
    };
  }, [room, tab, sfu, refresh, retry]);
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
        refresh();
        return;
      }
      const from = self.current;
      if (!from) return;
      if (sfu) {
        if (m.kind === "roster")
          setPeople(m.peers.filter((x: Person) => x.id !== from));
        return;
      }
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
          if (
            !p.delayed &&
            !["connected", "closed"].includes(pc.connectionState)
          ) {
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
    [disconnect, post, refresh, sfu],
  );

  async function change(slot: Slot, track?: MediaStreamTrack) {
    const from = self.current;
    const prior = local.current[slot];
    if (prior) {
      prior.onended = null;
      prior.stop();
      delete local.current[slot];
    }
    if (slot === "mic" && track && !allowed.current) {
      track.stop();
      return;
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
    if (sfu) {
      try {
        await bridge.current?.change(slot, track);
      } catch {
        if (track) {
          track.stop();
          delete local.current[slot];
          refresh();
          void change(slot);
        }
        warn("Unable to publish this device. Check your class permissions.");
      }
      return;
    }
    await Promise.all(
      Array.from(peers.current.values(), async (p) => {
        const sender = p.senders[slots.indexOf(slot)];
        if (sender) await sender.replaceTrack(track || null);
      }),
    );
  }
  useEffect(() => {
    if (!canSpeak && local.current.mic) void change("mic");
  }, [canSpeak]);
  useEffect(() => {
    const video = local.current.camera;
    if (video)
      void video
        .applyConstraints({
          width: { ideal: low ? 320 : 640 },
          height: { ideal: low ? 180 : 360 },
          frameRate: { ideal: low ? 8 : 24 },
        })
        .catch(() => warn("Camera quality could not be adjusted."));
  }, [low]);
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
                frameRate: { ideal: low ? 5 : 24, max: low ? 8 : 30 },
                width: { ideal: low ? 800 : 1920 },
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
                      width: { ideal: low ? 320 : 640 },
                      height: { ideal: low ? 180 : 360 },
                      frameRate: { ideal: low ? 8 : 24 },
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
  const ready =
    !!self.current && !busy && (!sfu || (!!bridge.current && !offline));
  const noRoute = people.some((x) => peers.current.get(x.id)?.noRoute);
  const hasRelay = ice.current.some((server) =>
    [server.urls].flat().some((url) => /^turns?:/i.test(url)),
  );
  const panel = (
    <div className="call">
      <div className="row call-controls">
        <button
          className={tracks.mic ? "" : "btn-ghost"}
          aria-label={tracks.mic ? "Mute" : "Unmute"}
          disabled={!ready || !canSpeak}
          title={
            canSpeak ? "Toggle mic" : "Raise your hand for speaking permission"
          }
          onClick={() => toggle("mic")}
        >
          {tracks.mic ? <Mic size={17} /> : <MicOff size={17} />}
          {tracks.mic ? "Mute" : "Unmute"}
        </button>
        <button
          className={tracks.camera ? "" : "btn-ghost"}
          disabled={!ready}
          aria-label={tracks.camera ? "Camera off" : "Camera on"}
          onClick={() => toggle("camera")}
        >
          {tracks.camera ? <Video size={17} /> : <VideoOff size={17} />}
          {tracks.camera ? "Camera off" : "Camera on"}
        </button>
        {teacher && (
          <button
            aria-label={tracks.screen ? "Stop sharing" : "Share screen"}
            disabled={!ready}
            onClick={() => toggle("screen")}
          >
            <MonitorUp size={17} />
            {tracks.screen ? "Stop sharing" : "Share screen"}
          </button>
        )}
        <button className="btn-ghost" onClick={() => focus(!spotlight)}>
          {spotlight ? "Grid" : "Spotlight"}
        </button>
        <button
          className="btn-ghost mobile-panel"
          onClick={(e) =>
            e.currentTarget
              .closest(".lesson")
              ?.querySelector(".side")
              ?.scrollIntoView({ block: "start", behavior: "smooth" })
          }
        >
          Panel
        </button>
        <a
          href="/live"
          className="btn btn-ghost"
          aria-label="Leave"
          onClick={disconnect}
        >
          <PhoneOff size={16} />
          Leave
        </a>
      </div>
      <small>
        {sfu ? (bridge.current ? "LiveKit · " : "Connecting media · ") : ""}
        {people.length + 1} in room · {tracks.mic ? "Mic on" : "Mic off"} ·{" "}
        {tracks.camera ? "Camera on" : "Camera off"}
      </small>
      {!canSpeak && (
        <p className="permission">Raise your hand to request the microphone.</p>
      )}
      {(offline || people.some((x) => peers.current.get(x.id)?.delayed)) && (
        <div role="alert">
          <p>
            {offline
              ? "LiveKit could not connect. Check the media server."
              : noRoute
                ? hasRelay
                  ? "No media connection is available. Check the network and TURN relay."
                  : "No media connection is available. Try another network or ask the administrator to configure a TURN relay."
                : "Media could not connect to everyone. A restricted network may require a TURN relay."}{" "}
            You can still use chat and the whiteboard. Retrying turns your
            devices off.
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
      <div className={"tiles" + (spotlight ? " spotlight" : "")}>
        {tracks.camera && (
          <figure className={teacher ? "faculty" : ""}>
            <Media track={tracks.camera} label="Your camera" />
            <figcaption>You</figcaption>
          </figure>
        )}
        {people.map((x) => {
          const p = peers.current.get(x.id);
          const remote = sfu
            ? bridge.current?.participant(x.userId)
            : p?.tracks;
          const hear =
            x.teacher || !session || session.state.speakers.includes(x.userId);
          const connected = sfu
            ? !!remote
            : p?.pc.connectionState === "connected";
          return (
            <figure key={x.id} className={x.teacher ? "faculty" : ""}>
              {x.camera && remote?.camera && (
                <Media track={remote.camera} label={x.name + " camera"} />
              )}
              {hear && x.mic && remote?.mic && (
                <Media track={remote.mic} label={x.name + " audio"} audio />
              )}
              <figcaption>
                {x.name}
                {x.teacher ? " · Teacher" : ""} ·{" "}
                {connected
                  ? x.mic && hear
                    ? "Mic on"
                    : "Muted"
                  : p?.delayed
                    ? "Unavailable"
                    : "Connecting…"}
              </figcaption>
            </figure>
          );
        })}
      </div>
      {tracks.screen && <Media track={tracks.screen} label="Your screen" />}
      {people.map((x) => {
        const track = sfu
          ? bridge.current?.participant(x.userId)?.screen
          : peers.current.get(x.id)?.tracks.screen;
        return x.screen && track ? (
          <Media key={x.id} track={track} label="Shared screen" />
        ) : null;
      })}
    </div>
  );
  return { panel, receive, disconnect, retry, local };
}
