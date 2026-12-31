const nodemailer = require('nodemailer');
const { google } = require('googleapis');

let customTestSender = null;
let customTestTransporter = null;
let customTestGmailClient = null;
let cachedTransporter = null;
let cachedTransporterKey = '';

const setEmailSenderForTests = (senderFn) => {
  customTestSender = typeof senderFn === 'function' ? senderFn : null;
};

const setTransporterForTests = (transporter) => {
  customTestTransporter = transporter || null;
};

const setGmailClientForTests = (client) => {
  customTestGmailClient = client || null;
};

const resetTransporterCache = () => {
  cachedTransporter = null;
  cachedTransporterKey = '';
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatCurrency = (amount) =>
  `₹${Number(amount || 0).toLocaleString('en-IN')}`;

const extractEmailDomain = (address) => {
  const match = String(address || '').match(/@([a-z0-9.-]+)>?$/i);
  return match ? match[1].toLowerCase() : '';
};

const getClientBaseUrl = () => {
  const raw = (process.env.CLIENT_URL || '').split(',')[0].trim();
  return raw || 'https://swara-ethnics-frontend.onrender.com';
};

const resolveFromAddress = () => {
  const configuredFrom = (process.env.SMTP_FROM || '').trim();
  if (configuredFrom) return configuredFrom;
  const smtpUser = (process.env.SMTP_USER || '').trim();
  if (smtpUser) return `Swara Ethnics <${smtpUser}>`;
  return 'Swara Ethnics <no-reply@swaraethnics.in>';
};

const getSmtpConfig = () => {
  const host = (process.env.SMTP_HOST || '').trim();
  const rawPort = (process.env.SMTP_PORT || '587').trim();
  const port = Number(rawPort);
  const secureEnv = (process.env.SMTP_SECURE || '').trim().toLowerCase();
  const secure =
    secureEnv === 'true' ? true : secureEnv === 'false' ? false : port === 465;
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  const from = resolveFromAddress();

  return { host, rawPort, port, secure, user, pass, from };
};

const isValidSmtpHostname = (host) => {
  if (!host || host.includes('@') || /\s/.test(host) || host.includes('://')) {
    return false;
  }
  if (host.toLowerCase() === 'localhost') return true;
  return /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host);
};

const validateSmtpConfig = () => {
  const { host, rawPort, port, secure, user, pass, from } = getSmtpConfig();
  const issues = [];

  let hostValid = true;
  if (!host) {
    hostValid = false;
    issues.push('Missing SMTP_HOST');
  } else if (host.includes('@')) {
    hostValid = false;
    issues.push(
      'Invalid SMTP_HOST: value contains "@" (looks like an email address; set SMTP_HOST to an SMTP server hostname such as smtp.gmail.com)'
    );
  } else if (!isValidSmtpHostname(host)) {
    hostValid = false;
    issues.push('Invalid SMTP_HOST hostname format');
  }

  const portValid = Number.isInteger(port) && port >= 1 && port <= 65535;
  if (!portValid) {
    issues.push(`Invalid SMTP_PORT ("${rawPort}")`);
  }

  const hasUser = Boolean(user);
  if (!hasUser) {
    issues.push('Missing SMTP_USER');
  }

  const hasPass = Boolean(pass);
  if (!hasPass) {
    issues.push('Missing SMTP_PASS');
  }

  const fromValid = Boolean(from && from.includes('@'));
  if (!fromValid) {
    issues.push('Invalid SMTP_FROM: must contain an email address');
  }

  const configured = hostValid && portValid && hasUser && hasPass && fromValid;

  return {
    configured,
    hostValid,
    host: hostValid ? host : host.includes('@') ? '<invalid-email-as-host>' : host || '<missing>',
    port: portValid ? port : rawPort,
    portValid,
    secure,
    hasUser,
    userDomain: extractEmailDomain(user) || (hasUser ? 'configured' : 'missing'),
    hasPass,
    fromValid,
    fromDomain: extractEmailDomain(from) || 'unknown',
    issues,
  };
};

const logSmtpStartupDiagnostic = () => {
  const diag = validateSmtpConfig();
  const gmail = getGmailApiConfig();

  const logPayload = {
    gmailApi: {
      configured: gmail.configured,
      hasClientId: Boolean(gmail.clientId),
      clientIdValid: gmail.clientIdValid,
      hasClientSecret: Boolean(gmail.clientSecret),
      hasRefreshToken: Boolean(gmail.refreshToken),
      hasUser: Boolean(gmail.user),
      userValid: gmail.userValid,
      userDomain: extractEmailDomain(gmail.user) || 'unset',
      missing: gmail.missing,
      issues: gmail.issues,
    },
    configured: diag.configured,
    hostValid: diag.hostValid,
    host: diag.host,
    port: diag.port,
    secure: diag.secure,
    hasUser: diag.hasUser,
    userDomain: diag.userDomain,
    hasPass: diag.hasPass,
    fromValid: diag.fromValid,
    fromDomain: diag.fromDomain,
    issues: diag.issues,
  };
  if (gmail.configured || diag.configured) {
    console.info('[EmailService] Email transport config:', logPayload);
  } else {
    console.warn('[EmailService] Email transport config incomplete or invalid:', logPayload);
  }
  return diag;
};

