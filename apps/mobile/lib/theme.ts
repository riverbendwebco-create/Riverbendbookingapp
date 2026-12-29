import { vars } from "nativewind";
import { useSession } from "./session";

/** Customers get the dark look from the logo, like the website. The owner tools stay light for reading a busy day. */
const DARK = { page: "#02142a", shallow: "#0a2443", raised: "#12345d", line: "#1f426b", field: "#3d6491", ink: "#f3f8fd", muted: "#a3bad1", off: "#7189a3", brand: "#63c0fa", onbrand: "#02142a" };
const LIGHT: typeof DARK = { page: "#ffffff", shallow: "#e4eff7", raised: "#d3e4f0", line: "#cfdae2", field: "#8497a5", ink: "#13212c", muted: "#536471", off: "#77868f", brand: "#12395b", onbrand: "#ffffff" };
const toVars = (colors: typeof DARK) => vars(Object.fromEntries(Object.entries(colors).map(([k, v]) => [`--${k}`, v])));
export const THEMES = { book: { colors: DARK, style: toVars(DARK) }, owner: { colors: LIGHT, style: toVars(LIGHT) } };

/** For the few parts that take a color instead of a class name. */
export const useColors = () => THEMES[useSession().mode].colors;
