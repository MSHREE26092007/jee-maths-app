"use client";
import { useEffect, useRef, useState } from "react";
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
  const [ownerOnly, setOwnerOnly] = useState(false);
  const recover = kind === "recover";
  const setup = useRef("");
  const [firstLogin, setFirstLogin] = useState(false);
  useEffect(() => {
    if (!recover) return;
    const match = /^#setup=([A-Za-z0-9_-]{43})$/.exec(location.hash);
    if (!match) return;
    setup.current = match[1];
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    setFirstLogin(true);
  }, [recover]);
  async function submit(form: HTMLFormElement, request: boolean) {
    if (busy) return;
    working(true);
    warn("");
    try {
      const data = Object.fromEntries(new FormData(form));
      if (
        firstLogin &&
        (typeof data.password !== "string" || data.password.trim().length < 10)
      ) {
        warn("Use at least 10 characters, excluding spaces at the ends.");
        return;
      }
      if (request) {
        delete data.password;
        delete data.code;
      }
      const result = await fetch("/api/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          firstLogin
            ? {
                action: "finishOwnerSetup",
                setup: setup.current,
                password: data.password,
              }
            : {
                ...data,
                kind,
                action: request ? "request" : "finish",
                token: kind === "invite" ? location.hash.slice(1) : undefined,
              },
        ),
      });
      const response = await result.json();
      if (!result.ok) warn(response.error || "Please try again.");
      else if (firstLogin) {
        setup.current = "";
        location.replace("/admin");
      } else if (request) {
        step(true);
        setSent(true);
        setOwnerOnly(response.ownerOnly === true);
      } else location.replace("/login?verified=1");
    } catch {
      warn("Unable to connect. Please try again.");
    } finally {
      working(false);
    }
  }
  return (
    <form
      method="post"
      className="card stack account-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(e.currentTarget, !confirm && !firstLogin);
      }}
    >
      {firstLogin ? (
        <div>
          <small>OWNER SETUP · STEP 1 OF 2</small>
          <h2>Choose your password</h2>
          <p>
            Save your password to verify your email and open your dashboard.
            Then enter the six-digit code from AgentMail to enable student
            emails.
          </p>
        </div>
      ) : (
        <div>
          <small>{confirm ? "STEP 2 OF 2" : "STEP 1 OF 2"}</small>
          <h2>
            {ownerOnly
              ? "Student recovery is paused"
              : confirm
                ? "Check your email"
                : recover
                  ? "Recover your account"
                  : "Verify your email"}
          </h2>
          <p>
            {ownerOnly
              ? "Only the platform owner can receive email until AgentMail is confirmed. Students should try again later. Owners can use the link or the eight-digit backup code in their ApexJEE email."
              : confirm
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
      )}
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
      {!firstLogin && (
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
      )}
      {confirm && !firstLogin && (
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
      )}
      {(confirm || firstLogin) && (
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
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>
        {busy
          ? "Please wait…"
          : firstLogin
            ? "Save password and sign in"
            : !confirm
              ? "Send code"
              : recover
                ? "Set password"
                : "Verify and create account"}
      </button>
      {firstLogin && error && (
        <a href="/recover" className="accent">
          Request a new setup email
        </a>
      )}
      {confirm && !firstLogin && (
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
