import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose, { type Model } from 'mongoose';
import { isDbConnected } from '../config/db.js';
import { Crop, Farm, Field, SoilTest, CommunityPost, User, Activity, Recommendation, NotificationRecord, PushToken, Reminder, PriceAlert, SharedPost, Product, MarketplaceOrder } from '../models/index.js';

type Row = Record<string, any>;

/** Demo and legacy ids are not ObjectIds. Treat them as "no record" instead of throwing. */
const oid = (id?: string) => (id && mongoose.isValidObjectId(id) ? id : null);

/** Mongo returns `_id` and `__v`; the client contract uses `id`. */
function fix(row: Row): Row {
  const { _id, __v, ...rest } = row;
  return { ...rest, id: String(_id ?? row.id) };
}

const created = (doc: { toJSON(): unknown }) => doc.toJSON() as Row;

/** Map a raw lean document to the client shape. */
const one = (query: Promise<Row | null>) => query.then((row) => (row ? fix(row) : null));

/**
 * One cache per in-flight HTTP request. Many store calls in one request need
 * the same owner farm list, so the request asks MongoDB only once.
 */
const requestCache = new AsyncLocalStorage<Map<string, Promise<string[] | null>>>();

/** Run the rest of one request with its own cache. */
export function withRequestCache<T>(run: () => T): T {
  return requestCache.run(new Map(), run);
}

/** Ids of the farms this user owns, as strings the documents store. */
async function ownedFarmIds(ownerId?: string): Promise<string[] | null> {
  if (!ownerId) return null;
  const cache = requestCache.getStore();
  const key = `owned:${ownerId}`;
  const cached = cache?.get(key);
  if (cached) return cached;
  const pending = Farm.find({ ownerId })
    .distinct('_id')
    .then((ids) => ids.map(String));
  cache?.set(key, pending);
  return pending;
}

/** A field, crop or soil test, only when its farm belongs to the caller. */
async function findOwned(model: Model<any>, id: string, ownerId?: string): Promise<Row | null> {
  const safe = oid(id);
  if (!safe) return null;
  const row = await model.findById(safe).lean<Row>();
  if (!row) return null;
  if (ownerId && !(await Farm.exists({ _id: row.farmId, ownerId }))) return null;
  return fix(row);
}

async function updateOwned(model: Model<any>, id: string, patch: Row, ownerId?: string): Promise<Row | null> {
  if (!(await findOwned(model, id, ownerId))) return null;
  const row = await model.findByIdAndUpdate(id, patch, { new: true }).lean<Row>();
  return row ? fix(row) : null;
}

async function removeOwned(model: Model<any>, id: string, ownerId?: string): Promise<boolean> {
  if (!(await findOwned(model, id, ownerId))) return false;
  return Boolean(await model.findByIdAndDelete(id));
}

/** List by optional farm or field, limited to the caller's farms. */
async function listOwned(
  model: Model<any>,
  filter: { farmId?: string; fieldId?: string },
  ownerId: string | undefined,
  sort: Row,
): Promise<Row[]> {
  const farmIds = await ownedFarmIds(ownerId);
  if (filter.farmId && farmIds && !farmIds.includes(filter.farmId)) return [];
  const query: Row = farmIds && !filter.farmId ? { farmId: { $in: farmIds } } : {};
  if (filter.farmId) query.farmId = filter.farmId;
  if (filter.fieldId) query.fieldId = filter.fieldId;
  return (await model.find(query).sort(sort).lean<Row[]>()).map(fix);
}

function userFilter(id: string) {
  const safe = oid(id);
  return safe ? { $or: [{ _id: safe }, { clerkId: id }] } : { clerkId: id };
}

