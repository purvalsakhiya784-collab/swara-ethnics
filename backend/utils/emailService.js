const nodemailer = require('nodemailer');

let customTestSender = null;

const setEmailSenderForTests = (senderFn) => {
  customTestSender = typeof senderFn === 'function' ? senderFn : null;
};

const createTransporter = () => {
  const host = (process.env.SMTP_HOST || '').trim();
  const service = (process.env.SMTP_SERVICE || '').trim();
  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.EMAIL_PASS || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    String(process.env.SMTP_SECURE || '').toLowerCase() === 'true' || port === 465;

  console.info('[EmailService] SMTP config check:', {
    hasHost: Boolean(host),
    hasService: Boolean(service),
    hasUser: Boolean(user),
    hasPass: Boolean(pass),
    port,
    secure,
  });

  if (!user || !pass) {
    return null;
  }

  const timeoutOptions = {
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  };

  if (service) {
    return nodemailer.createTransport({
      service,
      auth: { user, pass },
      ...timeoutOptions,
    });
  }

  if (!host) {
    return null;
  }

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    ...timeoutOptions,
  });
};

const buildOtpEmailHtml = ({ name, otp, expiresMinutes = 5 }) => {
  const safeName = String(name || 'Valued Customer')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Swara Ethnics - Email Verification</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FAF8F5;font-family:Arial,Helvetica,sans-serif;color:#292524;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#FAF8F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #FDE68A;">
            <tr>
              <td style="background:linear-gradient(135deg,#8B1E3F,#6E1631);padding:24px 28px;text-align:center;">
                <h1 style="margin:0;color:#FFFFFF;font-size:24px;letter-spacing:1.5px;font-family:Georgia,serif;">SWARA ETHNICS</h1>
                <p style="margin:6px 0 0;color:#FCE4EC;font-size:12px;letter-spacing:0.6px;">Little Elegance, Big Traditions • Girls Ethnic Wear (1–12 Years)</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 10px;color:#8B1E3F;font-size:20px;font-family:Georgia,serif;">Verify Your Email Address</h2>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#44403C;">
                  Namaste ${safeName},<br />
                  Thank you for creating an account with <strong>Swara Ethnics</strong>. Please use the one-time verification code below to verify your email address:
                </p>
                <div style="margin:22px 0;padding:18px;background-color:#FCE4EC;border:1px dashed #8B1E3F;border-radius:12px;text-align:center;">
                  <span style="display:block;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#8B1E3F;font-weight:700;margin-bottom:6px;">Email Verification OTP</span>
                  <span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:8px;color:#8B1E3F;font-family:'Courier New',monospace;">${otp}</span>
                </div>
                <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#44403C;">
                  This verification code will expire in <strong>${expiresMinutes} minutes</strong>.
                </p>
                <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#78350F;">
                  <strong>Security Notice:</strong> Never share this OTP with anyone. Swara Ethnics staff will never call or message you asking for your verification code. If you did not create an account, you can safely ignore this email.
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#FAF8F5;padding:16px 28px;text-align:center;border-top:1px solid #F5F5F4;font-size:11px;color:#78716C;">
                © ${new Date().getFullYear()} Swara Ethnics • Handcrafted Kids Chaniya Choli &amp; Festive Wear
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>
  `;
};

const RESEND_API_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10000;

const resolveFromAddress = () =>
  (process.env.RESEND_FROM || '').trim() ||
  (process.env.EMAIL_FROM || '').trim() ||
  (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim() ||
  'Swara Ethnics <onboarding@resend.dev>';

const sendViaResend = async ({ apiKey, from, to, subject, text, html }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RESEND_TIMEOUT_MS);

  try {
    const response = await fetch(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        text,
      }),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data?.message || `Resend API error (${response.status})`);
      err.code = 'RESEND_API_ERROR';
      err.status = response.status;
      console.error('[EmailService] Resend API failed:', {
        status: response.status,
        name: data?.name || 'ResendError',
        message: err.message,
      });
      throw err;
    }

    console.info('[EmailService] Resend OTP email sent:', {
      id: data?.id || 'ok',
    });
    return { delivered: true, transport: 'resend', id: data?.id || null };
  } catch (err) {
    if (err?.name === 'AbortError') {
      const timeoutErr = new Error('Resend email request timed out');
      timeoutErr.code = 'RESEND_TIMEOUT';
      console.error('[EmailService] Resend API timed out after ms:', RESEND_TIMEOUT_MS);
      throw timeoutErr;
    }
    if (err?.code !== 'RESEND_API_ERROR') {
      console.error('[EmailService] Resend network error:', {
        code: err?.code || 'NETWORK_ERROR',
        message: err?.message || 'Failed to reach Resend API',
      });
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

const sendVerificationOtpEmail = async ({ to, name, otp, expiresMinutes = 5 }) => {
  const from = resolveFromAddress();
  const subject = 'Verify your Swara Ethnics account — Email OTP';
  const text = `Namaste ${name || 'Customer'},\n\nYour Swara Ethnics email verification OTP is: ${otp}\nThis code is valid for ${expiresMinutes} minutes.\n\nSecurity Notice: Never share this OTP with anyone. If you did not request this, please ignore this email.\n\n— Swara Ethnics`;
  const html = buildOtpEmailHtml({ name, otp, expiresMinutes });

  if (customTestSender) {
    await customTestSender({ from, to, subject, text, html, otp });
    return { delivered: true, transport: 'test' };
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const hasFrom = Boolean((process.env.RESEND_FROM || process.env.EMAIL_FROM || '').trim());
  const hasSmtpFallback = Boolean(
    (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim() &&
      (process.env.SMTP_PASS || process.env.EMAIL_PASS || '').trim()
  );

  console.info('[EmailService] Provider config check:', {
    hasResendApiKey: Boolean(resendApiKey),
    hasFrom,
    hasSmtpFallback,
  });

  if (resendApiKey) {
    return sendViaResend({
      apiKey: resendApiKey,
      from,
      to,
      subject,
      text,
      html,
    });
  }

  const transporter = createTransporter();
  if (!transporter) {
    const err = new Error(
      'Email service is not configured on the server (missing RESEND_API_KEY)'
    );
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    console.info('[EmailService] SMTP fallback OTP email sent:', {
      messageId: info?.messageId || 'ok',
    });
  } catch (smtpErr) {
    console.error('[EmailService] SMTP sendMail failed:', {
      code: smtpErr?.code || 'UNKNOWN',
      responseCode: smtpErr?.responseCode || null,
      message: smtpErr?.message || 'SMTP error',
    });
    throw smtpErr;
  }

  return { delivered: true, transport: 'smtp' };
};

module.exports = {
  sendVerificationOtpEmail,
  setEmailSenderForTests,
};
