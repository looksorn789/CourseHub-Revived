/**
 * Dark mode colors, read by tailwind.config.js.
 *
 * Every class listed here (bg-white, text-gray-700, border-green-200...) keeps
 * its normal color in light mode and switches to the one below in dark mode, so
 * components don't need `dark:` classes. Anything not listed is the same in both.
 *
 * Backgrounds and text are separate because they move in opposite directions:
 * a pale background gets darker while dark text gets lighter.
 */
const surface = "#242629"; // cards, header, menus

const bg = {
  white: surface,
  gray: { 50: "#2b2d31", 100: "#313438", 200: "#3b3e43", 300: "#4b4f55", 400: "#676c73" },
  green: { 50: "#29332d", 100: "#2d4035", 200: "#365042", 400: "#38885a", 500: "#2f8a54", 600: "#267c49", 700: "#1f693d", 800: "#1b5232" },
  red: { 50: "#3a2a2b", 100: "#4a3031", 500: "#c24f4f", 600: "#b84545", 700: "#a03a3a" },
  amber: { 50: "#353026", 100: "#483d28" },
  lime: { 100: "#3a4229" },
  blue: { 50: "#262b33" },
  purple: { 50: "#2b2932" },
  pink: { 50: "#30282d" },
};

const text = {
  white: "#eff1f2",
  gray: { 300: "#646970", 400: "#8d9299", 500: "#9ea3a9", 600: "#b0b4b9", 700: "#c8cbcf", 800: "#d7d9dc", 900: "#e3e5e7" },
  green: { 500: "#55b57d", 600: "#66c28c", 700: "#7dcd9e", 800: "#98dab3", 900: "#b2e4c7" },
  red: { 500: "#ec8080", 600: "#ee8a8a", 700: "#f19d9d", 800: "#f4b0b0" },
  amber: { 700: "#dcb069", 800: "#e4be82" },
  blue: { 500: "#7fabe6", 600: "#8bb4ea" },
};

const line = {
  white: surface,
  gray: { 100: "#323539", 200: "#3d4045", 300: "#50545a" },
  green: { 100: "#323c36", 200: "#3b4c42", 300: "#4a6654", 400: "#3f8f60", 500: "#43996a", 600: "#43996a", 700: "#3f8f60" },
  red: { 200: "#5c3b3c", 300: "#754748", 500: "#c25a5a" },
  amber: { 200: "#5c4e30" },
};

module.exports = { bg, text, line, surface };
