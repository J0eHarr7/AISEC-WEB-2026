import { posts } from "./data";

export default function Home() {
  return (
    <ul className="post-list">
      {posts.map((post) => (
        <li key={post.slug} className="post-item">
          <time>{post.date}</time>
          <h2>
            <a href={`/blog/${post.slug}`}>{post.title}</a>
          </h2>
          <p className="excerpt">{post.excerpt}</p>
        </li>
      ))}
    </ul>
  );
}
