import dsw from "./dsw.desktop.eslint.js";

export default [
  { ignores: ["src/app/api/**", "dist/**", ".angular/**", "coverage/**"] },
  ...dsw,
  // Project rules go here.
];
