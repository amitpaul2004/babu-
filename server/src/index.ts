import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { AdminUser, Service, Booking, BookingLock, GalleryImage, Notification, NotificationRead, SalonSettings, BookingStatusValues, GalleryCategoryValues, type BookingStatus, type GalleryCategory } from './models.js';
import bcrypt from 'bcryptjs';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

function toClient<T extends Record<string, any>>(doc: T): T & { id: string } {
  if (!doc) return doc as any;
  const id = doc.id || (doc._id ? String(doc._id) : '');
  return {
    ...doc,
    id,
  };
}

function toClientList<T extends Record<string, any>>(docs: T[]): (T & { id: string })[] {
  return docs.map(toClient);
}

async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('Set MONGODB_URI before starting the API.');
  return mongoose.connect(uri);
}

const app = express();
const port = Number(process.env.PORT || 4000);
const secret = process.env.JWT_SECRET || 'development-only-change-this-secret';
if (process.env.NODE_ENV === 'production' && secret === 'development-only-change-this-secret') {
  throw new Error('Set JWT_SECRET before starting the API in production.');
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use('/uploads', express.static(uploadsDir));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

type AdminRequest = Request & { admin?: { id: string; role: string } };

function token(user: { id: string; role: string }) {
  const payload = Buffer.from(JSON.stringify({ ...user, exp: Date.now() + 8 * 60 * 60 * 1000 })).toString('base64url');
  return `${payload}.${createHmac('sha256', secret).update(payload).digest('base64url')}`;
}

function verify(value: string) {
  const [payload, sig] = value.split('.');
  const expected = createHmac('sha256', secret).update(payload || '').digest();
  const actual = Buffer.from(sig || '', 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
}

function protect(req: AdminRequest, res: Response, next: NextFunction) {
  const value = req.headers.cookie?.split('; ').find(x => x.startsWith('fredo_admin='))?.split('=')[1];
  const data = value ? verify(value) : null;
  if (!data || data.role !== 'ADMIN') return res.status(401).json({ error: 'Please sign in to continue.' });
  req.admin = data;
  next();
}

const asyncRoute = (fn: (req: AdminRequest, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req as AdminRequest, res)).catch(next);
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{8,18}$/, 'Enter a valid phone number.');
const hourDefaults: Record<string, { open: string; close: string; closed?: boolean }> = {
  Monday: { open: '10:00', close: '20:00' },
  Tuesday: { open: '10:00', close: '20:00' },
  Wednesday: { open: '10:00', close: '20:00' },
  Thursday: { open: '10:00', close: '20:00' },
  Friday: { open: '10:00', close: '20:00' },
  Saturday: { open: '10:00', close: '20:00' },
  Sunday: { open: '10:00', close: '20:00', closed: true }
};

async function settings() {
  const s = await SalonSettings.findById('default').lean();
  if (s) return s;
  return (await SalonSettings.create({ _id: 'default' })).toJSON();
}

function localDate(iso: string) { return new Date(`${iso}T00:00:00+05:30`); }
function timeToDate(day: string, time: string) { return new Date(`${day}T${time}:00+05:30`); }
function salonWeekday(date: Date) { return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'Asia/Kolkata' }).format(date); }
function salonTime(date: Date) { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(date); }
const BOOKING_OVERLAP_ERROR = 'This time slot is unavailable because another appointment overlaps with your selected time. Please choose another time or date.';
function appointmentDuration(serviceDurations: number[]) { return Math.max(60, serviceDurations.reduce((sum, value) => sum + value, 0)); }
function bookingOverlaps(bookings: Array<{ startAt: Date; endAt: Date }>, start: Date, end: Date) {
  return bookings.some(booking => {
    const existingEnd = new Date(Math.max(booking.endAt.getTime(), booking.startAt.getTime() + 60 * 60_000));
    return booking.startAt < end && existingEnd > start;
  });
}

