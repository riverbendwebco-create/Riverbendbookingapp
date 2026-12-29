/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // The same colors as the website. The ones set by a variable change between the customer and owner sides: see lib/theme.ts.
      colors: {
        page: "var(--page)",
        raised: "var(--raised)",
        off: "var(--off)",
        brand: "var(--brand)",
        onbrand: "var(--onbrand)",
        current: "#2f76ad",
        shallow: "var(--shallow)",
        sand: "#f4c145",
        ink: "var(--ink)",
        muted: "var(--muted)",
        line: "var(--line)",
        field: "var(--field)",
        danger: "#b3261e",
        ok: "#17694a",
      },
    },
  },
};