const getTransporter = () => {
  if (customTestTransporter) return customTestTransporter;

  const { host, port, secure, user, pass } = getSmtpConfig();
  const validation = validateSmtpConfig();

  if (!validation.hasUser || !validation.hasPass || !host) {
    const err = new Error(
      `SMTP email service is not configured on the server (${validation.issues.join('; ')})`
    );
    err.code = 'EMAIL_NOT_CONFIGURED';
    throw err;
  }

  if (!validation.hostValid || !validation.portValid) {
    const err = new Error(
      `SMTP configuration is invalid (${validation.issues.join('; ')})`
    );
    err.code = 'INVALID_SMTP_CONFIG';
    throw err;
  }

  const key = `${host}:${port}:${secure}:${user}`;
  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  cachedTransporterKey = key;
  return cachedTransporter;
};

const verifySmtpConnection = async () => {
  const transporter = getTransporter();
  await transporter.verify();
  const diag = validateSmtpConfig();
  return {
    verified: true,
    host: diag.host,
    port: diag.port,
    secure: diag.secure,
    fromDomain: diag.fromDomain,
  };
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

const cleanEnvValue = (value) => {
  let s = String(value ?? '').trim();
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
};

const getGmailApiConfig = () => {
  const clientId = cleanEnvValue(
    process.env.GMAIL_CLIENT_ID || process.env.GMAIL_OAUTH_CLIENT_ID || process.env.GOOGLE_CLIENT_ID
  );
  const clientSecret = cleanEnvValue(
    process.env.GMAIL_CLIENT_SECRET || process.env.GMAIL_OAUTH_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
  );
  const refreshToken = cleanEnvValue(
    process.env.GOOGLE_REFRESH_TOKEN || process.env.GMAIL_REFRESH_TOKEN
  );
  const user = cleanEnvValue(process.env.GMAIL_API_USER);

  const missing = [];
  if (!clientId) missing.push('GMAIL_CLIENT_ID/GOOGLE_CLIENT_ID');
  if (!clientSecret) missing.push('GMAIL_CLIENT_SECRET/GOOGLE_CLIENT_SECRET');
  if (!refreshToken) missing.push('GOOGLE_REFRESH_TOKEN');
  if (!user) missing.push('GMAIL_API_USER');

  const issues = [];
  const clientIdValid = Boolean(
    clientId &&
      !/\s/.test(clientId) &&
      clientId.endsWith('.apps.googleusercontent.com')
  );
  if (clientId && !clientIdValid) {
    issues.push('GOOGLE_CLIENT_ID should end with .apps.googleusercontent.com without spaces');
  }
  if (clientSecret && /\s/.test(clientSecret)) {
    issues.push('GOOGLE_CLIENT_SECRET contains whitespace or newlines');
  }
  if (refreshToken && /\s/.test(refreshToken)) {
    issues.push('GOOGLE_REFRESH_TOKEN contains whitespace or newlines');
  }
  const userValid = Boolean(user && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user));
  if (user && !userValid) {
    issues.push('GMAIL_API_USER must be a valid email address');
  }

  return {
    clientId,
    clientSecret,
    refreshToken,
    user,
    missing,
    issues,
    clientIdValid,
    userValid,
    configured: Boolean(clientId && clientSecret && refreshToken && user),
  };
};

const isGmailApiConfigured = () => getGmailApiConfig().configured;

const encodeBase64Url = (input) =>
  Buffer.from(String(input || ''), 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const encodeMimeSubject = (subject) => {
  const clean = String(subject || '').replace(/[\r\n]+/g, ' ').trim();
  if (/^[\x20-\x7E]*$/.test(clean)) return clean;
  return `=?UTF-8?B?${Buffer.from(clean, 'utf8').toString('base64')}?=`;
};

const buildMimeMessage = ({ from, to, subject, text, html }) => {
  const boundary = `swara_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const safeFrom = String(from || '').replace(/[\r\n]+/g, ' ').trim();
  const safeTo = String(to || '').replace(/[\r\n]+/g, ' ').trim();
  const plainPart = Buffer.from(String(text || ''), 'utf8').toString('base64');
  const htmlPart = Buffer.from(String(html || `<p>${escapeHtml(text || '')}</p>`), 'utf8').toString('base64');

  const lines = [
    `From: ${safeFrom}`,
    `To: ${safeTo}`,
    `Subject: ${encodeMimeSubject(subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    plainPart,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    htmlPart,
    '',
    `--${boundary}--`,
  ];

  return lines.join('\r\n');
};

const sendViaGmailApi = async ({ from, to, subject, text, html, meta = {} }) => {
  const cfg = getGmailApiConfig();
  if (!cfg.configured && !customTestGmailClient) {
    const err = new Error(
      'Gmail API OAuth2 is not configured (missing GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, or GMAIL_API_USER)'
    );
    err.code = 'GMAIL_API_NOT_CONFIGURED';
    throw err;
  }

  let gmail = customTestGmailClient;
  if (!gmail) {
    const oauth2Client = new google.auth.OAuth2(cfg.clientId, cfg.clientSecret);
    oauth2Client.setCredentials({ refresh_token: cfg.refreshToken });
    gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  }

  const effectiveFrom =
    from && from.includes('@')
      ? from
      : `Swara Ethnics <${cfg.user}>`;
  const mime = buildMimeMessage({ from: effectiveFrom, to, subject, text, html });
  const raw = encodeBase64Url(mime);

  const response = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw },
  });

  const messageId = response?.data?.id || null;
  if (!messageId || (response?.status && response.status >= 400)) {
    const err = new Error(
      response?.status && response.status >= 400
        ? `Gmail API returned status ${response.status}`
        : 'Gmail API did not return a message ID'
    );
    err.code = 'GMAIL_API_ERROR';
    err.status = response?.status || 502;
    throw err;
  }

  console.info('[EmailService] Email sent via Gmail API:', {
    event: meta.event || 'general',
    status: response?.status || 200,
    messageId,
    recipientDomain: extractEmailDomain(to) || 'unknown',
  });

  return {
    delivered: true,
    transport: 'gmail_api',
    status: response?.status || 200,
    messageId,
  };
};

