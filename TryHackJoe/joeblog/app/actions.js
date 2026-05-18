"use server";

// In-memory comment store (resets on server restart)
const comments = {};

export async function addComment(formData) {
  const slug = formData.get("slug");
  const name = formData.get("name");
  const text = formData.get("text");

  if (!slug || !name || !text) {
    return { error: "All fields are required." };
  }

  if (!comments[slug]) {
    comments[slug] = [];
  }

  comments[slug].push({
    id: Date.now(),
    name: name.toString(),
    text: text.toString(),
    date: new Date().toISOString(),
  });

  return { success: true };
}

export async function getComments(slug) {
  return comments[slug] || [];
}
