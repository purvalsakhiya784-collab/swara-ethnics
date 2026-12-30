import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, '..');

const readSrc = (rel) => fs.readFileSync(path.join(frontendRoot, rel), 'utf8');

describe('Admin Login Routing & Refresh Regression Tests', () => {
  it('registers /admin/login as a public top-level route in App.jsx outside ProtectedRoute', () => {
    const appSrc = readSrc('src/App.jsx');
    const adminLoginRouteIdx = appSrc.indexOf('<Route path="/admin/login" element={<AdminLoginPage />} />');
    const protectedAdminIdx = appSrc.indexOf('path="/admin"');
    assert.ok(adminLoginRouteIdx > -1, '/admin/login public route must exist in App.jsx');
    assert.ok(protectedAdminIdx > -1, '/admin protected route must exist in App.jsx');
    assert.ok(
      adminLoginRouteIdx < protectedAdminIdx,
      '/admin/login must be registered before /admin nested routes'
    );
    assert.match(
      appSrc,
      /<Route\s+path="\/admin"[\s\S]*?<Route path="\*" element=\{<Navigate to="\/admin\/dashboard" replace \/>\} \/>/,
      'Unknown /admin/* routes must stay inside /admin instead of bouncing to /'
    );
  });

  it('does not redirect customer-authenticated or unauthenticated visitors away from AdminLoginPage to /', () => {
    const loginSrc = readSrc('src/pages/AdminLoginPage.jsx');
    assert.match(
      loginSrc,
      /const\s+resolvedIsAdmin\s*=\s*typeof\s+isAdmin\s*===\s*'boolean'\s*\?\s*isAdmin\s*:\s*user\?\.role\s*===\s*'admin'/,
      'AdminLoginPage must safely derive resolvedIsAdmin if isAdmin is undefined'
    );
    assert.match(
      loginSrc,
      /if\s*\(!sessionReady\s*\|\|\s*!isAuthenticated\s*\|\|\s*!resolvedIsAdmin\)\s*return;/,
      'AdminLoginPage must only auto-redirect when sessionReady && isAuthenticated && resolvedIsAdmin'
    );
    assert.doesNotMatch(
      loginSrc,
      /navigate\(\s*['"]\/['"]/,
      'AdminLoginPage must never redirect /admin/login visitors to customer homepage /'
    );
  });

  it('waits for sessionReady in ProtectedRoute and preserves requested admin URL across /admin/login', () => {
    const protectedSrc = readSrc('src/components/ProtectedRoute.jsx');
    assert.match(protectedSrc, /if\s*\(!sessionReady\)/, 'ProtectedRoute must wait for sessionReady');
    assert.match(
      protectedSrc,
      /\/admin\/login\?redirect=\$\{encodeURIComponent\(requestedPath\)\}/,
      'ProtectedRoute must preserve requested admin path in redirect query param'
    );
  });

  it('configures SPA rewrite fallback in public/_redirects', () => {
    const redirects = readSrc('public/_redirects');
    assert.match(redirects, /^\/\*\s+\/index\.html\s+200$/m);
  });

  it('declares isAdmin safely in UserProfileMenu and avoids unused hero image preload in index.html', () => {
    const menuSrc = readSrc('src/components/UserProfileMenu.jsx');
    assert.match(
      menuSrc,
      /export function AdminProfileMenu[\s\S]*?const\s+\{\s*user,\s*isAdmin,\s*logout\s*\}\s*=\s*useAuth\(\);/,
      'AdminProfileMenu must destructure isAdmin from useAuth()'
    );
    const indexHtml = readSrc('index.html');
    assert.doesNotMatch(indexHtml, /rel="preload"[^>]*coord-magenta-1\.jpg/);
  });

  it('wires Customer Forgot Password and Reset Password flow in LoginPage.jsx while keeping Google login', () => {
    const loginSrc = readSrc('src/pages/LoginPage.jsx');
    assert.match(loginSrc, /\/auth\/forgot-password/);
    assert.match(loginSrc, /\/auth\/verify-reset-otp/);
    assert.match(loginSrc, /\/auth\/reset-password/);
    assert.match(loginSrc, /GoogleAuthButton/);
  });
});
