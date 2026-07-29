import { Resend } from "resend";

let resendClient: Resend | null = null;

function getResend() {
  if (resendClient) return resendClient;
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.warn("RESEND_API_KEY not set - email will be mocked");
    return null;
  }
  resendClient = new Resend(key);
  return resendClient;
}

export async function sendEmail(params: { to: string; subject: string; html: string; from?: string }) {
  const client = getResend();
  const from = params.from || process.env.EMAIL_FROM || "OpsPilot AI <noreply@opspilot.ai>";
  if (!client) {
    console.log(`[MOCK EMAIL] To: ${params.to}, Subject: ${params.subject}`);
    return { id: "mock" };
  }
  const result = await client.emails.send({
    from,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });
  return result;
}

export async function sendDailyDigest(params: {
  to: string;
  orgName: string;
  brief: { summary: string; topPriorities: any[]; meetingsToday: any[]; risks: any[] };
  userName?: string;
}) {
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>OpsPilot Daily Brief - ${params.orgName}</h1>
      <p>Hi ${params.userName || "there"},</p>
      <p>${params.brief.summary}</p>
      <h2>Top Priorities</h2>
      <ul>${params.brief.topPriorities.map((p: any) => `<li>${p.reason}</li>`).join("")}</ul>
      <h2>Meetings Today</h2>
      <ul>${params.brief.meetingsToday.map((m: any) => `<li>${m.time} - ${m.title}</li>`).join("")}</ul>
      <h2>Risks</h2>
      <ul>${params.brief.risks.map((r: any) => `<li>[${r.severity}] ${r.title}</li>`).join("")}</ul>
      <p><a href="${process.env.NEXT_PUBLIC_APP_URL}">Open OpsPilot Dashboard</a></p>
    </div>
  `;
  return sendEmail({ to: params.to, subject: `Your OpsPilot Daily Brief - ${params.orgName}`, html });
}

export async function sendInviteEmail(params: { to: string; orgName: string; inviterName?: string; inviteUrl: string }) {
  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <h1>You've been invited to ${params.orgName} on OpsPilot AI</h1>
      <p>${params.inviterName ? `${params.inviterName} invited you` : "You were invited"} to join ${params.orgName}.</p>
      <p><a href="${params.inviteUrl}" style="background: #111; color: white; padding: 12px 24px; border-radius: 6px; text-decoration: none;">Accept Invite</a></p>
    </div>
  `;
  return sendEmail({ to: params.to, subject: `Invitation to join ${params.orgName} on OpsPilot`, html });
}
