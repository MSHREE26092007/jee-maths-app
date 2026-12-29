"use client";
import { useState, useEffect } from "react";

export default function SenderSetup() {
  const [pending, setPending] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, tell] = useState("");
  async function check(body?: { action: string; code?: string }) {
    setBusy(true);
    tell("");
    try {
      const res = await fetch(
        "/api/account/sender",
        body
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : { cache: "no-store" },
      );
      const result = await res.json();
      if (!res.ok) {
        tell(result.error || "Please try again.");
        return;
      }
      setPending(result.pending);
      if (result.sent)
        tell(
          "Check the owner inbox. AgentMail may keep the original code valid for 24 hours.",
        );
    } catch {
      tell("Unable to reach AgentMail. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void check();
  }, []);
  if (pending === false)
    return (
      <p role="status">
        AgentMail is active for verification and password recovery.
      </p>
    );
  if (pending === null)
    return <p role="status">{message || "Checking email delivery…"}</p>;
  return (
    <form
      method="post"
      className="card stack account-form"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const code = String(new FormData(form).get("senderCode") || "");
        form.reset();
        void check({ action: "verify", code });
      }}
    >
      <small>ONE-TIME SETUP</small>
      <h2>Enable student emails</h2>
      <p>
        AgentMail currently sends only to the owner. Enter the six-digit code
        AgentMail emailed you for the ApexJEE sender. This code is valid for 24
        hours.
      </p>
      <label>
        AgentMail sender code
        <input
          name="senderCode"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          required
        />
      </label>
      {message && <p role="status">{message}</p>}
      <button disabled={busy}>Enable student emails</button>
      <button
        className="btn-ghost"
        type="button"
        disabled={busy}
        onClick={() => check({ action: "resend" })}
      >
        Request a sender code
      </button>
    </form>
  );
}
