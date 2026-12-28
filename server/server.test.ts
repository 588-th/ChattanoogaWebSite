import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import type { AddressInfo } from 'node:net';
import {
  hashPassword,
  normalizeUsername,
  signSessionToken,
  validatePasswordStrength,
  validateUsername,
  verifyEnvPassword,
  verifyPassword,
  verifySessionToken,
} from './auth.ts';
import {
  isSafeUploadFilename,
  parseAndValidateImageUpload,
  resolveConfinedUploadPath,
} from './uploads.ts';
import { renderHydratedIndexHtml } from './compression.ts';
import { createClubDatabase } from './db.ts';
import { createApiApp } from '../server.ts';
import {
  DEFAULT_SITE_CONTENT,
  isValidMediaUrl,
  resolveGalleryCaption,
} from '../src/data/cmsSchema.ts';

test('scrypt password hashing and username/password validation work reliably', () => {
  const hash = hashPassword('swing-perm-2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('swing-perm-2026', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);
  assert.equal(verifyPassword('swing-perm-2026', 'malformed'), false);
  assert.equal(verifyEnvPassword('secret123', 'secret123'), true);
  assert.equal(verifyEnvPassword('secret12', 'secret123'), false);
  assert.notEqual(validatePasswordStrength('12345'), null);
  assert.equal(validatePasswordStrength('123456'), null);

  assert.equal(normalizeUsername('  Evgeny_Perm '), 'evgeny_perm');
  assert.equal(validateUsername('evgeny'), null);
  assert.equal(validateUsername('anna.o-2'), null);
  assert.notEqual(validateUsername('ab'), null);
  assert.notEqual(validateUsername('bad user'), null);
  assert.notEqual(validateUsername('админ'), null);
});

test('signed Bearer session tokens include role & tokenVersion and reject tampering, expiry, and revocation', () => {
  const secret = crypto.randomBytes(32);
  const revoked = new Set<string>();
  const now = 1_700_000_000_000;

  const { token } = signSessionToken(
    secret,
    { userId: 'owner-1', username: 'owner', role: 'owner', tokenVersion: 2 },
    now,
  );
  const verified = verifySessionToken(token, secret, revoked, now + 1000);
  assert.ok(verified);
  assert.equal(verified.sub, 'owner-1');
  assert.equal(verified.username, 'owner');
  assert.equal(verified.role, 'owner');
  assert.equal(verified.tv, 2);

  // Tampered token rejected
  assert.equal(verifySessionToken(`${token}x`, secret, revoked, now + 1000), null);

  // Wrong secret rejected
  assert.equal(verifySessionToken(token, crypto.randomBytes(32), revoked, now + 1000), null);

  // Expired token rejected
  assert.equal(verifySessionToken(token, secret, revoked, now + 48 * 3600 * 1000), null);

  // Revoked token rejected
  revoked.add(verified.jti);
  assert.equal(verifySessionToken(token, secret, revoked, now + 1000), null);
});

test('SQLite database auto-seeds defaults, enforces atomic owner claim, protects owner from deletion, and stores audit logs', () => {
  const db = createClubDatabase(':memory:');
  try {
    const initial = db.getFullContent();
    assert.equal(initial.siteConfig.name, DEFAULT_SITE_CONTENT.siteConfig.name);
    assert.equal(initial.directions.length, 3);
    assert.equal(initial.pricingOptions.length, 0);
    assert.equal(initial.venues.length, 3);
    assert.equal(initial.scheduleSlots.length, DEFAULT_SITE_CONTENT.scheduleSlots.length);

    // Update direction & restore defaults
    db.upsertDirection({
      ...initial.directions[0],
      startDate: '15 января',
    });
    assert.equal(db.getFullContent().directions[0].startDate, '15 января');

    db.resetToDefaults();
    assert.equal(db.getFullContent().directions[0].startDate, DEFAULT_SITE_CONTENT.directions[0].startDate);

    // Atomic owner claim: only first owner succeeds
    assert.equal(db.hasOwnerUser(), false);
    assert.equal(
      db.claimOwnerUser({
        id: 'owner-1',
        username: 'boss',
        displayName: 'Владелец',
        passwordHash: hashPassword('first-pass'),
      }),
      true,
    );
    assert.equal(
      db.claimOwnerUser({
        id: 'owner-2',
        username: 'attacker',
        displayName: 'Attacker',
        passwordHash: hashPassword('second-pass'),
      }),
      false,
    );
    assert.equal(db.hasOwnerUser(), true);

    // Owner cannot be deleted via deleteAdminUser
    assert.equal(db.deleteAdminUser('owner-1').deleted, false);

    // Create & delete regular admin
    const created = db.createAdminUser({
      id: 'adm-1',
      username: 'anna',
      displayName: 'Анна',
      passwordHash: hashPassword('anna-pass'),
      createdBy: 'boss',
    });
    assert.ok(created);
    assert.equal(created.role, 'admin');
    // Duplicate username rejected
    assert.equal(
      db.createAdminUser({
        id: 'adm-2',
        username: 'ANNA',
        displayName: 'Duplicate',
        passwordHash: hashPassword('dup-pass'),
        createdBy: 'boss',
      }),
      null,
    );
    assert.equal(db.listAdminUsers().length, 2);
    assert.equal(db.deleteAdminUser('adm-1').deleted, true);
    assert.equal(db.listAdminUsers().length, 1);
  } finally {
    db.close();
  }
});

test('Express API enforces Owner-only user management, multi-admin login, instant token invalidation, audit logging, and XSS URL blocking', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '' });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Public content readable without auth
    const contentRes = await fetch(`${baseUrl}/api/content`);
    assert.equal(contentRes.status, 200);
    const content = await contentRes.json();
    assert.equal(content.directions.length, 3);

    // Unauthenticated write rejected (401)
    const unauthRes = await fetch(`${baseUrl}/api/directions/${content.directions[0].id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(content.directions[0]),
    });
    assert.equal(unauthRes.status, 401);

    // 1. First-run Owner claim
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'boss',
        displayName: 'Владелец клуба',
        password: 'owner-secret-pass',
      }),
    });
    assert.equal(setupRes.status, 201);
    const ownerSession = await setupRes.json();
    assert.ok(ownerSession.token);
    assert.equal(ownerSession.user.role, 'owner');
    assert.equal(ownerSession.user.username, 'boss');

    // Second setup attempt blocked (409)
    const secondSetup = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'evil', password: 'attacker-pass' }),
    });
    assert.equal(secondSetup.status, 409);

    // 2. Owner creates a regular admin user "anna"
    const createAdminRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerSession.token}`,
      },
      body: JSON.stringify({
        username: 'anna',
        displayName: 'Анна Островская',
        password: 'anna-secret-pass',
      }),
    });
    assert.equal(createAdminRes.status, 201);
    const createdPayload = await createAdminRes.json();
    assert.equal(createdPayload.user.username, 'anna');
    assert.equal(createdPayload.user.role, 'admin');
    const annaId = createdPayload.user.id as string;

    // 3. Failed login attempt is rejected (401) and logged WITHOUT password
    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'anna', password: 'WRONG-PASSWORD-XYZ' }),
    });
    assert.equal(badLoginRes.status, 401);

    // 4. Regular admin logs in with username + password
    const annaLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'anna', password: 'anna-secret-pass' }),
    });
    assert.equal(annaLoginRes.status, 200);
    const annaSession = await annaLoginRes.json();
    assert.equal(annaSession.user.role, 'admin');
    assert.equal(annaSession.user.username, 'anna');

    // 5. Regular admin CAN edit content & reorder items
    const updatedDirection = {
      ...content.directions[0],
      startDate: '20 января',
    };
    const saveRes = await fetch(`${baseUrl}/api/directions/${updatedDirection.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${annaSession.token}`,
      },
      body: JSON.stringify(updatedDirection),
    });
    assert.equal(saveRes.status, 200);

    // 6. Regular admin CANNOT view, create, reset, or delete admin users (403 Forbidden!)
    const adminListUsersRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${annaSession.token}` },
    });
    assert.equal(adminListUsersRes.status, 403);

    const adminCreateUserRes = await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${annaSession.token}`,
      },
      body: JSON.stringify({ username: 'rogue', password: 'rogue-password' }),
    });
    assert.equal(adminCreateUserRes.status, 403);

    const adminDeleteUserRes = await fetch(`${baseUrl}/api/admin/users/${ownerSession.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${annaSession.token}` },
    });
    assert.equal(adminDeleteUserRes.status, 403);

    // 7. Regular admin audit log view is scoped strictly to their own actions
    const annaLogsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${annaSession.token}` },
    });
    assert.equal(annaLogsRes.status, 200);
    const { logs: annaLogs } = await annaLogsRes.json();
    assert.ok(annaLogs.length >= 2);
    assert.ok(annaLogs.every((l: { actorUsername: string }) => l.actorUsername === 'anna'));

    // 8. Owner sees ALL audit logs (both boss & anna), and password is NEVER logged
    const ownerLogsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${ownerSession.token}` },
    });
    assert.equal(ownerLogsRes.status, 200);
    const { logs: ownerLogs } = await ownerLogsRes.json();
    const actions = ownerLogs.map((l: { action: string }) => l.action);
    assert.ok(actions.includes('auth.setup'));
    assert.ok(actions.includes('user.create'));
    assert.ok(actions.includes('auth.login_failed'));
    assert.ok(actions.includes('auth.login'));
    assert.ok(actions.includes('direction.save'));
    assert.equal(JSON.stringify(ownerLogs).includes('WRONG-PASSWORD-XYZ'), false);
    assert.equal(JSON.stringify(ownerLogs).includes('anna-secret-pass'), false);

    // 9. Owner resets Anna's password -> Anna's existing token is immediately revoked (401)
    const resetPassRes = await fetch(`${baseUrl}/api/admin/users/${annaId}/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerSession.token}`,
      },
      body: JSON.stringify({ newPassword: 'anna-new-password' }),
    });
    assert.equal(resetPassRes.status, 200);

    const annaStaleReq = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${annaSession.token}` },
    });
    assert.equal(annaStaleReq.status, 401);

    // 10. Owner deletes Anna -> Anna can no longer log in, Owner cannot delete self
    const delSelfRes = await fetch(`${baseUrl}/api/admin/users/${ownerSession.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerSession.token}` },
    });
    assert.equal(delSelfRes.status, 400);

    const delAnnaRes = await fetch(`${baseUrl}/api/admin/users/${annaId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${ownerSession.token}` },
    });
    assert.equal(delAnnaRes.status, 200);

    const annaLoginAfterDelete = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'anna', password: 'anna-new-password' }),
    });
    assert.equal(annaLoginAfterDelete.status, 401);

    // 11. XSS URL rejection & collection reorder still enforced
    const xssRes = await fetch(`${baseUrl}/api/social-links/bad`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerSession.token}`,
      },
      body: JSON.stringify({
        id: 'bad',
        name: 'Bad',
        shortLabel: 'Bad',
        url: 'javascript:alert(1)',
        showInHeader: true,
        isPrimary: false,
        order: 5,
      }),
    });
    assert.equal(xssRes.status, 400);

    const reversedDirIds = [...content.directions.map((d: { id: string }) => d.id)].reverse();
    const reorderRes = await fetch(`${baseUrl}/api/reorder/directions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerSession.token}`,
      },
      body: JSON.stringify({ orderedIds: reversedDirIds }),
    });
    assert.equal(reorderRes.status, 200);
    const afterReorder = await reorderRes.json();
    assert.deepEqual(
      afterReorder.directions.map((d: { id: string }) => d.id),
      reversedDirIds,
    );

    // 12. Logout revokes owner token
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerSession.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/reset-defaults`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerSession.token}` },
    });
    assert.equal(afterLogout.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

// Minimal 1x1 transparent PNG
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

test('upload magic-byte validator accepts valid JPG/PNG/WebP and rejects SVG, spoofed MIME, and traversal', () => {
  const png = parseAndValidateImageUpload(TINY_PNG_DATA_URL);
  assert.equal(png.ok, true);
  if (png.ok) {
    assert.equal(png.data.ext, 'png');
    assert.equal(png.data.mime, 'image/png');
  }

  // Minimal valid JPEG header (>= 12 bytes)
  const fakeJpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
  const jpg = parseAndValidateImageUpload(
    `data:image/jpeg;base64,${fakeJpgBytes.toString('base64')}`,
  );
  assert.equal(jpg.ok, true);

  // Minimal valid WebP header
  const fakeWebp = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ', 'binary');
  const webp = parseAndValidateImageUpload(
    `data:image/webp;base64,${fakeWebp.toString('base64')}`,
  );
  assert.equal(webp.ok, true);

  // Malicious SVG payloads MUST be rejected (XSS / XXE / external resource risk)
  const xssSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
  ).toString('base64');
  assert.equal(parseAndValidateImageUpload(`data:image/svg+xml;base64,${xssSvgB64}`).ok, false);

  const onloadSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>',
  ).toString('base64');
  assert.equal(parseAndValidateImageUpload(`data:image/svg+xml;base64,${onloadSvgB64}`).ok, false);

  const foreignObjSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror=alert(1)></body></foreignObject></svg>',
  ).toString('base64');
  assert.equal(parseAndValidateImageUpload(`data:image/svg+xml;base64,${foreignObjSvgB64}`).ok, false);

  const doctypeSvgB64 = Buffer.from(
    '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg">&xxe;</svg>',
  ).toString('base64');
  assert.equal(parseAndValidateImageUpload(`data:image/svg+xml;base64,${doctypeSvgB64}`).ok, false);

  const externalHrefSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/track.png" width="10" height="10"/></svg>',
  ).toString('base64');
  assert.equal(parseAndValidateImageUpload(`data:image/svg+xml;base64,${externalHrefSvgB64}`).ok, false);

  // Clean vector SVG (including internal #id defs & styles) MUST be accepted
  const cleanSvgB64 = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g"><stop offset="0%" stop-color="#fff"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/></svg>',
  ).toString('base64');
  const cleanSvg = parseAndValidateImageUpload(`data:image/svg+xml;base64,${cleanSvgB64}`);
  assert.equal(cleanSvg.ok, true);
  if (cleanSvg.ok) {
    assert.equal(cleanSvg.data.ext, 'svg');
    assert.equal(cleanSvg.data.mime, 'image/svg+xml');
  }

  // Real bundled club SVG logos MUST pass validation cleanly
  const logoWhite = fs.readFileSync(path.resolve(process.cwd(), 'public/assets/LogoWhite.svg'));
  assert.equal(
    parseAndValidateImageUpload(`data:image/svg+xml;base64,${logoWhite.toString('base64')}`).ok,
    true,
  );
  const logoBlack = fs.readFileSync(path.resolve(process.cwd(), 'public/assets/LogoBlack.svg'));
  assert.equal(
    parseAndValidateImageUpload(`data:image/svg+xml;base64,${logoBlack.toString('base64')}`).ok,
    true,
  );

  // Spoofed MIME (SVG bytes claiming to be PNG) MUST be rejected
  assert.equal(parseAndValidateImageUpload(`data:image/png;base64,${cleanSvgB64}`).ok, false);
  // Mismatched MIME (PNG bytes claiming to be JPEG or SVG) MUST be rejected
  assert.equal(parseAndValidateImageUpload(`data:image/jpeg;base64,${TINY_PNG_BASE64}`).ok, false);
  assert.equal(parseAndValidateImageUpload(`data:image/svg+xml;base64,${TINY_PNG_BASE64}`).ok, false);

  // Path confinement checks
  assert.equal(isSafeUploadFilename('upload-abc12345-deadbeef.png'), true);
  assert.equal(isSafeUploadFilename('upload-abc12345-deadbeef.svg'), true);
  assert.equal(isSafeUploadFilename('../secret.png'), false);
  assert.equal(isSafeUploadFilename('upload-abc12345.html'), false);
  assert.equal(resolveConfinedUploadPath('/tmp/uploads', '../etc/passwd'), null);
  assert.equal(isValidMediaUrl('/uploads/upload-abc12345-deadbeef.png'), true);
  assert.equal(isValidMediaUrl('/uploads/upload-abc12345-deadbeef.svg'), true);
  assert.equal(isValidMediaUrl('/uploads/../secret.png'), false);
  assert.equal(isValidMediaUrl('/assets/../secret.png'), false);
});

