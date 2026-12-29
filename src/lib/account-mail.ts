import type { Purpose } from "./account-codes";

export function mailConfigured() {
  return (
    !!(process.env.AGENTMAIL_API_KEY && process.env.AGENTMAIL_INBOX_ID) ||
    !!(process.env.RESEND_API_KEY && process.env.ACCOUNT_EMAIL_FROM)
  );
}

export async function sendCode(email: string, code: string, kind: Purpose) {
  const recovery = kind === "recover";
  const subject = recovery
    ? "Set your ApexJEE password"
    : "Verify your ApexJEE email";
  const text = [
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
        ...(useInbox ? {} : { from: ACCOUNT_EMAIL_FROM }),
      }),
    },
  );
  if (!response.ok)
    throw new Error("Delivery failed (" + response.status + ")");
}
