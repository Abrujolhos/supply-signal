import { BRAND } from "@/lib/branding";

const op = (summary: string, extra: object = {}) => ({ summary, security: [{ token: [] }], responses: { "200": { description: "OK" }, "401": { description: "Missing or wrong token" } }, ...extra });
const id = { parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }] };

export const OPENAPI = {
  openapi: "3.1.0",
  info: { title: `${BRAND.name} local API`, version: "1.0.0", description: "Read findings and ask for AI analysis on the loaded dataset. Local only (127.0.0.1)." },
  servers: [{ url: "http://localhost:4173" }],
  components: { securitySchemes: { token: { type: "http", scheme: "bearer" } } },
  paths: {
    "/api/v1/findings": { get: op("List findings") },
    "/api/v1/findings/{id}": { get: op("One finding with facts, observations, interpretation and actions", id) },
    "/api/v1/findings/{id}/interpretation": { post: op("AI interpretation of one finding", id) },
    "/api/v1/overview": { get: op("Totals, findings, products and suppliers") },
    "/api/v1/data-quality": { get: op("Quality score and coverage") },
    "/api/v1/feedback": { get: op("Search comments", { parameters: ["product", "sentiment", "text", "limit"].map((name) => ({ name, in: "query", schema: { type: "string" } })) }) },
    "/api/v1/ask": { post: op("Ask a question in natural language", { requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["question"], properties: { question: { type: "string", maxLength: 500 } } } } } } }) },
  },
};