test('uploads, backup/restore RBAC, announcement banner, venue mapUrl, and draft visibility work end-to-end', async () => {
  const tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chattanooga-uploads-'));
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '', uploadsDir: tempUploadsDir });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // Claim owner & create regular admin
    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await ownerRes.json();

    await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ username: 'editor', displayName: 'Редактор', password: 'editor-password' }),
    });
    const editorLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'editor', password: 'editor-password' }),
    });
    const editor = await editorLogin.json();

    // 1. Default venues include Yandex Maps Perm links & visibility defaults to true
    const initRes = await fetch(`${baseUrl}/api/content`);
    const initial = await initRes.json();
    assert.ok(initial.venues.every((v: { mapUrl: string }) => v.mapUrl.startsWith('https://yandex.ru/maps/')));
    assert.ok(initial.directions.every((d: { isVisible: boolean }) => d.isVisible === true));
    assert.ok(initial.events.every((e: { isVisible: boolean }) => e.isVisible === true));
    assert.ok(initial.faqItems.every((f: { isVisible: boolean }) => f.isVisible === true));

    // 2. Authenticated upload works, serves with X-Content-Type-Options: nosniff, unauth rejected
    const unauthUpload = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dataUrl: TINY_PNG_DATA_URL }),
    });
    assert.equal(unauthUpload.status, 401);

    const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${editor.token}`,
      },
      body: JSON.stringify({ dataUrl: TINY_PNG_DATA_URL }),
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    assert.match(uploaded.url, /^\/uploads\/upload-[a-z0-9-]+\.png$/);

    const servedImg = await fetch(`${baseUrl}${uploaded.url}`);
    assert.equal(servedImg.status, 200);
    assert.equal(servedImg.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(servedImg.headers.get('content-type'), 'image/png');

    // Invalid filename returns 404
    const badFileRes = await fetch(`${baseUrl}/uploads/not-allowed.svg`);
    assert.equal(badFileRes.status, 404);

    // 3. Save announcement banner, venue mapUrl, and hidden draft direction/event/FAQ
    const cfgSave = await fetch(`${baseUrl}/api/site-config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        ...initial.siteConfig,
        announcementEnabled: true,
        announcementText: 'Субботняя вечеринка на ул. Окулова в 20:00!',
        announcementLinkLabel: 'Смотреть расписание',
        announcementLinkUrl: '#schedule',
      }),
    });
    assert.equal(cfgSave.status, 200);
    const afterCfg = await cfgSave.json();
    assert.equal(afterCfg.siteConfig.announcementEnabled, true);
    assert.equal(afterCfg.siteConfig.announcementText, 'Субботняя вечеринка на ул. Окулова в 20:00!');

    // XSS in announcement link rejected
    const badAnnouncement = await fetch(`${baseUrl}/api/site-config`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        ...initial.siteConfig,
        announcementEnabled: true,
        announcementText: 'Тест',
        announcementLinkUrl: 'javascript:alert(1)',
      }),
    });
    assert.equal(badAnnouncement.status, 400);

    // Hide one direction
    const hideDirRes = await fetch(`${baseUrl}/api/directions/${initial.directions[0].id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ ...initial.directions[0], isVisible: false }),
    });
    assert.equal(hideDirRes.status, 200);
    const afterHide = await hideDirRes.json();
    assert.equal(afterHide.directions[0].isVisible, false);

    // 4. Owner-only backup & restore: editor gets 403, owner gets clean JSON without password hashes
    const editorBackup = await fetch(`${baseUrl}/api/admin/backup`, {
      headers: { Authorization: `Bearer ${editor.token}` },
    });
    assert.equal(editorBackup.status, 403);

    const ownerBackupRes = await fetch(`${baseUrl}/api/admin/backup`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(ownerBackupRes.status, 200);
    const backupJson = await ownerBackupRes.json();
    assert.equal(backupJson.version, 1);
    assert.equal(JSON.stringify(backupJson).includes('scrypt$'), false);
    assert.equal(JSON.stringify(backupJson).includes('passwordHash'), false);

    // Reset to defaults, then restore backup -> customized announcement & hidden direction return!
    await fetch(`${baseUrl}/api/reset-defaults`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const afterReset = await (await fetch(`${baseUrl}/api/content`)).json();
    assert.equal(afterReset.siteConfig.announcementEnabled, false);
    assert.equal(afterReset.directions[0].isVisible, true);

    // Editor cannot restore (403)
    const editorRestore = await fetch(`${baseUrl}/api/admin/restore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${editor.token}`,
      },
      body: JSON.stringify(backupJson),
    });
    assert.equal(editorRestore.status, 403);

    // Invalid backup payload rejected (400)
    const invalidRestore = await fetch(`${baseUrl}/api/admin/restore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ version: 1, content: { siteConfig: { name: '' } } }),
    });
    assert.equal(invalidRestore.status, 400);

    // Valid owner restore succeeds
    const ownerRestore = await fetch(`${baseUrl}/api/admin/restore`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify(backupJson),
    });
    assert.equal(ownerRestore.status, 200);
    const restored = await ownerRestore.json();
    assert.equal(restored.siteConfig.announcementEnabled, true);
    assert.equal(restored.siteConfig.announcementText, 'Субботняя вечеринка на ул. Окулова в 20:00!');
    assert.equal(restored.directions[0].isVisible, false);

    // Audit log recorded upload, backup export, and backup restore
    const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs } = await logsRes.json();
    const actions = logs.map((l: { action: string }) => l.action);
    assert.ok(actions.includes('media.upload'));
    assert.ok(actions.includes('backup.export'));
    assert.ok(actions.includes('backup.restore'));
    assert.ok(actions.includes('direction.hide'));
    assert.ok(actions.includes('security.forbidden'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tempUploadsDir, { recursive: true, force: true });
  }
});

