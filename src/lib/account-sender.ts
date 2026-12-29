import { agentRequest, usingAgentMail } from "./account-mail";
import { mutateDb, readDb } from "./db";

type Sender = { pending: boolean; organizationId?: string };

export async function senderState(): Promise<Sender> {
  if (!usingAgentMail()) return { pending: false };
  const org = await agentRequest("organizations");
  if (!org || org.suspended_at) throw new Error("Email service unavailable");
  const organizationId =
    typeof org.organization_id === "string" ? org.organization_id : undefined;
  if (
    org.agent_verified === false ||
    org.billing_plan_id === "agent_unverified" ||
    org.authentication_type === "agent_unverified"
  )
    return { pending: true, organizationId };
  if (
    org.agent_verified === true ||
    org.billing_plan_id === "agent_verified" ||
    org.authentication_type === "agent_verified"
  )
    return { pending: false };
  if (!organizationId) throw new Error("Unknown email organization");
  if (org.authentication_type && org.authentication_type !== "agent")
    return { pending: false };

  // The organization endpoint may omit agent_verified. Only a successful
  // verification for this same organization survives a cold start.
  const { senderVerification } = await readDb();
  const pending = !senderVerification?.some(
    (row) => row.organizationId === organizationId && row.verifiedAt,
  );
  return { pending, organizationId };
}

export async function verifySender(code: string, organizationId?: string) {
  const result = await agentRequest("agent/verify", { otp_code: code });
  if (result.verified !== true) return false;
  if (organizationId) {
    await mutateDb((db) => {
      db.senderVerification = [{ organizationId, verifiedAt: Date.now() }];
    });
  }
  return true;
}
