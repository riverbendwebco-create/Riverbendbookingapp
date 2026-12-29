import { vars } from "nativewind";
import { useSession } from "./session";

/** Black and white, like the website: black until someone is in, white after that. */
const NIGHT = { page: "#000000", shallow: "#1a1a1a", raised: "#2a2a2a", line: "#3a3a3a", field: "#8a8a8a", ink: "#ffffff", muted: "#b0b0b0", off: "#8c8c8c", brand: "#ffffff", onbrand: "#000000", danger: "#ffb4ab" };
const DAY: typeof NIGHT = { page: "#ffffff", shallow: "#f5f5f5", raised: "#ebebeb", line: "#e3e3e3", field: "#8a8a8a", ink: "#0a0a0a", muted: "#5e5e5e", off: "#6b6b6b", brand: "#0a0a0a", onbrand: "#ffffff", danger: "#b3261e" };
const theme = (colors: typeof NIGHT) => ({ colors, style: vars(Object.fromEntries(Object.entries(colors).map(([k, v]) => [`--${k}`, v]))) });
const THEMES = { night: theme(NIGHT), day: theme(DAY) };

export const useTheme = () => THEMES[useSession().me ? "day" : "night"];
/** For the few parts that take a color instead of a class name. */
export const useColors = () => useTheme().colors;
