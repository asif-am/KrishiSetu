import type { Request, Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { createAuthToken } from '../middleware/auth.js';
import { db } from '../services/store.js';
import { ExpressError } from '../utils/ExpressError.js';

const credentialsSchema = z.object({
  phone: z.string().regex(/^\+?\d{10,15}$/, 'Phone number must be at least 10 digits'),
  pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits'),
  name: z.string().optional(),
  village: z.string().optional(),
  district: z.string().optional(),
  state: z.string().optional(),
  landAreaAcres: z.number().optional(),
  primaryCrop: z.string().optional(),
  soilType: z.string().optional(),
  irrigationSource: z.string().optional(),
  preferredLanguage: z.string().optional(),
});

const profileSchema = z.object({
  name: z.string().max(120).optional(),
  // Phone is the login identity and is never part of a profile patch. It can
  // only change through a separate verified flow, which does not exist yet.
  phone: z.never().optional(),
  email: z.string().email().optional().or(z.literal('')),
  village: z.string().max(120).optional(),
  district: z.string().max(120).optional(),
  state: z.string().max(120).optional(),
  landAreaAcres: z.number().min(0).max(10000).optional(),
  primaryCrop: z.string().max(80).optional(),
  soilType: z.string().max(80).optional(),
  irrigationSource: z.string().max(80).optional(),
  preferredLanguage: z.string().max(10).optional(),
  avatarIcon: z.string().max(40).optional(),
});

const DISTRICT_COORDS: Record<string, { lat: number; lon: number }> = {
  ranchi: { lat: 23.3441, lon: 85.3096 }, hazaribagh: { lat: 23.9937, lon: 85.3622 },
  dhanbad: { lat: 23.7957, lon: 86.4304 }, jamshedpur: { lat: 22.8046, lon: 86.2029 },
  patna: { lat: 25.5941, lon: 85.1376 }, meerut: { lat: 28.9845, lon: 77.7064 },
  agra: { lat: 27.1767, lon: 78.0081 }, varanasi: { lat: 25.3176, lon: 82.9739 },
  kanpur: { lat: 26.4499, lon: 80.3319 }, bareilly: { lat: 28.367, lon: 79.4304 },
  nashik: { lat: 19.9975, lon: 73.7898 }, pune: { lat: 18.5204, lon: 73.8567 },
  nagpur: { lat: 21.1458, lon: 79.0882 }, alwar: { lat: 27.553, lon: 76.6346 },
  kota: { lat: 25.2138, lon: 75.8648 }, indore: { lat: 22.7196, lon: 75.8577 },
  rajkot: { lat: 22.3039, lon: 70.8022 }, karnal: { lat: 29.6857, lon: 76.9905 },
  ludhiana: { lat: 30.901, lon: 75.8573 }, guntur: { lat: 16.3067, lon: 80.4365 },
  kolar: { lat: 13.1367, lon: 78.1291 }, hooghly: { lat: 22.9011, lon: 88.3968 },
};

const PROFILE_FIELDS = [
  'name', 'village', 'district', 'state', 'landAreaAcres', 'primaryCrop',
  'soilType', 'irrigationSource', 'preferredLanguage', 'avatarIcon',
] as const;

function setSessionCookie(res: Response, token: string): void {
  res.cookie('farm_ai_session', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function profileOf(user: Record<string, any>, phone?: string) {
  const profile: Record<string, any> = { id: String(user.id ?? user._id ?? ''), phone: phone || user.phone || '' };
  for (const key of PROFILE_FIELDS) profile[key] = user[key] ?? (key === 'landAreaAcres' ? 0 : '');
  return profile;
}

function allowedOrigin(raw?: string): string {
  const allowed = new Set(
    (process.env.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
      .concat(['http://localhost:5173', 'https://localhost', 'http://localhost']),
  );
  try {
    const origin = raw ? new URL(raw).origin : '';
    if (allowed.has(origin)) return origin;
  } catch {
    /* use the default below */
  }
  return [...allowed][0];
}

async function provisionFarm(userId: string, data: z.infer<typeof credentialsSchema>) {
  // Only an explicit land area can become a farm. Registration step 1 sends
  // no acres, and inventing 2 acres here made a second, wrong farm.
  if (!data.landAreaAcres || data.landAreaAcres <= 0) return null;
  const coords = DISTRICT_COORDS[(data.district || '').toLowerCase().trim()];
  try {
    const result = await db.farms.createWithDefaults({
      name: data.name ? `${data.name}'s Farm` : 'Main Farm',
      ownerId: userId,
      village: data.village,
      district: data.district,
      state: data.state,
      latitude: coords?.lat,
      longitude: coords?.lon,
      totalAreaAcres: data.landAreaAcres as number,
      soilType: data.soilType,
      irrigationType: data.irrigationSource,
      primaryCrop: data.primaryCrop,
    });
    return result.farm;
  } catch (error) {
    console.warn('[Auth] Initial farm provisioning skipped:', (error as Error).message);
    return null;
  }
}

export const authController = {
  async register(req: Request, res: Response) {
    const data = credentialsSchema.parse(req.body);
    const phone = data.phone.replace(/\D/g, '');
    if (await db.users.findByPhone(phone)) {
      throw new ExpressError(409, 'An account with this mobile number already exists. Please sign in.', 'ACCOUNT_EXISTS');
    }

    let user: Record<string, any>;
    try {
      user = await db.users.create({
        ...data,
        phone,
        pinHash: await bcrypt.hash(data.pin, 10),
      });
    } catch {
      throw new ExpressError(409, 'An account with this mobile number already exists. Please sign in.', 'ACCOUNT_EXISTS');
    }

    const userId = String(user.id ?? user._id);
    const initialFarm = await provisionFarm(userId, data);
    const token = createAuthToken(userId);
    setSessionCookie(res, token);
    res.status(201).json({ userId, phone, token, initialFarm, profile: profileOf(user, phone) });
  },

  async login(req: Request, res: Response) {
    const data = credentialsSchema.parse(req.body);
    const phone = data.phone.replace(/\D/g, '');
    const user = await db.users.findByPhone(phone);
    if (!user?.pinHash || !(await bcrypt.compare(data.pin, user.pinHash))) {
      throw new ExpressError(401, 'Invalid credentials', 'INVALID_CREDENTIALS');
    }

    const userId = String(user.id ?? user._id);
    const token = createAuthToken(userId);
    setSessionCookie(res, token);
    res.json({ userId, phone, token, profile: profileOf(user, phone) });
  },

  googleStatus(_req: Request, res: Response) {
    res.json({ configured: Boolean(process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()) });
  },

  googleStart(req: Request, res: Response) {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      throw new ExpressError(501, 'Google OAuth is not configured on the server.', 'GOOGLE_OAUTH_NOT_CONFIGURED');
    }
    const apiBase = (process.env.API_PUBLIC_URL?.trim() || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', clientId);
    url.searchParams.set('redirect_uri', `${apiBase}/api/v1/auth/google/callback`);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('prompt', 'select_account');
    url.searchParams.set('state', Buffer.from(JSON.stringify({ origin: allowedOrigin(req.query.redirect?.toString()) })).toString('base64url'));
    res.redirect(url.toString());
  },

  async googleCallback(req: Request, res: Response) {
    const code = req.query.code?.toString();
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!code || !clientId || !clientSecret) throw new ExpressError(400, 'Missing Google authorization code.', 'BAD_REQUEST');

    let origin = 'http://localhost:5173';
    try {
      origin = allowedOrigin(JSON.parse(Buffer.from(String(req.query.state), 'base64url').toString('utf8')).origin);
    } catch {
      /* default origin */
    }

    const apiBase = (process.env.API_PUBLIC_URL?.trim() || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${apiBase}/api/v1/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) throw new ExpressError(401, 'Google sign-in failed.', 'GOOGLE_AUTH_FAILED');
    const { access_token: accessToken } = (await tokenRes.json()) as { access_token?: string };
    if (!accessToken) throw new ExpressError(401, 'Google access token missing.', 'GOOGLE_AUTH_FAILED');

    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userRes.ok) throw new ExpressError(401, 'Google profile fetch failed.', 'GOOGLE_AUTH_FAILED');
    const google = (await userRes.json()) as { sub: string; email?: string; name?: string };
    const email = google.email?.trim().toLowerCase();
    if (!email) throw new ExpressError(400, 'Google account did not provide an email address.', 'BAD_REQUEST');

    const user = await db.users.upsertByClerk(`google:${google.sub}`, { email, name: google.name || '' });
    const userId = String(user?.id ?? user?._id ?? `google:${google.sub}`);
    const token = createAuthToken(userId);
    setSessionCookie(res, token);
    res.redirect(`${origin}/#/dashboard?auth_token=${encodeURIComponent(token)}`);
  },

  async clerkSync(req: Request, res: Response) {
    if (!req.auth?.userId) throw new ExpressError(401, 'Valid session token required', 'UNAUTHORIZED');
    const data = profileSchema.parse(req.body || {});
    const clerkId = req.auth.userId;
    const patch = Object.fromEntries(
      Object.entries(data).filter(([key, value]) => value !== undefined && value !== '' && (PROFILE_FIELDS as readonly string[]).concat('email').includes(key)),
    );

    let user = await db.users.upsertByClerk(clerkId, { ...patch });
    if (!user) user = await db.users.create({ ...patch, clerkId });
    const userId = String(user.id ?? user._id);

    let farms = await db.farms.list(userId);
    if (farms.length === 0 && (data.name || data.district)) {
      const farm = await provisionFarm(userId, { ...data, phone: '', pin: '0000' } as any);
      if (farm) farms = [farm];
    }

    res.json({ ok: true, userId, profile: profileOf(user), farms });
  },

  async me(req: Request, res: Response) {
    const userId = req.auth?.userId;
    if (!userId) throw new ExpressError(401, 'Unauthorized', 'UNAUTHORIZED');
    const user = await db.users.findByIdOrClerk(userId);
    if (!user) throw new ExpressError(404, 'Farmer profile not found', 'NOT_FOUND');
    res.json({ ok: true, profile: profileOf(user) });
  },

  async updateProfile(req: Request, res: Response) {
    const userId = req.auth?.userId;
    if (!userId) throw new ExpressError(401, 'Unauthorized: session required', 'UNAUTHORIZED');
    const data = profileSchema.parse(req.body || {});
    const patch = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
    delete (patch as Record<string, unknown>).phone;
    const user = await db.users.update(userId, patch);
    if (!user) throw new ExpressError(404, 'Farmer profile not found', 'NOT_FOUND');
    res.json({ ok: true, profile: profileOf(user) });
  },

  logout(_req: Request, res: Response) {
    res.clearCookie('farm_ai_session', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    res.json({ ok: true, message: 'Logged out successfully' });
  },

  session(req: Request, res: Response) {
    if (!req.auth) throw new ExpressError(401, 'Invalid or expired session', 'UNAUTHORIZED');
    res.json({
      authenticated: true,
      userId: req.auth.userId,
      provider: req.auth.provider || 'jwt',
      expiresAt: new Date(req.auth.exp * 1000).toISOString(),
    });
  },
};
