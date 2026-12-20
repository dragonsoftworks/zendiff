import { desktop } from "./dsw.desktop.eslint.js";

export default [
  { ignores: ["src/app/api/**", "dist/**", ".angular/**", "coverage/**"] },
  ...desktop({ guard: "firstRunConnectionGuard", target: "welcome" }),
  // Project rules go here.
];
