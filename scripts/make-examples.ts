/**
 * Writes the four small example sets in ./examples. Run with `npm run examples`.
 * No randomness: each count below is exactly what lands in the files. Everything is fictional.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import Papa from "papaparse";
import * as XLSX from "xlsx";

const MONTHS = ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
const late = (m: number) => m >= 5; // the last three months
const SITES = ["Northgate Campus", "Harbour Point", "Riverside Campus", "Summit Works"];

const TEXT = {
  good: ["Really tasty and fresh, would buy again.", "Great flavour and a good portion for the price.", "Delicious, my favourite lunch option this week.", "Fresh ingredients and lovely texture."],
  ok: ["It was okay, nothing special.", "Average option, does the job.", "Fine for a quick lunch."],
  quality: ["The product was not fresh and looked spoiled.", "Poor quality today, ingredients seemed stale.", "Found it undercooked, very disappointing quality.", "Bland and soggy, the taste was disappointing."],
  stock: ["Out of stock again, could not get it.", "Sold out before noon, very frustrating.", "The shelf was empty, never available when I want it."],
  price: ["Too expensive for such a small portion.", "Price went up again, not worth it.", "Overpriced for what you get, poor value."],
};
type Bad = "quality" | "stock" | "price";

interface Product { id: string; name: string; category: string; sub: string; supplier: string; price: number }
interface Plan {
  /** comments per month */
  comments: number;
  /** how many of them are negative in month m */
  negative: (m: number) => number;
  theme: Bad;
  units: (m: number) => number;
  unitPrice?: (m: number) => number;
  /** negative count at the first site only, replacing `negative` there */
  atSite?: { site: string; comments: number; negative: number };
}
interface Example { folder: string; title: string; story: string; expect: string[]; suppliers: string[]; products: [Product, Plan][]; messy?: boolean; xlsx?: boolean }

const product = (id: string, name: string, category: string, sub: string, supplier: string, price: number): Product => ({ id, name, category, sub, supplier, price });
/** An ordinary product: now and then a complaint, steady purchases. */
const steady = (theme: Bad = "quality"): Plan => ({ comments: 2, negative: (m) => (m % 4 === 1 ? 1 : 0), theme, units: () => 60 });