const sendViaResendFallback = async ({ to, subject, text, html, meta = {} }) => {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return null;

  const configuredFrom =
    (process.env.RESEND_FROM || '').trim() ||
    (process.env.EMAIL_FROM || '').trim();
  const from = configuredFrom && configuredFrom.includes('@')
    ? configuredFrom
    : 'Swara Ethnics <onboarding@resend.dev>';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, html, text }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const err = new Error(data?.message || `Resend fallback failed (${response.status})`);
      err.code = 'RESEND_API_ERROR';
      err.status = response.status;
      throw err;
    }
    console.info('[EmailService] Email sent via Resend HTTPS fallback:', {
      event: meta.event || 'general',
      id: data?.id || 'ok',
      recipientDomain: extractEmailDomain(to) || 'unknown',
    });
    return { delivered: true, transport: 'resend', id: data?.id || null };
  } finally {
    clearTimeout(timer);
  }
};

const sendEmail = async ({ to, subject, text, html, meta = {} }) => {
  const normalizedTo = String(to || '').trim();
  if (!normalizedTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedTo)) {
    const err = new Error('Valid recipient email address is required');
    err.code = 'INVALID_RECIPIENT';
    throw err;
  }

  const from = resolveFromAddress();

  if (customTestSender) {
    await customTestSender({ from, to: normalizedTo, subject, text, html, ...meta });
    return { delivered: true, transport: 'test' };
  }

  const gmailCfg = getGmailApiConfig();
  const shouldUseGmailApi =
    !customTestTransporter && (Boolean(customTestGmailClient) || gmailCfg.configured);

  if (shouldUseGmailApi) {
    const gmailFrom = gmailCfg.user ? `Swara Ethnics <${gmailCfg.user}>` : from;
    try {
      return await sendViaGmailApi({
        from: gmailFrom,
        to,
        subject,
        text,
        html,
        meta,
      });
    } catch (gmailErr) {
      const status = gmailErr?.status || gmailErr?.response?.status || null;
      const oauthError = String(gmailErr?.response?.data?.error || '').trim();
      const rawMsg = String(gmailErr?.message || '');
      const isInvalidClient =
        oauthError === 'invalid_client' || /invalid_client/i.test(rawMsg);
      const isOAuthAuthFailure =
        isInvalidClient ||
        oauthError === 'invalid_grant' ||
        oauthError === 'unauthorized_client' ||
        oauthError === 'access_denied' ||
        status === 400 ||
        status === 401 ||
        status === 403 ||
        /invalid_grant|unauthorized_client/i.test(rawMsg);

      if (isInvalidClient) {
        gmailErr.code = 'GMAIL_OAUTH_INVALID_CLIENT';
      } else if (isOAuthAuthFailure && !gmailErr.code) {
        gmailErr.code = 'GMAIL_OAUTH_ERROR';
      }

      console.error('[EmailService] Gmail API send failed:', {
        event: meta.event || 'general',
        code: gmailErr?.code || 'GMAIL_API_ERROR',
        status,
        oauthError: oauthError || null,
        message: rawMsg || 'Gmail API request failed',
      });

      // Never hide OAuth credential/client errors (e.g. 401 invalid_client) behind blocked SMTP or sandbox Resend
      if (isOAuthAuthFailure) {
        throw gmailErr;
      }

      if (
        customTestGmailClient &&
        !validateSmtpConfig().configured &&
        !(process.env.RESEND_API_KEY || '').trim()
      ) {
        throw gmailErr;
      }
    }
  }

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });

    console.info('[EmailService] Email sent:', {
      event: meta.event || 'general',
      messageId: info?.messageId || 'ok',
      recipientDomain: extractEmailDomain(to) || 'unknown',
    });

    return {
      delivered: true,
      transport: 'smtp',
      messageId: info?.messageId || null,
    };
  } catch (smtpErr) {
    const isNetworkOrConfig = new Set([
      'EMAIL_NOT_CONFIGURED',
      'INVALID_SMTP_CONFIG',
      'ETIMEDOUT',
      'ESOCKET',
      'ECONNREFUSED',
      'ECONNECTION',
      'ENOTFOUND',
      'EHOSTUNREACH',
      'ENETUNREACH',
      'EAI_AGAIN',
    ]).has(smtpErr?.code);

    if (isNetworkOrConfig && !customTestTransporter && (process.env.RESEND_API_KEY || '').trim()) {
      console.warn('[EmailService] SMTP unavailable, trying Resend HTTPS fallback:', {
        smtpCode: smtpErr?.code || 'SMTP_ERROR',
        event: meta.event || 'general',
      });
      return sendViaResendFallback({ to, subject, text, html, meta });
    }
    throw smtpErr;
  }
};

