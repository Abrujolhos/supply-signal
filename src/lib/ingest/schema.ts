import type { DatasetKind } from "../types";

export interface FieldSpec {
  key: string;
  label: string;
  required?: boolean;
  synonyms: string[]; // normalised: lowercase letters and digits only
}

const f = (key: string, label: string, synonyms: string, required = false): FieldSpec => ({
  key,
  label,
  required,
  synonyms: synonyms.split(" "),
});

const PRODUCT_ID = "productid productcode sku itemcode itemid itemnumber articleid articlecode";
const PRODUCT_NAME = "productname itemdescription itemname productdescription product item article";
const SUPPLIER_ID = "supplierid suppliercode vendorid vendorcode suppliernumber vendornumber";
const SUPPLIER_NAME = "suppliername vendorname supplier vendor";
const LOCATION = "location site unit sitename siteid outlet restaurant branch";
const REGION = "region area geography cluster";

// Portuguese, Spanish and French headings for the same fields
const OTHER_LANGUAGES: Record<string, string> = {
  date: "data fecha datacompra datafeedback dateachat",
  location: "local loja localizacao unidade restaurante sitio tienda lieu",
  region: "regiao zona",
  productId: "codigoproduto codproduto codigoartigo artigo codigo referencia codigoproducto codeproduit",
  productName: "produto designacao descricao nomeproduto nomeartigo producto nombreproducto produit",
  supplierId: "codigofornecedor codfornecedor codigoproveedor codefournisseur",
  supplierName: "fornecedor nomefornecedor proveedor fournisseur",
  rating: "nota classificacao avaliacao pontuacao valoracion puntuacion note",
  comment: "comentario comentarios opiniao observacoes commentaire avis",
  quantity: "quantidade qtd qtde unidades cantidad quantite",
  unitPrice: "precounitario precounit precounidade valorunitario preco custounitario preciounitario prixunitaire",
  amount: "valortotal valorliquido total valor montante importe montant",
  name: "nome nombre nom",
  category: "categoria familia categorie",
  subcategory: "subcategoria subfamilia",
  country: "pais pays",
  listPrice: "preco precolista precio prix",
  status: "estado situacao",
  channel: "canal",
};

const BASE: Record<DatasetKind, FieldSpec[]> = {
  feedback: [
    f("id", "Feedback ID", "feedbackid reviewid responseid commentid id"),
    f("date", "Date", "date feedbackdate reviewdate submittedat createdat", true),
    f("location", "Location", LOCATION),
    f("region", "Region", REGION),
    f("productId", "Product ID", PRODUCT_ID),
    f("productName", "Product name", PRODUCT_NAME),
    f("rating", "Rating", "rating score stars satisfaction csat"),
    f("comment", "Comment", "feedbacktext comment review comments text verbatim feedback"),
    f("channel", "Channel", "channel source feedbackchannel"),
  ],
  products: [
    f("id", "Product ID", PRODUCT_ID, true),
    f("name", "Product name", PRODUCT_NAME, true),
    f("category", "Category", "category productcategory categoryname family"),
    f("subcategory", "Subcategory", "subcategory subfamily productgroup subclass"),
    f("supplierId", "Supplier ID", SUPPLIER_ID),
    f("listPrice", "List price", "listprice unitprice price catalogueprice"),
    f("status", "Status", "status productstatus lifecycle"),
  ],
  suppliers: [
    f("id", "Supplier ID", SUPPLIER_ID, true),
    f("name", "Supplier name", SUPPLIER_NAME, true),
    f("country", "Country", "country countrycode"),
    f("status", "Status", "status supplierstatus approval"),
  ],
  transactions: [
    f("id", "Transaction ID", "transactionid txnid orderid invoiceline ponumber id"),
    f("date", "Date", "transactiondate purchasedate date orderdate invoicedate", true),
    f("productId", "Product ID", PRODUCT_ID),
    f("productName", "Product name", PRODUCT_NAME),
    f("supplierId", "Supplier ID", SUPPLIER_ID),
    f("supplierName", "Supplier name", SUPPLIER_NAME),
    f("location", "Location", LOCATION),
    f("region", "Region", REGION),
    f("quantity", "Quantity", "quantity qty volume units unitsordered", true),
    f("unitPrice", "Unit price", "unitprice purchaseprice price unitcost cost"),
    f("amount", "Total amount", "totalamount amount total spend value linetotal netamount"),
  ],
};