const EXAMPLES: Example[] = [
  {
    folder: "example-1-quality-drop",
    title: "Example 1: a product's quality drops",
    story: "Complaints about the Vegetable Lasagne jump in September to November while purchases of it keep growing.",
    expect: ["A rising-complaints signal for the lasagne", "A warning that purchases grow as feedback worsens"],
    suppliers: ["Alder Kitchens", "Bluewater Provisions", "Copperleaf Bakery"],
    products: [
      [product("P-101", "Vegetable Lasagne", "Ready Meals", "Pasta", "S-01", 3.9), { comments: 6, negative: (m) => (late(m) ? 4 + (m - 5) / 2 : 0.6), theme: "quality", units: (m) => (late(m) ? 130 + 20 * (m - 5) : 80) }],
      [product("P-102", "Chicken Curry Bowl", "Ready Meals", "Rice", "S-02", 4.2), steady()],
      [product("P-103", "Tomato Soup", "Ready Meals", "Soup", "S-02", 2.1), steady()],
      [product("P-104", "Club Sandwich", "Sandwiches", "Sandwiches", "S-03", 2.8), steady()],
      [product("P-105", "Butter Croissant", "Bakery", "Pastries", "S-03", 0.9), steady()],
      [product("P-106", "Seeded Loaf", "Bakery", "Bread", "S-03", 1.4), steady()],
    ],
  },
  {
    folder: "example-2-stock-outs",
    title: "Example 2: a product keeps running out",
    story: "Visitors keep finding the Oat Drink sold out. A comparable Soy Drink is well rated.",
    expect: ["Recurring availability complaints for the oat drink, with an alternative product"],
    suppliers: ["Pellowmoor Drinks", "Dunmore Dairy", "Everfield Produce"],
    products: [
      [product("P-201", "Barista Oat Drink", "Drinks", "Plant Drinks", "S-01", 1.6), { comments: 6, negative: (m) => (m >= 2 ? 3 : 1), theme: "stock", units: () => 140 }],
      [product("P-202", "Barista Soy Drink", "Drinks", "Plant Drinks", "S-02", 1.5), { comments: 3, negative: () => 0, theme: "stock", units: () => 70 }],
      [product("P-203", "Greek Yoghurt Pot", "Dairy", "Yoghurt", "S-02", 1.1), steady()],
      [product("P-204", "Fruit Cup", "Fresh", "Fruit", "S-03", 1.8), steady()],
      [product("P-205", "Caesar Salad", "Fresh", "Salads", "S-03", 3.2), steady()],
      [product("P-206", "Apple Juice", "Drinks", "Juices", "S-03", 1.2), steady()],
    ],
  },
  {
    folder: "example-3-price-up",
    title: "Example 3: price rises, satisfaction falls",
    story: "The purchase price of the Chicken Wrap rises through the year while visitors rate it lower and complain about value.",
    expect: ["Price up, satisfaction down for the chicken wrap"],
    suppliers: ["Fernway Foods", "Granite Mill", "Hollowbrook Beverages"],
    products: [
      [product("P-301", "Chicken Wrap", "Sandwiches", "Wraps", "S-01", 2.9), { comments: 5, negative: (m) => (m < 3 ? 0 : late(m) ? 3 : 1), theme: "price", units: () => 120, unitPrice: (m) => 2.9 * (1 + 0.03 * m) }],
      [product("P-302", "Falafel Wrap", "Sandwiches", "Wraps", "S-01", 2.7), steady("price")],
      [product("P-303", "Egg Sandwich", "Sandwiches", "Sandwiches", "S-02", 2.2), steady("price")],
      [product("P-304", "Sourdough Roll", "Bakery", "Bread", "S-02", 0.6), steady("price")],
      [product("P-305", "Orange Juice", "Drinks", "Juices", "S-03", 1.3), steady("price")],
      [product("P-306", "Ground Coffee", "Drinks", "Hot Drinks", "S-03", 2.4), steady("price")],
    ],
  },
  {
    folder: "example-4-one-site",
    title: "Example 4: one site has a problem, and the files are messy",
    story: "The Garden Salad is rated far worse at Riverside Campus than elsewhere. The files are Excel, use other column names, repeat some rows and miss some supplier codes.",
    expect: ["A location issue for the salad at Riverside Campus", "Data quality findings: duplicate rows and missing supplier references"],
    suppliers: ["Redfern Farms", "Silverbay Juices", "Thornberry Kitchen"],
    messy: true,
    xlsx: true,
    products: [
      [product("P-401", "Garden Salad", "Fresh", "Salads", "S-01", 3.1), { comments: 3, negative: () => 0.25, theme: "quality", units: () => 100, atSite: { site: "Riverside Campus", comments: 3, negative: 2.6 } }],
      [product("P-402", "Quinoa Salad", "Fresh", "Salads", "S-01", 3.4), steady()],
      [product("P-403", "Berry Smoothie", "Drinks", "Juices", "S-02", 2.0), steady()],
      [product("P-404", "Carrot Cake", "Desserts", "Cakes", "S-03", 1.7), steady()],
      [product("P-405", "Rice Pudding", "Desserts", "Chilled", "S-03", 1.3), steady()],
    ],
  },
];

type Row = Record<string, string | number>;
const money = (x: number) => Math.round(x * 100) / 100;
const day = (m: number, i: number) => `${MONTHS[m]}-${String(1 + ((i * 7 + 2) % 28)).padStart(2, "0")}`;
/** Spreads a fractional monthly count exactly over the months (0.6 gives 0,1,0,1,1,...). */
const whole = (rate: (m: number) => number, m: number) => {
  let before = 0;
  for (let i = 0; i < m; i++) before += rate(i);
  return Math.floor(before + rate(m) + 1e-9) - Math.floor(before + 1e-9);
};

