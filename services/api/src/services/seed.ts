import { CommunityPost } from '../models/index.js';
import { isDbConnected } from '../config/db.js';

const now = Date.now();
const hoursAgo = (hours: number) => new Date(now - hours * 3600_000).toISOString();

/** Four starter posts so a fresh database shows the Kisan Choupal feed. */
const SEED_POSTS = [
  {
    authorId: 'farmer-ramesh-up',
    authorName: 'रामेश सिंह (Ramesh Singh)',
    authorVillage: 'कल्याणपुर (Kalyanpur)',
    authorState: 'उत्तर प्रदेश (UP)',
    authorAvatar: 'farmer',
    category: 'pest',
    crop: 'Wheat',
    title: 'गेहूं में पीला रतुआ (Yellow Rust) के शुरुआती लक्षण दिखे हैं, क्या करें?',
    content:
      'खेत के निचले हिस्से में पत्तियों पर पीले पाउडर जैसी धारियां दिख रही हैं। तापमान 18-20°C है। क्या प्रोपिकोनाज़ोल 25% EC का 1 मिली/लीटर छिड़काव अभी करना चाहिए?',
    createdAt: hoursAgo(3),
    language: 'hi',
  },
  {
    authorId: 'farmer-sunil-hr',
    authorName: 'सुनील कुमार (Sunil Kumar)',
    authorVillage: 'हसनपुर (Hasanpur)',
    authorState: 'हरियाणा (Haryana)',
    authorAvatar: 'farmer',
    category: 'irrigation',
    crop: 'Wheat',
    title: 'गेहूं की पहली सिंचाई (CRI Stage) पर यूरिया की सही मात्रा क्या रखें?',
    content:
      'बुवाई के 22 दिन पूरे हो चुके हैं और ताज जड़ निकलने की अवस्था है। पहली सिंचाई के बाद प्रति एकड़ कितना यूरिया और जिंक सल्फेट देना उपयुक्त रहेगा?',
    createdAt: hoursAgo(7),
    language: 'hi',
  },
  {
    authorId: 'farmer-balwant-mp',
    authorName: 'बलवंत पटेल (Balwant Patel)',
    authorVillage: 'सीहोर (Sehore)',
    authorState: 'मध्य प्रदेश (MP)',
    authorAvatar: 'farmer',
    category: 'mandi',
    crop: 'Mustard',
    title: 'सरसों के नए न्यूनतम समर्थन मूल्य पर सरकारी खरीद कब से?',
    content:
      'स्थानीय मंडी में व्यापारी ₹5,300-₹5,400 का भाव लगा रहे हैं जबकि घोषित MSP ₹5,950 प्रति क्विंटल है। ई-उपार्जन पर स्लॉट बुकिंग शुरू हो गई है?',
    createdAt: hoursAgo(22),
    language: 'hi',
  },
  {
    authorId: 'expert-kvk-meerut',
    authorName: 'डॉ. वी. के. त्यागी (KVK Agronomist)',
    authorVillage: 'कृषि विज्ञान केंद्र (KVK)',
    authorState: 'उत्तर प्रदेश (UP)',
    authorAvatar: 'expert',
    category: 'general',
    crop: 'Potato',
    title: 'आलू में पछेती झुलसा से बचाव: ICAR-CPRI वैज्ञानिक परामर्श',
    content:
      'सुबह कोहरा और आर्द्रता 85% से अधिक होने से फफूंद संक्रमण का खतरा है। लक्षण दिखने से पहले मैन्कोजेब 75% WP (2.5 ग्राम/लीटर) का सुरक्षात्मक छिड़काव करें। तेज हवा में स्प्रे न करें।',
    createdAt: hoursAgo(36),
    isVerified: true,
    language: 'hi',
  },
];

/** Insert the starter feed once, only on a connected, empty collection. */
export async function seedDatabase(): Promise<void> {
  if (!isDbConnected()) return;
  const count = await CommunityPost.estimatedDocumentCount();
  if (count > 0) return;
  await CommunityPost.insertMany(SEED_POSTS);
  console.log(`[Seed] Inserted ${SEED_POSTS.length} community posts.`);
}
