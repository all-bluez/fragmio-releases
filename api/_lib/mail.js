// Sends email (the same file is in the hub, the admin and app websites).
//   • Resend, when RESEND_API_KEY is in the Vercel settings and there is a sender address
//     (Admin → Settings → Email, or Apps → the app for that app's own emails).
//   • Gmail (GMAIL_USER and GMAIL_APP_PASSWORD): when Resend isn't set up, and automatically if Resend fails,
//     so the email still goes out.
const nodemailer = require("nodemailer");
const { mailbox } = require("./sites");

function gmail() {
  const user = (process.env.GMAIL_USER || "").trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  return user && pass ? { user, pass } : null;
}
function ready() {
  return !!process.env.RESEND_API_KEY || !!gmail();
}
/** The inbox where notices for you arrive (your AllBlueZ address). */
function ownerInbox() {
  return (process.env.OWNER_EMAIL || process.env.GMAIL_USER || "").trim();
}

async function send({ to, subject, text, html, replyTo, fromName, fromAddress }) {
  const name = String(fromName || "AllBlueZ").replace(/["<>\r\n]/g, "").trim() || "AllBlueZ";
  const address = mailbox(fromAddress) || mailbox(process.env.MAIL_FROM);
  let failed = null;
  if (process.env.RESEND_API_KEY && address) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: `${name} <${address}>`, to: [to], subject, text, html, reply_to: replyTo || undefined }),
      });
      if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 200)}`);
      return;
    } catch (e) {
      failed = e;
      console.error("Resend failed, sending with Gmail instead:", e.message);
    }
  }
  const g = gmail();
  if (!g) throw failed || new Error("Email is not set up");
  const t = nodemailer.createTransport({ service: "gmail", auth: { user: g.user, pass: g.pass } });
  await t.sendMail({ from: `${name} <${g.user}>`, to, subject, text, html, replyTo: replyTo || undefined });
}

module.exports = { ready, send, ownerInbox };
