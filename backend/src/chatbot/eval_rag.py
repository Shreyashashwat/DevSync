"""
Tiny RAG evaluation harness for the Resolver admin assistant.

Measures two things over a small, hand-curated question set (eval_set.json):

  1. Retrieval hit-rate  — did hybrid search + rerank surface a complaint that
     actually contains the expected keyword(s)? Tests the RETRIEVER.
  2. Answer faithfulness — is every claim in the generated answer supported by
     the retrieved context? Judged by an LLM (Gemini), 0/1 per question.
     Tests the GENERATOR / grounding.

Having an eval loop at all — even a small one — is the single clearest signal
of RAG maturity. Expand eval_set.json to 15-20 pairs using YOUR real data.

Run (from the chatbot folder, venv active):
    python eval_rag.py
"""

import json
import os

from rag_search import search_qdrant, answer_question, call_gemini

# --- configure to match a real tenant in your DB ----------------------------
TENANT_ID = os.getenv("EVAL_TENANT_ID", "693586e2d3e8cd295d5a5de6")
ROLE = "admin"
USER_ID = None
TOP_K = 4
# -----------------------------------------------------------------------------


def load_eval_set(path="eval_set.json"):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def judge_faithfulness(question: str, context: str, answer: str) -> int:
    """LLM-as-judge: is every claim in the answer supported by the context?"""
    prompt = f"""
You are a strict RAG evaluator.
Given the CONTEXT and an ANSWER to a QUESTION, decide whether EVERY factual
claim in the ANSWER is supported by the CONTEXT. If the answer says it does not
have the information and the context indeed lacks it, that counts as FAITHFUL.

QUESTION: {question}

CONTEXT:
{context if context.strip() else "(no complaints retrieved)"}

ANSWER:
{answer}

Reply with ONLY one word: FAITHFUL or UNFAITHFUL.
"""
    verdict = call_gemini(prompt).strip().upper()
    return 1 if ("FAITHFUL" in verdict and "UNFAITHFUL" not in verdict) else 0


def evaluate():
    data = load_eval_set()

    retrieval_total = 0   # questions that declared expected_keywords
    retrieval_hits = 0
    faithful_sum = 0

    print(f"\n=== RAG eval — {len(data)} questions | tenant={TENANT_ID} ===\n")

    for item in data:
        q = item["question"]
        kws = item.get("expected_keywords", [])

        # --- retrieval ---
        retrieved = search_qdrant(q, TENANT_ID, ROLE, USER_ID, top_k=TOP_K)
        context = "\n\n".join(r["content"] for r in retrieved)
        blob = context.lower()

        hit_str = "n/a"
        if kws:
            retrieval_total += 1
            matched = [k for k in kws if k.lower() in blob]
            is_hit = len(matched) > 0
            retrieval_hits += int(is_hit)
            hit_str = "HIT " + str(matched) if is_hit else "MISS"

        # --- generation + faithfulness ---
        result = answer_question(q, TENANT_ID, ROLE, USER_ID)
        answer = result["answer"] if isinstance(result, dict) else str(result)
        f = judge_faithfulness(q, context, answer)
        faithful_sum += f

        print(f"[{item.get('id', '?')}] {q}")
        print(f"    retrieval : {hit_str}  ({len(retrieved)} docs)")
        print(f"    faithful  : {'YES' if f else 'NO'}")
        print(f"    answer    : {answer[:160].strip()}...\n")

    n = len(data)
    print("=== RESULTS ===")
    if retrieval_total:
        print(f"Retrieval hit-rate : {retrieval_hits}/{retrieval_total} "
              f"= {retrieval_hits / retrieval_total:.0%}")
    else:
        print("Retrieval hit-rate : n/a (no questions had expected_keywords)")
    print(f"Answer faithfulness: {faithful_sum}/{n} = {faithful_sum / n:.0%}")


if __name__ == "__main__":
    evaluate()
