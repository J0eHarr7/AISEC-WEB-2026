import "./globals.css";

export const metadata = {
  title: "JoeBlog",
  description: "A personal blog by Joe",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="site">
          <header className="header">
            <h1><a href="/">JoeBlog</a></h1>
            <p>Thoughts, notes &amp; things I find interesting.</p>
          </header>
          <main>{children}</main>
          <footer className="footer">
            &copy; 2025 Joe &mdash; Built with <span className="love">♥</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
