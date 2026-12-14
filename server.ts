import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import nodemailer from 'nodemailer';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { db, DEPARTMENT_NAMES, CATEGORY_TO_DEPT } from './server/db.ts';
import { getIndexedWards, getWardsGeoJsonRaw, lookupWardByCoords, getWardByNo } from './server/wards.ts';
import {
  computeWardAccountabilitySummaries,
  computeWardAnalytics,
  findNearestDepartmentWorkerTeam,
} from './server/routing.ts';
import { ensureComprehensiveSampleData } from './server/seed.ts';

ensureComprehensiveSampleData();

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

// Signing key held in server memory if not provided in env
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'fixuru.otp@gmail.com').trim().toLowerCase();
const DEFAULT_GMAIL_USER = (process.env.GMAIL_USER || 'trishakkadventurousgirl@gmail.com').trim();

interface AuthUser {
  id: string;
  role: 'citizen' | 'worker' | 'admin';
  full_name: string;
  email: string;
  phone: string | null;
  department_id: string | null;
  ward_no: string | null;
}

function normalizePhoneInput(raw: unknown): string | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  const cleaned = s.replace(/[^\d+]/g, '');
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const local = digits.slice(2);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return s;
  }
  return null;
}

interface AuthedRequest extends Request {
  user?: AuthUser;
  authViaCookie?: boolean;
}

// --- Password & OTP Hashing Helpers ---
function hashSecret(plain: string, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return { hash, salt };
}

function verifySecret(plain: string, expectedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// --- Signed Bearer Session Tokens (HMAC-SHA256) ---
function signToken(userId: string, role: string): string {
  const exp = Date.now() + 7 * 24 * 3600 * 1000;
  const payload = Buffer.from(JSON.stringify({ sub: userId, role, exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { sub: string; role: string; exp: number } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
    if (!timingSafeEqualStr(sig, expected)) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data?.sub || !data?.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = decodeURIComponent(part.slice(idx + 1).trim());
    if (k) out[k] = v;
  }
  return out;
}

function setSessionCookie(req: Request, res: Response, token: string) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    `fixuru_session=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${7 * 24 * 3600}`,
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const attrs = [
    'fixuru_session=',
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    ...(isHttps ? ['Secure', 'SameSite=None', 'Partitioned'] : ['SameSite=Lax']),
  ];
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function resolveUserFromRequest(req: AuthedRequest): AuthUser | null {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let viaCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies.fixuru_session) {
      token = cookies.fixuru_session;
      viaCookie = true;
    }
  }

  if (!token) return null;
  const verified = verifyToken(token);
  if (!verified) return null;

  const row = db
    .prepare('SELECT id, role, full_name, email, phone, department_id, ward_no FROM users WHERE id = ?')
    .get(verified.sub) as AuthUser | undefined;
  if (!row) return null;
  req.user = row;
  req.authViaCookie = viaCookie;
  return row;
}

function checkSameOriginIfCookie(req: AuthedRequest, res: Response): boolean {
  if (!req.authViaCookie) return true;
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return true;
  if (req.headers['x-requested-with']) return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Cross-origin cookie mutation blocked' });
  return false;
}

function requireAuth(roles?: Array<'citizen' | 'worker' | 'admin'>) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    const u = resolveUserFromRequest(req);
    if (!u) return res.status(401).json({ error: 'Please sign in to continue.' });
    if (!checkSameOriginIfCookie(req, res)) return;
    if (roles && !roles.includes(u.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action.' });
    }
    next();
  };
}

// --- SSE Live Events Hub ---
const sseClients = new Set<Response>();
function broadcastEvent(event: 'complaint:created' | 'complaint:updated', payload: Record<string, unknown>) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(msg);
    } catch {
      sseClients.delete(client);
    }
  }
}

function createNotification(userId: string, complaintId: string | null, title: string, body: string) {
  db.prepare(`
    INSERT INTO notifications (id, user_id, complaint_id, title, body, read_at, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?)
  `).run(`ntf-${crypto.randomUUID()}`, userId, complaintId, title, body, new Date().toISOString());
}

function hydrateComplaint(row: Record<string, unknown> | undefined, viewerId?: string) {
  if (!row) return null;
  const id = String(row.id);
  const history = db
    .prepare('SELECT id, actor_name, actor_role, status, note, photo_data_url, created_at FROM complaint_history WHERE complaint_id = ? ORDER BY created_at ASC')
    .all(id);
  let userVote: string | null = null;
  if (viewerId) {
    const v = db
      .prepare('SELECT vote FROM complaint_votes WHERE complaint_id = ? AND user_id = ?')
      .get(id, viewerId) as { vote: string } | undefined;
    userVote = v?.vote ?? null;
  }
  return {
    ...row,
    history,
    votes: {
      yes: Number(row.yes_votes || 0),
      no: Number(row.no_votes || 0),
      user_vote: userVote,
    },
  };
}

// --- Gmail SMTP Mailer ---
async function sendGmailOtp(toEmail: string, otpCode: string, accountType: string) {
  const gmailUser = (process.env.GMAIL_USER || DEFAULT_GMAIL_USER).trim();
  const gmailAppPassword = (process.env.GMAIL_APP_PASSWORD || '').trim();
  if (!gmailAppPassword) {
    throw new Error('SMTP_NOT_CONFIGURED');
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: gmailUser,
      pass: gmailAppPassword,
    },
  });

  const roleLabel = accountType === 'staff' ? 'Field Worker Portal' : 'Citizen Portal';
  await transporter.sendMail({
    from: `"Fixuru Bengaluru" <${gmailUser}>`,
    to: toEmail,
    subject: `${otpCode} is your Fixuru verification code`,
    text: `Your Fixuru ${roleLabel} verification code is ${otpCode}. It expires in 10 minutes.\n\nIf you did not request this code, you can ignore this email.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 28px; background: #f2efe7; color: #131109; border-radius: 16px;">
        <div style="font-size: 22px; font-weight: 900; letter-spacing: -0.02em;">FIXURU<span style="color: #e8290b;">.</span></div>
        <p style="font-size: 13px; text-transform: uppercase; letter-spacing: 0.16em; color: #e8290b; margin-top: 16px;">${roleLabel} Verification</p>
        <p style="font-size: 15px; line-height: 1.5; margin-top: 8px;">Use this 6-digit Gmail OTP to verify your sign-in:</p>
        <div style="margin: 20px 0; padding: 18px; background: #131109; color: #ffffff; font-size: 32px; font-weight: 700; letter-spacing: 0.25em; text-align: center; border-radius: 12px;">
          ${otpCode}
        </div>
        <p style="font-size: 12px; color: #575246;">This code expires in 10 minutes. Bengaluru Civic Issue Reporting.</p>
      </div>
    `,
  });
}

