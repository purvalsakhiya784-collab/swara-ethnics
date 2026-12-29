const RESEND_API_URL = 'https://api.resend.com/emails';
const RESEND_TIMEOUT_MS = 10000;

let customTestSender = null;

const setEmailSenderForTests = (senderFn) => {
  customTestSender = typeof senderFn === 'function' ? senderFn : null;
};

const UNVERIFIED_PUBLIC_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'live.com',
]);

const extractEmailDomain = (address) => {
  const match = String(address || '').match(/@([a-z0-9.-]+)>?$/i);
  return match ? match[1].toLowerCase() : '';
};

const resolveFromAddress = () => {
  const configured =
    (process.env.RESEND_FROM || '').trim() ||
    (process.env.EMAIL_FROM || '').trim();
  if (configured) {
    const domain = extractEmailDomain(configured);
    if (!domain || UNVERIFIED_PUBLIC_DOMAINS.has(domain)) {
      console.warn(
        `[EmailService] Invalid or unverified RESEND_FROM/EMAIL_FROM ("${domain || 'missing @'}"); falling back to Swara Ethnics <onboarding@resend.dev>.`
      );
      return 'Swara Ethnics <onboarding@resend.dev>';
    }
    return configured;
  }
  return 'Swara Ethnics <onboarding@resend.dev>';
};

