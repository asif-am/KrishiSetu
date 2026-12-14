import mongoose, { Schema } from 'mongoose';

const jsonOptions = {
  versionKey: false,
  transform(_doc: unknown, ret: Record<string, unknown>) {
    ret.id = String(ret._id);
    delete ret._id;
    return ret;
  },
};

const base = { timestamps: true, toJSON: jsonOptions };

/** Users never expose the PIN hash. */
const privateBase = {
  ...base,
  toJSON: {
    ...jsonOptions,
    transform(_doc: unknown, ret: Record<string, unknown>) {
      delete ret.pinHash;
      return jsonOptions.transform(_doc, ret);
    },
  },
};

function model<T>(name: string, schema: Schema<T>) {
  return (mongoose.models[name] as mongoose.Model<T>) ?? mongoose.model<T>(name, schema);
}

const userSchema = new Schema(
  {
    phone: { type: String, index: true, sparse: true },
    email: { type: String, index: true, sparse: true, lowercase: true },
    clerkId: { type: String, index: true, sparse: true },
    pinHash: { type: String, default: '' },
    name: { type: String, default: '' },
    village: { type: String, default: '' },
    district: { type: String, default: '' },
    state: { type: String, default: '' },
    landAreaAcres: { type: Number, default: 0 },
    primaryCrop: { type: String, default: '' },
    soilType: { type: String, default: 'Alluvial Soil' },
    irrigationSource: { type: String, default: 'Tube Well / Borewell' },
    preferredLanguage: { type: String, default: 'en' },
    avatarIcon: { type: String, default: 'farmer' },
  },
  privateBase,
);
export const User = model('User', userSchema);

const farmSchema = new Schema(
  {
    name: { type: String, required: true },
    ownerId: { type: String, index: true, required: true },
    village: String,
    district: String,
    state: String,
    country: { type: String, default: 'India' },
    latitude: Number,
    longitude: Number,
    totalAreaAcres: Number,
    // Mapped outer boundary of the whole farm, as [lat, lon] corners.
    // totalAreaAcres stays the farmer-declared size; the boundary is the
    // land the parcels must live inside. Both exist on purpose.
    boundary: [[Number]],
    perimeterMeters: Number,
    soilType: String,
    irrigationType: String,
  },
  base,
);
export const Farm = model('Farm', farmSchema);

const fieldSchema = new Schema(
  {
    farmId: { type: String, required: true },
    name: { type: String, required: true },
    areaAcres: Number,
    soilType: String,
    irrigationType: String,
    latitude: Number,
    longitude: Number,
    polygon: [[Number]],
    perimeterMeters: Number,
  },
  base,
);
// Parcel list: newest first, filtered by farm.
fieldSchema.index({ farmId: 1, createdAt: -1 });
export const Field = model('Field', fieldSchema);

const cropSchema = new Schema(
  {
    farmId: { type: String },
    fieldId: { type: String, index: true },
    name: { type: String, required: true },
    variety: String,
    // Land this crop takes on its parcel. Used to split the farm area
    // between crops and to stop a farmer from claiming more land than they own.
    areaAcres: Number,
    season: { type: String, default: 'other' },
    stage: { type: String, default: 'planned' },
    plantingDate: String,
    expectedHarvestDate: String,
    status: { type: String, default: 'growing' },
  },
  base,
);
// Crop list: newest first, filtered by farm.
cropSchema.index({ farmId: 1, createdAt: -1 });
export const Crop = model('Crop', cropSchema);

const soilTestSchema = new Schema(
  {
    farmId: { type: String },
    fieldId: { type: String, index: true },
    ph: Number,
    n: Number,
    p: Number,
    k: Number,
    organicCarbon: Number,
    ec: Number,
    moisture: Number,
    npkUnit: { type: String, default: 'kg/ha' },
    source: { type: String, default: 'manual' },
    notes: String,
    testedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, toJSON: jsonOptions },
);
// Soil history: newest test first, filtered by farm.
soilTestSchema.index({ farmId: 1, testedAt: -1 });
export const SoilTest = model('SoilTest', soilTestSchema);

const commentSchema = new Schema(
  {
    authorId: String,
    authorName: String,
    authorAvatar: String,
    content: String,
    isAgronomist: { type: Boolean, default: false },
  },
  { timestamps: true, toJSON: jsonOptions },
);