// --- Express App ---
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

// Serve generated /src/assets/images in production & dev cleanly
app.use('/src/assets', express.static(path.resolve(process.cwd(), 'src/assets')));

// --- SSE Events ---
app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write('event: connected\ndata: {"ok":true}\n\n');
  sseClients.add(res);
  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25000);
  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

// --- Public Overview ---
app.get('/api/public/overview', (_req, res) => {
  const wards = getIndexedWards();
  const totalRow = db.prepare('SELECT COUNT(*) AS cnt FROM complaints').get() as { cnt: number };
  const resolvedRow = db.prepare("SELECT COUNT(*) AS cnt FROM complaints WHERE status = 'resolved'").get() as { cnt: number };
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const resolvedTodayRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM complaints WHERE status = 'resolved' AND resolved_at >= ?")
    .get(todayStart.toISOString()) as { cnt: number };
  const citizensRow = db.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'citizen'").get() as { cnt: number };
  const votesRow = db.prepare('SELECT SUM(yes_votes) AS y, SUM(no_votes) AS n FROM complaints').get() as {
    y: number | null;
    n: number | null;
  };
  const yes = Number(votesRow?.y || 0);
  const no = Number(votesRow?.n || 0);
  const verifiedPct = yes + no > 0 ? Math.round((yes / (yes + no)) * 100) : 100;

  const recentComplaints = db
    .prepare('SELECT id, reference, category, title, address, ward_no, ward_name, status, created_at FROM complaints ORDER BY created_at DESC LIMIT 3')
    .all();

  res.json({
    metrics: {
      wardsCovered: wards.length || 369,
      totalComplaints: totalRow.cnt,
      resolvedComplaints: resolvedRow.cnt,
      resolvedToday: resolvedTodayRow.cnt,
      citizensCount: citizensRow.cnt,
      avgFirstActionHours: 24,
      residentVerifiedPct: verifiedPct,
    },
    recentComplaints,
  });
});

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return email;
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(6, Math.max(2, local.length - 3)))}${local.slice(-1)}@${domain}`;
}

// --- Auth: Gmail OTP for Citizens & Field Workers ---
app.post('/api/auth/send-otp', async (req, res) => {
  try {
    const mode = req.body?.mode === 'signUp' ? 'signUp' : 'signIn';
    const accountType = req.body?.accountType === 'staff' ? 'staff' : 'citizen';
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPhone = String(req.body?.phone || '').trim();
    const normalizedPhone = rawPhone ? normalizePhoneInput(rawPhone) : null;
    const targetRole = accountType === 'staff' ? 'worker' : 'citizen';

    if (rawPhone && !normalizedPhone) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit phone number (e.g. 7204636282).' });
    }

    let targetEmail = rawEmail;
    let existing: AuthUser | undefined;

    if (mode === 'signIn') {
      if (normalizedPhone) {
        existing = db.prepare('SELECT * FROM users WHERE phone = ?').get(normalizedPhone) as AuthUser | undefined;
        if (!existing) {
          return res.status(404).json({ error: 'No account found for this phone number. Switch to Create Account to register.' });
        }
        targetEmail = existing.email;
      } else if (rawEmail && /^[^\s@]+@gmail\.com$/i.test(rawEmail)) {
        existing = db.prepare('SELECT * FROM users WHERE email = ?').get(rawEmail) as AuthUser | undefined;
        if (!existing) {
          return res.status(404).json({ error: 'No account found for this Gmail address. Switch to Create Account to register.' });
        }
      } else {
        return res.status(400).json({ error: 'Please enter your registered 10-digit phone number.' });
      }

      if (existing.role === 'admin') {
        return res.status(403).json({ error: 'Administrator accounts must sign in from the Admin Access page.' });
      }
      if (existing.role !== targetRole) {
        return res.status(400).json({
          error: `This phone number is registered as a ${existing.role === 'worker' ? 'Field Worker' : 'Citizen'}. Switch account type above.`,
        });
      }
    } else {
      if (!rawEmail || !/^[^\s@]+@gmail\.com$/i.test(rawEmail)) {
        return res.status(400).json({ error: 'Please enter a valid Gmail address (example@gmail.com).' });
      }
      if (!normalizedPhone) {
        return res.status(400).json({ error: 'Please enter your 10-digit phone number.' });
      }
      const existingByEmail = db.prepare('SELECT * FROM users WHERE email = ?').get(rawEmail) as AuthUser | undefined;
      if (existingByEmail) {
        return res.status(409).json({ error: 'This Gmail address is already registered. Please switch to Sign In.' });
      }
      const existingByPhone = db.prepare('SELECT * FROM users WHERE phone = ?').get(normalizedPhone) as AuthUser | undefined;
      if (existingByPhone) {
        return res.status(409).json({ error: 'This phone number is already registered. Please switch to Sign In.' });
      }
      const fullName = String(req.body?.fullName || '').trim();
      if (fullName.length < 2) {
        return res.status(400).json({ error: 'Please enter your full name.' });
      }
      if (accountType === 'staff') {
        const dept = String(req.body?.departmentId || '').trim();
        const ward = String(req.body?.wardNo || '').trim();
        if (!DEPARTMENT_NAMES[dept]) {
          return res.status(400).json({ error: 'Please select a valid civic department.' });
        }
        if (!ward) {
          return res.status(400).json({ error: 'Please select your assigned Bengaluru ward.' });
        }
      }
      targetEmail = rawEmail;
    }

    const otpCode = String(crypto.randomInt(100000, 999999));
    const { hash, salt } = hashSecret(otpCode);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const payload = JSON.stringify({
      fullName: mode === 'signUp' ? String(req.body?.fullName || '').trim() : undefined,
      phone: normalizedPhone,
      departmentId: mode === 'signUp' && accountType === 'staff' ? String(req.body?.departmentId || 'GBA').trim() : null,
      wardNo: mode === 'signUp' && accountType === 'staff' ? String(req.body?.wardNo || '').trim() : null,
    });

    await sendGmailOtp(targetEmail, otpCode, accountType);

    db.prepare(`
      INSERT INTO otp_codes (id, email, account_type, mode, code_hash, code_salt, payload_json, attempts, expires_at, used_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, NULL, ?)
    `).run(
      `otp-${crypto.randomUUID()}`,
      targetEmail,
      accountType,
      mode,
      hash,
      salt,
      payload,
      expiresAt,
      new Date().toISOString(),
    );

    const masked = maskEmail(targetEmail);
    res.json({
      ok: true,
      email: targetEmail,
      maskedEmail: masked,
      phone: normalizedPhone || existing?.phone || null,
      message: `A 6-digit verification code has been sent to your linked Gmail (${masked}).`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'SMTP_NOT_CONFIGURED') {
      return res.status(503).json({
        error: `Gmail SMTP is waiting for GMAIL_APP_PASSWORD for ${DEFAULT_GMAIL_USER} in Settings > Secrets.`,
      });
    }
    console.error('Send OTP error:', msg);
    return res.status(500).json({ error: 'Unable to send Gmail verification code. Check Gmail SMTP App Password in Settings > Secrets.' });
  }
});

app.post('/api/auth/verify-otp', (req, res) => {
  let email = String(req.body?.email || '').trim().toLowerCase();
  const rawPhone = String(req.body?.phone || '').trim();
  const code = String(req.body?.code || '').trim();
  const accountType = req.body?.accountType === 'staff' ? 'staff' : 'citizen';

  if (!email && rawPhone) {
    const normalizedPhone = normalizePhoneInput(rawPhone);
    if (normalizedPhone) {
      const matched = db.prepare('SELECT email FROM users WHERE phone = ?').get(normalizedPhone) as
        | { email: string }
        | undefined;
      if (matched) email = matched.email;
    }
  }

  if (!email || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Enter the 6-digit code sent to your linked Gmail.' });
  }

  const otpRow = db
    .prepare(`
      SELECT * FROM otp_codes
      WHERE email = ? AND account_type = ? AND used_at IS NULL
      ORDER BY created_at DESC LIMIT 1
    `)
    .get(email, accountType) as
    | {
        id: string;
        mode: 'signIn' | 'signUp';
        code_hash: string;
        code_salt: string;
        payload_json: string | null;
        attempts: number;
        expires_at: string;
      }
    | undefined;

  if (!otpRow) {
    return res.status(400).json({ error: 'No active verification code found. Request a new Gmail code.' });
  }
  if (Date.now() > Date.parse(otpRow.expires_at)) {
    return res.status(400).json({ error: 'This verification code has expired. Request a new code.' });
  }
  if (otpRow.attempts >= 5) {
    return res.status(429).json({ error: 'Too many invalid attempts. Request a new verification code.' });
  }

  if (!verifySecret(code, otpRow.code_hash, otpRow.code_salt)) {
    db.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').run(otpRow.id);
    return res.status(400).json({ error: 'Incorrect 6-digit code. Please check your Gmail and try again.' });
  }

  db.prepare('UPDATE otp_codes SET used_at = ? WHERE id = ?').run(new Date().toISOString(), otpRow.id);

  let user = db
    .prepare('SELECT id, role, full_name, email, phone, department_id, ward_no FROM users WHERE email = ?')
    .get(email) as AuthUser | undefined;

  const meta = otpRow.payload_json ? JSON.parse(otpRow.payload_json) : {};

  if (otpRow.mode === 'signUp' && !user) {
    const role = accountType === 'staff' ? 'worker' : 'citizen';
    const userId = `usr-${role === 'worker' ? 'wrk' : 'cit'}-${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();

    db.prepare(`
      INSERT INTO users (id, role, full_name, email, phone, department_id, ward_no, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      userId,
      role,
      meta.fullName || email.split('@')[0],
      email,
      meta.phone || null,
      role === 'worker' ? meta.departmentId || 'GBA' : null,
      role === 'worker' ? meta.wardNo || '293' : null,
      nowIso,
    );

    if (role === 'worker' && meta.departmentId && meta.wardNo) {
      let team = db
        .prepare('SELECT id FROM teams WHERE department_id = ? AND ward_no = ? LIMIT 1')
        .get(meta.departmentId, meta.wardNo) as { id: string } | undefined;
      if (!team) {
        const teamId = `team-${meta.departmentId.toLowerCase()}-${meta.wardNo}-${crypto.randomUUID().slice(0, 4)}`;
        const wMeta = getWardByNo(meta.wardNo);
        const wLabel = wMeta ? `Ward ${wMeta.ward_no} (${wMeta.ward_name})` : `Ward ${meta.wardNo}`;
        db.prepare('INSERT INTO teams (id, name, department_id, ward_no, created_at) VALUES (?, ?, ?, ?, ?)').run(
          teamId,
          `${meta.departmentId} Worker Team · ${wLabel}`,
          meta.departmentId,
          meta.wardNo,
          nowIso,
        );
        team = { id: teamId };
      }
      db.prepare('INSERT OR IGNORE INTO team_members (team_id, user_id) VALUES (?, ?)').run(team.id, userId);
    }

    user = db
      .prepare('SELECT id, role, full_name, email, phone, department_id, ward_no FROM users WHERE id = ?')
      .get(userId) as unknown as AuthUser;
  } else if (user && meta.phone && meta.phone !== user.phone) {
    db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(meta.phone, user.id);
    user = { ...user, phone: meta.phone };
  }

  if (!user) {
    return res.status(404).json({ error: 'Account could not be loaded.' });
  }

  const token = signToken(user.id, user.role);
  setSessionCookie(req, res, token);
  res.json({ token, profile: user });
});

// --- Auth: Admin Status, First-Run Bootstrap, & Password Sign-In ---
app.get('/api/auth/admin-status', (_req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
  const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  res.json({
    bootstrapped: envConfigured || Boolean(existingAdmin),
    adminEmailHint: DEFAULT_ADMIN_EMAIL,
  });
});

app.post('/api/auth/admin-bootstrap', (req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0);
  const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
  if (envConfigured || existingAdmin) {
    return res.status(409).json({ error: 'Administrator account is already configured.' });
  }

  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (fullName.length < 2) {
    return res.status(400).json({ error: 'Enter administrator full name.' });
  }
  if (email !== DEFAULT_ADMIN_EMAIL) {
    return res.status(403).json({ error: `Administrator Gmail must match ${DEFAULT_ADMIN_EMAIL}.` });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters.' });
  }

  const { hash, salt } = hashSecret(password);
  const adminId = 'usr-admin-primary';
  db.prepare(`
    INSERT INTO users (id, role, full_name, email, department_id, ward_no, password_hash, password_salt, created_at)
    VALUES (?, 'admin', ?, ?, NULL, NULL, ?, ?, ?)
  `).run(adminId, fullName, email, hash, salt, new Date().toISOString());

  const profile = db
    .prepare('SELECT id, role, full_name, email, phone, department_id, ward_no FROM users WHERE id = ?')
    .get(adminId) as unknown as AuthUser;
  const token = signToken(profile.id, profile.role);
  setSessionCookie(req, res, token);
  res.json({ token, profile });
});

app.post('/api/auth/admin-login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const envPass = process.env.ADMIN_PASSWORD ? process.env.ADMIN_PASSWORD : '';

  if (!email || !password) {
    return res.status(400).json({ error: 'Enter administrator Gmail and password.' });
  }
  if (email !== DEFAULT_ADMIN_EMAIL) {
    return res.status(401).json({ error: 'Invalid administrator credentials.' });
  }

  let adminUser = db
    .prepare('SELECT id, role, full_name, email, phone, department_id, ward_no, password_hash, password_salt FROM users WHERE email = ? AND role = ?')
    .get(email, 'admin') as (AuthUser & { password_hash: string | null; password_salt: string | null }) | undefined;

  if (envPass) {
    if (!timingSafeEqualStr(password, envPass)) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }
    if (!adminUser) {
      const adminId = 'usr-admin-primary';
      db.prepare(`
        INSERT INTO users (id, role, full_name, email, created_at)
        VALUES (?, 'admin', 'Municipal Administrator', ?, ?)
      `).run(adminId, email, new Date().toISOString());
      adminUser = db
        .prepare('SELECT id, role, full_name, email, phone, department_id, ward_no, password_hash, password_salt FROM users WHERE id = ?')
        .get(adminId) as unknown as AuthUser & { password_hash: string | null; password_salt: string | null };
    }
  } else {
    if (!adminUser || !adminUser.password_hash || !adminUser.password_salt) {
      return res.status(401).json({ error: 'Administrator password is not set up yet.' });
    }
    if (!verifySecret(password, adminUser.password_hash, adminUser.password_salt)) {
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }
  }

  const profile: AuthUser = {
    id: adminUser.id,
    role: 'admin',
    full_name: adminUser.full_name,
    email: adminUser.email,
    phone: adminUser.phone ?? null,
    department_id: null,
    ward_no: null,
  };
  const token = signToken(profile.id, profile.role);
  setSessionCookie(req, res, token);
  res.json({ token, profile });
});

app.get('/api/auth/me', (req: AuthedRequest, res) => {
  const u = resolveUserFromRequest(req);
  if (!u) return res.status(401).json({ error: 'Not signed in.' });
  res.json({ profile: u });
});

app.post('/api/auth/signout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// --- Wards GeoJSON, Summary & Point-in-Polygon Lookup ---
app.get('/api/wards/geojson', (_req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(getWardsGeoJsonRaw());
});

app.get('/api/wards/lookup', (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'Valid lat and lon parameters required.' });
  }
  const ward = lookupWardByCoords(lat, lon);
  if (!ward) return res.status(404).json({ error: 'Ward boundary not found.' });
  res.json({ ward });
});

app.get('/api/wards/summary', (req, res) => {
  const q = String(req.query.q || '').trim();
  const data = computeWardAccountabilitySummaries(q);
  res.json(data);
});

app.get('/api/wards/:wardNo/analytics', (req: AuthedRequest, res) => {
  const user = resolveUserFromRequest(req);
  const wardNo = String(req.params.wardNo || '').trim();
  const analytics = computeWardAnalytics(wardNo, hydrateComplaint, user?.id);
  if (!analytics) {
    return res.status(404).json({ error: `Ward ${wardNo} not found.` });
  }
  res.json(analytics);
});

// --- Server-Side Reverse Geocoding Proxy (Google Maps Geocoding v4 + Ward Fallback) ---
app.get('/api/geocode/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'Valid lat and lon parameters required.' });
  }

  const ward = lookupWardByCoords(lat, lon);
  const mapsKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  if (mapsKey) {
    try {
      const url = new URL('https://geocode.googleapis.com/v4/geocode/location');
      url.searchParams.set('location.latitude', String(lat));
      url.searchParams.set('location.longitude', String(lon));
      url.searchParams.set('languageCode', 'en');

      const gRes = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.addressComponents',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      if (gRes.status === 429) {
        return res.status(429).json({
          error: 'Google Maps Geocoding quota exceeded.',
          status: 'RESOURCE_EXHAUSTED',
        });
      }

      if (gRes.ok) {
        const gData = (await gRes.json()) as {
          results?: Array<{ formattedAddress?: string }>;
        };
        const formatted = gData.results?.[0]?.formattedAddress;
        if (formatted) {
          return res.json({ address: formatted, ward });
        }
      }
    } catch (err) {
      console.warn('Geocoding REST fallback triggered:', err);
    }
  }

  const fallbackAddress = ward
    ? `${ward.ward_name}, Ward ${ward.ward_no}, Bengaluru`
    : `Bengaluru (${lat.toFixed(4)}, ${lon.toFixed(4)})`;
  res.json({ address: fallbackAddress, ward });
});

// --- Server-Side Google Places Autocomplete & Forward Geocode (Address Recommendations) ---
app.post('/api/places/autocomplete', async (req, res) => {
  const input = String(req.body?.input || '').trim();
  const sessionToken = String(req.body?.sessionToken || '').trim();
  if (input.length < 2) {
    return res.json({ suggestions: [] });
  }

  const mapsKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (mapsKey) {
    try {
      const pRes = await fetch('https://places.googleapis.com/v1/places:autocomplete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask':
            'suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
        body: JSON.stringify({
          input,
          ...(sessionToken ? { sessionToken } : {}),
          includedRegionCodes: ['in'],
          locationBias: {
            circle: {
              center: { latitude: 12.9716, longitude: 77.5946 },
              radius: 35000.0,
            },
          },
        }),
      });

      if (pRes.status === 429) {
        return res.status(429).json({
          error: 'Google Maps Places quota exceeded.',
          status: 'RESOURCE_EXHAUSTED',
        });
      }

      if (pRes.ok) {
        const pData = (await pRes.json()) as {
          suggestions?: Array<{
            placePrediction?: {
              placeId?: string;
              text?: { text?: string };
              structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } };
            };
          }>;
        };
        const suggestions = (pData.suggestions || [])
          .filter((s) => s.placePrediction?.text?.text)
          .map((s) => ({
            placeId: s.placePrediction!.placeId || '',
            description: s.placePrediction!.text!.text || '',
            mainText: s.placePrediction!.structuredFormat?.mainText?.text || s.placePrediction!.text!.text || '',
            secondaryText: s.placePrediction!.structuredFormat?.secondaryText?.text || 'Bengaluru, Karnataka',
            lat: null as number | null,
            lon: null as number | null,
          }));
        if (suggestions.length > 0) {
          return res.json({ suggestions });
        }
      }
    } catch (err) {
      console.warn('Places autocomplete fallback triggered:', err);
    }

    // Fallback to Google Geocoding v4 address search if Places API (New) isn't enabled on key
    try {
      const url = new URL(`https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(`${input}, Bengaluru, Karnataka, India`)}`);
      url.searchParams.set('languageCode', 'en');
      url.searchParams.set('regionCode', 'IN');
      const gRes = await fetch(url.toString(), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.location',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });
      if (gRes.status === 429) {
        return res.status(429).json({
          error: 'Google Maps Geocoding quota exceeded.',
          status: 'RESOURCE_EXHAUSTED',
        });
      }
      if (gRes.ok) {
        const gData = (await gRes.json()) as {
          results?: Array<{
            placeId?: string;
            formattedAddress?: string;
            location?: { latitude?: number; longitude?: number };
          }>;
        };
        const suggestions = (gData.results || [])
          .filter((r) => r.formattedAddress && r.location?.latitude != null && r.location?.longitude != null)
          .slice(0, 5)
          .map((r) => ({
            placeId: r.placeId || '',
            description: r.formattedAddress!,
            mainText: r.formattedAddress!.split(',')[0] || r.formattedAddress!,
            secondaryText: r.formattedAddress!.split(',').slice(1).join(',').trim() || 'Bengaluru, Karnataka',
            lat: r.location!.latitude!,
            lon: r.location!.longitude!,
          }));
        if (suggestions.length > 0) {
          return res.json({ suggestions });
        }
      }
    } catch (err) {
      console.warn('Geocoding address fallback triggered:', err);
    }
  }

  // Ward centroid fallback matching Bengaluru's 243 official ward boundaries
  const q = input.toLowerCase();
  const wardMatches = getIndexedWards()
    .filter((w) => w.meta.ward_name.toLowerCase().includes(q) || w.meta.ward_no === input)
    .slice(0, 6)
    .map((w) => ({
      placeId: '',
      description: `${w.meta.ward_name}, Ward ${w.meta.ward_no}, Bengaluru, Karnataka`,
      mainText: `${w.meta.ward_name} (Ward ${w.meta.ward_no})`,
      secondaryText: `BBMP Ward ${w.meta.ward_no} · Bengaluru, Karnataka`,
      lat: w.meta.centroid_lat,
      lon: w.meta.centroid_lon,
    }));

  res.json({ suggestions: wardMatches });
});

app.get('/api/geocode/forward', async (req, res) => {
  const address = String(req.query.address || '').trim();
  const placeId = String(req.query.placeId || '').trim();
  if (!address && !placeId) {
    return res.status(400).json({ error: 'Provide an address or placeId.' });
  }

  const mapsKey = (process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (mapsKey) {
    try {
      const targetUrl = placeId
        ? `https://geocode.googleapis.com/v4/geocode/places/${encodeURIComponent(placeId)}?languageCode=en`
        : `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(
            address.toLowerCase().includes('bengaluru') || address.toLowerCase().includes('bangalore')
              ? address
              : `${address}, Bengaluru, Karnataka, India`,
          )}?languageCode=en&regionCode=IN`;

      const gRes = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'results.placeId,results.formattedAddress,results.location',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      if (gRes.status === 429) {
        return res.status(429).json({
          error: 'Google Maps Geocoding quota exceeded.',
          status: 'RESOURCE_EXHAUSTED',
        });
      }

      if (gRes.ok) {
        const gData = (await gRes.json()) as {
          results?: Array<{
            formattedAddress?: string;
            location?: { latitude?: number; longitude?: number };
          }>;
        };
        const first = gData.results?.[0];
        if (first?.location?.latitude != null && first?.location?.longitude != null) {
          const lat = first.location.latitude;
          const lon = first.location.longitude;
          const ward = lookupWardByCoords(lat, lon);
          return res.json({
            lat,
            lon,
            address: first.formattedAddress || address,
            ward,
          });
        }
      }
    } catch (err) {
      console.warn('Forward geocode error:', err);
    }
  }

  // Ward name lookup fallback
  const q = address.toLowerCase();
  const wardHit = getIndexedWards().find((w) => q.includes(w.meta.ward_name.toLowerCase()));
  if (wardHit) {
    return res.json({
      lat: wardHit.meta.centroid_lat,
      lon: wardHit.meta.centroid_lon,
      address: `${wardHit.meta.ward_name}, Ward ${wardHit.meta.ward_no}, Bengaluru`,
      ward: wardHit.meta,
    });
  }

  return res.status(404).json({ error: 'Could not find coordinates for that Bengaluru address.' });
});

