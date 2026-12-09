# Resolver — AI-Powered Complaint Management System

[![CI](https://github.com/Shreyashashwat/DevSync/actions/workflows/ci.yml/badge.svg)](https://github.com/Shreyashashwat/DevSync/actions/workflows/ci.yml)

Resolver is a **multi-tenant complaint management platform** for organizations: employees raise complaints, management assigns them, and a resolution team resolves them — with an AI layer that categorizes, de-duplicates, verifies photos, predicts SLA breaches, and answers questions over the organization's own records.

Built with React, Node/Express, MongoDB, Redis/BullMQ, Qdrant, and Python/FastAPI microservices.

---

## Highlights

**AI / ML**
- **Auto-categorization** — a Python service infers category and priority from the complaint text (fastembed + Gemini).
- **Duplicate / similar-complaint detection** — each complaint is embedded and searched against Qdrant; near-duplicates (with an optional geo filter) can be merged or linked.
- **Multimodal photo analysis** — Gemini Vision verifies the uploaded photo matches the text, estimates severity, and auto-tags it.
- **Grounded RAG assistant** — a retrieval chatbot over the organization's complaints using **hybrid search (dense + sparse/BM25) fused with RRF**, a **cross-encoder reranker**, **inline citations**, and an "I don't have that in the records" guardrail. Shipped with a small **evaluation harness** that measures retrieval hit-rate and answer faithfulness.
- **SLA breach-risk scoring** — every open complaint is scored by likelihood of missing its SLA deadline (time pressure, status, priority, per-category historical resolution time) and the staff queue is sorted by risk.

**Platform & Engineering**
- **Multi-tenancy** with role-based access (Employee / Resolution team / Management).
- **Complaint lifecycle** — photo (Cloudinary) + geolocation, status flow, SLA deadline countdown, comment threads.
- **Async processing** — Redis + BullMQ worker queues for notifications; Firebase push + email; SLA deadline cron checks.
- **Reliability** — Redis caching (fault-tolerant, falls back to Mongo), rate limiting on sensitive routes, Zod input validation with structured errors.
- **API docs** — interactive Swagger/OpenAPI explorer at `/api-docs`.
- **Testing + CI** — Vitest unit tests and a GitHub Actions pipeline (backend tests + frontend build) on every push.
- **Deployment** — Dockerized microservices, deployable on Railway.

---

## Architecture

```mermaid
flowchart LR
  FE["React + Vite<br/>(Employee / Staff / Admin dashboards)"]
  API["Node + Express API<br/>JWT · Zod · Swagger"]
  MONGO[("MongoDB Atlas")]
  REDIS[("Redis + BullMQ")]
  QDRANT[("Qdrant<br/>vector DB")]
  CAT["ai-category<br/>FastAPI · fastembed + Gemini"]
  RAG["ragbot<br/>FastAPI · hybrid RAG + reranker + Gemini"]
  CLOUD["Cloudinary"]
  GEM["Gemini / Gemini Vision"]

  FE -->|REST| API
  API --> MONGO
  API --> REDIS
  API --> CLOUD
  API -->|categorize + analyze photo| CAT
  API -->|ask / similar| RAG
  CAT --> GEM
  RAG --> QDRANT
  RAG --> GEM
```

**Services and ports (local):**

| Service       | Port | Stack |
|---------------|------|-------|
| Frontend      | 5173 | React + Vite |
| Backend API   | 5000 | Node + Express |
| ai-category   | 7001 | Python + FastAPI |
| ragbot (RAG)  | 8000 | Python + FastAPI |
| Qdrant        | 6333 | vector DB (Docker) |
| Redis         | 6379 | cache + queues (Docker) |

---

## Tech Stack

**Frontend:** React, Vite, custom design system with light/dark theme
**Backend:** Node.js, Express, JWT auth, Zod validation, Swagger (OpenAPI)
**Data & infra:** MongoDB Atlas, Redis + BullMQ, Qdrant, Cloudinary, Firebase (push)
**AI services:** Python, FastAPI, fastembed, sentence-transformers (cross-encoder reranker), Google Gemini + Gemini Vision
**Tooling:** Docker Compose, GitHub Actions CI, Vitest, Railway

---

## Getting Started

### Prerequisites
- Node.js 20+
- Python 3.11+
- Docker (for Qdrant + Redis)
- A MongoDB Atlas URI, Cloudinary account, and a Google Gemini API key

### 1. Clone
```bash
git clone https://github.com/Shreyashashwat/DevSync.git
cd DevSync
```

### 2. Start Qdrant + Redis (Docker)
```bash
docker run -d --name qdrant -p 6333:6333 qdrant/qdrant
docker run -d --name redis  -p 6379:6379 redis
```

### 3. Backend
```bash
cd backend
npm install
```
Create `backend/.env`:
```env
PORT=5000
MONGO_URI=your_mongodb_atlas_uri
MONGODB_DB_NAME=complaint_db
JWT_SECRET=your_secret

CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...

# use localhost when running services from source (not Docker hostnames)
REDIS_URL=redis://localhost:6379
QDRANT_URL=http://localhost:6333
RAGBOT_URL=http://localhost:8000
AI_CATEGORY_URL=http://localhost:7001

GEMINI_API_KEY=your_gemini_key
GEMINI_MODEL=gemini-2.5-flash

# optional
SENTRY_DSN=
```
> The Firebase service-account key is loaded from an env/credentials file and **must never be committed**.

Run it:
```bash
npm run server
```
API docs: `http://localhost:5000/api-docs`

### 4. Python AI services
Each service has its own folder under `backend/src`. For each, create a venv and install:
```bash
# ai-category (port 7001)
cd backend/src/AI-category
python -m venv venv && venv\Scripts\activate   # (Windows) or: source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 7001

# ragbot (port 8000)
cd backend/src/chatbot
python -m venv venv && venv\Scripts\activate
pip install -r requirements.txt
python backfill.py            # index existing complaints into Qdrant (first run)
uvicorn main:app --port 8000
```
`.env` for the Python services uses the same `QDRANT_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `COLLECTION_NAME`, and `EMBEDDING_MODEL` values (point `QDRANT_URL` at `http://localhost:6333` when running from source).

### 5. Frontend
```bash
cd frontend-app
npm install
npm run dev
```
Create `frontend-app/.env`:
```env
VITE_API_URL=http://localhost:5000
```

---

## API Documentation

Interactive OpenAPI docs are served at **`/api-docs`** (Swagger UI). Highlights:

| Method | Route | Description |
|--------|-------|-------------|
| POST | `/api/auth/register` | Register a user (requires tenant code) |
| POST | `/api/auth/login` | Log in (email **or** username) → JWT |
| GET  | `/api/complaints` | List complaints for the tenant, **sorted by SLA breach risk** |
| POST | `/api/complaints` | Submit a complaint (multipart; optional photo) |
| PATCH | `/api/complaints/status` | Update complaint status |
| POST | `/api/complaints/check-duplicates` | Find similar complaints (vector search) |
| PATCH | `/api/complaints/:id/merge` | Merge a duplicate into another |

Protected routes use a JWT bearer token — click **Authorize** in Swagger to try them.

---

## Testing & CI

```bash
cd backend
npm test        # Vitest unit tests (e.g. SLA risk scoring)
```
Every push runs the **GitHub Actions** pipeline: backend tests + frontend production build. See the badge at the top for current status.

The RAG evaluation harness lives in `backend/src/chatbot`:
```bash
python eval_rag.py   # retrieval hit-rate + answer faithfulness over a curated question set
```

---

## Roadmap

- Geo hotspot clustering (DBSCAN) on the admin map
- Sentiment / urgency scoring with auto-escalation
- Auto-summaries and AI-drafted status replies
- Upgrade SLA risk scoring to a trained classifier as data grows

---

## Team

| Name | GitHub |
|------|--------|
| Shreya Shashwat | https://github.com/Shreyashashwat |
| Jhalak Yadav | https://github.com/Jhalak3211 |
| Ishita Singh | https://github.com/ishu810 |
| Kanak Mohan Jee | https://github.com/kanakmohanj |