const buildAdminResetOtpHtml = ({ name, otp, expiresMinutes = 5 }) => {
  const safeName = String(name || 'Administrator')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Swara Ethnics Admin - Password Reset OTP</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FAF8F5;font-family:Arial,Helvetica,sans-serif;color:#292524;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#FAF8F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #FDE68A;">
            <tr>
              <td style="background:linear-gradient(135deg,#8B1E3F,#6E1631);padding:24px 28px;text-align:center;">
                <h1 style="margin:0;color:#FFFFFF;font-size:22px;letter-spacing:1.2px;font-family:Georgia,serif;">SWARA ETHNICS ADMIN PORTAL</h1>
                <p style="margin:6px 0 0;color:#FCE4EC;font-size:12px;">Security Verification • Password Reset Request</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 10px;color:#8B1E3F;font-size:20px;font-family:Georgia,serif;">Reset Your Admin Password</h2>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#44403C;">
                  Hello ${safeName},<br />
                  We received a request to reset the password for your Swara Ethnics Admin account. Enter this one-time verification code to continue:
                </p>
                <div style="margin:22px 0;padding:18px;background-color:#FCE4EC;border:1px dashed #8B1E3F;border-radius:12px;text-align:center;">
                  <span style="display:block;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#8B1E3F;font-weight:700;margin-bottom:6px;">Admin Reset OTP</span>
                  <span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:8px;color:#8B1E3F;font-family:'Courier New',monospace;">${otp}</span>
                </div>
                <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#44403C;">
                  This code expires in <strong>${expiresMinutes} minutes</strong> and can be used once.
                </p>
                <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#78350F;">
                  <strong>Security Notice:</strong> Never share this code with anyone. If you did not request an admin password reset, ignore this email and review your admin account security.
                </div>
              </td>
            </tr>
            <tr>
              <td style="background-color:#FAF8F5;padding:16px 28px;text-align:center;border-top:1px solid #F5F5F4;font-size:11px;color:#78716C;">
                © ${new Date().getFullYear()} Swara Ethnics • Admin Security Notification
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
      err.resendName = data?.name || 'ResendError';
      console.error('[EmailService] Resend API error:', {
        status: response.status,
        name: err.resendName,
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
      const timeoutErr = new Error('Email service request timed out');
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

const resolveRecipientAddress = (actualTo) => {
  const isProduction = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  const override = (process.env.ADMIN_RESET_TEST_RECIPIENT || '').trim();
  if (!isProduction && override && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(override)) {
    console.info('[EmailService] Dev-only ADMIN_RESET_TEST_RECIPIENT override active:', {
      overrideDomain: extractEmailDomain(override) || 'unknown',
    });
    return override;
  }
  return actualTo;
};

const sendAdminResetOtpEmail = async ({ to, name, otp, expiresMinutes = 5 }) => {
  const from = resolveFromAddress();
  const recipient = resolveRecipientAddress(to);
  const subject = 'Swara Ethnics Admin — Password Reset OTP';
  const text = `Hello ${name || 'Administrator'},\n\nYour Swara Ethnics Admin password reset OTP is: ${otp}\nThis code is valid for ${expiresMinutes} minutes.\n\nSecurity Notice: Never share this code with anyone. If you did not request this, please ignore this email.\n\n— Swara Ethnics`;
  const html = buildAdminResetOtpHtml({ name, otp, expiresMinutes });

  if (customTestSender) {
    await customTestSender({ from, to: recipient, originalTo: to, subject, text, html, otp });
    return { delivered: true, transport: 'test' };
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  console.info('[EmailService] Resend config check:', {
    hasResendKey: Boolean(resendApiKey),
    fromDomain: extractEmailDomain(from) || 'unknown',
  });
  if (!resendApiKey) {
    const err = new Error(
      'Email service is not configured on the server (missing RESEND_API_KEY)'
    );
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  return sendViaResend({
    apiKey: resendApiKey,
    from,
    to: recipient,
    subject,
    text,
    html,
  });
};

const buildCustomerOtpHtml = ({ name, otp, expiresMinutes = 5 }) => {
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
    <title>Swara Ethnics - Verify Your Email</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FAF8F5;font-family:Arial,Helvetica,sans-serif;color:#292524;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#FAF8F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #FDE68A;">
            <tr>
              <td style="background:linear-gradient(135deg,#8B1E3F,#6E1631);padding:24px 28px;text-align:center;">
                <h1 style="margin:0;color:#FFFFFF;font-size:22px;letter-spacing:1.2px;font-family:Georgia,serif;">SWARA ETHNICS</h1>
                <p style="margin:6px 0 0;color:#FCE4EC;font-size:12px;">Traditional Elegance for Little Stars • Girls Ethnic Wear (1–12 Years)</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h2 style="margin:0 0 10px;color:#8B1E3F;font-size:20px;font-family:Georgia,serif;">Verify Your Email Address</h2>
                <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#44403C;">
                  Namaste ${safeName},<br />
                  Thank you for creating an account with <strong>Swara Ethnics</strong>. Please use this 6-digit OTP to verify your email address:
                </p>
                <div style="margin:22px 0;padding:18px;background-color:#FCE4EC;border:1px dashed #8B1E3F;border-radius:12px;text-align:center;">
                  <span style="display:block;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#8B1E3F;font-weight:700;margin-bottom:6px;">Email Verification OTP</span>
                  <span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:8px;color:#8B1E3F;font-family:'Courier New',monospace;">${otp}</span>
                </div>
                <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#44403C;">
                  This code expires in <strong>${expiresMinutes} minutes</strong> and can be used once.
                </p>
                <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#78350F;">
                  <strong>Security Notice:</strong> Never share this code with anyone. If you did not create an account, you can safely ignore this email.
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

const sendCustomerVerificationOtpEmail = async ({ to, name, otp, expiresMinutes = 5 }) => {
  const from = resolveFromAddress();
  const subject = 'Verify your Swara Ethnics account — Email OTP';
  const text = `Namaste ${name || 'Customer'},\n\nYour Swara Ethnics email verification OTP is: ${otp}\nThis code is valid for ${expiresMinutes} minutes.\n\nSecurity Notice: Never share this code with anyone.\n\n— Swara Ethnics`;
  const html = buildCustomerOtpHtml({ name, otp, expiresMinutes });

  if (customTestSender) {
    await customTestSender({ from, to, subject, text, html, otp });
    return { delivered: true, transport: 'test' };
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  console.info('[EmailService] Resend config check (customer OTP):', {
    hasResendKey: Boolean(resendApiKey),
    fromDomain: extractEmailDomain(from) || 'unknown',
  });
  if (!resendApiKey) {
    const err = new Error(
      'Email service is not configured on the server (missing RESEND_API_KEY)'
    );
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  return sendViaResend({
    apiKey: resendApiKey,
    from,
    to,
    subject,
    text,
    html,
  });
};

module.exports = {
  sendAdminResetOtpEmail,
  sendCustomerVerificationOtpEmail,
  setEmailSenderForTests,
};