function normalizeCivicCategory(raw: unknown): string {
  const valid = ['Potholes', 'Streetlight', 'Drainage', 'Garbage', 'Water Leak', 'Electric Pole', 'Other'];
  const s = String(raw || '').trim();
  const exact = valid.find((c) => c.toLowerCase() === s.toLowerCase());
  if (exact) return exact;

  const lower = s.toLowerCase();
  if (/pothole|asphalt|crater|road\s*damage|tarmac|pavement/.test(lower)) return 'Potholes';
  if (/street\s*light|lamp|luminaire|dark\s*road|bulb/.test(lower)) return 'Streetlight';
  if (/drain|sew|manhole|gutter|stormwater|flood|clog/.test(lower)) return 'Drainage';
  if (/garbage|trash|waste|litter|dump|rubbish|bin/.test(lower)) return 'Garbage';
  if (/water\s*leak|pipe\s*burst|pipeline|seepage|broken\s*main|drinking\s*water/.test(lower)) return 'Water Leak';
  if (/electric|pole|wire|cable|transformer|feeder|power/.test(lower)) return 'Electric Pole';
  return 'Other';
}

// --- Gemini AI Category Suggestion (Server-Side Only) ---
app.post('/api/suggest-category', async (req, res) => {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured yet in Settings > Secrets. Please select the category manually below.',
    });
  }

  const imageBase64 = String(req.body?.imageBase64 || '').trim();
  if (!imageBase64) {
    return res.status(400).json({ error: 'Please capture or upload a photo first.' });
  }

  const match = imageBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  const rawMime = match ? match[1].toLowerCase() : 'image/jpeg';
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const rawBase64 = (match ? match[2] : imageBase64).replace(/\s+/g, '');

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: rawBase64,
            },
          },
          {
            text: 'Inspect this civic issue photo carefully. Determine the primary municipal issue and respond with JSON matching the schema.',
          },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          'You are an accurate municipal civic-issue vision classifier for Bengaluru (GBA, BWSSB, BESCOM, BSWML).',
          'Classify the primary visible civic issue in the photo into EXACTLY ONE of these 7 category strings:',
          '1. "Potholes": craters, holes, cracked or sunken asphalt on roads, damaged paving/footpaths.',
          '2. "Streetlight": broken, unlit, dark, or damaged public streetlamp posts or overhead street lights.',
          '3. "Drainage": clogged stormwater grates, overflowing sewage or manholes, muddy storm-drain blockages.',
          '4. "Garbage": piled domestic trash bags, overflowing municipal bins, littered street corners or waste dumps.',
          '5. "Water Leak": spraying or leaking clean water from supply pipes, roadside water mains, or valves.',
          '6. "Electric Pole": damaged/tilted power poles, open transformer/feeder boxes, sagging or exposed electrical cables.',
          '7. "Other": fallen tree branches, broken traffic signage, obstructed sidewalks, or hazards outside categories 1-6.',
          'Important: Look closely at visual details (e.g., cratered asphalt vs accumulated garbage vs clean pipe water vs power cables).',
          'Return a realistic confidence between 0.0 and 1.0, a crisp 5-8 word suggestedTitle, and a 1-sentence visual reason.',
        ].join(' '),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: {
              type: Type.STRING,
              description: 'Exact category: Potholes, Streetlight, Drainage, Garbage, Water Leak, Electric Pole, or Other',
            },
            confidence: {
              type: Type.NUMBER,
              description: 'Confidence score between 0.0 and 1.0',
            },
            reason: {
              type: Type.STRING,
              description: 'Concise 1-sentence observation describing visual evidence in the photo',
            },
            suggestedTitle: {
              type: Type.STRING,
              description: 'Short 5-8 word civic issue headline',
            },
          },
          required: ['category', 'confidence', 'reason', 'suggestedTitle'],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(rawText);
    const category = normalizeCivicCategory(parsed.category);
    const confidence =
      typeof parsed.confidence === 'number' && Number.isFinite(parsed.confidence)
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.85;

    res.json({
      predicted: true,
      category,
      confidence,
      reason: String(parsed.reason || `Detected ${category} from uploaded street photo.`),
      suggestedTitle: String(parsed.suggestedTitle || ''),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = msg.includes('403') || msg.includes('PERMISSION_DENIED')
      ? 403
      : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
        ? 429
        : msg.includes('400') || msg.includes('API_KEY_INVALID')
          ? 400
          : 500;
    console.error('Gemini suggest-category error:', msg);
    res.status(status).json({
      error:
        status === 400 || status === 403
          ? 'Please check your GEMINI_API_KEY in Settings > Secrets. You can still select the category manually below.'
          : 'AI photo analysis could not classify this image. Please select the category manually.',
    });
  }
});

