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
          "Check the owner inbox. If the original code is less than 24 hours old, AgentMail may keep that code without sending a new message.",
        );
      else if (!body && result.pending)
        tell("Waiting for AgentMail confirmation.");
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
    return (
      <div className="stack">
        <p role="status">{message || "Checking email delivery…"}</p>
        {message && (
          <button type="button" disabled={busy} onClick={() => check()}>
            Check again
          </button>
        )}
      </div>
    );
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
      <small>OWNER VERIFIED · STEP 2 OF 2</small>
      <h2>Enable student emails</h2>
      <p>
        Look for a separate message from AgentMail in your owner inbox or spam.
        Its six-digit code is valid for 24 hours. The ApexJEE password email
        contains a different code.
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
      <p>
        Missing the code? Sign up at the{" "}
        <a
          className="accent"
          href="https://console.agentmail.to/"
          target="_blank"
          rel="noopener noreferrer"
        >
          AgentMail Console
        </a>{" "}
        using your owner email, complete verification, then check again here.
      </p>
      <button
        className="btn-ghost"
        type="button"
        disabled={busy}
        onClick={() => check()}
      >
        Check again
      </button>
    </form>
  );
}
