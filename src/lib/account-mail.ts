import type { Purpose } from "./account-codes";

export function mailConfigured() {
  return (
    !!(process.env.AGENTMAIL_API_KEY && process.env.AGENTMAIL_INBOX_ID) ||
    !!(process.env.RESEND_API_KEY && process.env.ACCOUNT_EMAIL_FROM)
  );
}

export async function sendCode(
  email: string,
  code: string,
  kind: Purpose,
  setup?: string,
) {
  const recovery = kind === "recover";
  const subject = setup
    ? "Activate your ApexJEE owner account"
    : recovery
      ? "Set your ApexJEE password"
      : "Verify your ApexJEE email";
  const setupUrl = setup
    ? "https://apexjee-maths.vercel.app/recover?code=1#setup=" + setup
    : "";
  const text = setup
    ? [
        "Open this private link within 30 minutes to choose your password and sign in to your ApexJEE owner dashboard.",
        setupUrl,
        "Choose Save password and sign in. Under Enable student emails, enter the six-digit code from the separate AgentMail email. Check spam or use the AgentMail Console link on your dashboard if you cannot find it.",
        "If the link does not open, your backup ApexJEE code is " +
          code +
          ". This backup code expires in 10 minutes. Enter it at https://apexjee-maths.vercel.app/recover?code=1",
        "Never share this link or either code. If you did not request setup, ignore this email.",
      ].join("\n\n")
    : [
        "Your ApexJEE code is " + code + ". It expires in 10 minutes.",
        recovery
          ? "Enter it on the password setup page and choose a new password. https://apexjee-maths.vercel.app/recover?code=1"
          : "Return to the ApexJEE window where you requested this code to finish setting up your account.",
        "Never share this code. If you did not request it, ignore this email.",
      ].join("\n\n");
  const {
    AGENTMAIL_INBOX_ID: inbox,
    AGENTMAIL_API_KEY: key,
    RESEND_API_KEY,
    ACCOUNT_EMAIL_FROM,
  } = process.env;
  const useInbox = key && inbox;
  // Both substitutions are generated here on the server (base64url and digits).
  const html = setup
    ? `<div style="font:16px/1.55 Arial,sans-serif;max-width:520px;color:#14213d">
    <h2>Activate your ApexJEE owner account</h2>
    <p>Choose your password, then select <b>Save password and sign in</b>. This private link works once and expires in 30 minutes.</p>
    <p><a href="${setupUrl}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#144b41;color:#fff;text-decoration:none">Set up my owner account</a></p>
    <p>Under <b>Enable student emails</b>, enter the six-digit code from the separate AgentMail email. If it is missing, check spam or use the AgentMail Console link on your dashboard.</p>
    <hr><p>If the button fails, enter your email and backup code <b>${code}</b> on the <a href="https://apexjee-maths.vercel.app/recover?code=1">password setup page</a> within 10 minutes.</p>
    <p>Keep this email private. If you did not request setup, ignore it.</p></div>`
    : undefined;
  if (!mailConfigured()) throw new Error("Email unavailable");
  const response = await fetch(
    useInbox
      ? "https://api.agentmail.to/v0/inboxes/" +
          encodeURIComponent(inbox) +
          "/messages/send"
      : "https://api.resend.com/emails",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + (useInbox ? key : RESEND_API_KEY),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: [email],
        subject,
        text,
        html,
        ...(useInbox ? {} : { from: ACCOUNT_EMAIL_FROM }),
      }),
    },
  );
  if (!response.ok)
    throw new Error("Delivery failed (" + response.status + ")");
  if (useInbox && setup) {
    // A status lookup must never invalidate an accepted setup email.
    console.info("Owner setup email accepted by provider");
    try {
      const { message_id } = await response.json();
      if (typeof message_id !== "string" || !message_id) return;
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const { labels } = await agentRequest(
        "inboxes/" +
          encodeURIComponent(inbox) +
          "/messages/" +
          encodeURIComponent(message_id),
      );
      const status = [
        "bounced",
        "rejected",
        "failed",
        "delivered",
        "sent",
      ].find((value) => Array.isArray(labels) && labels.includes(value));
      if (status) console.info("Owner setup delivery status " + status);
    } catch {
      console.info("Owner setup delivery status unavailable");
    }
  }
}

export function usingAgentMail() {
  return Boolean(
    process.env.AGENTMAIL_INBOX_ID && process.env.AGENTMAIL_API_KEY,
  );
}

// Only the provider's organization verification API receives the sender code.
// Never persist the code, echo it in a response or include provider bodies in logs.
export async function agentRequest(
  path: string,
  body?: Record<string, string>,
) {
  if (!usingAgentMail()) throw new Error("No sender configured");
  const result = await fetch("https://api.agentmail.to/v0/" + path, {
    headers: {
      Authorization: "Bearer " + process.env.AGENTMAIL_API_KEY,
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) throw new Error("Sender operation unavailable");
  return result.status === 204 ? {} : result.json();
}

export async function resendSenderCode(email: string) {
  await agentRequest("agent/human", { human_email: email });
}
