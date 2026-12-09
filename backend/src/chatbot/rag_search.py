from config import model, qdrant, docs, COLLECTION_NAME, GEMINI_API_KEY, GEMINI_MODEL, sparse_model
from bson import ObjectId
from qdrant_client import models
import requests

from sentence_transformers import CrossEncoder


# Cross-encoder reranker: reads (query, candidate) together and scores relevance
# far more accurately than raw vector distance. Loaded once at startup.
_reranker = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")


def search_qdrant(
    query: str,
    tenant_id: str,
    role: str,
    user_id: str | None = None,
    top_k: int = 5
):
    query_vec = model.encode(query).tolist()

    must_filters = [
        models.FieldCondition(
            key="tenant_id",
            match=models.MatchValue(value=str(tenant_id))
        )
    ]

    if role == "staff" and user_id:
        must_filters.append(
            models.FieldCondition(
                key="assigned_to",
                match=models.MatchValue(value=str(user_id))
            )
        )
    elif role == "citizen" and user_id:
        must_filters.append(
            models.FieldCondition(
                key="submitted_by",
                match=models.MatchValue(value=str(user_id))
            )
        )

    query_filter = models.Filter(must=must_filters)

    # Retrieve a WIDER candidate set via HYBRID search: dense (meaning) +
    # sparse/BM25 (exact keywords), fused with Reciprocal Rank Fusion (RRF).
    # The cross-encoder below then reranks the fused pool down to top_k.
    fetch_k = max(top_k * 4, 20)

    sp = next(sparse_model.query_embed(query))   # sparse vector for the QUERY

    hits = qdrant.query_points(
        collection_name=COLLECTION_NAME,
        prefetch=[
            models.Prefetch(
                query=query_vec,
                using="dense",
                filter=query_filter,
                limit=fetch_k,
            ),
            models.Prefetch(
                query=models.SparseVector(
                    indices=sp.indices.tolist(),
                    values=sp.values.tolist(),
                ),
                using="sparse",
                filter=query_filter,
                limit=fetch_k,
            ),
        ],
        query=models.FusionQuery(fusion=models.Fusion.RRF),
        limit=fetch_k,
        with_payload=True,
    )

    contexts = []
    for hit in hits.points:
        if not hit.payload or "doc_id" not in hit.payload:
            continue

        doc = docs.find_one({"_id": ObjectId(hit.payload["doc_id"])})
        if not doc:
            continue

        formatted_text = (
            f"Title: {doc.get('title', 'Untitled')}\n"
            f"Category: {doc.get('category', 'General')} | "
            f"Priority: {doc.get('priority', 'Low')} | "
            f"Status: {doc.get('status', 'Open')}\n"
            f"Description: {doc.get('description', '')}\n"
            f"Remarks: {doc.get('remarks', '')}"
        )

        contexts.append({
            "id": str(doc["_id"]),
            "filename": doc.get("title", "Untitled"),
            "content": formatted_text,
            "score": hit.score
        })

    # Rerank: score each (query, candidate) pair with the cross-encoder and
    # sort by that. This single step is the biggest retrieval-quality gain.
    if len(contexts) > 1:
        pairs = [(query, c["content"]) for c in contexts]
        rerank_scores = _reranker.predict(pairs)
        for c, s in zip(contexts, rerank_scores):
            c["rerank_score"] = float(s)
        contexts.sort(key=lambda c: c["rerank_score"], reverse=True)

    return contexts[:top_k]


