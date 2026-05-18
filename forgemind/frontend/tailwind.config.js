/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        mono: ["'JetBrains Mono'", "monospace"],
        display: ["'Space Grotesk'", "sans-serif"],
        body: ["'DM Sans'", "sans-serif"],
      },
      colors: {
        forge: {
          bg: "#080c10",
          surface: "#0d1117",
          border: "#1c2333",
          muted: "#1a2235",
          accent: "#00d4ff",
          "accent-dim": "#00d4ff22",
          orange: "#ff6b2b",
          green: "#00ff88",
          red: "#ff4455",
          yellow: "#ffcc00",
          text: "#c9d1d9",
          "text-muted": "#6e7681",
        },
      },
      animation: {
        "pulse-slow": "pulse 3s ease-in-out infinite",
        "glow": "glow 2s ease-in-out infinite alternate",
        "scan": "scan 3s linear infinite",
        "fadeIn": "fadeIn 0.3s ease-out",
        "slideUp": "slideUp 0.3s ease-out",
      },
      keyframes: {
        glow: {
          from: { boxShadow: "0 0 5px #00d4ff33" },
          to: { boxShadow: "0 0 20px #00d4ff66, 0 0 40px #00d4ff22" },
        },
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100vh)" },
        },
        fadeIn: {
          from: { opacity: 0 },
          to: { opacity: 1 },
        },
        slideUp: {
          from: { opacity: 0, transform: "translateY(8px)" },
          to: { opacity: 1, transform: "translateY(0)" },
        },
      },
    },
  },
  plugins: [],
};