const postSchema = new Schema(
  {
    authorId: { type: String, index: true },
    authorName: String,
    authorVillage: String,
    authorState: String,
    authorAvatar: String,
    category: { type: String, default: 'general' },
    title: { type: String, required: true },
    content: { type: String, required: true },
    crop: String,
    imageUrl: String,
    authorDistrict: String,
    leafCheck: {
      type: new Schema(
        {
          crop: { type: String, default: '' },
          disease: { type: String, default: '' },
          confidence: Number,
          summary: { type: String, default: '' },
          checkedAt: { type: String, default: '' },
        },
        { _id: false },
      ),
      default: null,
    },
    likedBy: { type: [String], default: [] },
    savedBy: { type: [String], default: [] },
    comments: { type: [commentSchema], default: [] },
    isVerified: { type: Boolean, default: false },
    language: { type: String, default: 'hi' },
  },
  base,
);
// Community feed: newest first, and per category.
postSchema.index({ createdAt: -1 });
postSchema.index({ category: 1, createdAt: -1 });
export const CommunityPost = model('CommunityPost', postSchema);

// ==========================================
// ACTIVITY, RECOMMENDATION, NOTIFICATION
// ==========================================
// Structured farm facts stay authoritative here. No vector memory.
const activitySchema = new Schema(
  {
    ownerId: { type: String, required: true },
    farmId: { type: String, index: true },
    fieldId: { type: String, index: true },
    cropId: { type: String, index: true },
    // irrigation | fertilizer | spray | sowing | harvest | observation | other
    type: { type: String, default: 'observation' },
    notes: { type: String, default: '' },
    quantity: Number,
    unit: String,
    occurredOn: { type: String, default: '' },
    source: { type: String, default: 'manual' },
  },
  base,
);
// Assistant and Farm page read the newest rows of one farm.
activitySchema.index({ ownerId: 1, farmId: 1, occurredOn: -1, createdAt: -1 });
export const Activity = model('Activity', activitySchema);

const recommendationSchema = new Schema(
  {
    ownerId: { type: String, required: true },
    farmId: { type: String, index: true },
    fieldId: { type: String, index: true },
    cropId: { type: String, index: true },
    // chat | alert
    source: { type: String, default: 'chat' },
    summary: { type: String, default: '' },
    excerpt: { type: String, default: '' },
    // open | applied | not_applicable | resolved. Set only by farmer feedback.
    status: { type: String, default: 'open' },
    feedbackNote: { type: String, default: '' },
    feedbackAt: Date,
  },
  base,
);
// Open advice of one farm, newest first.
recommendationSchema.index({ ownerId: 1, farmId: 1, status: 1, createdAt: -1 });
export const Recommendation = model('Recommendation', recommendationSchema);

const notificationSchema = new Schema(
  {
    ownerId: { type: String, required: true },
    farmId: { type: String, index: true },
    // One row per farmer + farm + alert base id + day. The unique index is
    // the server-side duplicate prevention. It replaces daily ids alone.
    dedupeKey: { type: String, unique: true, required: true },
    alertId: { type: String, required: true },
    type: String,
    category: String,
    priority: String,
    title: String,
    desc: String,
    payload: { type: Schema.Types.Mixed },
    generatedForDate: { type: String, default: '' },
    readAt: Date,
    dismissedAt: Date,
    deliveredAt: Date,
  },
  base,
);
// Alert list of one farm, newest first. The dedupe key already has a unique index.
notificationSchema.index({ ownerId: 1, farmId: 1, createdAt: -1 });
export const NotificationRecord = model('NotificationRecord', notificationSchema);


// ==========================================
// PUSH TOKENS
// ==========================================
// One row per device/browser per farmer. The server sender uses these rows
// to reach the farmer outside the app.
const pushTokenSchema = new Schema(
  {
    ownerId: { type: String, index: true, required: true },
    // web | android
    platform: { type: String, required: true },
    // For web push: the full subscription object fields.
    endpoint: { type: String, index: true },
    p256dh: String,
    auth: String,
    // For Android FCM.
    fcmToken: { type: String, index: true },
    lastUsedAt: { type: Date, default: Date.now },
  },
  base,
);
export const PushToken = model('PushToken', pushTokenSchema);

