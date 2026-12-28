/**
 * Deterministic synthetic data generator. Run with `npm run data`.
 * All suppliers, products, sites and comments are fictional.
 * The scenarios planted here are described in validation/expected_scenarios.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import Papa from "papaparse";

let seed = 20261214;
function rnd(): number {
  // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
const money = (x: number) => Math.round(x * 100) / 100;
const pad = (n: number, w = 3) => String(n).padStart(w, "0");

const MONTHS = [
  "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05",
  "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11",
];
const day = (m: number) => `${MONTHS[m]}-${pad(int(1, 28), 2)}`;
const recent = (m: number) => m >= 9; // last three months

const LOCATIONS: { name: string; region: string }[] = [
  ...["Northgate Campus", "Harbour Point", "Kingsfield Park", "Aster House"].map((name) => ({ name, region: "Northern Europe" })),
  ...["Riverside Campus", "Miradouro Centre", "Olive Grove Site", "Solaris Tower"].map((name) => ({ name, region: "Southern Europe" })),
  ...["Lakeview Plant", "Cedar Hills Hub", "Bayfront Offices", "Summit Works"].map((name) => ({ name, region: "North America" })),
];

const SUPPLIER_NAMES = [
  "Alder & Finch Foods", "Bluewater Provisions", "Copperleaf Bakery Co", "Dunmore Dairy",
  "Everfield Produce", "Fernway Kitchens", "Marrowby Fresh Foods", "Granite Mill Grains",
  "Hollowbrook Beverages", "Ivory Coast Roasters", "Juniper Snack Works", "Kestrel Proteins",
  "Larkspur Frozen", "Mossgrove Sauces", "Northwind Seafood", "Oakridge Desserts",
  "Pinecrest Organics", "Quillon Catering Supply", "Redfern Farms", "Silverbay Juices",
  "Thornberry Preserves", "Umberline Foods", "Vale Orchard Group", "Westmoor Poultry",
  "Yarrow Plant Based",
];
const COUNTRIES = ["United Kingdom", "France", "Spain", "Portugal", "Netherlands", "Canada", "United States", "Italy"];

type Cat = { category: string; subs: [string, string[]][]; price: [number, number] };
const CATALOGUE: Cat[] = [
  { category: "Ready Meals", price: [2.6, 4.8], subs: [["Pasta Meals", ["Lasagne", "Penne Bake", "Macaroni Gratin", "Tortellini Pot"]], ["Rice Meals", ["Curry Bowl", "Risotto", "Jambalaya", "Teriyaki Rice"]]] },
  { category: "Sandwiches & Wraps", price: [1.9, 3.6], subs: [["Wraps", ["Chicken Wrap", "Falafel Wrap", "Tuna Wrap", "Halloumi Wrap"]], ["Sandwiches", ["Club Sandwich", "Egg Sandwich", "Ham Sandwich", "Veggie Sandwich"]]] },
  { category: "Dairy & Alternatives", price: [0.7, 2.4], subs: [["Yoghurt", ["Greek Yoghurt Pot", "Berry Yoghurt", "Vanilla Yoghurt", "Skyr Pot"]], ["Plant Drinks", ["Oat Drink", "Soy Drink", "Almond Drink", "Rice Drink"]]] },
  { category: "Beverages", price: [0.6, 2.2], subs: [["Juices", ["Orange Juice", "Apple Juice", "Berry Smoothie", "Mango Smoothie"]], ["Hot Drinks", ["Ground Coffee", "Espresso Beans", "Breakfast Tea", "Hot Chocolate"]]] },
  { category: "Bakery", price: [0.4, 1.8], subs: [["Bread", ["Sourdough Roll", "Seeded Loaf", "Ciabatta", "Rye Bread"]], ["Pastries", ["Butter Croissant", "Cinnamon Bun", "Blueberry Muffin", "Pain au Chocolat"]]] },
  { category: "Snacks", price: [0.5, 1.9], subs: [["Crisps & Nuts", ["Sea Salt Crisps", "Mixed Nuts", "Lentil Chips", "Rice Crackers"]], ["Bars", ["Oat Bar", "Protein Bar", "Fruit Bar", "Granola Bite"]]] },
  { category: "Fresh Produce", price: [0.8, 3.0], subs: [["Salads", ["Caesar Salad", "Greek Salad", "Quinoa Salad", "Coleslaw Pot"]], ["Fruit", ["Fruit Cup", "Melon Slices", "Grape Pot", "Apple Bag"]]] },
  { category: "Proteins", price: [2.2, 6.5], subs: [["Poultry", ["Chicken Breast", "Turkey Slices", "Chicken Thigh", "Roast Chicken"]], ["Seafood", ["Salmon Fillet", "Cod Portion", "Prawn Pot", "Tuna Steak"]]] },
  { category: "Desserts", price: [0.9, 2.8], subs: [["Cakes", ["Carrot Cake", "Chocolate Brownie", "Lemon Tart", "Cheesecake Slice"]], ["Chilled Desserts", ["Rice Pudding", "Panna Cotta", "Chocolate Mousse", "Fruit Crumble"]]] },
  { category: "Sauces & Condiments", price: [0.3, 1.5], subs: [["Dressings", ["House Vinaigrette", "Caesar Dressing", "Yoghurt Dressing", "Soy Glaze"]], ["Sauces", ["Tomato Sauce", "Pesto Sauce", "Gravy Base", "Curry Paste"]]] },
];
const CATEGORY_SUPPLIERS: Record<string, number[]> = {
  "Ready Meals": [6, 1], "Sandwiches & Wraps": [1, 18], "Dairy & Alternatives": [4, 25], "Beverages": [9, 10, 20],
  "Bakery": [3, 8], "Snacks": [11, 17], "Fresh Produce": [5, 19], "Proteins": [12, 24, 15], "Desserts": [16, 22], "Sauces & Condiments": [14, 21],
};
const PREFIX = ["Garden", "Classic", "Country", "Signature", "Everyday"];

interface P { id: string; name: string; category: string; subcategory: string; supplier: string; price: number }
const products: P[] = [];
let n = 0;
for (const cat of CATALOGUE) {
  for (const [sub, items] of cat.subs) {
    for (let i = 0; i < 5; i++) {
      n++;
      const base = items[i % items.length];
      products.push({
        id: `PRD-${pad(n)}`,
        name: i < items.length ? `${PREFIX[(n + i) % 3]} ${base}` : `${PREFIX[3 + (n % 2)]} ${base}`,
        category: cat.category,
        subcategory: sub,
        supplier: `SUP-${pad(pick(CATEGORY_SUPPLIERS[cat.category]))}`,
        price: money(cat.price[0] + rnd() * (cat.price[1] - cat.price[0])),
      });
    }
  }
}
const byId = new Map(products.map((p) => [p.id, p]));
const set = (id: string, patch: Partial<P>) => Object.assign(byId.get(id)!, patch);
const inSub = (sub: string) => products.filter((p) => p.subcategory === sub);

// ---- planted scenarios -------------------------------------------------
const S1 = inSub("Pasta Meals")[0].id; // rising negative feedback
set(S1, { name: "Roasted Vegetable Lasagne", supplier: "SUP-007" });
const S2 = inSub("Plant Drinks")[0].id; // availability
set(S2, { name: "Barista Oat Drink 1L", supplier: "SUP-025" });
const S3 = inSub("Wraps")[0].id; // price up, satisfaction down
set(S3, { name: "Chicken Caesar Wrap", supplier: "SUP-002" });
const S4 = inSub("Yoghurt")[0].id; // exposure: volume up and negative up
set(S4, { name: "Greek Yoghurt Honey Pot", supplier: "SUP-004" });
// SUP-007 also supplies products in other categories that draw quality complaints
const S5 = [inSub("Salads")[1].id, inSub("Chilled Desserts")[0].id, inSub("Dressings")[2].id];
S5.forEach((id) => set(id, { supplier: "SUP-007" }));
const S6 = inSub("Poultry")[1].id; // catalogue says SUP-012, purchases say SUP-024
set(S6, { name: "Smoked Turkey Slices", supplier: "SUP-012" });
const S7 = inSub("Salads")[0].id; // one location much worse
set(S7, { name: "Garden Caesar Salad", supplier: "SUP-005" });
const NO_SUPPLIER = [inSub("Bars")[3].id, inSub("Fruit")[2].id];
NO_SUPPLIER.forEach((id) => set(id, { supplier: "" }));
const DUPLICATES = [
  { id: "PRD-101", of: S1, name: "Roasted  Vegetable Lasagne" },
  { id: "PRD-102", of: S2, name: "BARISTA OAT DRINK 1L" },
];
const planted = new Set([S1, S2, S3, S4, S6, S7, ...S5]);

// ---- transactions ------------------------------------------------------
type Row = Record<string, string | number>;
const transactions: Row[] = [];
function addTx(pid: string, m: number, loc = pick(LOCATIONS).name, qtyScale = 1) {
  const p = byId.get(pid)!;
  let price = p.price * (0.985 + rnd() * 0.03);
  if (pid === S3) price = p.price * (1 + (0.2 * m) / 11);
  const qty = Math.max(1, Math.round(int(20, 120) * qtyScale));
  let supplier = p.supplier;
  if (pid === S6 && rnd() < 0.8) supplier = "SUP-024";
  transactions.push({
    transaction_id: "",
    purchase_date: day(m),
    sku: pid,
    item_description: p.name,
    vendor_id: supplier,
    site: loc,
    units: qty,
    purchase_price: money(price),
    total_amount: money(qty * money(price)),
    currency: "EUR",
  });
}
// every product is bought a few times in every month
for (const p of products) {
  for (let m = 0; m < 12; m++) {
    const n = planted.has(p.id) ? 6 : 3;
    for (let k = 0; k < n; k++) {
      const grow = (p.id === S1 || p.id === S4) && recent(m) ? 1.7 : 1;
      addTx(p.id, m, undefined, grow);
    }
  }
}
while (transactions.length < 4984) {
  const p = pick(products);
  if (!planted.has(p.id)) addTx(p.id, int(0, 11));
}
// unknown / missing supplier references
for (let i = 0; i < 24; i++) transactions[int(0, transactions.length - 1)].vendor_id = "";
for (let i = 0; i < 6; i++) transactions[int(0, transactions.length - 1)].vendor_id = "SUP-999";
transactions.sort((a, b) => String(a.purchase_date).localeCompare(String(b.purchase_date)));
transactions.forEach((t, i) => (t.transaction_id = `TXN-${pad(i + 1, 5)}`));
for (let i = 0; i < 16; i++) transactions.push({ ...transactions[int(0, 4900)] }); // exact duplicates

// ---- feedback ----------------------------------------------------------
const TEXT = {
  positive: [
    "Really tasty and fresh, would buy again.",
    "Great flavour and a good portion for the price.",
    "Delicious, my favourite lunch option this week.",
    "Fresh ingredients and lovely texture.",
    "Excellent quality, really enjoyed it.",
    "Friendly staff and a good choice today.",
    "Very good value and tasty.",
    "Loved it, not bland at all.",
  ],
  neutral: [
    "It was okay, nothing special.",
    "Average option, does the job.",
    "Fine for a quick lunch.",
    "Standard product, same as usual.",
    "Acceptable, I have had better and worse.",
  ],
  quality: [
    "The product was not fresh and looked spoiled.",
    "Poor quality today, ingredients seemed stale.",
    "Packaging was damaged and the food was cold in the middle.",
    "Quality has really gone down, it was watery and off.",
    "Found it undercooked, very disappointing quality.",
  ],
  taste_texture: [
    "Bland and soggy, the taste was disappointing.",
    "Texture was mushy and it had no flavour.",
    "Too salty and the texture was rubbery.",
    "Tasted strange and the pasta was dry and hard.",
  ],
  availability: [
    "Out of stock again, could not get it.",
    "Sold out before noon, very frustrating.",
    "Not available for the third day this week.",
    "The shelf was empty, never available when I want it.",
  ],
  price_value: [
    "Too expensive for such a small portion.",
    "Price went up again, not worth it.",
    "Overpriced for what you get, poor value.",
  ],
  service: [
    "Long queue and slow service at the counter.",
    "Staff were rude and the wait was too long.",
    "The till was slow and nobody helped.",
  ],
};
type Theme = keyof typeof TEXT;
const CHANNELS = ["Kiosk survey", "Mobile app", "Email survey", "Comment card"];
const feedback: Row[] = [];
function addFb(pid: string, m: number, theme: Theme, loc = pick(LOCATIONS).name, opts: { noId?: boolean } = {}) {
  const p = byId.get(pid)!;
  const rating = theme === "positive" ? int(4, 5) : theme === "neutral" ? 3 : int(1, 2);
  feedback.push({
    feedback_id: "",
    date: day(m),
    location: loc,
    product_code: opts.noId ? "" : pid,
    product_name: p.name,
    score: rating,
    comment: pick(TEXT[theme]),
    channel: pick(CHANNELS),
  });
}
function mixed(pid: string, m: number, negShare: number, themes: Theme[], loc?: string) {
  const r = rnd();
  const theme: Theme = r < negShare ? pick(themes) : r < negShare + 0.18 ? "neutral" : "positive";
  addFb(pid, m, theme, loc);
}
const OTHER_NEG: Theme[] = ["quality", "taste_texture", "availability", "price_value", "service"];
for (let m = 0; m < 12; m++) {
  for (let i = 0; i < 9; i++) mixed(S1, m, recent(m) ? 0.72 : 0.1, ["quality", "quality", "taste_texture"]);
  for (let i = 0; i < 6; i++) mixed(S2, m, m >= 6 ? 0.6 : 0.3, ["availability"]);
  for (let i = 0; i < 6; i++) mixed(S3, m, 0.06 + 0.055 * m, ["price_value"]);
  for (let i = 0; i < 6; i++) mixed(S4, m, recent(m) ? 0.6 : 0.12, ["taste_texture", "quality"]);
  for (const id of S5) for (let i = 0; i < 3; i++) mixed(id, m, 0.45, ["quality"]);
  for (let i = 0; i < 2; i++) mixed(S6, m, 0.15, OTHER_NEG);
  for (let i = 0; i < 3; i++) mixed(S7, m, 0.85, ["quality", "service"], "Riverside Campus");
  for (let i = 0; i < 5; i++) mixed(S7, m, 0.08, OTHER_NEG, pick(LOCATIONS.filter((l) => l.name !== "Riverside Campus")).name);
}
// healthy alternatives for the availability scenario
for (const alt of inSub("Plant Drinks").filter((p) => p.id !== S2).slice(0, 2)) {
  for (let i = 0; i < 24; i++) mixed(alt.id, int(0, 11), 0.08, ["price_value"]);
}
while (feedback.length < 1488) {
  const p = pick(products);
  if (!planted.has(p.id)) mixed(p.id, int(0, 11), 0.17, OTHER_NEG);
}
// records that only mention the product by name, with small inconsistencies
for (let i = 0; i < 40; i++) {
  const row = feedback[int(0, feedback.length - 1)];
  row.product_code = "";
  if (i % 2) row.product_name = String(row.product_name).toUpperCase();
}
for (let i = 0; i < 12; i++) {
  const row = feedback[int(0, feedback.length - 1)];
  row.product_code = "";
  row.product_name = pick(["Daily special", "Soup of the day", "Lunch combo", ""]);
}
// three near-names, so that "suggested, a person confirms" can be shown in the demo (no extra random draws)
const generic = feedback.filter((f) => ["Daily special", "Soup of the day", "Lunch combo"].includes(String(f.product_name)));
["Roasted Veg Lasagne", "Barista Oat Drnk 1L", "Chicken Ceasar Wrap"].forEach((name, i) => {
  if (generic[i]) generic[i].product_name = name;
});
feedback.sort((a, b) => String(a.date).localeCompare(String(b.date)));
feedback.forEach((f, i) => (f.feedback_id = `FB-${pad(i + 1, 5)}`));
for (let i = 0; i < 12; i++) feedback.push({ ...feedback[int(0, 1400)] }); // exact duplicates

// ---- write -------------------------------------------------------------
const catalogueRows: Row[] = products.map((p) => ({
  product_id: p.id, product_name: p.name, category: p.category, subcategory: p.subcategory,
  supplier_code: p.supplier, list_price: p.price, currency: "EUR", status: "active",
}));
for (const d of DUPLICATES) {
  const src = byId.get(d.of)!;
  catalogueRows.push({
    product_id: d.id, product_name: d.name, category: src.category.toLowerCase(), subcategory: src.subcategory,
    supplier_code: "", list_price: src.price, currency: "EUR", status: "active",
  });
}
const suppliers: Row[] = SUPPLIER_NAMES.map((name, i) => ({
  supplier_id: `SUP-${pad(i + 1)}`, supplier_name: name, country: pick(COUNTRIES), status: "approved",
}));
const sites = new Map(LOCATIONS.map((l) => [l.name, l.region]));
feedback.forEach((f) => (f.region = sites.get(String(f.location))!));
transactions.forEach((t) => (t.region = sites.get(String(t.site))!));

mkdirSync("public/demo", { recursive: true });
const write = (name: string, rows: Row[]) => {
  writeFileSync(`public/demo/${name}.csv`, Papa.unparse(rows, { newline: "\n" }) + "\n");
  console.log(name, rows.length);
};
write("consumer_feedback", feedback);
write("product_catalogue", catalogueRows);
write("supplier_master", suppliers);
write("procurement_transactions", transactions);
console.log(JSON.stringify({ S1, S2, S3, S4, S5, S6, S7, NO_SUPPLIER, DUPLICATES: DUPLICATES.map((d) => d.id) }));