test('hiddenSections validation/persistence and detailed audit log diffs cover sections, deletes, reorders, and failed password changes', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '' });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const setupRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await setupRes.json();
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${owner.token}`,
    };

    const initial = await (await fetch(`${baseUrl}/api/content`)).json();
    assert.deepEqual(initial.siteConfig.hiddenSections, []);

    // Reject unknown section keys
    const invalidSectionRes = await fetch(`${baseUrl}/api/site-config`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        ...initial.siteConfig,
        hiddenSections: ['nonexistent'],
      }),
    });
    assert.equal(invalidSectionRes.status, 400);

    // Hide gallery & faq sections
    const hideSectionsRes = await fetch(`${baseUrl}/api/site-config`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        ...initial.siteConfig,
        hiddenSections: ['gallery', 'faq'],
      }),
    });
    assert.equal(hideSectionsRes.status, 200);
    const afterHide = await hideSectionsRes.json();
    assert.deepEqual(afterHide.siteConfig.hiddenSections, ['gallery', 'faq']);

    // Delete a venue -> audit should include human-readable address, not just ID
    const venueToDelete = initial.venues[0];
    const delVenueRes = await fetch(`${baseUrl}/api/venues/${venueToDelete.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(delVenueRes.status, 200);

    // Failed password change -> logged as auth.change_password_failed without leaking password
    const badPwRes = await fetch(`${baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ currentPassword: 'WRONG-CURRENT-PW', newPassword: 'new-valid-password' }),
    });
    assert.equal(badPwRes.status, 401);

    // Reorder directions -> audit should list readable dance names
    const reversedIds = [...initial.directions.map((d: { id: string }) => d.id)].reverse();
    await fetch(`${baseUrl}/api/reorder/directions`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ orderedIds: reversedIds }),
    });

    // Fetch audit logs and verify summaries & section filtering
    const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs } = await logsRes.json();

    const sectionLog = logs.find((l: { action: string }) => l.action === 'site_config.sections');
    assert.ok(sectionLog);
    assert.match(sectionLog.summary, /Галерея/);
    assert.match(sectionLog.summary, /Вопросы новичков/);

    const delVenueLog = logs.find((l: { action: string }) => l.action === 'venue.delete');
    assert.ok(delVenueLog);
    assert.ok(delVenueLog.summary.includes(venueToDelete.address));

    const badPwLog = logs.find((l: { action: string }) => l.action === 'auth.change_password_failed');
    assert.ok(badPwLog);
    assert.equal(JSON.stringify(logs).includes('WRONG-CURRENT-PW'), false);

    const reorderLog = logs.find((l: { action: string }) => l.action === 'collection.reorder');
    assert.ok(reorderLog);
    assert.ok(reorderLog.summary.includes('→'));

    // Section filter works on audit-logs endpoint
    const venuesOnlyRes = await fetch(
      `${baseUrl}/api/admin/audit-logs?section=${encodeURIComponent('Залы')}`,
      { headers: { Authorization: `Bearer ${owner.token}` } },
    );
    const { logs: venuesLogs } = await venuesOnlyRes.json();
    assert.ok(venuesLogs.length >= 1);
    assert.ok(venuesLogs.every((l: { section: string }) => l.section === 'Залы'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

test('built-in visitor analytics counts visits, deduplicates uniques, filters bots, sanitizes referrers, and enforces admin/owner permissions', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { sessionSecret: crypto.randomBytes(32) });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Unauthenticated analytics access must fail
    const unauthRes = await fetch(`${baseUrl}/api/admin/analytics`);
    assert.equal(unauthRes.status, 401);

    // Setup owner & create regular admin
    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-pass-123' }),
    });
    const owner = await ownerRes.json();

    await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
      body: JSON.stringify({ username: 'editor', displayName: 'Редактор', password: 'editor-pass-123' }),
    });
    const editorLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'editor', password: 'editor-pass-123' }),
    });
    const editor = await editorLoginRes.json();

    // 1. Bot user-agent is ignored
    const botRes = await fetch(`${baseUrl}/api/analytics/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'Googlebot/2.1' },
      body: JSON.stringify({ referrer: 'https://google.com/' }),
    });
    assert.equal(botRes.status, 204);

    // 2. Authenticated admin visit is ignored
    const adminVisitRes = await fetch(`${baseUrl}/api/analytics/visit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ referrer: 'https://vk.com/chattanooga' }),
    });
    assert.equal(adminVisitRes.status, 204);

    // 3. Same desktop visitor hits twice (from vk.com and malicious javascript: referrer) -> 2 views, 1 unique
    const desktopUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0';
    await fetch(`${baseUrl}/api/analytics/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
      body: JSON.stringify({ referrer: 'https://vk.com/chattanooga_perm' }),
    });
    await fetch(`${baseUrl}/api/analytics/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
      body: JSON.stringify({ referrer: 'javascript:alert(1)' }),
    });

    // 4. Mobile visitor from Telegram -> +1 view, +1 unique
    const mobileUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148';
    await fetch(`${baseUrl}/api/analytics/visit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': mobileUa,
      },
      body: JSON.stringify({ referrer: 'https://t.me/chattanooga_perm' }),
    });

    // 5. All-time unique social network click tracking: bot, admin, and invalid IDs must be ignored
    const contentRes = await fetch(`${baseUrl}/api/content`);
    const contentData = await contentRes.json();
    assert.ok(contentData.socialLinks.length >= 2);
    const firstSocial = contentData.socialLinks[0] as { id: string; name: string };
    const secondSocial = contentData.socialLinks[1] as { id: string; name: string };

    // Bot click -> ignored
    const botSocialRes = await fetch(`${baseUrl}/api/analytics/social-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'YandexBot/3.0' },
      body: JSON.stringify({ socialId: firstSocial.id, placement: 'header' }),
    });
    assert.equal(botSocialRes.status, 204);

    // Authenticated admin click -> ignored
    const adminSocialRes = await fetch(`${baseUrl}/api/analytics/social-click`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': desktopUa,
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ socialId: firstSocial.id, placement: 'header' }),
    });
    assert.equal(adminSocialRes.status, 204);

    // Non-existent / malicious socialId -> ignored
    const invalidSocialRes = await fetch(`${baseUrl}/api/analytics/social-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
      body: JSON.stringify({ socialId: '<script>alert(1)</script>', placement: 'header' }),
    });
    assert.equal(invalidSocialRes.status, 204);
    const missingSocialRes = await fetch(`${baseUrl}/api/analytics/social-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
      body: JSON.stringify({ socialId: 'nonexistent-social', placement: 'footer' }),
    });
    assert.equal(missingSocialRes.status, 204);

    // Same desktop visitor clicks firstSocial twice (header then footer) -> counts once (header)
    // Same desktop visitor clicks secondSocial twice (footer then invalid) -> counts once (footer)
    for (const click of [
      { socialId: firstSocial.id, placement: 'header', ua: desktopUa },
      { socialId: firstSocial.id, placement: 'footer', ua: desktopUa },
      { socialId: secondSocial.id, placement: 'footer', ua: desktopUa },
      { socialId: secondSocial.id, placement: 'unexpected-slot', ua: desktopUa },
      // Second unique visitor (mobileUa) clicks firstSocial (footer) and secondSocial (unexpected -> other)
      { socialId: firstSocial.id, placement: 'footer', ua: mobileUa },
      { socialId: secondSocial.id, placement: 'unexpected-slot', ua: mobileUa },
      // Duplicate by mobileUa on firstSocial -> ignored
      { socialId: firstSocial.id, placement: 'header', ua: mobileUa },
    ]) {
      const clickRes = await fetch(`${baseUrl}/api/analytics/social-click`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': click.ua },
        body: JSON.stringify({ socialId: click.socialId, placement: click.placement }),
      });
      assert.equal(clickRes.status, 204);
    }

    // Historical visit & click from >1 year ago to verify days=all spans full history
    // and repeating the same visitorHash on a later day does not increment social counter
    db.recordPageVisit({
      day: '2025-01-05',
      visitorHash: 'historical-visit-hash-1',
      isMobile: true,
      source: 'Яндекс',
    });
    db.recordSocialClick({
      day: '2025-01-10',
      socialId: firstSocial.id,
      socialName: firstSocial.name,
      placement: 'header',
      visitorHash: 'historical-visitor-hash-1',
    });
    db.recordSocialClick({
      day: '2026-12-28',
      socialId: firstSocial.id,
      socialName: firstSocial.name,
      placement: 'footer',
      visitorHash: 'historical-visitor-hash-1',
    });

    // Regular admin can read analytics (7-day window)
    const statsRes = await fetch(`${baseUrl}/api/admin/analytics?days=7`, {
      headers: { Authorization: `Bearer ${editor.token}` },
    });
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.equal(stats.daysWindow, 7);
    assert.equal(stats.isAllTime, false);
    assert.equal(stats.daily.length, 7);
    assert.equal(stats.today.views, 3);
    assert.equal(stats.today.uniqueVisitors, 2);
    assert.equal(stats.devices.desktopViews, 2);
    assert.equal(stats.devices.mobileViews, 1);
    assert.ok(stats.topSources.some((s: { source: string; views: number }) => s.source === 'ВКонтакте (vk.com)' && s.views === 1));
    assert.ok(stats.topSources.some((s: { source: string; views: number }) => s.source === 'Telegram' && s.views === 1));
    assert.ok(stats.topSources.some((s: { source: string; views: number }) => s.source === 'Прямой заход' && s.views === 1));
    assert.equal(JSON.stringify(stats).includes('javascript:'), false);
    assert.equal(JSON.stringify(stats).includes('<script>'), false);

    // 7-day window social clicks vs all-time KPI
    assert.equal(stats.socialClicks.today, 4);
    assert.equal(stats.socialClicks.last7Days, 4);
    assert.equal(stats.socialClicks.last30Days, 4);
    assert.equal(stats.socialClicks.windowTotal, 4);
    assert.equal(stats.socialClicks.allTime, 5);
    assert.equal(stats.socialClicks.firstDay, '2025-01-10');
    assert.equal(stats.daily[stats.daily.length - 1].socialClicks, 4);
    assert.equal(stats.socialClicks.byPlacement.header, 1);
    assert.equal(stats.socialClicks.byPlacement.footer, 2);
    assert.equal(stats.socialClicks.byPlacement.other, 1);

    // All-time analytics (days=all) spans from earliest recorded day (2025-01-05) through today
    const allStatsRes = await fetch(`${baseUrl}/api/admin/analytics?days=all`, {
      headers: { Authorization: `Bearer ${editor.token}` },
    });
    assert.equal(allStatsRes.status, 200);
    const allStats = await allStatsRes.json();
    assert.equal(allStats.isAllTime, true);
    assert.equal(allStats.daily.length, allStats.daysWindow);
    assert.equal(allStats.daily[0].day, '2025-01-05');
    assert.equal(allStats.daily[0].views, 1);
    assert.equal(allStats.devices.mobileViews, 2);
    assert.equal(allStats.devices.desktopViews, 2);
    assert.ok(allStats.topSources.some((s: { source: string; views: number }) => s.source === 'Яндекс' && s.views === 1));
    const jan10Point = allStats.daily.find((d: { day: string }) => d.day === '2025-01-10');
    assert.equal(jan10Point?.socialClicks, 1);

    // All-time unique social click assertions:
    // firstSocial: desktopUa (header) + mobileUa (footer) + historical (header) = 3
    // secondSocial: desktopUa (footer) + mobileUa (other) = 2
    assert.equal(allStats.socialClicks.windowTotal, 5);
    assert.equal(allStats.socialClicks.allTime, 5);
    assert.equal(allStats.socialClicks.byPlacement.header, 2);
    assert.equal(allStats.socialClicks.byPlacement.footer, 2);
    assert.equal(allStats.socialClicks.byPlacement.other, 1);
    const firstStat = allStats.socialClicks.items.find(
      (i: { socialId: string }) => i.socialId === firstSocial.id,
    );
    const secondStat = allStats.socialClicks.items.find(
      (i: { socialId: string }) => i.socialId === secondSocial.id,
    );
    assert.equal(firstStat.clicks, 3);
    assert.equal(firstStat.headerClicks, 2);
    assert.equal(firstStat.footerClicks, 1);
    assert.equal(secondStat.clicks, 2);
    assert.equal(secondStat.footerClicks, 1);
    assert.equal(secondStat.otherClicks, 1);

    // Regular admin cannot reset analytics
    const forbiddenReset = await fetch(`${baseUrl}/api/admin/analytics`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${editor.token}` },
    });
    assert.equal(forbiddenReset.status, 403);

    // Owner can reset analytics & audit log records it
    const resetRes = await fetch(`${baseUrl}/api/admin/analytics`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(resetRes.status, 200);
    const afterReset = await resetRes.json();
    assert.equal(afterReset.allTime.views, 0);
    assert.equal(afterReset.today.uniqueVisitors, 0);
    assert.equal(afterReset.socialClicks.today, 0);
    assert.equal(afterReset.socialClicks.windowTotal, 0);
    assert.equal(afterReset.socialClicks.allTime, 0);
    assert.equal(afterReset.socialClicks.firstDay, null);

    const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs?section=${encodeURIComponent('Статистика')}`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs } = await logsRes.json();
    assert.ok(logs.some((l: { action: string }) => l.action === 'analytics.reset'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

test('analytics tracks conversion funnel, UTM attribution, and section/action engagement safely', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '', sessionSecret: crypto.randomBytes(32) });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    assert.equal(ownerRes.status, 201);
    const owner = await ownerRes.json();

    const contentRes = await fetch(`${baseUrl}/api/content`);
    const content = await contentRes.json();
    const firstSocial = content.socialLinks[0];
    assert.ok(firstSocial);

    const desktopUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0';
    const mobileUa = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148';

    // 1. Two visits from desktopUa with unsanitized UTM (same unique visitor -> 2 views, 1 unique)
    for (let i = 0; i < 2; i++) {
      const res = await fetch(`${baseUrl}/api/analytics/visit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
        body: JSON.stringify({
          referrer: 'https://vk.com/chattanooga_perm',
          utmSource: 'VK <script>',
          utmMedium: 'Post',
          utmCampaign: 'Nabor Vesna!',
        }),
      });
      assert.equal(res.status, 204);
    }

    // Second unique visitor (mobileUa) visits without UTM
    const mobileVisitRes = await fetch(`${baseUrl}/api/analytics/visit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': mobileUa },
      body: JSON.stringify({ referrer: '' }),
    });
    assert.equal(mobileVisitRes.status, 204);

    // One unique social click by desktopUa
    const socialRes = await fetch(`${baseUrl}/api/analytics/social-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
      body: JSON.stringify({ socialId: firstSocial.id, placement: 'header' }),
    });
    assert.equal(socialRes.status, 204);

    // 2. Submit applications: one with matching UTM & comma-separated directions (pair), one organic (solo)
    const app1Res = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
      body: JSON.stringify({
        name: 'Иван Петров',
        contact: '@ivan_swing',
        direction: 'Линди-хоп, Бальбоа',
        partnerMode: 'pair',
        consentAccepted: true,
        utmSource: 'VK <script>',
        utmMedium: 'Post',
        utmCampaign: 'Nabor Vesna!',
      }),
    });
    assert.equal(app1Res.status, 201);

    const app2Res = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': mobileUa },
      body: JSON.stringify({
        name: 'Мария Смирнова',
        contact: '+79991112233',
        direction: 'Линди-хоп',
        partnerMode: 'solo',
        consentAccepted: true,
      }),
    });
    assert.equal(app2Res.status, 201);

    // 3. Engagement events: bot, admin, invalid targets must be ignored
    const botEngRes = await fetch(`${baseUrl}/api/analytics/engagement`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'YandexBot/3.0' },
      body: JSON.stringify({ kind: 'section', target: 'venues' }),
    });
    assert.equal(botEngRes.status, 204);

    const adminEngRes = await fetch(`${baseUrl}/api/analytics/engagement`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': desktopUa,
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ kind: 'action', target: 'venue_map' }),
    });
    assert.equal(adminEngRes.status, 204);

    for (const bad of [
      { kind: 'section', target: 'evil_section' },
      { kind: 'action', target: 'hack_action' },
      { kind: 'unknown', target: 'venues' },
    ]) {
      const badRes = await fetch(`${baseUrl}/api/analytics/engagement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': desktopUa },
        body: JSON.stringify(bad),
      });
      assert.equal(badRes.status, 204);
    }

    // Real engagement: desktopUa views 'venues' twice (unique=1, total=2) and clicks 'venue_map' twice (unique=1, total=2);
    // mobileUa views 'venues' once (venues unique=2, total=3) and opens 'faq_open' once.
    for (const evt of [
      { kind: 'section', target: 'venues', ua: desktopUa },
      { kind: 'section', target: 'venues', ua: desktopUa },
      { kind: 'section', target: 'venues', ua: mobileUa },
      { kind: 'action', target: 'venue_map', ua: desktopUa },
      { kind: 'action', target: 'venue_map', ua: desktopUa },
      { kind: 'action', target: 'faq_open', ua: mobileUa },
    ]) {
      const engRes = await fetch(`${baseUrl}/api/analytics/engagement`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'User-Agent': evt.ua },
        body: JSON.stringify({ kind: evt.kind, target: evt.target }),
      });
      assert.equal(engRes.status, 204);
    }

    // 4. Verify analytics summary
    const statsRes = await fetch(`${baseUrl}/api/admin/analytics?days=7`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();

    assert.equal(JSON.stringify(stats).includes('<script>'), false);

    // Funnel & applications
    assert.equal(stats.applications.today, 2);
    assert.equal(stats.applications.windowTotal, 2);
    assert.equal(stats.applications.allTime, 2);
    assert.equal(stats.applications.windowUniqueVisitors, 2);
    assert.equal(stats.applications.conversionRatePct, 100);
    assert.equal(stats.applications.socialConversionRatePct, 50);
    assert.equal(stats.applications.partnerSplit.pair, 1);
    assert.equal(stats.applications.partnerSplit.solo, 1);
    assert.equal(stats.daily[stats.daily.length - 1].applications, 2);
    const lindyDir = stats.applications.byDirection.find((d: { direction: string }) => d.direction === 'Линди-хоп');
    const balboaDir = stats.applications.byDirection.find((d: { direction: string }) => d.direction === 'Бальбоа');
    assert.equal(lindyDir?.count, 2);
    assert.equal(balboaDir?.count, 1);

    // UTM attribution (sanitized values)
    assert.equal(stats.utmCampaigns.length, 1);
    assert.equal(stats.utmCampaigns[0].source, 'vk_script');
    assert.equal(stats.utmCampaigns[0].medium, 'post');
    assert.equal(stats.utmCampaigns[0].campaign, 'nabor_vesna');
    assert.equal(stats.utmCampaigns[0].views, 2);
    assert.equal(stats.utmCampaigns[0].uniqueVisitors, 1);
    assert.equal(stats.utmCampaigns[0].applications, 1);
    assert.equal(stats.utmCampaigns[0].conversionRatePct, 100);

    // Engagement
    const venuesSec = stats.engagement.sections.find((s: { target: string }) => s.target === 'venues');
    assert.equal(venuesSec?.uniqueVisitors, 2);
    assert.equal(venuesSec?.totalEvents, 3);
    assert.equal(venuesSec?.reachPct, 100);

    const venueMapAct = stats.engagement.actions.find((a: { target: string }) => a.target === 'venue_map');
    assert.equal(venueMapAct?.uniqueVisitors, 1);
    assert.equal(venueMapAct?.totalEvents, 2);
    assert.equal(venueMapAct?.reachPct, 50);

    const faqAct = stats.engagement.actions.find((a: { target: string }) => a.target === 'faq_open');
    assert.equal(faqAct?.uniqueVisitors, 1);
    assert.equal(faqAct?.totalEvents, 1);

    // 5. Reset analytics clears UTM visits & engagement while preserving real user applications
    const resetRes = await fetch(`${baseUrl}/api/admin/analytics`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(resetRes.status, 200);
    const afterReset = await resetRes.json();
    assert.equal(afterReset.applications.allTime, 2);
    const resetVenues = afterReset.engagement.sections.find((s: { target: string }) => s.target === 'venues');
    assert.equal(resetVenues?.uniqueVisitors, 0);
    assert.equal(resetVenues?.totalEvents, 0);
    const resetVenueMap = afterReset.engagement.actions.find((a: { target: string }) => a.target === 'venue_map');
    assert.equal(resetVenueMap?.totalEvents, 0);
    // UTM visit counts reset to 0 (application attribution row remains with 0 visits)
    assert.equal(afterReset.utmCampaigns[0]?.views ?? 0, 0);
    assert.equal(afterReset.utmCampaigns[0]?.uniqueVisitors ?? 0, 0);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

test('audit log rollback restores siteConfig, items, deletions, and reorders with RBAC', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '', sessionSecret: crypto.randomBytes(32) });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    // Setup owner and regular admin
    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await ownerRes.json();

    await fetch(`${baseUrl}/api/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` },
      body: JSON.stringify({ username: 'editor', displayName: 'Редактор', password: 'editor-password' }),
    });
    const editorRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'editor', password: 'editor-password' }),
    });
    const editor = await editorRes.json();

    const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${owner.token}` };
    const editorHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${editor.token}` };

    const initial = await (await fetch(`${baseUrl}/api/content`)).json();
    const originalEntryPhrase = initial.siteConfig.entryPhrase;
    const originalIntakeDescription = initial.siteConfig.intakeDescription;
    assert.ok(originalEntryPhrase.length > 0);
    assert.ok(originalIntakeDescription.length > 0);

    // 1. Owner edits entryPhrase & intakeDescription
    const editCfgRes = await fetch(`${baseUrl}/api/site-config`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({
        ...initial.siteConfig,
        entryPhrase: 'Весенний набор открыт',
        intakeDescription: 'Обновлённое описание направлений клуба.',
      }),
    });
    assert.equal(editCfgRes.status, 200);
    const editedCfg = await editCfgRes.json();
    assert.equal(editedCfg.siteConfig.entryPhrase, 'Весенний набор открыт');
    assert.equal(editedCfg.siteConfig.intakeDescription, 'Обновлённое описание направлений клуба.');

    // Fetch owner audit logs & verify rollback_payload is never leaked
    const ownerLogsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs: ownerLogs } = await ownerLogsRes.json();
    assert.equal(JSON.stringify(ownerLogs).includes('rollback_payload'), false);
    assert.equal(JSON.stringify(ownerLogs).includes('rollbackPayload'), false);

    const cfgLog = ownerLogs.find((l: { action: string }) => l.action === 'site_config.update');
    assert.ok(cfgLog);
    assert.equal(cfgLog.canRollback, true);
    assert.equal(cfgLog.rolledBackAt, null);

    // 2. Auth logs cannot be rolled back (400)
    const loginLog = ownerLogs.find((l: { action: string }) => l.action === 'auth.setup');
    assert.ok(loginLog);
    assert.equal(loginLog.canRollback, false);
    const badAuthRollback = await fetch(`${baseUrl}/api/admin/audit-logs/${loginLog.id}/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(badAuthRollback.status, 400);

    // 3. Regular admin CANNOT roll back owner's change (403)
    const forbiddenRollback = await fetch(`${baseUrl}/api/admin/audit-logs/${cfgLog.id}/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${editor.token}` },
    });
    assert.equal(forbiddenRollback.status, 403);

    // 4. Owner rolls back their own site_config edit -> fields revert & second rollback returns 409
    const rollbackCfgRes = await fetch(`${baseUrl}/api/admin/audit-logs/${cfgLog.id}/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(rollbackCfgRes.status, 200);
    const rolledBackCfg = await rollbackCfgRes.json();
    assert.equal(rolledBackCfg.content.siteConfig.entryPhrase, originalEntryPhrase);
    assert.equal(rolledBackCfg.content.siteConfig.intakeDescription, originalIntakeDescription);
    assert.ok(rolledBackCfg.logs.some((l: { action: string }) => l.action === 'audit.rollback'));

    const doubleRollback = await fetch(`${baseUrl}/api/admin/audit-logs/${cfgLog.id}/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(doubleRollback.status, 409);

    // 5. Editor creates a new FAQ item and rolls back their own creation -> item is removed
    const newFaq = {
      id: 'faq-temp-rollback',
      question: 'Тестовый вопрос для отката?',
      answer: 'Временный ответ.',
      isVisible: true,
      order: 99,
    };
    const createFaqRes = await fetch(`${baseUrl}/api/faq/${newFaq.id}`, {
      method: 'PUT',
      headers: editorHeaders,
      body: JSON.stringify(newFaq),
    });
    assert.equal(createFaqRes.status, 200);
    assert.ok((await createFaqRes.json()).faqItems.some((f: { id: string }) => f.id === newFaq.id));

    const editorLogs = (
      await (
        await fetch(`${baseUrl}/api/admin/audit-logs`, {
          headers: { Authorization: `Bearer ${editor.token}` },
        })
      ).json()
    ).logs;
    const createFaqLog = editorLogs.find((l: { targetId: string }) => l.targetId === newFaq.id);
    assert.ok(createFaqLog);
    assert.equal(createFaqLog.canRollback, true);

    const rollbackCreateRes = await fetch(
      `${baseUrl}/api/admin/audit-logs/${createFaqLog.id}/rollback`,
      { method: 'POST', headers: { Authorization: `Bearer ${editor.token}` } },
    );
    assert.equal(rollbackCreateRes.status, 200);
    const afterRollbackCreate = await rollbackCreateRes.json();
    assert.equal(
      afterRollbackCreate.content.faqItems.some((f: { id: string }) => f.id === newFaq.id),
      false,
    );

    // 6. Editor deletes a direction, Owner rolls back the deletion -> direction is restored
    const dirToDelete = initial.directions[0];
    await fetch(`${baseUrl}/api/directions/${dirToDelete.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${editor.token}` },
    });
    const afterDelete = await (await fetch(`${baseUrl}/api/content`)).json();
    assert.equal(
      afterDelete.directions.some((d: { id: string }) => d.id === dirToDelete.id),
      false,
    );

    const allLogsAfterDel = (
      await (
        await fetch(`${baseUrl}/api/admin/audit-logs`, {
          headers: { Authorization: `Bearer ${owner.token}` },
        })
      ).json()
    ).logs;
    const delLog = allLogsAfterDel.find((l: { action: string }) => l.action === 'direction.delete');
    assert.ok(delLog);

    const restoreDelRes = await fetch(`${baseUrl}/api/admin/audit-logs/${delLog.id}/rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(restoreDelRes.status, 200);
    const restoredContent = (await restoreDelRes.json()).content;
    assert.ok(restoredContent.directions.some((d: { id: string }) => d.id === dirToDelete.id));

    // 7. Reorder rollback restores original direction order
    const beforeOrder = restoredContent.directions.map((d: { id: string }) => d.id);
    const reversedOrder = [...beforeOrder].reverse();
    await fetch(`${baseUrl}/api/reorder/directions`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ orderedIds: reversedOrder }),
    });
    const logsAfterReorder = (
      await (
        await fetch(`${baseUrl}/api/admin/audit-logs`, {
          headers: { Authorization: `Bearer ${owner.token}` },
        })
      ).json()
    ).logs;
    const reorderLog = logsAfterReorder.find(
      (l: { action: string }) => l.action === 'collection.reorder',
    );
    assert.ok(reorderLog);
    const undoReorderRes = await fetch(
      `${baseUrl}/api/admin/audit-logs/${reorderLog.id}/rollback`,
      { method: 'POST', headers: { Authorization: `Bearer ${owner.token}` } },
    );
    assert.equal(undoReorderRes.status, 200);
    const afterUndoReorder = (await undoReorderRes.json()).content;
    assert.deepEqual(
      afterUndoReorder.directions.map((d: { id: string }) => d.id),
      beforeOrder,
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

test('server-side upload pipeline automatically resizes and compresses oversized photos to WebP and rejects corrupted images', async () => {
  const { default: sharp } = await import('sharp');
  const tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chattanooga-compress-'));
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '', uploadsDir: tempUploadsDir });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await ownerRes.json();

    // Generate a large 2600x1700 photo-like JPEG (smooth gradients + subtle grain)
    const testW = 2600;
    const testH = 1700;
    const rawPixels = Buffer.alloc(testW * testH * 3);
    for (let y = 0; y < testH; y += 1) {
      for (let x = 0; x < testW; x += 1) {
        const idx = (y * testW + x) * 3;
        rawPixels[idx] = (x * 255) / testW;
        rawPixels[idx + 1] = (y * 255) / testH;
        rawPixels[idx + 2] = ((x + y) % 180) + 40;
      }
    }
    const largeJpeg = await sharp(rawPixels, {
      raw: { width: testW, height: testH, channels: 3 },
    })
      .jpeg({ quality: 98 })
      .toBuffer();

    const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        dataUrl: `data:image/jpeg;base64,${largeJpeg.toString('base64')}`,
      }),
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    assert.match(uploaded.url, /^\/uploads\/upload-[a-z0-9-]+\.webp$/);
    assert.equal(uploaded.format, 'webp');
    assert.equal(uploaded.width, 2200);
    assert.ok(uploaded.height <= 2200);
    assert.ok(uploaded.optimizedBytes < uploaded.originalBytes);

    const served = await fetch(`${baseUrl}${uploaded.url}`);
    assert.equal(served.status, 200);
    assert.equal(served.headers.get('content-type'), 'image/webp');
    assert.equal(served.headers.get('x-content-type-options'), 'nosniff');

    // Corrupted JPEG bytes with valid magic header MUST be rejected (400)
    const fakeCorruptedJpg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xde, 0xad, 0xbe, 0xef,
    ]);
    const badRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        dataUrl: `data:image/jpeg;base64,${fakeCorruptedJpg.toString('base64')}`,
      }),
    });
    assert.equal(badRes.status, 400);

    // Clean SVG upload succeeds without rasterization and is served with strict sandbox CSP
    const validSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><circle cx="60" cy="40" r="30" fill="#B85A06"/></svg>',
    );
    const svgUploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        dataUrl: `data:image/svg+xml;base64,${validSvg.toString('base64')}`,
      }),
    });
    assert.equal(svgUploadRes.status, 201);
    const svgUploaded = await svgUploadRes.json();
    assert.match(svgUploaded.url, /^\/uploads\/upload-[a-z0-9-]+\.svg$/);
    assert.equal(svgUploaded.format, 'svg');
    assert.equal(svgUploaded.width, 120);
    assert.equal(svgUploaded.height, 80);

    const svgServed = await fetch(`${baseUrl}${svgUploaded.url}`);
    assert.equal(svgServed.status, 200);
    assert.match(svgServed.headers.get('content-type') ?? '', /^image\/svg\+xml/);
    assert.equal(svgServed.headers.get('x-content-type-options'), 'nosniff');
    assert.match(svgServed.headers.get('content-security-policy') ?? '', /sandbox/);

    // Scripted SVG upload MUST be rejected (400)
    const scriptedSvg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    const badSvgRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        dataUrl: `data:image/svg+xml;base64,${scriptedSvg.toString('base64')}`,
      }),
    });
    assert.equal(badSvgRes.status, 400);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tempUploadsDir, { recursive: true, force: true });
  }
});

test('intake applications support public submission with validation, honeypot, rate limiting, and authenticated admin management', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '', sessionSecret: crypto.randomBytes(32) });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Admin list endpoint rejects unauthenticated access (401)
    const unauthList = await fetch(`${baseUrl}/api/admin/applications`);
    assert.equal(unauthList.status, 401);

    // Setup owner
    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await ownerRes.json();

    // 2. Invalid public submission rejected (400)
    const badSubmit = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'А', contact: '', direction: 'Линди-хоп' }),
    });
    assert.equal(badSubmit.status, 400);

    // 2b. Missing 152-FZ consent explicitly rejected (400)
    const noConsentSubmit = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Мария',
        contact: '@maria_swing',
        direction: 'Линди-хоп',
        consentAccepted: false,
      }),
    });
    assert.equal(noConsentSubmit.status, 400);

    // 3. Honeypot bot submission returns 201 silently without storing spam
    const botSubmit = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Spam Bot',
        contact: '@spambot',
        direction: 'Линди-хоп',
        website: 'https://spam.example',
      }),
    });
    assert.equal(botSubmit.status, 201);

    // 4. Valid public submission with multiple directions and 152-FZ consent succeeds (201)
    const okSubmit = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Мария',
        contact: '@maria_swing',
        direction: 'Линди-хоп, Бальбоа',
        partnerMode: 'pair',
        comment: 'Хотим прийти вдвоём!',
        consentAccepted: true,
      }),
    });
    assert.equal(okSubmit.status, 201);
    const created = await okSubmit.json();
    assert.equal(created.ok, true);
    assert.ok(created.id);

    // 5. Authenticated admin sees only real submission (not honeypot spam)
    const listRes = await fetch(`${baseUrl}/api/admin/applications`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(listRes.status, 200);
    const { applications } = await listRes.json();
    assert.equal(applications.length, 1);
    assert.equal(applications[0].name, 'Мария');
    assert.equal(applications[0].contact, '@maria_swing');
    assert.equal(applications[0].direction, 'Линди-хоп, Бальбоа');
    assert.equal(applications[0].partnerMode, 'pair');
    assert.equal(applications[0].status, 'new');

    // 6. Admin updates status & note
    const patchRes = await fetch(`${baseUrl}/api/admin/applications/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ status: 'enrolled', adminNote: 'Написали в Telegram' }),
    });
    assert.equal(patchRes.status, 200);
    const patched = await patchRes.json();
    assert.equal(patched.application.status, 'enrolled');
    assert.equal(patched.application.adminNote, 'Написали в Telegram');

    // Invalid status rejected (400)
    const badPatch = await fetch(`${baseUrl}/api/admin/applications/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ status: 'invalid-status' }),
    });
    assert.equal(badPatch.status, 400);

    // 7. Admin deletes application & audit log records update + delete
    const delRes = await fetch(`${baseUrl}/api/admin/applications/${created.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(delRes.status, 200);
    const afterDel = await delRes.json();
    assert.equal(afterDel.applications.length, 0);

    const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs } = await logsRes.json();
    assert.ok(logs.some((l: { action: string }) => l.action === 'application.update'));
    assert.ok(logs.some((l: { action: string }) => l.action === 'application.delete'));

    // 8. Rate limiter triggers 429 after 5 attempts from same IP within window
    // (we already sent 4 requests to /api/applications above: badSubmit, noConsentSubmit, botSubmit, okSubmit)
    await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Тест', contact: '@test_user', direction: 'Шэг', consentAccepted: true }),
    });
    const rateLimited = await fetch(`${baseUrl}/api/applications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Лишний', contact: 'vk.com/extra', direction: 'Шэг', consentAccepted: true }),
    });
    assert.equal(rateLimited.status, 429);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  }
});

test('media library lists built-in & uploaded files with usage tracking and supports manual-only authenticated deletion', async () => {
  const tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chattanooga-media-lib-'));
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, {
    adminPasswordEnv: '',
    sessionSecret: crypto.randomBytes(32),
    uploadsDir: tempUploadsDir,
  });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated requests MUST be rejected with 401
    const unauthList = await fetch(`${baseUrl}/api/admin/media`);
    assert.equal(unauthList.status, 401);

    const unauthDelete = await fetch(`${baseUrl}/api/admin/media/upload-abc12345-deadbeef.png`, {
      method: 'DELETE',
    });
    assert.equal(unauthDelete.status, 401);

    // Setup owner
    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await ownerRes.json();

    // 2. Initial media library contains built-in assets (non-deletable) and 0 uploads
    const initMediaRes = await fetch(`${baseUrl}/api/admin/media`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(initMediaRes.status, 200);
    const initMedia = await initMediaRes.json();
    assert.equal(initMedia.uploadedCount, 0);
    assert.ok(initMedia.items.length > 0);
    assert.ok(initMedia.items.every((i: { source: string; deletable: boolean }) => i.source === 'builtin' && i.deletable === false));

    // 3. Upload an image and attach it to gallery item so usage tracking picks it up
    const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({ dataUrl: TINY_PNG_DATA_URL }),
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    const uploadedFilename = path.basename(uploaded.url);

    // Attach uploaded URL to a new gallery item
    const galleryCreate = await fetch(`${baseUrl}/api/gallery/custom-media-photo`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${owner.token}`,
      },
      body: JSON.stringify({
        src: uploaded.url,
        alt: 'Тестовое фото медиатеки',
        caption: 'Тестовая подпись',
        kind: 'Фотография клуба',
        aspect: 'wide',
        order: 99,
      }),
    });
    assert.equal(galleryCreate.status, 200);

    // 4. Media library now lists the uploaded file with deletable: true and accurate usedIn
    const afterUploadRes = await fetch(`${baseUrl}/api/admin/media`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(afterUploadRes.status, 200);
    const afterUpload = await afterUploadRes.json();
    assert.equal(afterUpload.uploadedCount, 1);
    assert.ok(afterUpload.totalUploadedBytes > 0);
    const foundUploaded = afterUpload.items.find((i: { id: string }) => i.id === uploadedFilename);
    assert.ok(foundUploaded);
    assert.equal(foundUploaded.source, 'upload');
    assert.equal(foundUploaded.deletable, true);
    assert.ok(foundUploaded.usedIn.some((u: string) => u.includes('Галерея')));

    // 5. Invalid / traversal filenames rejected (400), missing valid filename returns 404
    const badNameRes = await fetch(`${baseUrl}/api/admin/media/..%2Fsecret.png`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(badNameRes.status, 400);

    const missingRes = await fetch(`${baseUrl}/api/admin/media/upload-00000000-00000000.png`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(missingRes.status, 404);

    // 6. Manual deletion removes file from disk, returns updated library, and logs media.delete
    const delRes = await fetch(`${baseUrl}/api/admin/media/${uploadedFilename}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(delRes.status, 200);
    const afterDel = await delRes.json();
    assert.equal(afterDel.uploadedCount, 0);
    assert.equal(fs.existsSync(path.join(tempUploadsDir, uploadedFilename)), false);

    const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs } = await auditRes.json();
    assert.ok(logs.some((l: { action: string }) => l.action === 'media.delete'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tempUploadsDir, { recursive: true, force: true });
  }
});

test('server compresses JSON with Brotli and Gzip and safely hydrates index.html with LCP preload & initial snapshot', async () => {
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, { adminPasswordEnv: '', sessionSecret: crypto.randomBytes(32) });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;

  const rawRequest = (
    urlPath: string,
    acceptEncoding: string,
  ): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> =>
    new Promise((resolve, reject) => {
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: urlPath,
          method: 'GET',
          headers: acceptEncoding ? { 'Accept-Encoding': acceptEncoding } : {},
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () =>
            resolve({
              status: res.statusCode ?? 0,
              headers: res.headers,
              body: Buffer.concat(chunks),
            }),
          );
        },
      );
      req.on('error', reject);
      req.end();
    });

  const tempStaticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chattanooga-static-test-'));
  const bigJsContent = `/* bundle */\n${'export const x = "chattanooga-swing-dance-club";\n'.repeat(8000)}`;
  fs.writeFileSync(path.join(tempStaticDir, 'bundle.js'), bigJsContent, 'utf8');
  const expressMod = await import('express');
  app.use('/static-test', expressMod.default.static(tempStaticDir));

  try {
    const plainRes = await rawRequest('/api/content', '');
    assert.equal(plainRes.status, 200);
    assert.equal(plainRes.headers['content-encoding'], undefined);

    const brRes = await rawRequest('/api/content', 'br, gzip');
    assert.equal(brRes.status, 200);
    assert.equal(brRes.headers['content-encoding'], 'br');
    assert.match(String(brRes.headers['vary'] ?? ''), /Accept-Encoding/i);
    assert.ok(brRes.body.length < plainRes.body.length / 2);
    const brDecoded = zlib.brotliDecompressSync(brRes.body).toString('utf8');
    assert.equal(brDecoded, plainRes.body.toString('utf8'));

    const gzipRes = await rawRequest('/api/content', 'gzip');
    assert.equal(gzipRes.status, 200);
    assert.equal(gzipRes.headers['content-encoding'], 'gzip');
    const gzipDecoded = zlib.gunzipSync(gzipRes.body).toString('utf8');
    assert.equal(gzipDecoded, plainRes.body.toString('utf8'));

    // Regression: large (>350KB) streamed static JS files MUST complete without backpressure hang
    const bigBrRes = await rawRequest('/static-test/bundle.js', 'br, gzip');
    assert.equal(bigBrRes.status, 200);
    assert.equal(bigBrRes.headers['content-encoding'], 'br');
    assert.equal(zlib.brotliDecompressSync(bigBrRes.body).toString('utf8'), bigJsContent);

    const bigGzipRes = await rawRequest('/static-test/bundle.js', 'gzip');
    assert.equal(bigGzipRes.status, 200);
    assert.equal(bigGzipRes.headers['content-encoding'], 'gzip');
    assert.equal(zlib.gunzipSync(bigGzipRes.body).toString('utf8'), bigJsContent);

    // Test hydrated HTML injection & XSS escaping
    const template =
      '<html><head><!--LCP_HERO_PRELOAD--><link rel="preload" as="image" href="/assets/old.jpg" /><!--/LCP_HERO_PRELOAD--></head><body><!--INITIAL_CONTENT--></body></html>';
    const snapshot = {
      ...DEFAULT_SITE_CONTENT,
      siteConfig: {
        ...DEFAULT_SITE_CONTENT.siteConfig,
        heroImage: '/uploads/upload-abc12345-deadbeef.webp',
        heroSubtitle: 'Тест </script><script>alert(1)</script>',
      },
    };
    const rendered = renderHydratedIndexHtml(template, snapshot);
    assert.match(
      rendered,
      /<link rel="preload" as="image" href="\/uploads\/upload-abc12345-deadbeef\.webp" referrerpolicy="no-referrer" fetchpriority="high" \/>/,
    );
    assert.ok(!rendered.includes('</script><script>alert(1)</script>'));
    assert.ok(rendered.includes('id="__INITIAL_CONTENT__"'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tempStaticDir, { recursive: true, force: true });
  }
});

test('media library supports renaming uploaded and built-in images and gallery resolves default media titles vs custom/empty overrides', async () => {
  const tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chattanooga-media-rename-'));
  const db = createClubDatabase(':memory:');
  const app = createApiApp(db, {
    adminPasswordEnv: '',
    sessionSecret: crypto.randomBytes(32),
    uploadsDir: tempUploadsDir,
  });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated rename MUST fail with 401
    const unauthRename = await fetch(`${baseUrl}/api/admin/media/label`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: '/assets/aistudio/Photo1_ee37466c.jpg', label: 'Хак' }),
    });
    assert.equal(unauthRename.status, 401);

    const ownerRes = await fetch(`${baseUrl}/api/auth/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', displayName: 'Владелец', password: 'owner-password' }),
    });
    const owner = await ownerRes.json();
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${owner.token}`,
    };

    // 2. Upload with originalName seeds a clean initial title without extension
    const uploadRes = await fetch(`${baseUrl}/api/uploads`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        dataUrl: TINY_PNG_DATA_URL,
        originalName: 'Весенняя_вечеринка_2026.png',
      }),
    });
    assert.equal(uploadRes.status, 201);
    const uploaded = await uploadRes.json();
    assert.equal(uploaded.label, 'Весенняя вечеринка 2026');

    // 3. Invalid URLs / traversal / empty label rejected with 400
    const traversalRename = await fetch(`${baseUrl}/api/admin/media/label`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ url: '/uploads/../etc/passwd', label: 'Плохой путь' }),
    });
    assert.equal(traversalRename.status, 400);

    const emptyLabelRename = await fetch(`${baseUrl}/api/admin/media/label`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ url: uploaded.url, label: '   ' }),
    });
    assert.equal(emptyLabelRename.status, 400);

    // 4. Add gallery items: one linked to media title, one custom text, one explicitly empty
    const mediaGalleryRes = await fetch(`${baseUrl}/api/gallery/gal-media-mode`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        src: uploaded.url,
        alt: '',
        caption: '',
        captionMode: 'media',
        kind: 'Фотография клуба',
        aspect: 'wide',
        order: 90,
      }),
    });
    assert.equal(mediaGalleryRes.status, 200);

    const customGalleryRes = await fetch(`${baseUrl}/api/gallery/gal-custom-empty`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        src: uploaded.url,
        alt: 'Без подписи',
        caption: '',
        captionMode: 'custom',
        kind: 'Фотография клуба',
        aspect: 'wide',
        order: 91,
      }),
    });
    assert.equal(customGalleryRes.status, 200);

    const overrideGalleryRes = await fetch(`${baseUrl}/api/gallery/gal-custom-text`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        src: uploaded.url,
        alt: 'Своя подпись',
        caption: 'Открытие летнего сезона',
        captionMode: 'custom',
        kind: 'Фотография клуба',
        aspect: 'wide',
        order: 92,
      }),
    });
    assert.equal(overrideGalleryRes.status, 200);

    // 5. Rename both uploaded and built-in image -> live gallery caption updates automatically
    const renameUploadedRes = await fetch(`${baseUrl}/api/admin/media/label`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ url: uploaded.url, label: 'Субботний линди-хоп на Окулова' }),
    });
    assert.equal(renameUploadedRes.status, 200);
    const afterRename = await renameUploadedRes.json();
    assert.equal(afterRename.ok, true);
    assert.equal(afterRename.content.mediaLabels[uploaded.url], 'Субботний линди-хоп на Окулова');

    const builtinUrl = '/assets/aistudio/Photo1_ee37466c.jpg';
    const renameBuiltinRes = await fetch(`${baseUrl}/api/admin/media/label`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ url: builtinUrl, label: 'Общий кадр вечеринки' }),
    });
    assert.equal(renameBuiltinRes.status, 200);
    const afterBuiltinRename = await renameBuiltinRes.json();
    assert.equal(afterBuiltinRename.content.mediaLabels[builtinUrl], 'Общий кадр вечеринки');

    // Verify public /api/content exposes mediaLabels and gallery caption modes accurately
    const publicContent = await (await fetch(`${baseUrl}/api/content`)).json();
    const mediaItem = publicContent.galleryItems.find((g: { id: string }) => g.id === 'gal-media-mode');
    const emptyItem = publicContent.galleryItems.find((g: { id: string }) => g.id === 'gal-custom-empty');
    const customItem = publicContent.galleryItems.find((g: { id: string }) => g.id === 'gal-custom-text');

    assert.equal(mediaItem.captionMode, 'media');
    assert.equal(resolveGalleryCaption(mediaItem, publicContent.mediaLabels), 'Субботний линди-хоп на Окулова');
    assert.equal(resolveGalleryCaption(emptyItem, publicContent.mediaLabels), '');
    assert.equal(resolveGalleryCaption(customItem, publicContent.mediaLabels), 'Открытие летнего сезона');

    // Audit log recorded media.rename
    const auditRes = await fetch(`${baseUrl}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    const { logs } = await auditRes.json();
    assert.ok(logs.some((l: { action: string }) => l.action === 'media.rename'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
    fs.rmSync(tempUploadsDir, { recursive: true, force: true });
  }
});







