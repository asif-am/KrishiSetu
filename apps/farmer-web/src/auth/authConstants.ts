/**
 * Static constants for Farmer Registration, Profile Editing & Onboarding.
 */

export const INDIAN_STATES_DISTRICTS: Record<string, string[]> = {
  "Uttar Pradesh": ["Meerut", "Agra", "Varanasi", "Kanpur", "Bareilly", "Aligarh", "Muzaffarnagar", "Bulandshahr", "Mathura", "Gorakhpur", "Moradabad", "Lucknow"],
  "Maharashtra": ["Nashik", "Pune", "Nagpur", "Solapur", "Ahmednagar", "Kolhapur", "Amravati", "Jalgaon", "Aurangabad", "Satara", "Sangli"],
  "Punjab": ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda", "Sangrur", "Firozpur", "Hoshiarpur", "Moga", "Faridkot"],
  "Haryana": ["Karnal", "Hisar", "Ambala", "Rohtak", "Sirsa", "Kurukshetra", "Panipat", "Sonipat", "Fatehabad", "Jind"],
  "Rajasthan": ["Jaipur", "Jodhpur", "Kota", "Bikaner", "Sri Ganganagar", "Alwar", "Sikar", "Nagaur", "Udaipur", "Hanumangarh"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Ujjain", "Jabalpur", "Gwalior", "Dewas", "Hoshangabad", "Mandsaur", "Neemuch", "Khargone"],
  "Gujarat": ["Rajkot", "Ahmedabad", "Surat", "Vadodara", "Junagadh", "Mehsana", "Bhavnagar", "Anand", "Amreli", "Banaskantha"],
  "Karnataka": ["Bengaluru Rural", "Belagavi", "Mysuru", "Hubballi", "Mandya", "Shimoga", "Kolar", "Tumakuru", "Hassan", "Davangere"],
  "Andhra Pradesh": ["Guntur", "Krishna", "Kurnool", "Visakhapatnam", "Anantapur", "East Godavari", "West Godavari", "Chittoor"],
  "Bihar": ["Patna", "Muzaffarpur", "Gaya", "Bhagalpur", "Nalanda", "Purnia", "Samastipur", "Begusarai", "Darbhanga", "Rohtas"],
  "West Bengal": ["Burdwan", "Hooghly", "Nadia", "Murshidabad", "Jalpaiguri", "North 24 Parganas", "South 24 Parganas", "Bankura"],
  "Tamil Nadu": ["Coimbatore", "Madurai", "Salem", "Thanjavur", "Erode", "Tiruchirappalli", "Tirunelveli", "Dindigul"],
  "Telangana": ["Warangal", "Karimnagar", "Nalgonda", "Khammam", "Nizamabad", "Mahabubnagar", "Medak"],
  "Odisha": ["Cuttack", "Bhubaneswar", "Sambalpur", "Balasore", "Bargarh", "Ganjam"],
  "Kerala": ["Palakkad", "Wayanad", "Idukki", "Thrissur", "Kottayam"],
  "Uttarakhand": ["Dehradun", "Haridwar", "Udham Singh Nagar", "Nainital"],
  "Himachal Pradesh": ["Shimla", "Kullu", "Mandi", "Kangra", "Solan"],
  "Jharkhand": ["Ranchi", "Hazaribagh", "Dhanbad", "Bokaro", "Deoghar"],
  "Chhattisgarh": ["Raipur", "Bilaspur", "Durg", "Rajnandgaon", "Bastar"],
  "Assam": ["Kamrup", "Nagaon", "Sonitpur", "Dibrugarh", "Barpeta"],
};

export const COMMON_CROPS = [
  { id: "Wheat", label: "Wheat (गेहूं)" },
  { id: "Paddy / Rice", label: "Paddy / Rice (धान)" },
  { id: "Tomato", label: "Tomato (टमाटर)" },
  { id: "Cotton", label: "Cotton (कपास)" },
  { id: "Onion", label: "Onion (प्याज)" },
  { id: "Potato", label: "Potato (आलू)" },
  { id: "Mustard", label: "Mustard (सरसों)" },
  { id: "Maize / Corn", label: "Maize / Corn (मक्का)" },
  { id: "Sugarcane", label: "Sugarcane (गन्ना)" },
  { id: "Soybean", label: "Soybean (सोयाबीन)" },
  { id: "Gram / Chana", label: "Gram / Chana (चना)" },
  { id: "Chili", label: "Chili (मिर्च)" },
  { id: "Groundnut", label: "Groundnut (मूंगफली)" },
  { id: "Bajra", label: "Bajra / Pearl Millet (बाजरा)" },
];

export const SOIL_TYPES = [
  { id: "Alluvial Soil", label: "Alluvial Soil (दोमट / जलोढ़ मिट्टी)" },
  { id: "Black Clay / Regur", label: "Black Clay / Regur (काली मिट्टी)" },
  { id: "Red & Yellow Soil", label: "Red & Yellow Soil (लाल-पीली मिट्टी)" },
  { id: "Sandy Loam", label: "Sandy Loam (बलुई दोमट मिट्टी)" },
  { id: "Clay Loam", label: "Clay Loam (मटियार दोमट मिट्टी)" },
  { id: "Laterite Soil", label: "Laterite Soil (लैटेराइट मिट्टी)" },
];

export const IRRIGATION_SOURCES = [
  { id: "Tube Well / Borewell", label: "Tube Well / Borewell (नलकूप / बोरवेल)" },
  { id: "Canal", label: "Canal Irrigation (नहर)" },
  { id: "Drip Irrigation", label: "Drip Irrigation (ड्रिप / टपक प्रणाली)" },
  { id: "Sprinkler", label: "Sprinkler (फव्वारा प्रणाली)" },
  { id: "Rainfed", label: "Rainfed (वर्षा आधारित)" },
  { id: "River / Pond", label: "River / Pond (नदी / तालाब)" },
];