/** Data layer: Mongoose models only. MongoDB must be connected (see config/db.ts). */
export const db = {
  connected: isDbConnected,

  users: {
    findByPhone: (phone: string) => one(User.findOne({ phone }).lean<Row>()),
    findById: (id: string) => {
      const safe = oid(id);
      return safe ? one(User.findById(safe).lean<Row>()) : Promise.resolve(null);
    },
    /** Accepts our own id or a Clerk user id. */
    findByIdOrClerk: (id: string) => one(User.findOne(userFilter(id)).lean<Row>()),
    create: (data: Row): Promise<Row> => User.create(data).then(created),
    update: (id: string, patch: Row) => one(User.findOneAndUpdate(userFilter(id), patch, { new: true }).lean<Row>()),
    upsertByClerk: (clerkId: string, data: Row) =>
      one(
        User.findOneAndUpdate({ clerkId }, { $set: data, $setOnInsert: { clerkId } }, { upsert: true, new: true }).lean<Row>(),
      ),
  },

  farms: {
    list: (ownerId?: string) =>
      Farm.find(ownerId ? { ownerId } : {}).sort({ createdAt: -1 }).lean<Row[]>().then((rows) => rows.map(fix)),
    get: (id: string, ownerId?: string): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return Promise.resolve(null);
      return Farm.findOne({ _id: safe, ...(ownerId ? { ownerId } : {}) }).lean<Row>().then((f) => (f ? fix(f) : null));
    },

    /** Farm + first field, used by register and add-farm. No crop is invented:
     * the farmer adds real crops with variety and stage in the Crops form. */
    async createWithDefaults(input: Row) {
      const farm = await Farm.create({
        name: input.name,
        ownerId: input.ownerId,
        village: input.village,
        district: input.district,
        state: input.state,
        country: input.country || 'India',
        latitude: input.latitude,
        longitude: input.longitude,
        totalAreaAcres: input.totalAreaAcres,
        boundary: input.boundary,
        perimeterMeters: input.perimeterMeters,
        soilType: input.soilType,
        irrigationType: input.irrigationType,
      });
      const field = await Field.create({
        farmId: String(farm._id),
        name: `${input.name} — Main Parcel`,
        // The farm controller already derives the size from the boundary
        // when none was typed, so this fallback is only for record shapes
        // that carry neither number.
        areaAcres: input.totalAreaAcres || 1,
        soilType: input.soilType,
        irrigationType: input.irrigationType,
        latitude: input.latitude,
        longitude: input.longitude,
        // The first parcel IS the whole farm until the farmer splits it
        // into named parcels on the map. Carrying the boundary here makes
        // the parcel list and the map right from day one.
        polygon: input.boundary,
        perimeterMeters: input.perimeterMeters,
      });
      return {
        farm: created(farm),
        defaultField: created(field),
      };
    },

    /** Patch one farm the caller owns. Used to set or correct its boundary. */
    update: (id: string, patch: Row, ownerId?: string) =>
      (async () => {
        const safe = oid(id);
        if (!safe) return null;
        const row = await Farm.findOneAndUpdate(
          { _id: safe, ...(ownerId ? { ownerId } : {}) },
          patch,
          { new: true },
        ).lean<Row>();
        return row ? fix(row) : null;
      })(),

    /** Delete the farm and everything under its fields. */
    async remove(id: string, ownerId?: string) {
      const safe = oid(id);
      if (!safe) return false;
      if (!(await Farm.findOneAndDelete({ _id: safe, ...(ownerId ? { ownerId } : {}) }))) return false;

      const fieldIds = (await Field.find({ farmId: id }).distinct('_id')).map(String);
      await Promise.all([
        Field.deleteMany({ farmId: id }),
        Crop.deleteMany({ $or: [{ farmId: id }, { fieldId: { $in: fieldIds } }] }),
        SoilTest.deleteMany({ $or: [{ farmId: id }, { fieldId: { $in: fieldIds } }] }),
        Activity.deleteMany({ farmId: id }),
        Recommendation.deleteMany({ farmId: id }),
        NotificationRecord.deleteMany({ farmId: id }),
      ]);
      return true;
    },
  },

  fields: {
    list: (farmId?: string, ownerId?: string) => listOwned(Field, { farmId }, ownerId, { createdAt: 1 }),
    get: (id: string, ownerId?: string) => findOwned(Field, id, ownerId),
    create: (data: Row): Promise<Row> => Field.create(data).then(created),
    update: (id: string, patch: Row, ownerId?: string) => updateOwned(Field, id, patch, ownerId),
    async remove(id: string, ownerId?: string) {
      if (!(await findOwned(Field, id, ownerId))) return false;
      if (!(await Field.findByIdAndDelete(id))) return false;
      await Promise.all([
        Crop.deleteMany({ fieldId: id }),
        SoilTest.deleteMany({ fieldId: id }),
        Activity.deleteMany({ fieldId: id }),
        Recommendation.deleteMany({ fieldId: id }),
      ]);
      return true;
    },
  },

  crops: {
    list: (fieldId?: string, farmId?: string, ownerId?: string) =>
      listOwned(Crop, { farmId, fieldId }, ownerId, { createdAt: -1 }),
    get: (id: string, ownerId?: string) => findOwned(Crop, id, ownerId),
    create: (data: Row): Promise<Row> => Crop.create(data).then(created),
    update: (id: string, patch: Row, ownerId?: string) => updateOwned(Crop, id, patch, ownerId),
    remove: (id: string, ownerId?: string) => removeOwned(Crop, id, ownerId),
    /** Count crops on a parcel. */
    countOnField: (fieldId: string) => Crop.countDocuments({ fieldId }),
  },

  soil: {
    list: (fieldId?: string, farmId?: string, ownerId?: string) =>
      listOwned(SoilTest, { farmId, fieldId }, ownerId, { testedAt: -1 }),
    get: (id: string, ownerId?: string) => findOwned(SoilTest, id, ownerId),
    create: (data: Row): Promise<Row> => SoilTest.create(data).then(created),
    remove: (id: string, ownerId?: string) => removeOwned(SoilTest, id, ownerId),
    /** Count soil tests on a parcel. */
    countOnField: (fieldId: string) => SoilTest.countDocuments({ fieldId }),
  },

  activities: {
    list: async (farmId: string | undefined, fieldId: string | undefined, ownerId: string, limit = 30) => {
      const farmerFarms = await ownedFarmIds(ownerId);
      if (!farmerFarms) return [];
      const q: Row = { ownerId };
      if (farmId) q.farmId = farmId;
      if (fieldId) q.fieldId = fieldId;
      if (!farmId && !fieldId) q.farmId = { $in: farmerFarms };
      return (await Activity.find(q).sort({ occurredOn: -1, createdAt: -1 }).limit(limit).lean<Row[]>()).map(fix);
    },
    get: async (id: string, ownerId: string) => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await Activity.findOne({ _id: safe, ownerId }).lean<Row>();
      return row ? fix(row) : null;
    },
    create: async (data: Row, ownerId: string): Promise<Row> => {
      const doc = await Activity.create({ ...data, ownerId });
      return created(doc);
    },
    update: async (id: string, patch: Row, ownerId: string) => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await Activity.findOneAndUpdate({ _id: safe, ownerId }, patch, { new: true }).lean<Row>();
      return row ? fix(row) : null;
    },
    remove: async (id: string, ownerId: string) => {
      const safe = oid(id);
      if (!safe) return false;
      return Boolean(await Activity.findOneAndDelete({ _id: safe, ownerId }));
    },
  },

  reminders: {
    list: async (ownerId: string, farmId?: string): Promise<Row[]> => {
      const query: Row = { ownerId };
      if (farmId) query.farmId = farmId;
      return (await Reminder.find(query).sort({ dueOn: 1, createdAt: 1 }).limit(200).lean<Row[]>()).map(fix);
    },
    create: (data: Row, ownerId: string): Promise<Row> => Reminder.create({ ...data, ownerId }).then(created),
    get: async (id: string, ownerId: string): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      return one(Reminder.findOne({ _id: safe, ownerId }).lean<Row>());
    },
    setStatus: async (id: string, ownerId: string, status: 'open' | 'done'): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await Reminder.findOneAndUpdate(
        { _id: safe, ownerId },
        { $set: { status, doneAt: status === 'done' ? new Date() : null } },
        { new: true },
      ).lean<Row>();
      return row ? fix(row) : null;
    },
    remove: async (id: string, ownerId: string): Promise<boolean> => {
      const safe = oid(id);
      if (!safe) return false;
      return Boolean(await Reminder.findOneAndDelete({ _id: safe, ownerId }));
    },
    findOpenByTitle: async (ownerId: string, farmId: string | undefined, title: string): Promise<string | null> => {
      const q: Row = { ownerId, title, status: 'open' };
      if (farmId) q.farmId = farmId;
      const row = await Reminder.findOne(q).sort({ dueOn: 1 }).lean<Row>();
      return row ? String(row._id) : null;
    },
  },

  recommendations: {
    list: async (farmId: string | undefined, ownerId: string, limit = 20) => {
      const q: Row = { ownerId };
      if (farmId) q.farmId = farmId;
      return (await Recommendation.find(q).sort({ createdAt: -1 }).limit(limit).lean<Row[]>()).map(fix);
    },
    listOpen: async (farmId: string, ownerId: string, limit = 5) => {
      return (await Recommendation.find({ ownerId, farmId, status: 'open' }).sort({ createdAt: -1 }).limit(limit).lean<Row[]>()).map(fix);
    },
    get: async (id: string, ownerId: string) => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await Recommendation.findOne({ _id: safe, ownerId }).lean<Row>();
      return row ? fix(row) : null;
    },
    create: async (data: Row, ownerId: string): Promise<Row> => {
      const doc = await Recommendation.create({ ...data, ownerId, status: data.status || 'open' });
      return created(doc);
    },
    // Feedback is the only writer of status. Ignoring a notification never calls this.
    setFeedback: async (id: string, ownerId: string, status: string, note?: string) => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await Recommendation.findOneAndUpdate(
        { _id: safe, ownerId },
        { status, feedbackNote: note || '', feedbackAt: new Date() },
        { new: true },
      ).lean<Row>();
      return row ? fix(row) : null;
    },
    /** Find a recommendation by its stored alert id. The id is kept in the payload note field. */
    findByAlertId: async (alertId: string, ownerId: string) => {
      const row = await Recommendation.findOne({ ownerId, excerpt: alertId }).lean<Row>();
      return row ? fix(row) : null;
    },
  },

  priceAlerts: {
    list: async (ownerId: string): Promise<Row[]> => {
      return (await PriceAlert.find({ ownerId }).sort({ createdAt: -1 }).limit(50).lean<Row[]>()).map(fix);
    },
    listOpen: async (): Promise<Row[]> => {
      return (await PriceAlert.find({ status: 'open' }).sort({ createdAt: 1 }).limit(500).lean<Row[]>()).map(fix);
    },
    create: (data: Row, ownerId: string): Promise<Row> => PriceAlert.create({ ...data, ownerId }).then(created),
    setStatus: async (id: string, ownerId: string, status: string): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await PriceAlert.findOneAndUpdate({ _id: safe, ownerId }, { status }, { new: true }).lean<Row>();
      return row ? fix(row) : null;
    },
    markTriggered: async (id: string, today: string): Promise<boolean> => {
      const safe = oid(id);
      if (!safe) return false;
      const row = await PriceAlert.findOneAndUpdate(
        { _id: safe, status: 'open' },
        { $set: { status: 'triggered', lastTriggeredOn: today } },
        { new: true },
      ).lean<Row>();
      return Boolean(row);
    },
  },

  notifications: {
    // True only when this call inserted the row. The caller pushes on true,
    // so a row that is already stored must return false.
    saveDaily: async (ownerId: string, farmId: string | undefined, alert: Row, day: string): Promise<boolean> => {
      const dedupeKey = `${ownerId}:${farmId ?? 'farm'}:${alert.id}:${day}`;
      const result = await NotificationRecord.collection.findOneAndUpdate(
        { dedupeKey },
        {
          $setOnInsert: {
            ownerId,
            farmId,
            dedupeKey,
            alertId: alert.id,
            type: alert.type,
            category: alert.category,
            priority: alert.priority,
            title: alert.title,
            desc: alert.desc,
            payload: alert,
            generatedForDate: day,
            deliveredAt: new Date(),
          },
        },
        { upsert: true, returnDocument: 'after', includeResultMetadata: true },
      );
      return Boolean(result.lastErrorObject?.upserted);
    },
    listToday: async (ownerId: string, farmId: string | undefined, day: string, limit = 30) => {
      const q: Row = { ownerId, generatedForDate: day };
      if (farmId) q.farmId = farmId;
      const rows = (await NotificationRecord.find(q).sort({ createdAt: -1 }).limit(limit).lean<Row[]>()).map(fix);
      const seen = new Set<string>();
      const out: Row[] = [];
      for (const r of rows) {
        const key = `${r.type}:${r.category}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(r);
      }
      return out;
    },
    mark: async (id: string, ownerId: string, patch: Row) => {
      const safe = oid(id);
      const base = safe ? { _id: safe, ownerId } : { dedupeKey: id, ownerId };
      const row = await NotificationRecord.findOneAndUpdate(base, patch, { new: true }).lean<Row>();
      return row ? fix(row) : null;
    },
    markByAlertId: async (alertId: string, ownerId: string, patch: Row) => {
      const row = await NotificationRecord.findOneAndUpdate({ alertId, ownerId }, patch, { new: true }).lean<Row>();
      return row ? fix(row) : null;
    },
  },

  pushTokens: {
    upsertWeb: async (ownerId: string, sub: { endpoint: string; p256dh: string; auth: string }) => {
      const row = await PushToken.findOneAndUpdate(
        { ownerId, platform: 'web', endpoint: sub.endpoint },
        { $set: { ...sub, platform: 'web', ownerId, lastUsedAt: new Date() } },
        { upsert: true, new: true },
      ).lean<Row>();
      return row ? fix(row) : null;
    },
    upsertAndroid: async (ownerId: string, fcmToken: string) => {
      const row = await PushToken.findOneAndUpdate(
        { ownerId, platform: 'android', fcmToken },
        { $set: { fcmToken, platform: 'android', ownerId, lastUsedAt: new Date() } },
        { upsert: true, new: true },
      ).lean<Row>();
      return row ? fix(row) : null;
    },
    listForOwner: async (ownerId: string) => {
      return (await PushToken.find({ ownerId }).lean<Row[]>()).map(fix);
    },
    remove: async (id: string, ownerId: string) => {
      const safe = oid(id);
      if (!safe) return false;
      return Boolean(await PushToken.findOneAndDelete({ _id: safe, ownerId }));
    },
    removeByEndpoint: async (endpoint: string) => {
      await PushToken.deleteMany({ endpoint });
    },
    removeByFcmToken: async (fcmToken: string) => {
      await PushToken.deleteMany({ fcmToken });
    },
  },

  products: {
    list: async (opts: { category?: string; search?: string; includeInactive?: boolean } = {}): Promise<Row[]> => {
      const q: Row = {};
      if (!opts.includeInactive) q.active = true;
      if (opts.category && opts.category !== 'all') q.category = opts.category;
      if (opts.search?.trim()) {
        const rx = new RegExp(opts.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        q.$or = [{ title: rx }, { description: rx }, { category: rx }];
      }
      return (await Product.find(q).sort({ category: 1, createdAt: 1 }).limit(300).lean<Row[]>()).map(fix);
    },
    get: async (id: string): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      return one(Product.findById(safe).lean<Row>());
    },
    create: (data: Row): Promise<Row> => Product.create(data).then(created),
    update: async (id: string, patch: Row): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await Product.findByIdAndUpdate(safe, patch, { new: true }).lean<Row>();
      return row ? fix(row) : null;
    },
    remove: async (id: string): Promise<boolean> => {
      const safe = oid(id);
      if (!safe) return false;
      return Boolean(await Product.findByIdAndDelete(safe));
    },
    count: (filter: Row = {}) => Product.countDocuments(filter),
    bulkInsert: async (rows: Row[]): Promise<number> => {
      if (!rows.length) return 0;
      const docs = await Product.insertMany(rows);
      return docs.length;
    },
  },

  orders: {
    create: (data: Row): Promise<Row> => MarketplaceOrder.create(data).then(created),
    get: async (id: string): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      return one(MarketplaceOrder.findById(safe).lean<Row>());
    },
    listFor: async (ownerId: string, limit = 50): Promise<Row[]> => {
      return (await MarketplaceOrder.find({ ownerId }).sort({ createdAt: -1 }).limit(limit).lean<Row[]>()).map(fix);
    },
    listAll: async (limit = 100): Promise<Row[]> => {
      return (await MarketplaceOrder.find({}).sort({ createdAt: -1 }).limit(limit).lean<Row[]>()).map(fix);
    },
    setStatus: async (id: string, patch: Row): Promise<Row | null> => {
      const safe = oid(id);
      if (!safe) return null;
      const row = await MarketplaceOrder.findByIdAndUpdate(safe, patch, { new: true }).lean<Row>();
      return row ? fix(row) : null;
    },
  },

  community: {
    async list(category?: string, search?: string, tab?: string, viewer?: { district?: string; state?: string; village?: string; primaryCrop?: string }, viewerId?: string): Promise<Row[]> {
      const query: Row = {};
      if (category && category !== 'all') query.category = category;
      if (search?.trim()) {
        const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        query.$or = [{ title: rx }, { content: rx }, { authorName: rx }, { crop: rx }];
      }
      if (tab === 'experts') query.$or = [{ isVerified: true }, { 'comments.isAgronomist': true }];
      const posts = await CommunityPost.find(query).sort({ createdAt: -1 }).limit(200).lean<Row[]>();
      const shaped = posts.map((p) => shapePost(p, viewerId));
      if (!viewer) return shaped;
      // Nearby farmers first: same district, then same state, then the
      // viewer's main crop. Newest still wins inside one group.
      const eq = (a?: string, b?: string) => Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
      const rank = (p: Row): number => {
        if (eq(p.authorDistrict, viewer.district)) return 0;
        if (eq(p.authorState, viewer.state)) return 1;
        if (p.crop && viewer.primaryCrop && p.crop.trim().toLowerCase().includes(viewer.primaryCrop.trim().toLowerCase())) return 2;
        return 3;
      };
      return shaped.map((p, i) => [p, i] as const).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(([p]) => p);
    },
    async get(id: string, viewerId?: string): Promise<Row | null> {
      const safe = oid(id);
      if (!safe) return null;
      const post = await CommunityPost.findById(safe).lean<Row>();
      return post ? shapePost(post, viewerId) : null;
    },
    create: (data: Row): Promise<Row> =>
      CommunityPost.create({ ...data, likedBy: data.authorId ? [data.authorId] : [] }).then((doc) => shapePost(created(doc), data.authorId)),
    async remove(id: string, authorId?: string): Promise<boolean> {
      const safe = oid(id);
      if (!safe || !authorId) return false;
      return Boolean(await CommunityPost.findOneAndDelete({ _id: safe, authorId }));
    },
    async addComment(postId: string, data: Row): Promise<Row | null> {
      const safe = oid(postId);
      if (!safe) return null;
      const post = await CommunityPost.findById(safe);
      if (!post) return null;
      post.comments.push(data as any);
      await post.save();
      return post.comments[post.comments.length - 1].toJSON() as Row;
    },
    async deleteComment(postId: string, commentId: string, authorId?: string): Promise<boolean> {
      const safe = oid(postId);
      if (!safe || !oid(commentId) || !authorId) return false;
      const post = await CommunityPost.findById(safe);
      if (!post) return false;
      const comment = post.comments.id(commentId);
      if (!comment || (comment.authorId !== authorId && post.authorId !== authorId)) return false;
      comment.deleteOne();
      await post.save();
      return true;
    },
    async toggleLike(postId: string, userId: string): Promise<{ likes: number; isLiked: boolean } | null> {
      const safe = oid(postId);
      if (!safe) return null;
      const post = await CommunityPost.findById(safe);
      if (!post) return null;
      const index = post.likedBy.indexOf(userId);
      if (index >= 0) post.likedBy.splice(index, 1);
      else post.likedBy.push(userId);
      await post.save();
      return { likes: post.likedBy.length, isLiked: index < 0 };
    },
    async toggleSave(postId: string, userId: string): Promise<{ saved: boolean; saves: number } | null> {
      const safe = oid(postId);
      if (!safe || !userId) return null;
      // Atomic toggle in Mongo: no read-modify-write race when two taps land together.
      const afterPull = await CommunityPost.findOneAndUpdate(
        { _id: safe, savedBy: userId },
        { $pull: { savedBy: userId } },
        { new: true },
      ).lean<Row>();
      if (afterPull) return { saved: false, saves: Number(afterPull.savedBy?.length ?? 0) };
      const afterPush = await CommunityPost.findOneAndUpdate(
        { _id: safe },
        { $addToSet: { savedBy: userId } },
        { new: true },
      ).lean<Row>();
      if (!afterPush) return null;
      return { saved: true, saves: Number(afterPush.savedBy?.length ?? 0) };
    },
    async share(postId: string, userId: string): Promise<{ shares: number; already: boolean } | null> {
      const safe = oid(postId);
      if (!safe || !userId) return null;
      if (!(await CommunityPost.exists({ _id: safe }))) return null;
      // createdAt exists only on a fresh insert; errors surface to the caller.
      const row = await SharedPost.findOneAndUpdate(
        { postId: safe, sharerId: userId },
        { $setOnInsert: { postId: safe, sharerId: userId } },
        { upsert: true, new: true },
      ).lean<Row>();
      const already = Boolean(row?.createdAt && row.updatedAt && new Date(row.createdAt).getTime() !== new Date(row.updatedAt).getTime());
      const shares = await SharedPost.countDocuments({ postId: safe });
      return { shares, already };
    },
    async sharesFor(postIds: string[]): Promise<Map<string, number>> {
      const out = new Map<string, number>();
      if (!postIds.length) return out;
      const rows = await SharedPost.aggregate([
        { $match: { postId: { $in: postIds } } },
        { $group: { _id: '$postId', n: { $sum: 1 } } },
      ]);
      for (const r of rows as Array<{ _id: string; n: number }>) out.set(String(r._id), r.n);
      return out;
    },
    clearComments: (): Promise<void> => CommunityPost.updateMany({}, { $set: { comments: [] } }).then(() => undefined),
  },
};

/** Public shape: counts plus this viewer's own flags only. The private
 *  user-id lists are dropped here, so no caller can leak them by forgetting
 *  to run the row through the controller's enrich step. */
function shapePost(post: Row, viewerId?: string): Row {
  const { likedBy, savedBy, ...rest } = fix(post) as Row & { likedBy?: string[]; savedBy?: string[] };
  const liked = Array.isArray(likedBy) ? likedBy : [];
  const saved = Array.isArray(savedBy) ? savedBy : [];
  return {
    ...rest,
    likes: liked.length,
    saves: saved.length,
    isLiked: Boolean(viewerId && liked.includes(viewerId)),
    isSaved: Boolean(viewerId && saved.includes(viewerId)),
    comments: (post.comments || []).map(fix),
  };
}
