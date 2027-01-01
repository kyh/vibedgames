import { SITE_URL } from "@repo/contract/games/featured-games";

import type { Email } from "./mailer.ts";

type Message = Omit<Email, "to">;

const FONT =
  "font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

interface CodeMessage {
  title: string;
  lead: string;
  otp: string;
}

const EXPIRY = ["It expires in 5 minutes.", "If you didn't ask for it, ignore this email."];

const codeHtml = ({ title, lead, otp }: CodeMessage) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background-color:#181818">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#181818" style="background-color:#181818">
<tr><td align="center" style="padding:48px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:340px">
<tr><td align="center" style="padding-bottom:20px"><img src="${SITE_URL}/app-icon-email.png" width="56" height="56" alt="Vibedgames" style="display:block;border:0;color:#fafafa;${FONT};font-size:14px"></td></tr>
<tr><td align="center"><h1 style="margin:0;${FONT};font-size:24px;line-height:32px;font-weight:600;letter-spacing:-0.6px;color:#fafafa">${title}</h1></td></tr>
<tr><td align="center" style="padding:8px 0 24px;${FONT};font-size:14px;line-height:20px;color:#9a9a9a">${lead}</td></tr>
<tr><td align="center" bgcolor="#282828" style="background-color:#282828;border-radius:8px;padding:16px 0 16px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:32px;line-height:40px;font-weight:600;letter-spacing:8px;color:#fafafa">${otp}</td></tr>
<tr><td align="center" style="padding-top:24px;${FONT};font-size:12px;line-height:20px;color:#9a9a9a">${EXPIRY.join("<br>")}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

const codeMessage = (message: CodeMessage) =>
  ({
    html: codeHtml(message),
    text: `${message.title}

${message.lead}

${message.otp}

${EXPIRY.join(" ")}`,
  }) satisfies Omit<Message, "subject">;

export const signInCodeEmail = (otp: string) =>
  ({
    ...codeMessage({ lead: "Enter this code to sign in.", otp, title: "Your sign-in code" }),
    subject: `${otp} is your Vibedgames sign-in code`,
  }) satisfies Message;

export const confirmEmailCode = (otp: string) =>
  ({
    ...codeMessage({
      lead: "Enter this code in Settings to confirm this address for your Vibedgames account.",
      otp,
      title: "Confirm your email",
    }),
    subject: `${otp} confirms your email for Vibedgames`,
  }) satisfies Message;