const wrapSwaraEmailLayout = ({
  headerTitle = 'SWARA ETHNICS',
  headerSubtitle = 'Traditional Elegance for Little Stars • Girls Ethnic Wear (8–12 Years)',
  badge = '',
  heading,
  bodyHtml,
  ctaLabel = '',
  ctaUrl = '',
  footerNote = 'Handcrafted Kids Chaniya Choli &amp; Festive Wear',
}) => {
  const safeHeaderTitle = escapeHtml(headerTitle);
  const safeSubtitle = escapeHtml(headerSubtitle);
  const safeHeading = escapeHtml(heading);
  const safeBadge = badge
    ? `<span style="display:inline-block;margin-bottom:10px;padding:4px 12px;border-radius:999px;background-color:#FCE4EC;color:#8B1E3F;font-size:11px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;">${escapeHtml(badge)}</span><br />`
    : '';
  const ctaBlock =
    ctaLabel && ctaUrl
      ? `<div style="margin:24px 0 8px;text-align:center;">
           <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 26px;background:linear-gradient(135deg,#8B1E3F,#A6264C);color:#FFFFFF;text-decoration:none;border-radius:999px;font-size:14px;font-weight:700;">${escapeHtml(ctaLabel)}</a>
         </div>`
      : '';

  return `
  <!DOCTYPE html>
  <html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeHeading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#FAF8F5;font-family:Arial,Helvetica,sans-serif;color:#292524;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#FAF8F5;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border-radius:16px;overflow:hidden;border:1px solid #FDE68A;">
            <tr>
              <td style="background:linear-gradient(135deg,#8B1E3F,#6E1631);padding:24px 28px;text-align:center;">
                <h1 style="margin:0;color:#FFFFFF;font-size:22px;letter-spacing:1.2px;font-family:Georgia,serif;">${safeHeaderTitle}</h1>
                <p style="margin:6px 0 0;color:#FCE4EC;font-size:12px;">${safeSubtitle}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                ${safeBadge}
                <h2 style="margin:0 0 12px;color:#8B1E3F;font-size:20px;font-family:Georgia,serif;">${safeHeading}</h2>
                ${bodyHtml}
                ${ctaBlock}
              </td>
            </tr>
            <tr>
              <td style="background-color:#FAF8F5;padding:16px 28px;text-align:center;border-top:1px solid #F5F5F4;font-size:11px;color:#78716C;line-height:1.6;">
                Need help? Contact Swara Ethnics Support at
                <a href="mailto:support@swaraethnics.in" style="color:#8B1E3F;font-weight:600;text-decoration:none;">support@swaraethnics.in</a>
                or WhatsApp <strong style="color:#8B1E3F;">+91 9925917011</strong><br />
                © ${new Date().getFullYear()} Swara Ethnics • ${footerNote}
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

const renderOrderItemsTable = (items = []) => {
  const rows = items
    .map(
      (item) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #F5F5F4;font-size:13px;color:#292524;">
          <strong>${escapeHtml(item.name)}</strong><br />
          <span style="font-size:11px;color:#78716C;">Size: ${escapeHtml(item.ageGroup || 'Standard')}</span>
        </td>
        <td align="center" style="padding:10px 8px;border-bottom:1px solid #F5F5F4;font-size:13px;color:#44403C;">${Number(item.quantity) || 1}</td>
        <td align="right" style="padding:10px 8px;border-bottom:1px solid #F5F5F4;font-size:13px;font-weight:600;color:#292524;">${formatCurrency((Number(item.price) || 0) * (Number(item.quantity) || 1))}</td>
      </tr>`
    )
    .join('');

  return `
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0;border:1px solid #F5F5F4;border-radius:10px;overflow:hidden;">
    <thead>
      <tr style="background-color:#FAF8F5;">
        <th align="left" style="padding:10px 8px;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#78716C;">Item</th>
        <th align="center" style="padding:10px 8px;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#78716C;">Qty</th>
        <th align="right" style="padding:10px 8px;font-size:11px;text-transform:uppercase;letter-spacing:0.6px;color:#78716C;">Amount</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  `;
};

const renderAddressBlock = (address) => {
  if (!address) return '';
  return `
  <div style="margin-top:16px;padding:14px 16px;background-color:#FAF8F5;border:1px solid #F5F5F4;border-radius:10px;font-size:13px;line-height:1.55;color:#44403C;">
    <strong style="color:#8B1E3F;">Delivery Address</strong><br />
    ${escapeHtml(address.fullName)} (${escapeHtml(address.phone)})<br />
    ${escapeHtml(address.street)}, ${escapeHtml(address.city)}, ${escapeHtml(address.state)} - ${escapeHtml(address.pincode)}
  </div>
  `;
};

