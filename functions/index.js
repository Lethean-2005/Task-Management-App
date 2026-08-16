const { onValueCreated } = require("firebase-functions/v2/database");
const { defineSecret, defineString } = require("firebase-functions/params");
const logger = require("firebase-functions/logger");
const { initializeApp } = require("firebase-admin/app");
const { getDatabase } = require("firebase-admin/database");

initializeApp();

// Secret: set with `firebase functions:secrets:set RESEND_API_KEY`
const RESEND_API_KEY = defineSecret("RESEND_API_KEY");

// Non-secret params: set via functions/.env.<project-id> or you'll be
// prompted for a value the first time you deploy.
const APP_URL = defineString("APP_URL", {
  description: "Base URL where the app is hosted, no trailing slash (e.g. https://your-app.web.app)",
  default: "https://task-management-8593e.web.app",
});
const FROM_EMAIL = defineString("INVITE_FROM_EMAIL", {
  description: "Resend 'from' address. Use onboarding@resend.dev until you verify your own sending domain.",
  default: "Skill Task <onboarding@resend.dev>",
});

// Fires whenever a member is added at projects/{projectId}/members/{memberId}
// (i.e. whenever project.js's invite form writes a new member) and emails them
// a link into the project via the Resend API.
exports.sendProjectInviteEmail = onValueCreated(
  {
    ref: "/projects/{projectId}/members/{memberId}",
    instance: "task-management-8593e-default-rtdb",
    region: "us-central1",
    secrets: [RESEND_API_KEY],
  },
  async (event) => {
    const member = event.data.val();
    const { projectId, memberId } = event.params;

    if (!member || !member.email) {
      logger.warn("Invited member has no email, skipping", { projectId, memberId });
      return;
    }

    const db = getDatabase();
    const projectSnap = await db.ref(`/projects/${projectId}`).get();
    const project = projectSnap.val() || {};
    const projectName = project.name || "a project";
    const inviterName = (project.createdBy && project.createdBy.name) || "A teammate";
    const permission = member.permission || "Can view";
    const inviteLink = `${APP_URL.value()}/project.html?viewProject=${projectId}`;

    const subject = `${inviterName} invited you to "${projectName}" on Skill Task`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color:#374151;">
        <h2 style="color:#111827; margin-bottom: 4px;">You've been invited to a project</h2>
        <p><strong>${inviterName}</strong> invited you to collaborate on <strong>${projectName}</strong> with <strong>${permission}</strong> access.</p>
        <p style="margin: 24px 0;">
          <a href="${inviteLink}" style="background-color:#9C6CFE; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none; font-weight:600; display:inline-block;">Open Project</a>
        </p>
        <p style="color:#9ca3af; font-size:12px;">If the button doesn't work, copy this link into your browser: ${inviteLink}</p>
      </div>
    `;

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${RESEND_API_KEY.value()}`,
        },
        body: JSON.stringify({
          from: FROM_EMAIL.value(),
          to: member.email,
          subject,
          html,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        logger.error("Resend API rejected the invite email", result);
        await event.data.ref.update({ emailStatus: "failed", emailError: result.message || "Unknown error" });
        return;
      }

      logger.info("Invite email sent", { to: member.email, resendId: result.id });
      await event.data.ref.update({ emailStatus: "sent", emailSentAt: Date.now() });
    } catch (error) {
      logger.error("Failed to send invite email", error);
      await event.data.ref.update({ emailStatus: "failed", emailError: String(error) });
    }
  }
);

// Fires whenever a member is added at calendarEvents/{eventId}/members/{memberId}
// (i.e. whenever calendar.js's invite form writes a new member) and emails them
// a link into the activity via the Resend API.
exports.sendCalendarInviteEmail = onValueCreated(
  {
    ref: "/calendarEvents/{eventId}/members/{memberId}",
    instance: "task-management-8593e-default-rtdb",
    region: "us-central1",
    secrets: [RESEND_API_KEY],
  },
  async (event) => {
    const member = event.data.val();
    const { eventId, memberId } = event.params;

    if (!member || !member.email) {
      logger.warn("Invited member has no email, skipping", { eventId, memberId });
      return;
    }

    const db = getDatabase();
    const activitySnap = await db.ref(`/calendarEvents/${eventId}`).get();
    const activity = activitySnap.val() || {};
    const activityName = activity.title || "an activity";
    const inviterName = (activity.createdBy && activity.createdBy.name) || "A teammate";
    const permission = member.permission || "Can view";
    const inviteLink = `${APP_URL.value()}/calendar.html`;

    const subject = `${inviterName} invited you to "${activityName}" on Skill Task`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; color:#374151;">
        <h2 style="color:#111827; margin-bottom: 4px;">You've been invited to an activity</h2>
        <p><strong>${inviterName}</strong> invited you to <strong>${activityName}</strong> with <strong>${permission}</strong> access.</p>
        <p style="margin: 24px 0;">
          <a href="${inviteLink}" style="background-color:#9C6CFE; color:#fff; padding:10px 20px; border-radius:8px; text-decoration:none; font-weight:600; display:inline-block;">Open Calendar</a>
        </p>
        <p style="color:#9ca3af; font-size:12px;">If the button doesn't work, copy this link into your browser: ${inviteLink}</p>
      </div>
    `;

    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${RESEND_API_KEY.value()}`,
        },
        body: JSON.stringify({
          from: FROM_EMAIL.value(),
          to: member.email,
          subject,
          html,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        logger.error("Resend API rejected the invite email", result);
        await event.data.ref.update({ emailStatus: "failed", emailError: result.message || "Unknown error" });
        return;
      }

      logger.info("Invite email sent", { to: member.email, resendId: result.id });
      await event.data.ref.update({ emailStatus: "sent", emailSentAt: Date.now() });
    } catch (error) {
      logger.error("Failed to send invite email", error);
      await event.data.ref.update({ emailStatus: "failed", emailError: String(error) });
    }
  }
);