// --- Public Map Markers ---
app.get('/api/map/complaints', (req, res) => {
  const status = String(req.query.status || '').trim();
  const category = String(req.query.category || '').trim();
  const ward = String(req.query.ward || '').trim();
  const department = String(req.query.department || '').trim();

  const clauses: string[] = [];
  const params: string[] = [];

  if (status) {
    clauses.push('status = ?');
    params.push(status);
  }
  if (category) {
    clauses.push('category = ?');
    params.push(category);
  }
  if (ward) {
    clauses.push('ward_no = ?');
    params.push(ward);
  }
  if (department) {
    clauses.push('department_id = ?');
    params.push(department);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const markers = db
    .prepare(`
      SELECT id, reference, category, title, address, latitude, longitude, ward_no, ward_name, status, department_id, created_at
      FROM complaints ${where}
      ORDER BY created_at DESC
    `)
    .all(...params);

  res.json({ markers });
});

// --- Complaints CRUD (Citizen + Shared Track) ---
app.get('/api/complaints', (req: AuthedRequest, res) => {
  const user = resolveUserFromRequest(req);
  const allRows = db.prepare('SELECT * FROM complaints ORDER BY created_at DESC').all() as Record<string, unknown>[];
  const mine = user ? allRows.filter((r) => r.citizen_id === user.id) : [];
  const hydratedAll = allRows.map((r) => hydrateComplaint(r, user?.id));
  const hydratedMine = mine.map((r) => hydrateComplaint(r, user?.id));
  res.json({
    complaints: hydratedAll,
    myComplaints: hydratedMine,
  });
});

app.get('/api/complaints/:id', (req: AuthedRequest, res) => {
  const user = resolveUserFromRequest(req);
  const key = String(req.params.id || '').trim();
  const row = db
    .prepare('SELECT * FROM complaints WHERE id = ? OR LOWER(reference) = LOWER(?) LIMIT 1')
    .get(key, key) as Record<string, unknown> | undefined;
  if (!row) return res.status(404).json({ error: 'Complaint report not found.' });
  res.json({ complaint: hydrateComplaint(row, user?.id) });
});

app.post('/api/complaints', requireAuth(), (req: AuthedRequest, res) => {
  const user = req.user!;
  const category = String(req.body?.category || '').trim();
  const title = String(req.body?.title || '').trim();
  const description = String(req.body?.description || '').trim();
  const address = String(req.body?.address || '').trim();
  const lat = Number(req.body?.latitude);
  const lon = Number(req.body?.longitude);
  const photoDataUrl = req.body?.photoDataUrl ? String(req.body.photoDataUrl) : null;
  const reason = req.body?.classificationReason ? String(req.body.classificationReason) : null;
  const confidence = typeof req.body?.classificationConfidence === 'number' ? req.body.classificationConfidence : null;

  const rawCitizenPhone = String(req.body?.citizenPhone || '').trim();
  if (rawCitizenPhone && !normalizePhoneInput(rawCitizenPhone)) {
    return res.status(400).json({ error: 'Please enter a valid 10-digit phone number (e.g. +91 98450 12345).' });
  }
  const citizenPhone = rawCitizenPhone ? normalizePhoneInput(rawCitizenPhone) : user.phone || null;

  if (!category || title.length < 3 || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: 'Category, clear title, and map location pin are required.' });
  }

  if (citizenPhone && !user.phone) {
    db.prepare('UPDATE users SET phone = ? WHERE id = ?').run(citizenPhone, user.id);
  }

  const ward = lookupWardByCoords(lat, lon);
  const deptId = CATEGORY_TO_DEPT[category] || 'GBA';
  const deptName = DEPARTMENT_NAMES[deptId];
  const id = `cmp-${crypto.randomUUID()}`;
  const ref = `FXR-${crypto.randomInt(10000, 99999)}`;
  const nowIso = new Date().toISOString();

  // Automatically assign to the nearest Worker Team in the matched department
  const nearestTeam = findNearestDepartmentWorkerTeam(deptId, lat, lon, ward?.ward_no);
  const initialStatus = nearestTeam ? 'team_assigned' : 'department_identified';

  db.prepare(`
    INSERT INTO complaints (
      id, reference, citizen_id, citizen_name, citizen_email, citizen_phone,
      category, title, description, address, latitude, longitude,
      ward_no, ward_name, status, department_id, department_name,
      assigned_team_id, assigned_team_name, assigned_worker_id, assigned_worker_name,
      photo_data_url, classification_reason, classification_confidence,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?)
  `).run(
    id,
    ref,
    user.id,
    user.full_name,
    user.email,
    citizenPhone,
    category,
    title,
    description || title,
    address || (ward ? `${ward.ward_name}, Ward ${ward.ward_no}, Bengaluru` : 'Bengaluru'),
    lat,
    lon,
    ward?.ward_no ?? null,
    ward?.ward_name ?? null,
    initialStatus,
    deptId,
    deptName,
    nearestTeam?.teamId ?? null,
    nearestTeam?.teamName ?? null,
    photoDataUrl,
    reason,
    confidence,
    nowIso,
    nowIso,
  );

  const hist = db.prepare(`
    INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  hist.run(`h-${crypto.randomUUID()}`, id, user.full_name, user.role, 'registered', 'Submitted civic issue report.', photoDataUrl, nowIso);
  if (ward) {
    hist.run(
      `h-${crypto.randomUUID()}`,
      id,
      'Fixuru Routing Engine',
      'system',
      'ward_identified',
      `Matched to Ward ${ward.ward_no} (${ward.ward_name} · ${ward.corporation}).`,
      null,
      nowIso,
    );
  }
  hist.run(`h-${crypto.randomUUID()}`, id, 'Fixuru Routing Engine', 'system', 'department_identified', `Auto-routed to ${deptId}.`, null, nowIso);
  if (nearestTeam) {
    const distLabel = nearestTeam.isSameWard
      ? '0.0 km (same ward)'
      : `${nearestTeam.distanceKm.toFixed(1)} km from complaint pin`;
    hist.run(
      `h-${crypto.randomUUID()}`,
      id,
      'Fixuru Routing Engine',
      'system',
      'team_assigned',
      `Auto-assigned to nearest ${deptId} Worker Team: ${nearestTeam.teamName} (${distLabel}).`,
      null,
      nowIso,
    );
    for (const m of nearestTeam.members) {
      createNotification(
        m.id,
        id,
        `New ${category} auto-assigned · ${ref}`,
        `${title} — assigned to ${nearestTeam.teamName} (${distLabel}).`,
      );
    }
  }

  createNotification(
    user.id,
    id,
    `Report filed & Worker Team assigned · ${ref}`,
    nearestTeam
      ? `Your report "${title}" was auto-assigned to ${nearestTeam.teamName}.`
      : `Your report "${title}" was routed to ${deptId}.`,
  );

  const created = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown>;
  broadcastEvent('complaint:created', { id, reference: ref });
  res.status(201).json({ complaint: hydrateComplaint(created, user.id) });
});

app.patch('/api/complaints/:id/vote', requireAuth(), (req: AuthedRequest, res) => {
  const user = req.user!;
  const id = String(req.params.id || '').trim();
  const vote = req.body?.vote === 'yes' ? 'yes' : req.body?.vote === 'no' ? 'no' : null;
  if (!vote) return res.status(400).json({ error: 'Vote must be yes or no.' });

  const c = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!c) return res.status(404).json({ error: 'Complaint not found.' });

  const existing = db
    .prepare('SELECT vote FROM complaint_votes WHERE complaint_id = ? AND user_id = ?')
    .get(id, user.id) as { vote: 'yes' | 'no' } | undefined;

  if (existing?.vote === vote) {
    return res.json({ complaint: hydrateComplaint(c, user.id) });
  }

  const nowIso = new Date().toISOString();
  if (existing) {
    db.prepare('UPDATE complaint_votes SET vote = ?, created_at = ? WHERE complaint_id = ? AND user_id = ?').run(vote, nowIso, id, user.id);
    if (existing.vote === 'yes') db.prepare('UPDATE complaints SET yes_votes = MAX(0, yes_votes - 1) WHERE id = ?').run(id);
    else db.prepare('UPDATE complaints SET no_votes = MAX(0, no_votes - 1) WHERE id = ?').run(id);
  } else {
    db.prepare('INSERT INTO complaint_votes (complaint_id, user_id, vote, created_at) VALUES (?, ?, ?, ?)').run(id, user.id, vote, nowIso);
  }

  if (vote === 'yes') {
    db.prepare('UPDATE complaints SET yes_votes = yes_votes + 1, updated_at = ? WHERE id = ?').run(nowIso, id);
    db.prepare(`
      INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
    `).run(`h-${crypto.randomUUID()}`, id, user.full_name, user.role, String(c.status), 'Resident verified the repair is complete.', nowIso);
  } else {
    db.prepare("UPDATE complaints SET no_votes = no_votes + 1, status = 'work_in_progress', resolved_at = NULL, updated_at = ? WHERE id = ?").run(nowIso, id);
    db.prepare(`
      INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
      VALUES (?, ?, ?, ?, 'work_in_progress', ?, NULL, ?)
    `).run(`h-${crypto.randomUUID()}`, id, user.full_name, user.role, 'Citizen reported issue is not resolved yet — reopened for assigned Worker Team.', nowIso);
    if (c.assigned_worker_id) {
      createNotification(String(c.assigned_worker_id), id, `Complaint reopened · ${c.reference}`, 'A citizen requested follow-up inspection.');
    }
  }

  const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown>;
  broadcastEvent('complaint:updated', { id });
  res.json({ complaint: hydrateComplaint(updated, user.id) });
});

// --- Notifications ---
app.get('/api/notifications', requireAuth(), (req: AuthedRequest, res) => {
  const user = req.user!;
  const rows = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
    .all(user.id) as Array<{ read_at: string | null }>;
  const unreadCount = rows.filter((n) => !n.read_at).length;
  res.json({ notifications: rows, unreadCount });
});

app.post('/api/notifications/read-all', requireAuth(), (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL').run(
    new Date().toISOString(),
    req.user!.id,
  );
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth(), (req: AuthedRequest, res) => {
  db.prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?').run(
    new Date().toISOString(),
    req.params.id,
    req.user!.id,
  );
  res.json({ ok: true });
});

// --- Field Worker Portal ---
app.get('/api/worker/workspace', requireAuth(['worker', 'admin']), (req: AuthedRequest, res) => {
  const me = req.user!;
  const all = db.prepare('SELECT * FROM complaints ORDER BY updated_at DESC').all() as Record<string, unknown>[];
  const complaints = all.map((r) => hydrateComplaint(r, me.id));
  const teams = db.prepare('SELECT * FROM teams').all();
  res.json({ me, complaints, teams });
});

app.post('/api/worker/complaints/:id/acknowledge', requireAuth(['worker', 'admin']), (req: AuthedRequest, res) => {
  const me = req.user!;
  const id = String(req.params.id || '').trim();
  const c = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!c) return res.status(404).json({ error: 'Complaint not found.' });

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE complaints
    SET assigned_worker_id = ?, assigned_worker_name = ?, status = 'worker_assigned', updated_at = ?
    WHERE id = ?
  `).run(me.id, me.full_name, nowIso, id);

  db.prepare(`
    INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
    VALUES (?, ?, ?, ?, 'worker_assigned', ?, NULL, ?)
  `).run(`h-${crypto.randomUUID()}`, id, me.full_name, me.role, 'Field worker acknowledged and claimed the assignment.', nowIso);

  createNotification(String(c.citizen_id), id, `Worker assigned · ${c.reference}`, `${me.full_name} claimed your report.`);
  const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown>;
  broadcastEvent('complaint:updated', { id });
  res.json({ complaint: hydrateComplaint(updated, me.id) });
});