// ==========================================
// REMINDERS
// ==========================================
// A dated piece of advice the farmer can mark done. It shows on the Farm page
// and in Alerts. No separate task app and no background job.
const reminderSchema = new Schema(
  {
    ownerId: { type: String, required: true },
    farmId: { type: String, index: true },
    fieldId: String,
    cropId: String,
    title: { type: String, required: true, maxlength: 300 },
    // YYYY-MM-DD. The day the farmer should do the work.
    dueOn: { type: String, required: true, index: true },
    // open | done
    status: { type: String, default: 'open' },
    // assistant | manual | alert
    source: { type: String, default: 'assistant' },
    doneAt: Date,
  },
  base,
);
// Open reminders of one farm, by due date.
reminderSchema.index({ ownerId: 1, farmId: 1, status: 1, dueOn: 1 });
export const Reminder = model('Reminder', reminderSchema);

// ==========================================
// MANDI PRICE HISTORY
// ==========================================
// One row per market + commodity + variety + arrival day. The live feed gives
// today's price only, so yesterday's row is what makes a real trend possible.
const mandiPriceHistorySchema = new Schema(
  {
    key: { type: String, index: true, required: true },
    arrivalDate: { type: String, index: true, required: true },
    state: String,
    district: String,
    market: String,
    commodity: String,
    variety: String,
    minPrice: Number,
    maxPrice: Number,
    modalPrice: Number,
    source: { type: String, default: 'AGMARKNET' },
  },
  base,
);
mandiPriceHistorySchema.index({ key: 1, arrivalDate: 1 }, { unique: true });
export const MandiPriceHistory = model('MandiPriceHistory', mandiPriceHistorySchema);


// ==========================================
// PRICE ALERTS, SHARED POSTS
// ==========================================
// A farmer asks: tell me when this crop crosses this price in my mandi.
// One row per request. The daily job checks the live row and writes at most
// one notification per farmer per crop per day (dedupeKey rule below).
const priceAlertSchema = new Schema(
  {
    ownerId: { type: String, required: true, index: true },
    commodity: { type: String, required: true },
    mandi: { type: String, default: '' },
    district: { type: String, default: '' },
    state: { type: String, default: '' },
    // above | below. The price is in rupees per quintal.
    direction: { type: String, default: 'above' },
    targetPricePerQtl: { type: Number, required: true },
    // open | triggered | off
    status: { type: String, default: 'open', index: true },
    lastTriggeredOn: { type: String, default: '' },
    language: { type: String, default: 'hi' },
  },
  base,
);
priceAlertSchema.index({ ownerId: 1, status: 1 });
export const PriceAlert = model('PriceAlert', priceAlertSchema);

// One row per farmer who shares a post. The count on the post is the number
// of these rows, so a farmer can share a post only once.
const sharedPostSchema = new Schema(
  {
    postId: { type: String, required: true, index: true },
    sharerId: { type: String, required: true },
  },
  base,
);
sharedPostSchema.index({ postId: 1, sharerId: 1 }, { unique: true });
export const SharedPost = model('SharedPost', sharedPostSchema);

// Marketplace: goods an admin lists, and the orders a farmer places.
const productSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    priceRupees: { type: Number, required: true, min: 0 },
    unit: { type: String, default: 'per unit' },
    description: { type: String, default: '' },
    stock: { type: Number, default: 0, min: 0 },
    active: { type: Boolean, default: true, index: true },
    demo: { type: Boolean, default: false },
    createdBy: { type: String, default: 'admin' },
  },
  base,
);
productSchema.index({ category: 1, active: 1 });
export const Product = model('Product', productSchema);

const orderSchema = new Schema(
  {
    orderNo: { type: String, required: true, unique: true },
    ownerId: { type: String, required: true, index: true },
    items: [
      {
        productId: { type: String, required: true },
        title: { type: String, required: true },
        quantity: { type: Number, required: true, min: 1 },
        priceRupees: { type: Number, required: true, min: 0 },
      },
    ],
    amountRupees: { type: Number, required: true, min: 0 },
    amountPaise: { type: Number, required: true, min: 0 },
    status: { type: String, default: 'created', index: true },
    provider: { type: String, default: 'razorpay' },
    mode: { type: String, default: 'test' },
    razorpayOrderId: { type: String, default: '' },
    razorpayPaymentId: { type: String, default: '' },
    note: { type: String, default: '' },
    paidAt: { type: Date, default: null },
  },
  base,
);
orderSchema.index({ ownerId: 1, createdAt: -1 });
export const MarketplaceOrder = model('MarketplaceOrder', orderSchema);