function build(example: Example) {
  const feedback: Row[] = [];
  const purchases: Row[] = [];
  let site = 0;
  let text = 0;
  const comment = (p: Product, m: number, i: number, where: string, bad: Bad | null, neutral: boolean) => {
    const pool = TEXT[bad ?? (neutral ? "ok" : "good")];
    feedback.push({
      feedback_id: `FB-${String(feedback.length + 1).padStart(4, "0")}`,
      date: day(m, i),
      location: where,
      product_code: p.id,
      product_name: p.name,
      score: bad ? 1 + (text % 2) : neutral ? 3 : 4 + (text % 2),
      comment: pool[text++ % pool.length],
    });
  };
  MONTHS.forEach((_, m) => {
    for (const [p, plan] of example.products) {
      const groups = plan.atSite
        ? [
            { sites: [plan.atSite.site], comments: plan.atSite.comments, negative: () => plan.atSite!.negative },
            { sites: SITES.filter((s) => s !== plan.atSite!.site), comments: plan.comments, negative: plan.negative },
          ]
        : [{ sites: SITES, comments: plan.comments, negative: plan.negative }];
      for (const g of groups) {
        const bad = Math.min(g.comments, whole(g.negative, m));
        for (let i = 0; i < g.comments; i++) comment(p, m, i, g.sites[site++ % g.sites.length], i < bad ? plan.theme : null, i === g.comments - 1);
      }
      for (let k = 0; k < 2; k++) {
        const units = Math.round(plan.units(m) / 2);
        const price = money(plan.unitPrice?.(m) ?? p.price);
        purchases.push({
          transaction_id: `TX-${String(purchases.length + 1).padStart(4, "0")}`,
          purchase_date: day(m, k * 2),
          sku: p.id,
          item_description: p.name,
          vendor_id: p.supplier,
          site: plan.atSite && k === 0 ? plan.atSite.site : SITES[(m + k) % SITES.length],
          units,
          purchase_price: price,
          total_amount: money(units * price),
          currency: "EUR",
        });
      }
    }
  });
  if (example.messy) {
    for (const i of [3, 17, 40]) feedback.push({ ...feedback[i] });
    for (const i of [5, 22]) purchases.push({ ...purchases[i] });
    for (const i of [9, 30, 55]) purchases[i].vendor_id = "";
  }
  const catalogue: Row[] = example.products.map(([p]) => ({ product_id: p.id, product_name: p.name, category: p.category, subcategory: p.sub, supplier_code: p.supplier, list_price: p.price, currency: "EUR", status: "active" }));
  const suppliers: Row[] = example.suppliers.map((name, i) => ({ supplier_id: `S-0${i + 1}`, supplier_name: name, country: ["Portugal", "France", "United Kingdom"][i], status: "approved" }));
  return { consumer_feedback: feedback, product_catalogue: catalogue, supplier_master: suppliers, procurement_transactions: purchases };
}

// the messy example uses the column names another organisation might use
const RENAMED: Record<string, string> = {
  feedback_id: "Review ID", date: "Review Date", location: "Outlet", product_code: "Item Code", product_name: "Item Name", score: "Stars", comment: "Review",
  transaction_id: "Order ID", purchase_date: "Order Date", sku: "Item Code", item_description: "Item Description", vendor_id: "Vendor Code", site: "Restaurant",
  units: "Qty", purchase_price: "Unit Cost", total_amount: "Net Amount", currency: "Currency",
  product_id: "Article Code", category: "Family", subcategory: "Product Group", supplier_code: "Vendor Code", list_price: "List Price", status: "Status",
  supplier_id: "Vendor Code", supplier_name: "Vendor Name", country: "Country",
};

for (const example of EXAMPLES) {
  const dir = `examples/${example.folder}`;
  mkdirSync(dir, { recursive: true });
  const sets = build(example);
  for (const [name, rows] of Object.entries(sets)) {
    if (!example.xlsx) {
      writeFileSync(`${dir}/${name}.csv`, Papa.unparse(rows, { newline: "\n" }) + "\n");
      continue;
    }
    const renamed = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [RENAMED[k] ?? k, v])));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(renamed), "Data");
    writeFileSync(`${dir}/${name}.xlsx`, XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
  }
  writeFileSync(
    `${dir}/README.md`,
    `# ${example.title}\n\n${example.story}\n\n**How to use:** open the app, go to Data Room and drop the four files of this folder, or press the matching example button.\n\n**What you should see:**\n\n${example.expect.map((e) => `- ${e}`).join("\n")}\n\nAll data is fictional.\n`,
  );
  console.log(example.folder, Object.entries(sets).map(([k, v]) => `${k}=${v.length}`).join(" "));
}