const sendAdminResetOtpEmail = async ({ to, name, otp, expiresMinutes = 5 }) => {
  const recipient = resolveRecipientAddress(to);
  const subject = 'Swara Ethnics Admin — Password Reset OTP';
  const text = `Hello ${name || 'Administrator'},\n\nYour Swara Ethnics Admin password reset OTP is: ${otp}\nThis code is valid for ${expiresMinutes} minutes.\n\nSecurity Notice: Never share this code with anyone. If you did not request this, please ignore this email.\n\n— Swara Ethnics`;
  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#44403C;">
      Hello ${escapeHtml(name || 'Administrator')},<br />
      We received a request to reset the password for your Swara Ethnics Admin account. Enter this one-time verification code to continue:
    </p>
    <div style="margin:22px 0;padding:18px;background-color:#FCE4EC;border:1px dashed #8B1E3F;border-radius:12px;text-align:center;">
      <span style="display:block;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#8B1E3F;font-weight:700;margin-bottom:6px;">Admin Reset OTP</span>
      <span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:8px;color:#8B1E3F;font-family:'Courier New',monospace;">${escapeHtml(otp)}</span>
    </div>
    <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#44403C;">
      This code expires in <strong>${expiresMinutes} minutes</strong> and can be used once.
    </p>
    <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#78350F;">
      <strong>Security Notice:</strong> Never share this code with anyone. If you did not request an admin password reset, ignore this email and review your admin account security.
    </div>
  `;

  const html = wrapSwaraEmailLayout({
    headerTitle: 'SWARA ETHNICS ADMIN PORTAL',
    headerSubtitle: 'Security Verification • Password Reset Request',
    heading: 'Reset Your Admin Password',
    bodyHtml,
    footerNote: 'Admin Security Notification',
  });

  return sendEmail({
    to: recipient,
    subject,
    text,
    html,
    meta: { event: 'admin_reset_otp', originalTo: to, otp },
  });
};

const sendCustomerResetOtpEmail = async ({ to, name, otp, expiresMinutes = 5 }) => {
  const safeName = escapeHtml(name || 'Valued Customer');
  const subject = 'Swara Ethnics — Password Reset OTP';
  const text = `Namaste ${name || 'Valued Customer'},\n\nWe received a request to reset your Swara Ethnics account password.\nYour one-time verification code is: ${otp}\nThis code is valid for ${expiresMinutes} minutes.\n\nSecurity Notice: Never share this code with anyone. If you did not request a password reset, please ignore this email.\n\n— Swara Ethnics`;
  const bodyHtml = `
    <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      We received a request to reset the password for your <strong>Swara Ethnics</strong> account. Enter this 6-digit verification code to continue:
    </p>
    <div style="margin:22px 0;padding:18px;background-color:#FCE4EC;border:1px dashed #8B1E3F;border-radius:12px;text-align:center;">
      <span style="display:block;font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#8B1E3F;font-weight:700;margin-bottom:6px;">Password Reset OTP</span>
      <span style="display:inline-block;font-size:32px;font-weight:800;letter-spacing:8px;color:#8B1E3F;font-family:'Courier New',monospace;">${escapeHtml(otp)}</span>
    </div>
    <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:#44403C;">
      This code expires in <strong>${expiresMinutes} minutes</strong> and can be used once.
    </p>
    <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#78350F;">
      <strong>Security Notice:</strong> Never share this code with anyone. If you did not request a password reset, you can safely ignore this email.
    </div>
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Password Reset',
    heading: 'Reset Your Password',
    bodyHtml,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'customer_reset_otp', otp },
  });
};

const sendWelcomeEmail = async ({ to, name }) => {
  const safeName = escapeHtml(name || 'Valued Customer');
  const subject = 'Welcome to Swara Ethnics! ✨';
  const shopUrl = `${getClientBaseUrl()}/shop`;
  const text = `Namaste ${name || 'Valued Customer'},\n\nWelcome to Swara Ethnics! Your account is ready.\nExplore our handcrafted girls ethnic wear and festive Chaniya Cholis at ${shopUrl}.\n\n— Swara Ethnics`;
  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      Thank you for joining <strong>Swara Ethnics</strong>! Your customer account is active and ready.
    </p>
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Discover handcrafted kids Chaniya Cholis, Navratri collections, and comfortable festive ethnic wear designed for girls aged 8–12 years.
    </p>
    <div style="background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;padding:12px 14px;font-size:12px;line-height:1.55;color:#78350F;">
      Need help choosing the right size? Our family studio team is happy to help on WhatsApp anytime.
    </div>
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Welcome',
    heading: 'Welcome to the Swara Ethnics Family',
    bodyHtml,
    ctaLabel: 'Explore Festive Collection',
    ctaUrl: shopUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'welcome' },
  });
};

const formatOrderDate = (value) => {
  try {
    return new Date(value || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
};

const sendOrderConfirmationEmail = async ({ to, customerName, order }) => {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.fullName || 'Valued Customer');
  const orderId = order?.orderId || '';
  const orderDate = formatOrderDate(order?.createdAt);
  const ordersUrl = `${getClientBaseUrl()}/orders?orderId=${encodeURIComponent(orderId)}`;
  const subject = `Your Swara Ethnics Order Has Been Placed (${orderId})`;
  const text = `Namaste ${customerName || 'Customer'},\n\nThank you for your order ${orderId} placed on ${orderDate}!\nCurrent Status: ${order?.orderStatus || 'Pending'}\nTotal Amount: ${formatCurrency(order?.totalAmount)}\nPayment Method: ${order?.paymentMethod || 'WhatsApp'} (${order?.paymentStatus || 'Pending'})\n\nTrack your order: ${ordersUrl}\nSupport: support@swaraethnics.in | WhatsApp +91 9925917011\n\n— Swara Ethnics`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      Thank you for shopping with Swara Ethnics! Your order <strong>${escapeHtml(orderId)}</strong> has been placed on <strong>${escapeHtml(orderDate)}</strong>.
    </p>
    <div style="padding:12px 16px;background-color:#FCE4EC;border-radius:10px;font-size:13px;color:#8B1E3F;">
      <strong>Order ID:</strong> ${escapeHtml(orderId)} &nbsp;|&nbsp;
      <strong>Date:</strong> ${escapeHtml(orderDate)}<br />
      <strong>Status:</strong> ${escapeHtml(order?.orderStatus || 'Pending')} &nbsp;|&nbsp;
      <strong>Payment:</strong> ${escapeHtml(order?.paymentMethod || 'WhatsApp')} (${escapeHtml(order?.paymentStatus || 'Pending')})
    </div>
    ${renderOrderItemsTable(order?.items || [])}
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="font-size:13px;color:#44403C;">
      <tr>
        <td style="padding:4px 0;">Subtotal</td>
        <td align="right" style="padding:4px 0;">${formatCurrency(order?.subtotalAmount || order?.totalAmount)}</td>
      </tr>
      ${
        Number(order?.discountAmount) > 0
          ? `<tr>
               <td style="padding:4px 0;color:#15803D;">Discount ${order?.couponCode ? `(${escapeHtml(order.couponCode)})` : ''}</td>
               <td align="right" style="padding:4px 0;color:#15803D;">-${formatCurrency(order.discountAmount)}</td>
             </tr>`
          : ''
      }
      <tr>
        <td style="padding:8px 0 0;border-top:1px solid #E7E5E4;font-size:15px;font-weight:700;color:#8B1E3F;">Total Payable</td>
        <td align="right" style="padding:8px 0 0;border-top:1px solid #E7E5E4;font-size:15px;font-weight:700;color:#8B1E3F;">${formatCurrency(order?.totalAmount)}</td>
      </tr>
    </table>
    ${renderAddressBlock(order?.shippingAddress)}
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Order Received',
    heading: `Order Confirmation — ${orderId}`,
    bodyHtml,
    ctaLabel: 'View Your Order',
    ctaUrl: ordersUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'order_confirmation', orderId },
  });
};