async function withBookingDateLock<T>(day: string, work: () => Promise<T>): Promise<T> {
  const owner = randomBytes(16).toString('hex');
  const staleBefore = new Date(Date.now() - 5 * 60_000);
  let acquired = false;
  for (let attempt = 0; attempt < 150 && !acquired; attempt++) {
    try {
      const lock = await BookingLock.findOneAndUpdate(
        { _id: day, $or: [{ lockedAt: null }, { lockedAt: { $exists: false } }, { lockedAt: { $lt: staleBefore } }] },
        { $set: { owner, lockedAt: new Date() } },
        { upsert: true, new: true }
      ).lean();
      acquired = lock?.owner === owner;
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    if (!acquired) await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!acquired) throw new Error('BOOKING_LOCK_TIMEOUT');
  try { return await work(); }
  finally { await BookingLock.deleteOne({ _id: day, owner }); }
}

async function getSlots(day: string, duration: number) {
  const cfg = await settings();
  const date = localDate(day);
  const holidays = (cfg.holidays as string[]) || [];
  const hrs = (cfg.openingHours as Record<string, { open: string; close: string; closed?: boolean }>) || hourDefaults;
  const key = salonWeekday(date);
  const hours = hrs[key] || hourDefaults[key];
  if (!hours || hours.closed || holidays.includes(day)) return [];
  const [oh, om] = hours.open.split(':').map(Number);
  const [ch, cm] = hours.close.split(':').map(Number);
  const start = oh * 60 + om;
  const end = ch * 60 + cm;
  const interval = Math.max(15, cfg.slotIntervalMinutes || 30);
  const now = Date.now() + (cfg.leadTimeMinutes || 0) * 60000;
  const bookings = await Booking.find({
    status: 'CONFIRMED',
    startAt: { $lt: timeToDate(day, '23:59') },
    endAt: { $gt: timeToDate(day, '00:00') }
  }).select('startAt endAt').lean();

  const result: string[] = [];
  for (let t = start; t + duration <= end; t += interval) {
    const slot = `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
    const s = timeToDate(day, slot);
    const e = new Date(s.getTime() + duration * 60000);
    if (s.getTime() < now) continue;
    if (!bookingOverlaps(bookings, s, e)) result.push(slot);
  }
  return result;
}

app.get('/api/health', (_req, res) => res.json({ ok: true }));

app.get('/api/services', asyncRoute(async (_req, res) => {
  const items = await Service.find({ active: true }).sort({ displayOrder: 1 }).lean();
  res.json(toClientList(items));
}));

app.get('/api/gallery', asyncRoute(async (req, res) => {
  const category = String(req.query.category || '');
  const parsed = category && category !== 'ALL' ? z.enum(GalleryCategoryValues).safeParse(category) : null;
  if (parsed && !parsed.success) return res.status(400).json({ error: 'Choose a valid gallery category.' });
  const items = await GalleryImage.find({ active: true, ...(parsed?.success ? { category: parsed.data } : {}) }).sort({ displayOrder: 1 }).lean();
  res.json(toClientList(items));
}));

app.get('/api/announcements', asyncRoute(async (req, res) => {
  const visitor = String(req.query.visitorId || '').slice(0, 80);
  const items = await Notification.find({
    active: true,
    publishAt: { $lte: new Date() },
    $or: [{ startAt: null }, { startAt: { $lte: new Date() } }],
    $and: [{ $or: [{ endAt: null }, { endAt: { $gte: new Date() } }] }]
  }).sort({ publishAt: -1 }).lean();
  if (!visitor) return res.json(toClientList(items).map(n => ({ ...n, read: false })));
  const reads = await NotificationRead.find({ visitorId: visitor, notificationId: { $in: items.map(n => String(n._id)) } }).select('notificationId').lean();
  const readSet = new Set(reads.map(x => x.notificationId));
  res.json(toClientList(items).map(n => ({ ...n, read: readSet.has(String(n._id)) })));
}));

app.post('/api/announcements/:id/read', asyncRoute(async (req, res) => {
  const visitor = String(req.body.visitorId || '').slice(0, 80);
  if (!visitor) return res.status(400).json({ error: 'Visitor id required.' });
  await NotificationRead.findOneAndUpdate({ notificationId: String(req.params.id), visitorId: visitor }, { $setOnInsert: { readAt: new Date() } }, { upsert: true });
  res.json({ ok: true });
}));

app.get('/api/settings', asyncRoute(async (_req, res) => {
  const s = await settings();
  const { _id, updatedAt, __v, ...publicData } = s as Record<string, unknown>;
  res.json(publicData);
}));

app.get('/api/availability', asyncRoute(async (req, res) => {
  const parsed = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), serviceIds: z.string().min(1) }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a date and service.' });
  const ids = parsed.data.serviceIds.split(',').filter(Boolean);
  const services = await Service.find({ _id: { $in: ids }, active: true }).lean();
  if (services.length !== ids.length) return res.status(400).json({ error: 'One or more services are unavailable.' });
  res.json({ date: parsed.data.date, slots: await getSlots(parsed.data.date, appointmentDuration(services.map(s => s.durationMinutes))) });
}));

app.get('/api/availability/check', asyncRoute(async (req, res) => {
  const parsed = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    serviceIds: z.string().min(1)
  }).safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: 'Choose a date, time, and service.' });
  const ids = parsed.data.serviceIds.split(',').filter(Boolean);
  const services = await Service.find({ _id: { $in: ids }, active: true }).lean();
  if (services.length !== new Set(ids).size) return res.status(400).json({ error: 'One or more services are unavailable.' });
  const start = timeToDate(parsed.data.date, parsed.data.time);
  const end = new Date(start.getTime() + appointmentDuration(services.map(s => s.durationMinutes)) * 60_000);
  const bookings = await Booking.find({ status: 'CONFIRMED', startAt: { $lt: end }, $or: [
    { endAt: { $gt: start } }, { startAt: { $gte: new Date(start.getTime() - 60 * 60_000) } }
  ] }).select('startAt endAt').lean();
  res.json({ available: !bookingOverlaps(bookings, start, end) });
}));

const bookingSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  customerPhone: phone,
  serviceIds: z.array(z.string().min(1)).min(1).max(8),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  customTimeRequest: z.boolean().default(false)
});

app.post('/api/bookings', rateLimit({ windowMs: 60_000, limit: 8 }), asyncRoute(async (req, res) => {
  const parsed = bookingSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check the booking details.' });
  const d = parsed.data;
  const services = await Service.find({ _id: { $in: d.serviceIds }, active: true }).lean();
  if (services.length !== new Set(d.serviceIds).size) return res.status(400).json({ error: 'One or more selected services are unavailable.' });
  const duration = appointmentDuration(services.map(s => s.durationMinutes));
  const price = services.reduce((n, s) => n + s.price, 0);
  const start = timeToDate(d.date, d.time);
  const end = new Date(start.getTime() + duration * 60000);
  if (start.getTime() < Date.now()) return res.status(409).json({ error: 'That appointment time has passed.' });

  try {
    await withBookingDateLock(d.date, async () => {
    const cfg = await settings();
    const overlappingBookings = await Booking.find({ status: 'CONFIRMED', startAt: { $lt: end }, $or: [
      { endAt: { $gt: start } }, { startAt: { $gte: new Date(start.getTime() - 60 * 60_000) } }
    ] }).select('startAt endAt').lean();
    if (bookingOverlaps(overlappingBookings, start, end)) throw new Error('SLOT_TAKEN');

    if (!d.customTimeRequest) {
      const hrs = (cfg.openingHours as Record<string, { open: string; close: string; closed?: boolean }>) || hourDefaults;
      const dayName = salonWeekday(start);
      const hours = hrs[dayName] || hourDefaults[dayName];
      const time = salonTime(start);
      const endTime = salonTime(end);
      const holidays = (cfg.holidays as string[]) || [];
      if (!hours || hours.closed || time < hours.open || endTime > hours.close || holidays.includes(d.date) || start.getTime() < Date.now() + (cfg.leadTimeMinutes || 0) * 60000) {
        throw new Error('OUTSIDE_HOURS');
      }
      const openingMinutes = Number(hours.open.slice(0, 2)) * 60 + Number(hours.open.slice(3));
      const selectedMinutes = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
      if ((selectedMinutes - openingMinutes) % Math.max(15, cfg.slotIntervalMinutes || 30) !== 0) {
        throw new Error('OUTSIDE_HOURS');
      }
    }

    const code = `FREDO-${randomBytes(6).toString('hex').toUpperCase()}`;
    const booking = await Booking.create({
      reference: code,
      customerName: d.customerName,
      customerPhone: d.customerPhone,
      startAt: start,
      endAt: end,
      totalPrice: price,
      totalDuration: duration,
      customTimeRequest: d.customTimeRequest,
      status: d.customTimeRequest ? 'PENDING' : 'CONFIRMED',
      requestedTime: d.time,
      services: services.map(s => ({
        serviceId: String(s._id),
        serviceNameSnapshot: s.name,
        priceSnapshot: s.price,
        durationSnapshot: s.durationMinutes
      })),
      history: [{ status: d.customTimeRequest ? 'PENDING' : 'CONFIRMED' }]
    });

    res.status(201).json(toClient(booking.toJSON()));
    });
  } catch (e) {
    if (e instanceof Error && (e.message === 'SLOT_TAKEN' || e.message === 'OUTSIDE_HOURS')) {
      return res.status(409).json({
        error: e.message === 'SLOT_TAKEN'
          ? BOOKING_OVERLAP_ERROR
          : 'That time is outside the salon’s opening hours or booking rules.'
      });
    }
    throw e;
  }
}));

app.get('/api/bookings/confirmation/:reference', rateLimit({ windowMs: 60_000, limit: 20 }), asyncRoute(async (req, res) => {
  const b = await Booking.findOne({ reference: String(req.params.reference) }).lean();
  if (!b) return res.status(404).json({ error: 'Booking not found.' });
  res.json({
    id: String(b._id),
    reference: b.reference,
    customerName: b.customerName,
    customerPhoneMasked: `•••• ${b.customerPhone.slice(-4)}`,
    startAt: b.startAt,
    endAt: b.endAt,
    totalPrice: b.totalPrice,
    totalDuration: b.totalDuration,
    status: b.status,
    customTimeRequest: b.customTimeRequest,
    services: b.services.map(s => ({
      serviceNameSnapshot: s.serviceNameSnapshot,
      priceSnapshot: s.priceSnapshot,
      durationSnapshot: s.durationSnapshot
    }))
  });
}));

app.post('/api/admin/login', rateLimit({ windowMs: 15 * 60_000, limit: 8 }), asyncRoute(async (req, res) => {
  const input = z.object({ username: z.string(), password: z.string() }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Enter your username and password.' });
  const user = await AdminUser.findOne({ username: input.data.username });
  if (!user || !await bcrypt.compare(input.data.password, user.passwordHash)) return res.status(401).json({ error: 'Incorrect username or password.' });
  res.cookie('fredo_admin', token({ id: String(user._id), role: user.role }), {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000,
    path: '/'
  });
  res.json({ name: user.name, username: user.username });
}));

app.post('/api/admin/logout', (_req, res) => {
  res.clearCookie('fredo_admin', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.json({ ok: true });
});

app.get('/api/admin/me', protect, asyncRoute(async (req, res) => res.json({ id: req.admin?.id, role: req.admin?.role })));

app.post('/api/admin/password', protect, asyncRoute(async (req, res) => {
  const input = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(4).max(128) }).safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: 'Enter a new password of at least 4 characters.' });
  const user = await AdminUser.findById(req.admin!.id);
  if (!user || !await bcrypt.compare(input.data.currentPassword, user.passwordHash)) return res.status(401).json({ error: 'Current password is incorrect.' });
  user.passwordHash = await bcrypt.hash(input.data.newPassword, 12);
  await user.save();
  res.clearCookie('fredo_admin', { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.json({ ok: true });
}));

app.get('/api/admin/stats', protect, asyncRoute(async (_req, res) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const [todayBookings, total, pending, confirmed, cancelled, services, notifications] = await Promise.all([
    Booking.countDocuments({ startAt: { $gte: today, $lt: tomorrow } }),
    Booking.countDocuments(),
    Booking.countDocuments({ status: 'PENDING' }),
    Booking.countDocuments({ status: 'CONFIRMED' }),
    Booking.countDocuments({ status: 'CANCELLED' }),
    Service.countDocuments({ active: true }),
    Notification.countDocuments({ active: true })
  ]);
  res.json({ todayBookings, totalBookings: total, pending, confirmed, cancelled, activeServices: services, activeNotifications: notifications });
}));

app.get('/api/admin/bookings', protect, asyncRoute(async (req, res) => {
  const q = String(req.query.q || '');
  const status = String(req.query.status || '');
  const date = String(req.query.date || '');
  const page = Math.max(1, Number(req.query.page) || 1);
  const includeAll = req.query.includeAll === 'true';

  const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const where: Record<string, unknown> = {
    ...(includeAll ? {} : { removedFromList: { $ne: true }, startAt: { $gte: oneMonthAgo } }),
    ...(status ? { status: status as BookingStatus } : {}),
    ...(date ? { startAt: { $gte: localDate(date), $lt: new Date(new Date(date).getTime() + 86400000) } } : {}),
    ...(q ? { $or: [{ customerName: { $regex: q, $options: 'i' } }, { customerPhone: { $regex: q } }] } : {})
  };
  const [items, total] = await Promise.all([
    Booking.find(where).sort({ startAt: -1 }).skip((page - 1) * 50).limit(50).lean(),
    Booking.countDocuments(where)
  ]);
  res.json({ items: toClientList(items), total, page });
}));

app.get('/api/admin/bookings/export', protect, asyncRoute(async (_req, res) => {
  const items = await Booking.find().sort({ startAt: -1 }).lean();
  res.json({ items: toClientList(items) });
}));

app.delete('/api/admin/bookings/:id', protect, asyncRoute(async (req, res) => {
  await Booking.findByIdAndUpdate(String(req.params.id), { $set: { removedFromList: true } });
  res.json({ ok: true });
}));

app.patch('/api/admin/bookings/:id', protect, asyncRoute(async (req, res) => {
  const p = z.object({
    status: z.enum(BookingStatusValues).optional(),
    adminNotes: z.string().max(1000).optional(),
    date: z.string().optional(),
    time: z.string().optional()
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid booking update.' });
  const current = await Booking.findById(String(req.params.id)).lean();
  if (!current) return res.status(404).json({ error: 'Booking not found.' });
  const start = p.data.date && p.data.time ? timeToDate(p.data.date, p.data.time) : current.startAt;
  const duration = Math.max(60, current.totalDuration);
  const end = new Date(Math.max(
    p.data.date && p.data.time ? start.getTime() + duration * 60000 : current.endAt.getTime(),
    start.getTime() + 60 * 60_000
  ));
  const needsReservation = p.data.status === 'CONFIRMED' || (Boolean(p.data.date && p.data.time) && current.status === 'CONFIRMED');

  const updateData: Record<string, unknown> = {
    ...(p.data.status ? { status: p.data.status } : {}),
    ...(p.data.adminNotes !== undefined ? { adminNotes: p.data.adminNotes } : {}),
    ...(p.data.date && p.data.time || needsReservation ? { startAt: start, endAt: end } : {})
  };
  const pushData: Record<string, unknown> = p.data.status ? { history: { status: p.data.status, note: p.data.adminNotes || '' } } : {};
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(start);
  await withBookingDateLock(day, async () => {
    if (needsReservation) {
      const conflicts = await Booking.find({
        _id: { $ne: current._id }, status: 'CONFIRMED', startAt: { $lt: end },
        $or: [{ endAt: { $gt: start } }, { startAt: { $gte: new Date(start.getTime() - 60 * 60_000) } }]
      }).select('startAt endAt').lean();
      if (bookingOverlaps(conflicts, start, end)) return res.status(409).json({ error: BOOKING_OVERLAP_ERROR });
    }
    const updated = await Booking.findByIdAndUpdate(
      current._id,
      { $set: updateData, ...(Object.keys(pushData).length ? { $push: pushData } : {}) },
      { new: true }
    ).lean();
    res.json(updated ? toClient(updated) : null);
  });
}));

app.get('/api/admin/services', protect, asyncRoute(async (_req, res) => {
  const items = await Service.find().sort({ displayOrder: 1 }).lean();
  res.json(toClientList(items));
}));

app.post('/api/admin/services', protect, asyncRoute(async (req, res) => {
  const p = z.object({
    name: z.string().min(2),
    description: z.string(),
    price: z.number().int().min(0),
    durationMinutes: z.number().int().min(10),
    category: z.string(),
    imageUrl: z.string().optional(),
    active: z.boolean().default(true),
    displayOrder: z.number().int().default(0)
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Check the service details.' });
  const created = await Service.create(p.data);
  res.status(201).json(toClient(created.toJSON()));
}));

app.patch('/api/admin/services/:id', protect, asyncRoute(async (req, res) => {
  const p = z.object({
    name: z.string().min(2).optional(),
    description: z.string().optional(),
    price: z.number().int().min(0).optional(),
    durationMinutes: z.number().int().min(10).optional(),
    category: z.string().optional(),
    imageUrl: z.string().optional(),
    active: z.boolean().optional(),
    displayOrder: z.number().int().optional()
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid service update.' });
  const updated = await Service.findByIdAndUpdate(String(req.params.id), { $set: p.data }, { new: true }).lean();
  res.json(updated ? toClient(updated) : null);
}));

app.delete('/api/admin/services/:id', protect, asyncRoute(async (req, res) => {
  await Service.findByIdAndUpdate(String(req.params.id), { $set: { active: false } });
  res.json({ ok: true });
}));

app.get('/api/admin/announcements', protect, asyncRoute(async (_req, res) => {
  const items = await Notification.find().sort({ publishAt: -1 }).lean();
  res.json(toClientList(items));
}));

app.post('/api/admin/announcements', protect, asyncRoute(async (req, res) => {
  const p = z.object({
    title: z.string().min(2).max(100),
    message: z.string().min(2).max(1000),
    publishAt: z.string().optional(),
    startAt: z.string().nullable().optional(),
    endAt: z.string().nullable().optional(),
    active: z.boolean().default(true)
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Check the announcement details.' });
  const d = p.data;
  const created = await Notification.create({
    title: d.title,
    message: d.message,
    publishAt: d.publishAt ? new Date(d.publishAt) : new Date(),
    startAt: d.startAt ? new Date(d.startAt) : null,
    endAt: d.endAt ? new Date(d.endAt) : null,
    active: d.active
  });
  res.status(201).json(toClient(created.toJSON()));
}));

app.patch('/api/admin/announcements/:id', protect, asyncRoute(async (req, res) => {
  const p = z.object({
    title: z.string().min(2).optional(),
    message: z.string().min(2).optional(),
    publishAt: z.string().optional(),
    startAt: z.string().nullable().optional(),
    endAt: z.string().nullable().optional(),
    active: z.boolean().optional()
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid announcement update.' });
  const d = p.data;
  const updateData: Record<string, unknown> = {
    ...d,
    ...(d.publishAt ? { publishAt: new Date(d.publishAt) } : {}),
    ...(d.startAt !== undefined ? { startAt: d.startAt ? new Date(d.startAt) : null } : {}),
    ...(d.endAt !== undefined ? { endAt: d.endAt ? new Date(d.endAt) : null } : {})
  };
  const updated = await Notification.findByIdAndUpdate(String(req.params.id), { $set: updateData }, { new: true }).lean();
  res.json(updated ? toClient(updated) : null);
}));

app.delete('/api/admin/announcements/:id', protect, asyncRoute(async (req, res) => {
  const deleted = await Notification.findByIdAndDelete(String(req.params.id)).lean();
  if (!deleted) return res.status(404).json({ error: 'Announcement not found.' });
  res.json({ success: true, id: req.params.id });
}));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
});

app.get('/api/admin/gallery', protect, asyncRoute(async (_req, res) => {
  const items = await GalleryImage.find({ active: { $ne: false } }).sort({ displayOrder: 1 }).lean();
  res.json(toClientList(items));
}));

app.post('/api/admin/gallery', protect, upload.single('image'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, or WebP image under 5MB.' });
  const buf = req.file.buffer;
  const valid = (req.file.mimetype === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    || (req.file.mimetype === 'image/png' && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    || (req.file.mimetype === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
  if (!valid) return res.status(400).json({ error: 'The selected file does not match a supported image format.' });
  const category = z.enum(GalleryCategoryValues).safeParse(req.body.category);
  if (!category.success) return res.status(400).json({ error: 'Choose an image category.' });

  let imageUrl = '';
  let storageId = '';
  const hasCloudinary = Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

  if (hasCloudinary) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHash('sha1').update(`timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`).digest('hex');
    const form = new FormData();
    form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }));
    form.append('timestamp', String(timestamp));
    form.append('api_key', process.env.CLOUDINARY_API_KEY!);
    form.append('signature', signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body: form });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({})) as any;
      throw new Error(`Cloudinary upload failed: ${errData?.error?.message || response.statusText}`);
    }
    const result = await response.json() as { secure_url: string; public_id: string };
    imageUrl = result.secure_url;
    storageId = result.public_id;
  } else {
    // Local fallback: store to uploads directory
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = `gallery-${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`;
    const filePath = path.join(uploadsDir, filename);
    await fs.promises.writeFile(filePath, req.file.buffer);
    imageUrl = `/uploads/${filename}`;
    storageId = `local:${filename}`;
  }

  const created = await GalleryImage.create({
    imageUrl,
    storageId,
    category: category.data,
    caption: String(req.body.caption || '').slice(0, 150),
    displayOrder: Number(req.body.displayOrder) || 0
  });
  res.status(201).json(toClient(created.toJSON()));
}));

app.post('/api/admin/owner-image', protect, upload.single('image'), asyncRoute(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a JPG, PNG, or WebP image under 5MB.' });
  const buf = req.file.buffer;
  const valid = (req.file.mimetype === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    || (req.file.mimetype === 'image/png' && buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    || (req.file.mimetype === 'image/webp' && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP');
  if (!valid) return res.status(400).json({ error: 'The selected file does not match a supported image format.' });

  let imageUrl = '';
  const hasCloudinary = Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET);

  if (hasCloudinary) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHash('sha1').update(`timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`).digest('hex');
    const form = new FormData();
    form.append('file', new Blob([req.file.buffer], { type: req.file.mimetype }));
    form.append('timestamp', String(timestamp));
    form.append('api_key', process.env.CLOUDINARY_API_KEY!);
    form.append('signature', signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: 'POST', body: form });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({})) as any;
      throw new Error(`Cloudinary upload failed: ${errData?.error?.message || response.statusText}`);
    }
    const result = await response.json() as { secure_url: string };
    imageUrl = result.secure_url;
  } else {
    const ext = req.file.mimetype === 'image/png' ? 'png' : req.file.mimetype === 'image/webp' ? 'webp' : 'jpg';
    const filename = `owner-${Date.now()}-${randomBytes(4).toString('hex')}.${ext}`;
    const filePath = path.join(uploadsDir, filename);
    await fs.promises.writeFile(filePath, req.file.buffer);
    imageUrl = `/uploads/${filename}`;
  }

  await SalonSettings.findOneAndUpdate({ _id: 'default' }, { $set: { ownerImageUrl: imageUrl } }, { upsert: true });
  res.json({ imageUrl });
}));


app.patch('/api/admin/gallery/:id', protect, asyncRoute(async (req, res) => {
  const p = z.object({
    caption: z.string().max(150).optional(),
    category: z.enum(GalleryCategoryValues).optional(),
    displayOrder: z.number().int().optional(),
    active: z.boolean().optional()
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: 'Invalid image update.' });
  const updated = await GalleryImage.findByIdAndUpdate(String(req.params.id), { $set: p.data }, { new: true }).lean();
  res.json(updated ? toClient(updated) : null);
}));

app.delete('/api/admin/gallery/:id', protect, asyncRoute(async (req, res) => {
  const image = await GalleryImage.findById(String(req.params.id)).lean();
  if (!image) return res.status(404).json({ error: 'Gallery image not found.' });

  if (image.storageId?.startsWith('local:')) {
    const filename = image.storageId.replace('local:', '');
    const localPath = path.join(uploadsDir, filename);
    try {
      if (fs.existsSync(localPath)) await fs.promises.unlink(localPath);
    } catch {}
  } else if (image.storageId && process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) {
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = createHash('sha1').update(`public_id=${image.storageId}&timestamp=${timestamp}${process.env.CLOUDINARY_API_SECRET}`).digest('hex');
    const form = new FormData();
    form.append('public_id', image.storageId);
    form.append('timestamp', String(timestamp));
    form.append('api_key', process.env.CLOUDINARY_API_KEY);
    form.append('signature', signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/destroy`, { method: 'POST', body: form });
    if (!response.ok) throw new Error('Image storage could not remove the photo.');
  }

  await GalleryImage.findByIdAndDelete(image._id);
  res.json({ ok: true });
}));

