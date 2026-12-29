/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      // The same colors as the website. See apps/web/app/globals.css.
      colors: {
        river: { DEFAULT: "#12395b", deep: "#0b2840" },
        current: "#2f76ad",
        shallow: "#e4eff7",
        sand: "#f4c145",
        ink: "#13212c",
        muted: "#536471",
        line: "#cfdae2",
        field: "#8497a5",
        danger: "#b3261e",
        ok: "#17694a",
      },
    },
  },
};