app.post('/api/worker/complaints/:id/notes', requireAuth(['worker', 'admin']), (req: AuthedRequest, res) => {
  const me = req.user!;
  const id = String(req.params.id || '').trim();
  const note = String(req.body?.note || '').trim();
  const photoDataUrl = req.body?.photoDataUrl ? String(req.body.photoDataUrl) : null;
  if (!note) return res.status(400).json({ error: 'Enter a field progress note.' });

  const c = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!c) return res.status(404).json({ error: 'Complaint not found.' });

  const nowIso = new Date().toISOString();
  db.prepare("UPDATE complaints SET status = 'work_in_progress', updated_at = ? WHERE id = ?").run(nowIso, id);
  db.prepare(`
    INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
    VALUES (?, ?, ?, ?, 'work_in_progress', ?, ?, ?)
  `).run(`h-${crypto.randomUUID()}`, id, me.full_name, me.role, note, photoDataUrl, nowIso);

  createNotification(String(c.citizen_id), id, `Work in progress · ${c.reference}`, note);
  const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown>;
  broadcastEvent('complaint:updated', { id });
  res.json({ complaint: hydrateComplaint(updated, me.id) });
});

app.post('/api/worker/complaints/:id/submit-evidence', requireAuth(['worker', 'admin']), (req: AuthedRequest, res) => {
  const me = req.user!;
  const id = String(req.params.id || '').trim();
  const note = String(req.body?.note || '').trim();
  const photoDataUrl = req.body?.photoDataUrl ? String(req.body.photoDataUrl) : null;
  if (!photoDataUrl) return res.status(400).json({ error: 'Attach completion photo evidence before submitting.' });

  const c = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!c) return res.status(404).json({ error: 'Complaint not found.' });

  const nowIso = new Date().toISOString();
  const resolvedIso = new Date(Date.now() + 500).toISOString();
  db.prepare(`
    UPDATE complaints
    SET status = 'resolved', completion_photo_url = ?, completion_note = ?, resolved_at = ?, updated_at = ?
    WHERE id = ?
  `).run(photoDataUrl, note || 'Completed by Worker Team.', resolvedIso, resolvedIso, id);

  db.prepare(`
    INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
    VALUES (?, ?, ?, ?, 'evidence_submitted', ?, ?, ?)
  `).run(`h-${crypto.randomUUID()}`, id, me.full_name, me.role, note || 'Completion photo evidence uploaded by Worker Team.', photoDataUrl, nowIso);

  db.prepare(`
    INSERT INTO complaint_history (id, complaint_id, actor_name, actor_role, status, note, photo_data_url, created_at)
    VALUES (?, ?, ?, ?, 'resolved', ?, NULL, ?)
  `).run(
    `h-${crypto.randomUUID()}`,
    id,
    'Fixuru Verification Engine',
    'system',
    'Repair photo evidence logged by Worker Team. Marked Resolved — open for resident verification vote.',
    resolvedIso,
  );

  createNotification(
    String(c.citizen_id),
    id,
    `Work completed · ${c.reference}`,
    'Worker Team uploaded repair photo evidence and resolved your report. Please verify if fixed on site.',
  );
  const updated = db.prepare('SELECT * FROM complaints WHERE id = ?').get(id) as Record<string, unknown>;
  broadcastEvent('complaint:updated', { id });
  res.json({ complaint: hydrateComplaint(updated, me.id) });
});

