import { notFound } from "next/navigation";
import { posts } from "../../data";
import CommentForm from "./CommentForm";

export async function generateStaticParams() {
  return posts.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const post = posts.find((p) => p.slug === slug);
  if (!post) return {};
  return { title: `${post.title} — JoeBlog` };
}

export default async function BlogPost({ params }) {
  const { slug } = await params;
  const post = posts.find((p) => p.slug === slug);

  if (!post) {
    notFound();
  }

  return (
    <article>
      <div className="post-header">
        <time>{post.date}</time>
        <h1>{post.title}</h1>
      </div>
      <div className="post-body">
        {post.body.split("\n\n").map((paragraph, i) => (
          <p key={i}>{paragraph}</p>
        ))}
      </div>
      <a href="/" className="back-link">&larr; back to all posts</a>
      <CommentForm slug={post.slug} />
    </article>
  );
}
