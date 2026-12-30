const http = require('node:http');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { google } = require('googleapis');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const REDIRECT_URI = 'http://localhost:3000/oauth2callback';
const SCOPES = ['https://www.googleapis.com/auth/gmail.send'];

const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
const gmailUser = (process.env.GMAIL_API_USER || '').trim();

if (!clientId || !clientSecret || !gmailUser) {
  console.error(
    'Missing required environment variables in backend/.env: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GMAIL_API_USER must all be set.'
  );
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, REDIRECT_URI);

const rawAuthUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  response_type: 'code',
  scope: SCOPES,
  login_hint: gmailUser,
});

const validateAuthUrl = (urlStr) => {
  const cleanUrl = String(urlStr || '').replace(/[\r\n\s]+/g, '');
  const parsed = new URL(cleanUrl);
  const requiredParams = {
    client_id: clientId,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
  };

  for (const [key, expected] of Object.entries(requiredParams)) {
    const actual = parsed.searchParams.get(key);
    if (!actual) {
      throw new Error(`Generated OAuth URL is missing required parameter: ${key}`);
    }
    if (key === 'response_type' && actual !== expected) {
      throw new Error(`Generated OAuth URL has invalid response_type: ${actual}`);
    }
  }
  return parsed.toString();
};

const authUrl = validateAuthUrl(rawAuthUrl);

const openBrowser = (url) => {
  if (process.platform === 'win32') {
    execFile('rundll32.exe', ['url.dll,FileProtocolHandler', url], (err) => {
      if (err) {
        console.warn('Could not launch browser automatically. Please copy and open the URL above.');
      }
    });
  } else if (process.platform === 'darwin') {
    execFile('open', [url], () => {});
  } else {
    execFile('xdg-open', [url], () => {});
  }
};

const server = http.createServer(async (req, res) => {
  try {
    const reqUrl = new URL(req.url || '/', 'http://localhost:3000');
    if (reqUrl.pathname !== '/oauth2callback') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    const errorParam = reqUrl.searchParams.get('error');
    if (errorParam) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>Authorization cancelled or denied.</h2><p>You may close this tab.</p>');
      console.error('Google OAuth error:', errorParam);
      server.close();
      return;
    }

    const code = reqUrl.searchParams.get('code');
    if (!code) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<h2>Missing authorization code.</h2>');
      return;
    }

    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens?.refresh_token) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        '<h2>Authorization completed, but no refresh token was returned.</h2><p>Revoke app access in Google Account permissions and re-run this script.</p>'
      );
      console.warn(
        '\nNo refresh_token was returned. Revoke existing access at https://myaccount.google.com/permissions and run this script again.'
      );
      server.close();
      return;
    }

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(
      '<h2>Gmail OAuth2 Authorization Successful</h2><p>Your refresh token has been printed in the terminal. You can close this window.</p>'
    );

    console.log('\n=== Gmail OAuth2 Refresh Token ===');
    console.log(`Account: ${gmailUser}`);
    console.log(`GMAIL_REFRESH_TOKEN=${tokens.refresh_token}`);
    console.log('==================================\n');
    console.log('Add GMAIL_REFRESH_TOKEN to backend/.env and Render Environment (do not commit secrets).');

    server.close();
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h2>Failed to exchange authorization code.</h2><p>Check the terminal for details.</p>');
    console.error('Token exchange failed:', err?.message || 'Unknown error');
    server.close();
  }
});

server.listen(3000, 'localhost', () => {
  console.log(`\nListening on ${REDIRECT_URI}`);
  console.log(`Authorizing Gmail API sender account: ${gmailUser}`);
  console.log('\nOpen this URL in your browser if it does not open automatically:\n');
  console.log(authUrl);
  console.log('');
  openBrowser(authUrl);
});