def find_similar(
    title: str,
    description: str,
    tenant_id: str,
    exclude_id: str | None = None,
    top_k: int = 5,
    score_threshold: float = 0.75,
):
    """
    Find complaints similar to the given title + description, within the SAME tenant.
    Used for duplicate / "N similar nearby" detection, typically BEFORE a complaint
    is saved.

    Differs from search_qdrant in three ways:
      - query text = the new complaint's "title description" (not a user question)
      - filters ONLY by tenant_id (never submitted_by) so the same issue reported
        by different citizens is caught
      - excludes the complaint itself (exclude_id) and keeps only hits whose cosine
        similarity is >= score_threshold, so we return real matches, not a top-k of
        everything
    Each result carries the stored location so the caller can apply a geo ("nearby")
    filter afterwards.

    Stays DENSE-ONLY (using="dense") with a cosine threshold: duplicate detection
    needs a calibrated similarity cutoff, which RRF fusion scores don't provide.
    """
    text = f"{title} {description}".strip()
    if not text:
        return []

    query_vec = model.encode(text).tolist()

    must_filters = [
        models.FieldCondition(
            key="tenant_id",
            match=models.MatchValue(value=str(tenant_id)),
        )
    ]

    must_not_filters = []
    if exclude_id:
        must_not_filters.append(
            models.FieldCondition(
                key="doc_id",
                match=models.MatchValue(value=str(exclude_id)),
            )
        )

    query_filter = models.Filter(
        must=must_filters,
        must_not=must_not_filters or None,
    )

    hits = qdrant.query_points(
        collection_name=COLLECTION_NAME,
        query=query_vec,
        using="dense",
        query_filter=query_filter,
        limit=top_k,
        score_threshold=score_threshold,
        with_payload=True,
    )

    results = []
    for hit in hits.points:
        if not hit.payload or "doc_id" not in hit.payload:
            continue
        # Qdrant already applied score_threshold, but double-check for safety.
        if hit.score is not None and hit.score < score_threshold:
            continue

        doc = docs.find_one({"_id": ObjectId(hit.payload["doc_id"])})
        if not doc:
            continue

        loc = doc.get("location") or {}
        results.append({
            "id": str(doc["_id"]),
            "title": doc.get("title", "Untitled"),
            "description": doc.get("description", ""),
            "category": doc.get("category", "Other"),
            "status": doc.get("status", "OPEN"),
            "score": round(float(hit.score), 4) if hit.score is not None else None,
            "location": {
                "latitude": loc.get("latitude"),
                "longitude": loc.get("longitude"),
                "address": loc.get("address"),
            },
            "created_at": str(doc.get("createdAt") or doc.get("created_at") or ""),
        })

    return results


def get_database_context(tenant_id: str, role: str, user_id: str | None = None):
    """Get ALL relevant information from the database with proper multi-tenancy"""

    # ✅ FIX: Build filter with proper ObjectId conversion for MongoDB
    try:
        # Try to convert tenant_id to ObjectId if it's a valid ObjectId string
        filter_query = {"tenantId": ObjectId(tenant_id)}
    except:
        # If not a valid ObjectId, use as string
        filter_query = {"tenantId": tenant_id}

    if role == "staff" and user_id:
        try:
            filter_query["assigned_to"] = ObjectId(user_id)
        except:
            filter_query["assigned_to"] = user_id
    elif role == "citizen" and user_id:
        try:
            filter_query["submitted_by"] = ObjectId(user_id)
        except:
            filter_query["submitted_by"] = user_id

    # Get all complaints with multi-tenancy filter
    complaints = list(docs.find(filter_query))

    if not complaints:
        return f"No complaints found for tenant_id={tenant_id}, role={role}, user_id={user_id}"

    # Build comprehensive context
    context_parts = []

    # Statistics
    total = len(complaints)
    stats = {
        "by_status": {},
        "by_priority": {},
        "by_category": {}
    }

    for complaint in complaints:
        status = complaint.get("status", "Open")
        priority = complaint.get("priority", "Low")
        category = complaint.get("category", "General")

        stats["by_status"][status] = stats["by_status"].get(status, 0) + 1
        stats["by_priority"][priority] = stats["by_priority"].get(priority, 0) + 1
        stats["by_category"][category] = stats["by_category"].get(category, 0) + 1

    context_parts.append(f"TOTAL COMPLAINTS: {total}")
    context_parts.append(f"\nSTATUS BREAKDOWN: {dict(stats['by_status'])}")
    context_parts.append(f"PRIORITY BREAKDOWN: {dict(stats['by_priority'])}")
    context_parts.append(f"CATEGORY BREAKDOWN: {dict(stats['by_category'])}")

    # Get unique users/staff
    all_staff = set()
    all_citizens = set()

    for complaint in complaints:
        if complaint.get("assigned_to"):
            all_staff.add(str(complaint.get("assigned_to")))
        if complaint.get("submitted_by"):
            all_citizens.add(str(complaint.get("submitted_by")))

    context_parts.append(f"\nTOTAL STAFF MEMBERS: {len(all_staff)}")
    context_parts.append(f"STAFF IDs: {list(all_staff)}")
    context_parts.append(f"\nTOTAL CITIZENS (USERS): {len(all_citizens)}")
    context_parts.append(f"CITIZEN IDs: {list(all_citizens)}")

    # Add sample complaints
    context_parts.append("\n\nRECENT COMPLAINTS:")
    for i, complaint in enumerate(complaints[:10], 1):
        context_parts.append(
            f"\n[{i}] Title: {complaint.get('title', 'Untitled')}\n"
            f"    Category: {complaint.get('category', 'General')} | "
            f"Priority: {complaint.get('priority', 'Low')} | "
            f"Status: {complaint.get('status', 'Open')}\n"
            f"    Submitted by: {complaint.get('submitted_by', 'Unknown')}\n"
            f"    Assigned to: {complaint.get('assigned_to', 'Unassigned')}\n"
            f"    Description: {complaint.get('description', '')[:100]}..."
        )

    return "\n".join(context_parts)


