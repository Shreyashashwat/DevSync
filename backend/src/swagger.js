import swaggerJsdoc from "swagger-jsdoc";

// Base OpenAPI definition. Inline `paths` document the core endpoints so
// /api-docs is useful immediately; any @openapi JSDoc comments in route files
// (matched by `apis` below) are merged in on top.
const definition = {
  openapi: "3.0.0",
  info: {
    title: "Resolver API",
    version: "1.0.0",
    description:
      "Multi-tenant complaint management system — complaints, assignment, AI " +
      "categorization, duplicate detection, SLA breach-risk scoring, and a RAG chatbot.",
  },
  servers: [{ url: "http://localhost:5000", description: "Local" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
  },
  security: [{ bearerAuth: [] }], // most routes require a JWT by default
  tags: [
    { name: "Auth", description: "Registration and login" },
    { name: "Complaints", description: "Create, list, update, de-duplicate complaints" },
  ],
  paths: {
    "/api/auth/register": {
      post: {
        tags: ["Auth"],
        summary: "Register a new user",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["username", "email", "password"],
                properties: {
                  username: { type: "string" },
                  email: { type: "string", format: "email" },
                  password: { type: "string", format: "password" },
                },
              },
            },
          },
        },
        responses: { 201: { description: "User created" }, 400: { description: "Validation error" } },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Log in and receive a JWT",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string", format: "password" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "JWT token + user" }, 401: { description: "Invalid credentials" } },
      },
    },
    "/api/complaints": {
      get: {
        tags: ["Complaints"],
        summary: "List complaints for the caller's tenant (sorted by SLA breach risk)",
        responses: {
          200: { description: "Array of complaints, each enriched with an sla_risk object" },
          401: { description: "Not authenticated" },
        },
      },
      post: {
        tags: ["Complaints"],
        summary: "Submit a new complaint (multipart; optional photo)",
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["title", "description"],
                properties: {
                  title: { type: "string" },
                  description: { type: "string" },
                  category: { type: "string", enum: ["Infrastructure", "Sanitation", "Water", "Electricity", "Other"] },
                  priority: { type: "string", enum: ["Low", "Medium", "High"] },
                  photo: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: { 201: { description: "Complaint created" }, 400: { description: "Validation error" } },
      },
    },
    "/api/complaints/status": {
      patch: {
        tags: ["Complaints"],
        summary: "Update a complaint's status",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["complaintId", "status"],
                properties: {
                  complaintId: { type: "string" },
                  status: { type: "string", enum: ["OPEN", "ASSIGNED", "IN_PROGRESS", "RESOLVED", "CLOSED"] },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Status updated" }, 403: { description: "Not allowed" } },
      },
    },
    "/api/complaints/check-duplicates": {
      post: {
        tags: ["Complaints"],
        summary: "Find similar / duplicate complaints via vector search",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["title", "description"],
                properties: {
                  title: { type: "string" },
                  description: { type: "string" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "List of similar complaints with similarity scores" } },
      },
    },
  },
};

export const swaggerSpec = swaggerJsdoc({
  definition,
  apis: ["./src/routes/*.js"], // @openapi JSDoc comments in route files merge in
});
