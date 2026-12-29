"use client";
import { useState } from "react";
import { courses, plans } from "@/data/jeeData";

export default function AccountForm({
  kind,
  course,
  plan,
  codeReady = false,
}: {
  kind: "signup" | "recover" | "invite";
  course?: string;
  plan?: string;
  codeReady?: boolean;
}) {
  const [confirm, step] = useState(codeReady);
  const [busy, working] = useState(false);
  const [error, warn] = useState("");
  const [sent, setSent] = useState(false);
  const recover = kind === "recover";
  async function submit(form: HTMLFormElement, request: boolean) {
    if (busy) return;
    working(true);
    warn("");
    try {
      const data = Object.fromEntries(new FormData(form));
      if (request) {
        delete data.password;
        delete data.code;
      }
      const result = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          kind,
          action: request ? "request" : "finish",
          token: kind === "invite" ? location.hash.slice(1) : undefined,
        }),
      });
      const response = await result.json();
      if (!result.ok) warn(response.error || "Please try again.");
      else if (request) {
        step(true);
        setSent(true);
      } else location.replace("/login?verified=1");
    } catch {
      warn("Unable to connect. Please try again.");
    } finally {
      working(false);
    }
  }
  return (
    <form
      className="card stack account-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget, !confirm);
      }}
    >
      <div>
        <small>{confirm ? "STEP 2 OF 2" : "STEP 1 OF 2"}</small>
        <h2>
          {confirm
            ? "Check your email"
            : recover
              ? "Recover your account"
              : "Verify your email"}
        </h2>
        <p>
          {confirm
            ? (sent
                ? "If your address is eligible, look for an ApexJEE email. "
                : "") +
              "Enter the 8-digit code within 10 minutes. Never share it with anyone."
            : recover
              ? "Use the email on your account to set or reset your password."
              : kind === "invite"
                ? "Use the email on your invitation to join your batch."
                : "We’ll send a code before creating your student account."}
        </p>
      </div>
      {kind === "signup" && (
        <div
          className="stack"
          hidden={confirm}
          style={confirm ? { display: "none" } : undefined}
        >
          <label>
            Full name
            <input required name="name" autoComplete="name" maxLength={90} />
          </label>
          <label>
            Course
            <select name="course" defaultValue={course}>
              {courses.map((c) => (
                <option value={c[0]} key={c[0]}>
                  {c[1]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Plan
            <select name="plan" defaultValue={plan}>
              {plans.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <label>
        Email address
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={190}
          readOnly={sent}
        />
      </label>
      {confirm && (
        <>
          <label>
            Verification code
            <input
              type="text"
              autoComplete="one-time-code"
              inputMode="numeric"
              name="code"
              pattern="[0-9]{8}"
              placeholder="8-digit code"
              maxLength={8}
              required
            />
          </label>
          <label>
            New password
            <input
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              placeholder="At least 10 characters"
              name="password"
              required
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>
        {busy
          ? "Please wait…"
          : !confirm
            ? "Send code"
            : recover
              ? "Set password"
              : "Verify and create account"}
      </button>
      {confirm && (
        <>
          <small>
            Check spam too. Wait a minute before requesting another code.
          </small>
          <button
            className="btn-ghost"
            type="button"
            disabled={busy}
            onClick={(e) => {
              const form = e.currentTarget.form;
              if (
                form &&
                (
                  form.elements.namedItem("email") as HTMLInputElement
                ).reportValidity()
              )
                submit(form, true);
            }}
          >
            Send another code
          </button>
          <a
            className="accent"
            href={
              recover
                ? "/recover"
                : kind === "signup"
                  ? "/enroll"
                  : "/invitation" +
                    (typeof location === "undefined" ? "" : location.hash)
            }
          >
            Start again
          </a>
        </>
      )}
      <a className="accent" href="/login">
        Back to sign in
      </a>
    </form>
  );
}