def is_greeting(query: str) -> bool:
    """Check if the query is a simple greeting"""
    greetings = ["hi", "hello", "hey", "greetings", "good morning", "good afternoon", "good evening"]
    return query.lower().strip() in greetings


def call_gemini(prompt: str) -> str:
    url = (
        f"https://generativelanguage.googleapis.com/v1/models/"
        f"{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY.strip()}"
    )

    payload = {
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.3,
            "maxOutputTokens": 1024
        }
    }

    try:
        resp = requests.post(url, json=payload, timeout=60)
        resp.raise_for_status()
        return resp.json()["candidates"][0]["content"]["parts"][0]["text"]
    except Exception as e:
        return f"AI Error: {e}"


def answer_question(
    query: str,
    tenant_id: str,
    role: str,
    user_id: str | None = None
) -> dict:

    # Handle greetings ONLY
    if is_greeting(query):
        return {
            "answer": "Hello! I'm your admin assistant. I can help you with "
                      "information about complaints, users, and staff. What "
                      "would you like to know?",
            "sources": [],
            "confidence": None,
        }

    # Aggregate stats (counts, breakdowns) for "how many..." style questions
    db_context = get_database_context(tenant_id, role, user_id)

    # Semantic retrieval + rerank for THIS question
    try:
        relevant = search_qdrant(query, tenant_id, role, user_id, top_k=4)
    except Exception as e:
        print(f"⚠️  retrieval failed, falling back to stats only: {e}")
        relevant = []

    # Build numbered, citeable context + a parallel sources list
    sources = []
    if relevant:
        blocks = []
        for i, c in enumerate(relevant, 1):
            blocks.append(f"[{i}] {c['content']}")
            sources.append({
                "ref": i,
                "id": c.get("id"),
                "title": c.get("filename", "Untitled"),
                "score": round(float(c.get("rerank_score", c.get("score") or 0.0)), 3),
            })
        retrieved_block = "\n\n".join(blocks)
    else:
        retrieved_block = "No individual complaints matched this question."

    # Top reranker score = how confident retrieval is (returned to the UI)
    top_score = max(
        (c.get("rerank_score", c.get("score") or 0.0) for c in relevant),
        default=None,
    )

    print(f"\n🔍 DEBUG - Query: {query}")
    print(f"🔍 DEBUG - Tenant: {tenant_id}, Role: {role}, User: {user_id}")
    print(f"🔍 DEBUG - Reranked matches: {len(relevant)} | top_score={top_score}")

    prompt = f"""
    You are an admin assistant. Answer the question using ONLY the database information below.

    STRICT RULES:
    - Answer ONLY from the data below. Never use outside knowledge.
    - For every specific claim about a complaint, CITE the complaint number in square brackets, e.g. [1], [2].
    - If the MOST RELEVANT COMPLAINTS do not contain the answer, reply exactly:
      "I don't have that information in the records."
    - Aggregate counts (how many open/closed, by category, etc.) may be answered from the DATABASE INFORMATION section.
    - Be concise and conversational.

    DATABASE INFORMATION (aggregate):
    {db_context}

    MOST RELEVANT COMPLAINTS (hybrid search + reranked — cite these by number):
    {retrieved_block}

    USER QUESTION: {query}

    Answer (with [n] citations where relevant):
    """

    answer = call_gemini(prompt)

    return {
        "answer": answer,
        "sources": sources,
        "confidence": top_score,
    }
