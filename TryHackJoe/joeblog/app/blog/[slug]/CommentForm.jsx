"use client";

import { useState, useEffect } from "react";
import { addComment, getComments } from "../../actions";

export default function CommentForm({ slug }) {
  const [comments, setComments] = useState([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    getComments(slug).then(setComments);
  }, [slug]);

  async function handleSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const formData = new FormData(form);
    formData.set("slug", slug);

    const result = await addComment(formData);

    if (result.success) {
      setMessage("Comment added.");
      form.reset();
      const updated = await getComments(slug);
      setComments(updated);
      setTimeout(() => setMessage(""), 3000);
    } else {
      setMessage(result.error || "Something went wrong.");
    }
  }

  return (
    <div className="comment-section">
      <h3>Leave a comment</h3>

      <form className="comment-form" onSubmit={handleSubmit}>
        <input type="text" name="name" placeholder="Your name" required />
        <textarea name="text" placeholder="Your thoughts..." required />
        <button type="submit">Post</button>
      </form>

      {message && <p className="form-message">{message}</p>}

      {comments.length > 0 && (
        <div className="comments-list">
          {comments.map((c) => (
            <div key={c.id} className="comment">
              <span className="comment-author">{c.name}</span>
              <p className="comment-text">{c.text}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
