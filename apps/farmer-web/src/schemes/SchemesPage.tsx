import { useMemo, useState } from "react";
import { HandCoins, ShieldCheck, Droplets, Sprout, Landmark, ExternalLink, Search } from "lucide-react";
import { PageHeader } from "../components/CommonUI";
import { useLanguage } from "../i18n";
import { formatLocationParts } from "../utils/format";

interface Scheme {
  id: string;
  nameEn: string;
  nameHi: string;
  benefitEn: string;
  benefitHi: string;
  whoEn: string;
  whoHi: string;
  howEn?: string;
  howHi?: string;
  crop?: string;
  states?: string[];
  tags: string[];
  url: string;
  checkedOn: string;
}

// Government schemes for farmers. Each row names the official place to apply
// and the date this list was checked, so the farmer never trusts a stale page.
const SCHEMES: Scheme[] = [
  {
    id: "pm-kisan",
    nameEn: "PM-KISAN Samman Nidhi",
    nameHi: "पीएम-किसान सम्मान निधि",
    benefitEn: "₹6,000 per year in three instalments, straight to your bank account.",
    benefitHi: "हर साल ₹6,000, तीन किस्तों में सीधे बैंक खाते में।",
    whoEn: "Land-holding farmer families.",
    whoHi: "भूमिधारक किसान परिवार।",
    howEn: "Apply and check status on the PM-KISAN portal, or at your CSC / revenue office.",
    howHi: "पीएम-किसान पोर्टल पर आवेदन व स्थिति जांचें, या अपने सीएससी / राजस्व कार्यालय जाएं।",
    tags: ["money", "all"],
    url: "https://pmkisan.gov.in",
    checkedOn: "2026-12-13",
  },
  {
    id: "pmfby",
    nameEn: "PM Fasal Bima Yojana (crop insurance)",
    nameHi: "पीएम फसल बीमा योजना",
    benefitEn: "Insurance for crop loss from drought, flood, hail and pests, at a low premium.",
    benefitHi: "सूखा, बाढ़, ओले और कीट से फसल हानि का बीमा, कम प्रीमियम पर।",
    whoEn: "Farmers growing any notified crop in their district.",
    whoHi: "अपने जिले में अधिसूचित कोई भी फसल उगाने वाले किसान।",
    tags: ["insurance", "all"],
    url: "https://pmfby.gov.in",
    checkedOn: "2026-12-13",
  },
  {
    id: "soil-health-card",
    nameEn: "Soil Health Card",
    nameHi: "मृदा स्वास्थ्य कार्ड",
    benefitEn: "A free lab test of your soil every two years, with fertilizer advice for your field.",
    benefitHi: "हर दो साल में आपकी मिट्टी की मुफ्त प्रयोगशाला जांच, खेत के लिए उर्वरक सलाह सहित।",
    whoEn: "Every farmer with farm land.",
    whoHi: "खेत भूमि वाले सभी किसान।",
    tags: ["soil", "all"],
    url: "https://soilhealth.dac.gov.in",
    checkedOn: "2026-12-13",
  },
  {
    id: "kcc",
    nameEn: "Kisan Credit Card",
    nameHi: "किसान क्रेडिट कार्ड",
    benefitEn: "Crop loans up to ₹3 lakh at 4% interest when repaid on time.",
    benefitHi: "समय पर चुकाने पर ₹3 लाख तक फसल ऋण सिर्फ 4% ब्याज पर।",
    whoEn: "Farmers and self-help groups with a bank account.",
    whoHi: "बैंक खाता वाले किसान और स्वयं सहायता समूह।",
    tags: ["money", "loan"],
    url: "https://www.nabard.org",
    checkedOn: "2026-12-13",
  },
  {
    id: "pmksy-drip",
    nameEn: "PMKSY Micro-irrigation subsidy (drip and sprinkler)",
    nameHi: "पीएमकेएसवाई सूक्ष्म सिंचाई अनुदान (टपक व फव्वारा)",
    benefitEn: "Subsidy on drip and sprinkler sets: 55% for small and marginal farmers, 45% for others.",
    benefitHi: "टपक व फव्वारा सेट पर अनुदान: छोटे किसानों को 55%, अन्य को 45%।",
    whoEn: "Farmers installing drip or sprinkler on their own land.",
    whoHi: "अपनी भूमि पर टपक या फव्वारा लगवाने वाले किसान।",
    tags: ["irrigation"],
    url: "https://pmksy.gov.in",
    checkedOn: "2026-12-13",
  },
  {
    id: "pm-kusum",
    nameEn: "PM-KUSUM solar pump",
    nameHi: "पीएम-कुसुम सोलर पंप",
    benefitEn: "Up to 60% subsidy on a solar water pump for irrigation.",
    benefitHi: "सिंचाई के लिए सोलर वाटर पंप पर 60% तक अनुदान।",
    whoEn: "Farmers without grid power connection for their pump.",
    whoHi: "पंप के लिए ग्रिड बिजली कनेक्शन न रखने वाले किसान।",
    tags: ["irrigation", "energy"],
    url: "https://mnre.gov.in",
    checkedOn: "2026-12-13",
  },
  {
    id: "msp-procurement",
    nameEn: "MSP procurement at your mandi",
    nameHi: "आपकी मंडी में एमएसपी खरीद",
    benefitEn: "Sell paddy, wheat, groundnut, soybean and other notified crops at the government MSP.",
    benefitHi: "धान, गेहूं, मूंगफली, सोयाबीन व अन्य अधिसूचित फसल सरकार के एमएसपी पर बेचें।",
        whoEn: "Registered sellers of the notified crop in that mandi.",
    whoHi: "उस मंडी में अधिसूचित फसल के पंजीकृत विक्रेता।",
    tags: ["mandi", "all"],
    url: "https://agmarknet.gov.in",
    checkedOn: "2026-12-13",
  },
  {
    id: "jharkhand-mukhyamantri-kisan",
    nameEn: "Chief Minister Kisan Yojana (Jharkhand)",
    nameHi: "मुख्यमंत्री किसान योजना (झारखंड)",
    benefitEn: "State support payment and input help for Jharkhand farmers.",
    benefitHi: "झारखंड किसानों के लिए राज्य सहायता व आदान मदद।",
    whoEn: "Farmer families of Jharkhand.",
    whoHi: "झारखंड के किसान परिवार।",
    states: ["jharkhand"],
    tags: ["money"],
    url: "https://jharkhand.gov.in",
    checkedOn: "2026-12-13",
  },
];

