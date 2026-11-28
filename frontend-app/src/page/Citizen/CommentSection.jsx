import React, { useState, useEffect, useCallback } from "react";
import axiosInstance from "../../api/axiosInstance";

const CommentSection = ({ complaintId }) => {
  const [comments, setComments] = useState([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const loadComments = useCallback(async () => {
    if (!complaintId) return;

    try {
      setError(null);
      const res = await axiosInstance.get(`/api/comments/${complaintId}`);
      setComments(res.data);
    } catch (err) {
      setError("Failed to load comments");
      console.error(err);
    }
  }, [complaintId]);

  const addComment = async () => {
    if (!text.trim()) return;

    try {
      setLoading(true);
      setError(null);
      await axiosInstance.post(`/api/comments/${complaintId}`, { text });
      setText("");
      await loadComments();
    } catch (err) {
      setError("Failed to add comment. Please try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  return (
    <div>
      <h4 className="comments-head">Comments</h4>

      {error && (
        <div className="auth-error" role="alert" style={{ marginBottom: "0.75rem" }}>
          <span aria-hidden="true">⚠</span> {error}
        </div>
      )}

      <div className="comment-list">
        {comments.length === 0 ? (
          <p className="comment-empty">No comments yet. Be the first to comment.</p>
        ) : (
          comments.map((c, idx) => (
            <div key={idx} className="comment">
              <p className="comment-text">{c.text}</p>
              <p className="comment-meta">
                {c.user?.username || "Anonymous"} • {new Date(c.createdAt).toLocaleString()}
              </p>
            </div>
          ))
        )}
      </div>

      <div className="comment-compose">
        <input
          className="input"
          placeholder="Write a comment…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={loading}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !loading) {
              e.preventDefault();
              addComment();
            }
          }}
        />
        <button
          className="btn btn-primary"
          onClick={addComment}
          disabled={loading || !text.trim()}
        >
          {loading ? "Adding…" : "Add"}
        </button>
      </div>
    </div>
  );
};

export default CommentSection;
