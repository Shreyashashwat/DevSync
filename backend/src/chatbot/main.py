from fastapi import FastAPI
from contextlib import asynccontextmanager
from pydantic import BaseModel

from rag_search import answer_question, find_similar
from vector_sync import run_background_sync



@asynccontextmanager
async def lifespan(app: FastAPI):
    print("RAG service starting... Syncing MongoDB → Qdrant")
    run_background_sync()   # Starts the background sync thread
    yield
    print("RAG service stopped.")


app = FastAPI(
    lifespan=lifespan,
    title="RAG Chatbot – testdb.users → Qdrant → Gemini",
    description="Always-up-to-date semantic search over your MongoDB complaints"
)



class AskRequest(BaseModel):
    question: str
    tenant_id: str
    role: str
    user_id: str | None = None



@app.post("/ask")
async def ask(req: AskRequest):
    result = answer_question(
        query=req.question,
        tenant_id=req.tenant_id,
        role=req.role,
        user_id=req.user_id
    )
    return result   # {"answer": ..., "sources": [...], "confidence": ...}
class SimilarRequest(BaseModel):
    title: str
    description: str
    tenant_id: str
    exclude_id: str | None = None          # omit for a not-yet-saved complaint
    top_k: int = 5
    score_threshold: float = 0.75          # cosine similarity cutoff


@app.post("/similar")
async def similar(req: SimilarRequest):
    """Return existing complaints similar to this title + description (same tenant)."""
    matches = find_similar(
        title=req.title,
        description=req.description,
        tenant_id=req.tenant_id,
        exclude_id=req.exclude_id,
        top_k=req.top_k,
        score_threshold=req.score_threshold,
    )
    return {"count": len(matches), "matches": matches}



@app.get("/")
async def root():
    return {"status": "RAG service is running and fully synced!"}