import mongoose, { Schema, type Document } from 'mongoose';

/* ── Enum values (exported for zod validation) ── */

export const BookingStatusValues = ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'] as const;
export type BookingStatus = (typeof BookingStatusValues)[number];

export const GalleryCategoryValues = ['HAIRCUT', 'BEARD_STYLING', 'FACIAL', 'HAIR_SPA', 'HAIR_COLOR', 'OTHER'] as const;
export type GalleryCategory = (typeof GalleryCategoryValues)[number];

/* ── Shared schema options (map _id → id in JSON, strip __v) ── */

const jsonTransform = {
  toJSON: {
    virtuals: true,
    transform(_doc: Document, ret: Record<string, unknown>) {
      ret.id = ret._id;
      delete ret.__v;
      return ret;
    },
  },
};

/* ── AdminUser ── */

const adminUserSchema = new Schema(
  {
    username: { type: String, required: true, unique: true },
    name: { type: String, default: 'Salon Admin' },
    passwordHash: { type: String, required: true },
    role: { type: String, default: 'ADMIN' },
  },
  { timestamps: true, ...jsonTransform },
);

export const AdminUser = mongoose.model('AdminUser', adminUserSchema);

/* ── Service ── */

const serviceSchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String, default: '' },
    price: { type: Number, required: true },
    durationMinutes: { type: Number, required: true },
    category: { type: String, required: true },
    active: { type: Boolean, default: true },
    displayOrder: { type: Number, default: 0 },
    imageUrl: { type: String, default: '' },
  },
  { timestamps: true, ...jsonTransform },
);

serviceSchema.index({ active: 1, displayOrder: 1 });

export const Service = mongoose.model('Service', serviceSchema);

/* ── BookingService (embedded sub-document) ── */

const bookingServiceSchema = new Schema(
  {
    serviceId: { type: String, required: true },
    serviceNameSnapshot: { type: String, required: true },
    priceSnapshot: { type: Number, required: true },
    durationSnapshot: { type: Number, required: true },
  },
  { _id: true, ...jsonTransform },
);

/* ── BookingStatusHistory (embedded sub-document) ── */

const bookingStatusHistorySchema = new Schema(
  {
    status: { type: String, enum: BookingStatusValues, required: true },
    note: { type: String, default: '' },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: true, ...jsonTransform },
);

/* ── Booking ── */

const bookingSchema = new Schema(
  {
    reference: { type: String, required: true, unique: true },
    customerName: { type: String, required: true },
    customerPhone: { type: String, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    totalPrice: { type: Number, required: true },
    totalDuration: { type: Number, required: true },
    status: { type: String, enum: BookingStatusValues, default: 'CONFIRMED' },
    customTimeRequest: { type: Boolean, default: false },
    requestedTime: { type: String, default: null },
    removedFromList: { type: Boolean, default: false },
    adminNotes: { type: String, default: '' },
    services: [bookingServiceSchema],
    history: [bookingStatusHistorySchema],
  },
  { timestamps: true, ...jsonTransform },
);

bookingSchema.index({ startAt: 1, status: 1 });
bookingSchema.index({ customerPhone: 1 });

export const Booking = mongoose.model('Booking', bookingSchema);

const bookingLockSchema = new Schema({
  _id: { type: String, required: true },
  owner: { type: String, default: '' },
  lockedAt: { type: Date, default: null },
}, { versionKey: false });

export const BookingLock = mongoose.model('BookingLock', bookingLockSchema);

/* ── GalleryImage ── */

const galleryImageSchema = new Schema(
  {
    imageUrl: { type: String, required: true },
    storageId: { type: String, default: '' },
    category: { type: String, enum: GalleryCategoryValues, required: true },
    caption: { type: String, default: '' },
    displayOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    createdAt: { type: Date, default: () => new Date() },
  },
  { timestamps: false, ...jsonTransform },
);

galleryImageSchema.index({ category: 1, active: 1, displayOrder: 1 });

export const GalleryImage = mongoose.model('GalleryImage', galleryImageSchema);

/* ── Notification ── */

const notificationSchema = new Schema(
  {
    title: { type: String, required: true },
    message: { type: String, required: true },
    publishAt: { type: Date, default: () => new Date() },
    startAt: { type: Date, default: null },
    endAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, ...jsonTransform },
);

notificationSchema.index({ active: 1, publishAt: 1, startAt: 1, endAt: 1 });

export const Notification = mongoose.model('Notification', notificationSchema);

/* ── NotificationRead ── */

const notificationReadSchema = new Schema(
  {
    notificationId: { type: String, required: true },
    visitorId: { type: String, required: true },
    readAt: { type: Date, default: () => new Date() },
  },
  { ...jsonTransform },
);

notificationReadSchema.index({ notificationId: 1, visitorId: 1 }, { unique: true });

export const NotificationRead = mongoose.model('NotificationRead', notificationReadSchema);

/* ── SalonSettings ── */

const salonSettingsSchema = new Schema(
  {
    _id: { type: String, default: 'default' },
    salonName: { type: String, default: 'Fredo All of The' },
    ownerName: { type: String, default: '' },
    ownerBio: { type: String, default: '' },
    ownerImageUrl: { type: String, default: '' },
    address: { type: String, default: 'Address to be added' },
    mapUrl: { type: String, default: '' },
    mapEmbedUrl: { type: String, default: '' },
    contactPhone: { type: String, default: '' },
    instagramUrl: { type: String, default: '' },
    facebookUrl: { type: String, default: '' },
    whatsappUrl: { type: String, default: '' },
    openingHours: { type: Schema.Types.Mixed, default: {} },
    closedDay: { type: String, default: 'Sunday' },
    slotIntervalMinutes: { type: Number, default: 30 },
    capacity: { type: Number, default: 1 },
    leadTimeMinutes: { type: Number, default: 120 },
    holidays: { type: [String], default: [] },
  },
  { timestamps: true, ...jsonTransform },
);

export const SalonSettings = mongoose.model('SalonSettings', salonSettingsSchema);