app.patch('/api/admin/settings', protect, asyncRoute(async (req, res) => {
  const allowed = z.object({
    salonName: z.string().min(2).optional(),
    ownerName: z.string().optional(),
    ownerBio: z.string().optional(),
    ownerImageUrl: z.string().optional(),
    address: z.string().optional(),
    mapUrl: z.string().optional(),
    mapEmbedUrl: z.string().optional(),
    contactPhone: z.string().optional(),
    instagramUrl: z.string().optional(),
    facebookUrl: z.string().optional(),
    whatsappUrl: z.string().optional(),
    openingHours: z.record(z.string(), z.object({ open: z.string(), close: z.string(), closed: z.boolean().optional() })).optional(),
    closedDay: z.string().optional(),
    slotIntervalMinutes: z.number().int().min(15).max(180).optional(),
    capacity: z.number().int().min(1).max(10).optional(),
    leadTimeMinutes: z.number().int().min(0).max(10080).optional(),
    holidays: z.array(z.string()).optional()
  }).safeParse(req.body);
  if (!allowed.success) return res.status(400).json({ error: 'Invalid settings.' });
  const updated = await SalonSettings.findOneAndUpdate({ _id: 'default' }, { $set: allowed.data }, { upsert: true, new: true }).lean();
  res.json(updated);
}));

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err instanceof Error && err.message.includes('Image storage') ? err.message : 'Something went wrong. Please try again.' });
});

export { app, connectDB };

if (process.env.NODE_ENV !== 'test') {
  connectDB().then(() => app.listen(port, () => console.log(`Fredo API listening on ${port}`))).catch(e => {
    console.error('Failed to connect to MongoDB', e);
    process.exit(1);
  });
}