const STATUS_SUBJECT_MAP = {
  Confirmed: 'Your Order Is Confirmed',
  Processing: 'Your Order Is Being Processed',
  Packed: 'Your Order Is Packed',
  Shipped: 'Your Order Has Been Shipped',
  'Out for Delivery': 'Your Order Is Out for Delivery',
  Delivered: 'Your Order Has Been Delivered',
  'Return Requested': 'Your Return Request Has Been Received',
  Returned: 'Your Order Return Is Complete',
  Refunded: 'Your Refund Has Been Processed',
};

const sendOrderStatusUpdateEmail = async ({ to, customerName, order }) => {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.fullName || 'Valued Customer');
  const orderId = order?.orderId || '';
  const orderDate = formatOrderDate(order?.createdAt);
  const status = order?.orderStatus || 'Updated';
  const ordersUrl = `${getClientBaseUrl()}/orders?orderId=${encodeURIComponent(orderId)}`;
  const subjectPrefix = STATUS_SUBJECT_MAP[status] || `Order ${status}`;
  const subject = `${subjectPrefix} (${orderId}) — Swara Ethnics`;
  const text = `Namaste ${customerName || 'Customer'},\n\nYour order ${orderId} (placed ${orderDate}) is now "${status}".\nOrder Total: ${formatCurrency(order?.totalAmount)}${order?.trackingId ? `\nTracking ID: ${order.trackingId} (${order.courierName || 'Courier'})` : ''}\n\nTrack your order: ${ordersUrl}\n\n— Swara Ethnics`;

  const trackingHtml =
    order?.trackingId || order?.courierName || order?.trackingUrl
      ? `<div style="margin-top:14px;padding:12px 14px;background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;font-size:13px;color:#78350F;">
           <strong>Shipping &amp; Tracking Details:</strong><br />
           ${order?.courierName ? `Courier: ${escapeHtml(order.courierName)}<br />` : ''}
           ${order?.trackingId ? `Tracking ID: <strong>${escapeHtml(order.trackingId)}</strong><br />` : ''}
           ${order?.trackingUrl ? `<a href="${escapeHtml(order.trackingUrl)}" style="color:#8B1E3F;font-weight:700;">Track Shipment</a>` : ''}
         </div>`
      : '';

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      There is an update on your Swara Ethnics order <strong>${escapeHtml(orderId)}</strong> (placed ${escapeHtml(orderDate)}, Total: <strong>${formatCurrency(order?.totalAmount)}</strong>).
    </p>
    <div style="padding:14px 16px;background-color:#FCE4EC;border-left:4px solid #8B1E3F;border-radius:8px;font-size:14px;color:#8B1E3F;">
      Current Order Status: <strong>${escapeHtml(status)}</strong>
    </div>
    ${trackingHtml}
    ${renderOrderItemsTable(order?.items || [])}
    ${renderAddressBlock(order?.shippingAddress)}
  `;

  const html = wrapSwaraEmailLayout({
    badge: `Order ${status}`,
    heading: `${subjectPrefix} — ${orderId}`,
    bodyHtml,
    ctaLabel: 'Track Order',
    ctaUrl: ordersUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'order_status_update', orderId, status },
  });
};

const sendOrderCancelledEmail = async ({ to, customerName, order, reason = '' }) => {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.fullName || 'Valued Customer');
  const orderId = order?.orderId || '';
  const ordersUrl = `${getClientBaseUrl()}/orders?orderId=${encodeURIComponent(orderId)}`;
  const subject = `Order Cancelled (${orderId}) — Swara Ethnics`;
  const text = `Namaste ${customerName || 'Customer'},\n\nYour order ${orderId} has been cancelled.${reason ? `\nReason: ${reason}` : ''}\nIf you paid online or via WhatsApp, our team will assist you with any applicable refund.\n\nView order: ${ordersUrl}\n\n— Swara Ethnics`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      Your Swara Ethnics order <strong>${escapeHtml(orderId)}</strong> (${formatCurrency(order?.totalAmount)}) has been cancelled.
    </p>
    ${
      reason
        ? `<div style="margin:12px 0;padding:12px 14px;background-color:#FEF2F2;border:1px solid #FECACA;border-radius:10px;font-size:13px;color:#991B1B;">
             <strong>Note:</strong> ${escapeHtml(reason)}
           </div>`
        : ''
    }
    <p style="margin:12px 0 0;font-size:13px;line-height:1.6;color:#57534E;">
      If any payment was already completed, our support team will reach out regarding your refund.
    </p>
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Order Cancelled',
    heading: `Order Cancelled — ${orderId}`,
    bodyHtml,
    ctaLabel: 'View Order Details',
    ctaUrl: ordersUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'order_cancelled', orderId },
  });
};

const sendPaymentSuccessEmail = async ({ to, customerName, order }) => {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.fullName || 'Valued Customer');
  const orderId = order?.orderId || '';
  const ordersUrl = `${getClientBaseUrl()}/orders?orderId=${encodeURIComponent(orderId)}`;
  const subject = `Payment Confirmed (${orderId}) — Swara Ethnics`;
  const text = `Namaste ${customerName || 'Customer'},\n\nWe have confirmed your payment of ${formatCurrency(order?.totalAmount)} for order ${orderId}.\nYour order is now ${order?.orderStatus || 'Confirmed'}.\n\nView order & invoice: ${ordersUrl}\n\n— Swara Ethnics`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      Your payment of <strong>${formatCurrency(order?.totalAmount)}</strong> for order <strong>${escapeHtml(orderId)}</strong> has been verified and confirmed!
    </p>
    <div style="padding:12px 16px;background-color:#ECFDF5;border:1px solid #A7F3D0;border-radius:10px;font-size:13px;color:#065F46;">
      <strong>Payment Status:</strong> Paid &nbsp;|&nbsp;
      <strong>Method:</strong> ${escapeHtml(order?.paymentMethod || 'WhatsApp')}
      ${order?.invoiceNumber ? `&nbsp;|&nbsp; <strong>Invoice:</strong> ${escapeHtml(order.invoiceNumber)}` : ''}
    </div>
    ${renderOrderItemsTable(order?.items || [])}
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Payment Verified',
    heading: `Payment Successful — ${orderId}`,
    bodyHtml,
    ctaLabel: 'View Order & Invoice',
    ctaUrl: ordersUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'payment_success', orderId },
  });
};

const sendPaymentFailureEmail = async ({ to, customerName, order, reason = '' }) => {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.fullName || 'Valued Customer');
  const orderId = order?.orderId || '';
  const ordersUrl = `${getClientBaseUrl()}/orders?orderId=${encodeURIComponent(orderId)}`;
  const subject = `Payment Issue for Order (${orderId}) — Swara Ethnics`;
  const text = `Namaste ${customerName || 'Customer'},\n\nPayment for order ${orderId} (${formatCurrency(order?.totalAmount)}) could not be verified.${reason ? `\nReason: ${reason}` : ''}\nPlease visit your Orders page to retry or resubmit payment details: ${ordersUrl}\n\n— Swara Ethnics`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      We could not confirm your payment of <strong>${formatCurrency(order?.totalAmount)}</strong> for order <strong>${escapeHtml(orderId)}</strong>.
    </p>
    <div style="padding:12px 16px;background-color:#FEF2F2;border:1px solid #FECACA;border-radius:10px;font-size:13px;color:#991B1B;">
      <strong>Payment Status:</strong> ${escapeHtml(order?.paymentStatus || 'Failed')}
      ${reason ? `<br /><strong>Reason:</strong> ${escapeHtml(reason)}` : ''}
    </div>
    <p style="margin:14px 0 0;font-size:13px;line-height:1.6;color:#57534E;">
      You can review your order and resubmit payment details from your My Orders page.
    </p>
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Payment Attention Required',
    heading: `Payment Failed — ${orderId}`,
    bodyHtml,
    ctaLabel: 'Review Order Payment',
    ctaUrl: ordersUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'payment_failure', orderId },
  });
};

const sendPaymentUnderReviewEmail = async ({ to, customerName, order }) => {
  const safeName = escapeHtml(customerName || order?.shippingAddress?.fullName || 'Valued Customer');
  const orderId = order?.orderId || '';
  const ordersUrl = `${getClientBaseUrl()}/orders?orderId=${encodeURIComponent(orderId)}`;
  const subject = `Payment Proof Received (${orderId}) — Swara Ethnics`;
  const text = `Namaste ${customerName || 'Customer'},\n\nWe have received your payment details for order ${orderId} (${formatCurrency(order?.totalAmount)}). Our team is verifying your payment and will notify you shortly.\n\nTrack your order: ${ordersUrl}\n\n— Swara Ethnics`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Namaste <strong>${safeName}</strong>,<br />
      Thank you! We have received your payment details for order <strong>${escapeHtml(orderId)}</strong> (${formatCurrency(order?.totalAmount)}).
    </p>
    <div style="padding:12px 16px;background-color:#FFFBEB;border:1px solid #FDE68A;border-radius:10px;font-size:13px;color:#78350F;">
      <strong>Payment Status:</strong> Under Review<br />
      ${order?.transactionId ? `<strong>Transaction ID / UTR:</strong> ${escapeHtml(order.transactionId)}<br />` : ''}
      Our team will verify your payment and confirm your order shortly.
    </div>
  `;

  const html = wrapSwaraEmailLayout({
    badge: 'Payment Under Review',
    heading: `Payment Proof Received — ${orderId}`,
    bodyHtml,
    ctaLabel: 'View Order Status',
    ctaUrl: ordersUrl,
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'payment_under_review', orderId },
  });
};

