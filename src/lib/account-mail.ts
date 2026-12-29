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
  const subject = recovery
    ? "Set your ApexJEE password"
    : "Verify your ApexJEE email";
  const text = setup
    ? [
        "Open this private link within 10 minutes to choose your password and sign in to your ApexJEE owner dashboard.",
        "https://apexjee-maths.vercel.app/recover?code=1#setup=" + setup,
        "If the dashboard asks you to enable student emails, use the separate six-digit code sent by AgentMail.",
        "If the link does not open, your backup ApexJEE code is " +
          code +
          ". Enter it at https://apexjee-maths.vercel.app/recover?code=1 within the same 10 minutes.",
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

export function usingAgentMail() {
  return Boolean(
    process.env.AGENTMAIL_INBOX_ID && process.env.AGENTMAIL_API_KEY,
  );
}

// Only the provider's organization verification API receives the sender code.
// Never persist the code, echo it in a response or include provider bodies in logs.
async function agentRequest(path: string, body?: Record<string, string>) {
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

// The API key is fixed for each Vercel deployment. Only cache a successful
// check so the owner's confirmation takes effect across instances immediately.
let confirmed = false;
export async function senderPending() {
  if (!usingAgentMail() || confirmed) return false;
  const org = await agentRequest("organizations");
  if (org.authentication_type === "agent" && org.agent_verified !== true)
    return true;
  confirmed = true;
  return false;
}

export async function verifySender(code: string) {
  const data = await agentRequest("agent/verify", { otp_code: code });
  confirmed = data.verified === true;
  return confirmed;
}

export async function resendSenderCode(email: string) {
  await agentRequest("agent/human", { human_email: email });
}
