"use client";
import { useEffect, useState } from "react";
import { Bell, Download } from "lucide-react";
import type { Props } from "./Hub";
export function Register() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const capture = (e: Event) => {
      e.preventDefault();
      (window as any).apexInstall = e;
    };
    window.addEventListener("beforeinstallprompt", capture);
    navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => window.removeEventListener("beforeinstallprompt", capture);
  }, []);
  return null;
}
export default function Device({
  d,
  send,
  busy,
  compact = false,
}: Props & { compact?: boolean }) {
  const [message, tell] = useState(""),
    [on, toggle] = useState(false),
    [enabled, enable] = useState(false);
  const w = typeof window !== "undefined" ? (window as any) : null;
  useEffect(() => {
    if (!navigator.serviceWorker) return;
    const received = (e: MessageEvent) => {
      if (e.data === "apex-test-received")
        tell("Test alert received on this device.");
    };
    navigator.serviceWorker.addEventListener("message", received);
    const cleanup = () =>
      navigator.serviceWorker.removeEventListener("message", received);
    navigator.serviceWorker.ready
      .then(async (s) => {
        const sub = await s.pushManager?.getSubscription();
        if (!sub) return;
        const r = await fetch("/api/learn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "pushStatus", device: sub.toJSON() }),
        });
        if (r.ok) toggle(!!(await r.json()).registered);
      })
      .catch(() => {});
    if (compact) return cleanup;
    enable(localStorage.getItem("apex-owner") === d.owner);
    const script = document.createElement("script");
    script.src = "/notes.js";
    if (!w.notes) document.body.appendChild(script);
    return cleanup;
  }, []);
  async function test() {
    try {
      const sub = await (
        await navigator.serviceWorker.ready
      ).pushManager.getSubscription();
      if (!sub) {
        toggle(false);
        tell("Enable alerts again on this device.");
        return;
      }
      tell("Sending test. Check your device notifications for confirmation.");
      const result = await send({ action: "testPush", device: sub.toJSON() });
      if (!result) tell("Test could not be sent.");
      if (result?.expired) {
        await sub.unsubscribe();
        toggle(false);
        tell("This subscription expired. Enable alerts again.");
      } else if (result?.sent)
        tell((old) =>
          old.startsWith("Test alert received")
            ? old
            : "Push service accepted the test. Waiting for device confirmation.",
        );
    } catch {
      tell("Couldn't check the subscription. Re-enable alerts and try again.");
    }
  }
  async function change() {
    try {
      if (!("PushManager" in window) || !navigator.serviceWorker) throw Error();
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub && on) {
        await send({ action: "unsubscribe", device: sub.toJSON() });
        await sub.unsubscribe();
        toggle(false);
        tell("Push notifications off.");
      } else {
        if ((await Notification.requestPermission()) !== "granted") {
          tell(
            "Notifications are blocked. Change browser permissions to enable them.",
          );
          return;
        }
        const data = await send({ action: "pushKey" });
        if (!data) return;
        if (sub) await sub.unsubscribe();
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: data.key,
        });
        if (await send({ action: "subscribe", device: sub.toJSON() })) {
          toggle(true);
          tell("Class and homework alerts enabled.");
        } else await sub.unsubscribe();
      }
    } catch {
      tell(
        "Push needs a supported browser and permission. On iOS, install the app first.",
      );
    }
  }
  return (
    <div className="card stack no-print">
      <div className="between">
        <b>ApexJEE on your device</b>
        <div className="row">
          <button
            className="btn-ghost"
            onClick={async () => {
              if (w.apexInstall) {
                await w.apexInstall.prompt();
                w.apexInstall = null;
              } else
                tell(
                  "Use your browser’s Install app or Share → Add to Home Screen option.",
                );
            }}
          >
            <Download size={16} />
            Install app
          </button>
          {on && (
            <button disabled={busy} onClick={test}>
              Send test alert
            </button>
          )}
          {d.role !== "parent" && (
            <button className="btn-ghost" disabled={busy} onClick={change}>
              <Bell size={16} />
              {on ? "Disable alerts" : "Enable alerts"}
            </button>
          )}
        </div>
      </div>
      {message && <small role="status">{message}</small>}
      {!compact && (
        <>
          <a className="accent" href="/offline.html">
            Open offline formula sheet and notes ↗
          </a>
          <p>
            Offline notes stay readable on this device. Enable only on a
            personal device. New notes sync when connected on supported
            browsers, or use Sync now.
          </p>
          <label>
            <input
              type="checkbox"
              checked={enabled}
              onChange={async (e) => {
                if (!w.notes || !navigator.serviceWorker)
                  return tell("Offline storage is unavailable. Try reloading.");
                const value = e.target.checked;
                if (
                  localStorage.getItem("apex-owner") &&
                  localStorage.getItem("apex-owner") !== d.owner
                )
                  return tell(
                    "Clear the previous notebook on the offline page first.",
                  );
                if (value) {
                  localStorage.setItem("apex-owner", d.owner);
                  for (const n of d.notes)
                    await w.notes("save", { ...n, owner: d.owner });
                } else {
                  if (
                    !confirm(
                      "Remove the local copies, including unsynced notes?",
                    )
                  )
                    return;
                  localStorage.removeItem("apex-owner");
                  await w.notes("clear");
                }
                enable(value);
              }}
            />{" "}
            Save my notebook offline
          </label>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget,
                text = String(new FormData(f).get("text"));
              try {
                if (enabled) {
                  await w.queueNote(text, d.owner);
                  tell(
                    "Saved to this device. Open the offline notebook to review.",
                  );
                  if (navigator.onLine) location.reload();
                } else if (
                  !(await send({
                    action: "note",
                    id: crypto.randomUUID(),
                    owner: d.owner,
                    text,
                  }))
                )
                  return;
                f.reset();
              } catch (e) {
                tell(e.message);
              }
            }}
          >
            <textarea
              name="text"
              aria-label="New note"
              maxLength={2400}
              required
              placeholder="Save a formula, method or a reminder…"
            />
            <button>Save note</button>
          </form>
          {enabled && (
            <button
              className="btn-ghost"
              onClick={async () => {
                try {
                  await w.syncNotes();
                  location.reload();
                } catch (e) {
                  tell(e.message);
                }
              }}
            >
              Sync now
            </button>
          )}
          {d.notes.map((n) => (
            <div key={n.id}>
              <p style={{ whiteSpace: "pre-wrap" }}>{n.text}</p>
              <button
                className="btn-ghost"
                disabled={busy}
                onClick={async () => {
                  if ((await send({ action: "dropNote", id: n.id })) && enabled)
                    await w.notes("delete", n.id);
                }}
              >
                Delete note
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