app.post('/api/worker/complaints/:id/review', requireAuth(['admin']), (_req: AuthedRequest, res) => {
  return res.status(403).json({
    error: 'Admin access is read-only oversight. Repairs close automatically upon Worker Team photo proof and reopen via citizen verification votes.',
  });
});

// --- Admin Read-Only Oversight Console ---
app.get('/api/admin/overview', requireAuth(['admin']), (req: AuthedRequest, res) => {
  const status = String(req.query.status || '').trim();
  const department = String(req.query.department || '').trim();
  const ward = String(req.query.ward || '').trim();

  const allRows = db.prepare('SELECT * FROM complaints ORDER BY created_at DESC').all() as Record<string, unknown>[];
  const filtered = allRows
    .filter((c) => (!status || c.status === status) && (!department || c.department_id === department) && (!ward || c.ward_no === ward))
    .map((c) => hydrateComplaint(c, req.user?.id));

  const teamsRaw = db.prepare('SELECT * FROM teams ORDER BY ward_no ASC').all() as Array<{
    id: string;
    name: string;
    department_id: string;
    ward_no: string;
  }>;
  const workers = db
    .prepare("SELECT id, full_name, email, phone, department_id, ward_no FROM users WHERE role = 'worker'")
    .all() as Array<{ id: string; full_name: string; email: string; phone: string | null; department_id: string | null; ward_no: string | null }>;

  const teamMembers = db.prepare('SELECT team_id, user_id FROM team_members').all() as Array<{ team_id: string; user_id: string }>;
  const teams = teamsRaw.map((t) => ({
    ...t,
    members: teamMembers
      .filter((tm) => tm.team_id === t.id)
      .map((tm) => workers.find((w) => w.id === tm.user_id))
      .filter(Boolean),
  }));

  const citizens = db
    .prepare("SELECT id, full_name, email, phone, created_at FROM users WHERE role = 'citizen' ORDER BY created_at DESC")
    .all();

  const resolved = allRows.filter((c) => c.status === 'resolved').length;
  const open = allRows.length - resolved;
  const underReview = allRows.filter((c) => c.status === 'evidence_submitted' || c.status === 'under_review').length;

  res.json({
    metrics: {
      total: allRows.length,
      open,
      resolved,
      underReview,
      workersCount: workers.length,
      teamsCount: teams.length,
    },
    complaints: filtered,
    teams,
    workers,
    citizens,
    departments: Object.entries(DEPARTMENT_NAMES).map(([id, label]) => ({ id, label })),
  });
});

app.post('/api/admin/complaints/:id/assign', requireAuth(['admin']), (_req: AuthedRequest, res) => {
  return res.status(403).json({
    error: 'Admin access is read-only oversight. Complaints are automatically assigned to the nearest department Worker Team upon registration.',
  });
});

// --- Vite Dev Middleware or Static Production Build ---
async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fixuru server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
