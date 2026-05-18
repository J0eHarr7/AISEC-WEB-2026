# JoeBlog

A minimalist personal blog built with Next.js 15 (App Router).

> **⚠️ WARNING: This application is intentionally vulnerable to CVE-2025-55182 (React2Shell).**
> It is pinned to **Next.js 15.0.4** and **React 19.0.0**, both of which contain the
> critical unsafe deserialization flaw in the React Server Components "Flight" protocol.
>
> **DO NOT deploy this to production. Use only in isolated lab environments.**

---

## What is CVE-2025-55182?

React2Shell is a CVSS 10.0 pre-authentication remote code execution (RCE) vulnerability
in React Server Components. The flaw exists in the `react-server-dom-webpack` package
and allows an attacker to send a single crafted HTTP POST request that executes arbitrary
code on the server — no authentication required.

**Affected packages (bundled by Next.js 15.0.4):**

| Package                     | Vulnerable Version |
| --------------------------- | ------------------ |
| `react-server-dom-webpack`  | 19.0.0             |
| `react-server-dom-turbopack`| 19.0.0             |
| `react`                     | 19.0.0             |
| `next`                      | 15.0.4             |

**Patched versions:** Next.js ≥ 15.0.5, React ≥ 19.0.1

## Why is this app vulnerable?

1. **App Router** — Uses React Server Components by default (the vulnerable surface).
2. **Server Actions** — The comment form in `app/actions.js` uses `"use server"` directives,
   which communicate via the RSC "Flight" protocol — the exact mechanism exploited by React2Shell.
3. **Pinned dependencies** — `package.json` locks to pre-patch versions.

No special code is needed to trigger the vulnerability. A default `create-next-app`
with these versions is exploitable out of the box.

## Setup

```bash
# Clone or copy this directory
cd joeblog

# Install dependencies (uses the pinned vulnerable versions)
npm install

# Run in development mode
npm run dev

# Or build and run in production (also vulnerable)
npm run build
npm run start
```

The app will be available at `http://localhost:3000`.

## Structure

```
joeblog/
├── app/
│   ├── layout.jsx          # Root layout (Server Component)
│   ├── page.jsx            # Homepage — post list
│   ├── data.js             # Blog post data
│   ├── actions.js          # Server Actions (Flight protocol surface)
│   ├── globals.css         # Styles
│   └── blog/
│       └── [slug]/
│           ├── page.jsx        # Post page (Server Component)
│           └── CommentForm.jsx # Comment form (Client Component → Server Action)
├── next.config.mjs
├── package.json
└── README.md
```

## Remediation

To patch this application, upgrade to fixed versions:

```bash
npm install next@15.0.5 react@19.0.1 react-dom@19.0.1
```

Or use the latest stable releases:

```bash
npm install next@latest react@latest react-dom@latest
```
