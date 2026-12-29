/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // The same colors as the website. The ones set by a variable change once someone is in: see lib/theme.ts.
      colors: {
        page: "var(--page)",
        raised: "var(--raised)",
        off: "var(--off)",
        brand: "var(--brand)",
        onbrand: "var(--onbrand)",
        shallow: "var(--shallow)",
        ink: "var(--ink)",
        muted: "var(--muted)",
        line: "var(--line)",
        field: "var(--field)",
        danger: "var(--danger)",
      },
      fontWeight: { semibold: "500", bold: "600" },
      borderRadius: { lg: "6px", "2xl": "8px", "3xl": "12px" },
    },
  },
};