const sendAdminNewOrderEmail = async ({ to, order, customerName, customerEmail }) => {
  const orderId = order?.orderId || '';
  const adminOrdersUrl = `${getClientBaseUrl()}/admin/orders`;
  const subject = `New Order Received – Swara Ethnics (${orderId} • ${formatCurrency(order?.totalAmount)})`;
  const text = `New order received on Swara Ethnics!\n\nOrder ID: ${orderId}\nCustomer: ${customerName || order?.shippingAddress?.fullName || 'Customer'}${customerEmail ? ` (${customerEmail})` : ''}\nPhone: ${order?.shippingAddress?.phone || ''}\nAmount: ${formatCurrency(order?.totalAmount)}\nPayment Method: ${order?.paymentMethod || 'WhatsApp'} (${order?.paymentStatus || 'Pending'})\n\nOpen Admin Orders: ${adminOrdersUrl}`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      A new customer order has been placed on <strong>Swara Ethnics</strong>.
    </p>
    <div style="padding:14px 16px;background-color:#FAF8F5;border:1px solid #FDE68A;border-radius:10px;font-size:13px;line-height:1.6;color:#292524;">
      <strong>Order ID:</strong> ${escapeHtml(orderId)}<br />
      <strong>Customer:</strong> ${escapeHtml(customerName || order?.shippingAddress?.fullName || 'Customer')} ${customerEmail ? `(${escapeHtml(customerEmail)})` : ''}<br />
      <strong>Phone:</strong> ${escapeHtml(order?.shippingAddress?.phone || '')}<br />
      <strong>Total Amount:</strong> ${formatCurrency(order?.totalAmount)}<br />
      <strong>Payment Method:</strong> ${escapeHtml(order?.paymentMethod || 'WhatsApp')} (${escapeHtml(order?.paymentStatus || 'Pending')})
    </div>
    ${renderOrderItemsTable(order?.items || [])}
    ${renderAddressBlock(order?.shippingAddress)}
  `;

  const html = wrapSwaraEmailLayout({
    headerTitle: 'SWARA ETHNICS ADMIN PORTAL',
    headerSubtitle: 'New Customer Order Alert',
    badge: 'New Order',
    heading: `New Order Received — ${orderId}`,
    bodyHtml,
    ctaLabel: 'Manage Order in Admin',
    ctaUrl: adminOrdersUrl,
    footerNote: 'Admin Order Notification',
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'admin_new_order', orderId },
  });
};

const sendAdminOrderCancelledEmail = async ({ to, order, customerName, customerEmail, reason = '' }) => {
  const orderId = order?.orderId || '';
  const adminOrdersUrl = `${getClientBaseUrl()}/admin/orders`;
  const subject = `[Admin] Order Cancelled – Swara Ethnics (${orderId})`;
  const text = `Order ${orderId} was cancelled.\nCustomer: ${customerName || order?.shippingAddress?.fullName || 'Customer'}${customerEmail ? ` (${customerEmail})` : ''}\nTotal: ${formatCurrency(order?.totalAmount)}${reason ? `\nReason: ${reason}` : ''}\n\nOpen Admin Orders: ${adminOrdersUrl}`;

  const bodyHtml = `
    <p style="margin:0 0 14px;font-size:14px;line-height:1.65;color:#44403C;">
      Order <strong>${escapeHtml(orderId)}</strong> has been marked as <strong>Cancelled</strong>.
    </p>
    <div style="padding:14px 16px;background-color:#FEF2F2;border:1px solid #FECACA;border-radius:10px;font-size:13px;line-height:1.6;color:#991B1B;">
      <strong>Order ID:</strong> ${escapeHtml(orderId)}<br />
      <strong>Customer:</strong> ${escapeHtml(customerName || order?.shippingAddress?.fullName || 'Customer')} ${customerEmail ? `(${escapeHtml(customerEmail)})` : ''}<br />
      <strong>Amount:</strong> ${formatCurrency(order?.totalAmount)} (${escapeHtml(order?.paymentStatus || 'Pending')})
      ${reason ? `<br /><strong>Note:</strong> ${escapeHtml(reason)}` : ''}
    </div>
    ${renderOrderItemsTable(order?.items || [])}
  `;

  const html = wrapSwaraEmailLayout({
    headerTitle: 'SWARA ETHNICS ADMIN PORTAL',
    headerSubtitle: 'Order Cancellation Alert',
    badge: 'Cancelled',
    heading: `Order Cancelled — ${orderId}`,
    bodyHtml,
    ctaLabel: 'View Order in Admin',
    ctaUrl: adminOrdersUrl,
    footerNote: 'Admin Order Notification',
  });

  return sendEmail({
    to,
    subject,
    text,
    html,
    meta: { event: 'admin_order_cancelled', orderId },
  });
};

module.exports = {
  sendEmail,
  sendAdminResetOtpEmail,
  sendCustomerResetOtpEmail,
  sendWelcomeEmail,
  sendOrderConfirmationEmail,
  sendOrderStatusUpdateEmail,
  sendOrderCancelledEmail,
  sendPaymentSuccessEmail,
  sendPaymentFailureEmail,
  sendPaymentUnderReviewEmail,
  sendAdminNewOrderEmail,
  sendAdminOrderCancelledEmail,
  validateSmtpConfig,
  getGmailApiConfig,
  isGmailApiConfigured,
  buildMimeMessage,
  encodeBase64Url,
  logSmtpStartupDiagnostic,
  verifySmtpConnection,
  setEmailSenderForTests,
  setTransporterForTests,
  setGmailClientForTests,
  resetTransporterCache,
};