const FILTERS = [
  { id: "all", labelEn: "All schemes", labelHi: "सभी योजनाएं", icon: Landmark },
  { id: "money", labelEn: "Money and loans", labelHi: "पैसा व ऋण", icon: HandCoins },
  { id: "insurance", labelEn: "Crop insurance", labelHi: "फसल बीमा", icon: ShieldCheck },
  { id: "irrigation", labelEn: "Irrigation", labelHi: "सिंचाई", icon: Droplets },
  { id: "soil", labelEn: "Soil", labelHi: "मृदा", icon: Sprout },
] as const;

export default function SchemesPage() {
  const { language } = useLanguage();
  const isHindi = language === "hi";
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SCHEMES.filter((s) => {
      if (filter !== "all" && !s.tags.includes(filter)) return false;
      if (!q) return true;
      const hay = `${s.nameEn} ${s.nameHi} ${s.benefitEn} ${s.benefitHi}`.toLowerCase();
      return hay.includes(q);
    });
  }, [filter, query]);

  const stateLabel = isHindi ? "आपके राज्य की योजनाएं भी देखें" : "Also check your state schemes";

  return (
    <div className="universal-page-layout">
      <PageHeader
        title={isHindi ? "सरकारी योजनाएं" : "Government schemes"}
        subtitle={
          isHindi
            ? "हर योजना के साथ आवेदन वाली सरकारी जगह और जांच की तारीख"
            : "Each scheme with its official application place and the date this list was checked"
        }
        icon={<Landmark size={22} color="var(--color-primary-600)" />}
      />

      <div className="community-category-bar" role="tablist" aria-label={isHindi ? "योजना वर्ग" : "Scheme type"}>
        {FILTERS.map((f) => {
          const Icon = f.icon;
          return (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`community-cat-pill${filter === f.id ? " active" : ""}`}
              onClick={() => setFilter(f.id)}
            >
              <Icon size={15} />
              <span>{isHindi ? f.labelHi : f.labelEn}</span>
            </button>
          );
        })}
      </div>

      <div className="community-search-container">
        <Search size={16} color="#64748B" aria-hidden />
        <input
          type="search"
          className="community-search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isHindi ? "योजना खोजें" : "Search schemes"}
          aria-label={isHindi ? "योजना खोजें" : "Search schemes"}
        />
      </div>

      <div className="posts-feed">
        {rows.map((s) => (
          <article key={s.id} className="post-card">
            <div className="post-card-header">
              <div className="post-author-group">
                <span className="post-author-avatar" aria-hidden>
                  <Landmark size={18} />
                </span>
                <div>
                  <span className="post-author-name">{isHindi ? s.nameHi : s.nameEn}</span>
                  <div className="post-meta">
                    {isHindi ? "जांच तारीख" : "Checked"} {s.checkedOn}
                    {s.states?.length ? ` · ${s.states.join(", ")}` : ""}
                  </div>
                </div>
              </div>
              <span className="post-category-tag general">{isHindi ? "सरकारी योजना" : "Govt scheme"}</span>
            </div>
            <p className="post-body-text">{isHindi ? s.benefitHi : s.benefitEn}</p>
            <p className="post-body-text">
              <strong>{isHindi ? "किसके लिए: " : "Who: "}</strong>
              {isHindi ? s.whoHi : s.whoEn}
            </p>
            {(s.howHi || s.howEn) && (
              <p className="post-body-text">
                <strong>{isHindi ? "कैसे लें: " : "How to apply: "}</strong>
                {isHindi ? s.howHi : s.howEn}
              </p>
            )}
            <div className="post-actions">
              <a className="post-action-btn" href={s.url} target="_blank" rel="noreferrer">
                <ExternalLink size={15} />
                <span>{isHindi ? "सरकारी वेबसाइट खोलें" : "Open official site"}</span>
              </a>
            </div>
          </article>
        ))}
        {rows.length === 0 && (
          <section className="panel">
            <p style={{ margin: 0, fontSize: "14px", color: "#435049" }}>
              {isHindi ? "कोई योजना नहीं मिली। खोज बदलकर देखें।" : "No scheme matches. Try another search."}
            </p>
          </section>
        )}
      </div>

      <p className="community-side-text" style={{ margin: 0 }}>
        {stateLabel}. {formatLocationParts([], "", language)}
      </p>
    </div>
  );
}