// accents are dropped, so that "Código" matches "codigo"; so are linking words: "Código do artigo" is "codigoartigo"
const LINKING = new Set(["de", "do", "da", "dos", "das", "del"]);
export const normHeader = (h: string) =>
  h.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => !LINKING.has(w)).join("");

export type MapConfidence = "exact" | "partial" | "manual" | "none";
export type ColumnMap = Record<string, { column: string; confidence: MapConfidence }>;

export const SCHEMAS = Object.fromEntries(
  Object.entries(BASE).map(([kind, specs]) => [
    kind,
    specs.map((spec) => {
      const key = spec.key === "id" ? "" : spec.key === "name" ? (kind === "products" ? "productName" : "supplierName") : spec.key;
      const extra = [OTHER_LANGUAGES[key], spec.key === "name" ? OTHER_LANGUAGES.name : "", spec.key === "id" ? OTHER_LANGUAGES[kind === "products" ? "productId" : kind === "suppliers" ? "supplierId" : ""] : ""];
      // in a supplier list a bare "code" is the supplier's
      if (kind === "suppliers" && spec.key === "id") extra.push("codigo");
      const synonyms = [...spec.synonyms, ...extra.filter(Boolean).join(" ").split(" ").filter(Boolean)];
      // in purchase records "unit" is far more often the unit of measure than a site
      return { ...spec, synonyms: kind === "transactions" && spec.key === "location" ? synonyms.filter((w) => w !== "unit" && w !== "unidade") : synonyms };
    }),
  ]),
) as Record<DatasetKind, FieldSpec[]>;

// too short or ambiguous to be trusted inside a longer heading ("Notes", "Unit price")
const EXACT_ONLY = new Set(["nota", "note", "unit"]);
// a tax, discount or postcode column is never the figure or the code wanted
const NOT_THE_FIELD = /iva|vat|tva|desconto|discount|postal/;

/** Exact synonym first, then "header contains synonym" (flagged for review). */
export function autoMap(headers: string[], kind: DatasetKind): ColumnMap {
  const map: ColumnMap = {};
  const used = new Set<string>();
  const specs = SCHEMAS[kind];
  for (const spec of specs) {
    let hit = "";
    for (const syn of spec.synonyms) {
      hit = headers.find((h) => !used.has(h) && normHeader(h) === syn) ?? "";
      if (hit) break;
    }
    if (hit) used.add(hit);
    map[spec.key] = { column: hit, confidence: hit ? "exact" : "none" };
  }
  for (const spec of specs) {
    if (map[spec.key].column) continue;
    const hit = headers.find(
      (h) => !used.has(h) && !NOT_THE_FIELD.test(normHeader(h)) && spec.synonyms.some((s) => s.length >= 4 && !EXACT_ONLY.has(s) && normHeader(h).includes(s)),
    );
    if (hit) {
      used.add(hit);
      map[spec.key] = { column: hit, confidence: "partial" };
    }
  }
  return map;
}

const SIGNATURE: Record<DatasetKind, string[]> = {
  feedback: ["comment", "rating"],
  products: ["category", "name", "id"],
  suppliers: ["id", "name", "country"],
  transactions: ["quantity", "date", "unitPrice", "amount"],
};

const FILE_HINTS: Record<DatasetKind, RegExp> = {
  feedback: /feedback|review|comment|coment|opini|avalia|reclama|\bavis/,
  products: /product|produto|artigo|producto|produit|catal/,
  suppliers: /supplier|vendor|fornecedor|proveedor|fournisseur/,
  transactions: /transaction|purchas|procure|compra|encomenda|achat/,
};

export function detectKind(headers: string[], fileName = ""): DatasetKind | null {
  const name = fileName.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  let best: { kind: DatasetKind; score: number } | null = null;
  for (const kind of Object.keys(SCHEMAS) as DatasetKind[]) {
    const map = autoMap(headers, kind);
    const specs = SCHEMAS[kind];
    const mapped = specs.filter((s) => map[s.key].confidence === "exact").length;
    let score = SIGNATURE[kind].filter((k) => map[k]?.column).length * 3 + mapped;
    score -= specs.filter((s) => s.required && !map[s.key].column).length * 4;
    // a supplier or product master has few columns beyond its own fields
    score -= (headers.length - mapped) * 0.5;
    if (FILE_HINTS[kind].test(name)) score += 3;
    // a list with a country and no category is a list of suppliers
    if (kind === "suppliers" && map.country?.column && !headers.some((h) => /categ|famil/.test(normHeader(h)))) score += 3;
    if (!best || score > best.score) best = { kind, score };
  }
  return best && best.score >= 4 ? best.kind : null;
}
