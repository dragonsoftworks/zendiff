/*
 * Lucide icons (https://lucide.dev), ISC License.
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT).
 * All other copyright (c) for Lucide are held by Lucide Contributors 2022.
 * Permission to use, copy, modify, and/or distribute this software for any purpose with or without
 * fee is hereby granted, provided that the above copyright notice and this permission notice appear
 * in all copies. THE SOFTWARE IS PROVIDED "AS IS" WITHOUT WARRANTY OF ANY KIND.
 * Source: https://github.com/lucide-icons/lucide/tree/main/icons (<name>.svg).
 * Inner elements only; viewBox 0 0 24 24, stroke style set in IconComponent.
 * "circle-alert" is the file circle-exclamation-point.svg (upstream rename).
 */
export interface IconElement {
  readonly tag: "path" | "circle" | "line" | "rect";
  readonly attrs: Readonly<Record<string, string>>;
}

export const ICONS = {
  "arrow-left": [
    { tag: "path", attrs: { d: "m12 19-7-7 7-7" } },
    { tag: "path", attrs: { d: "M19 12H5" } },
  ],
  check: [{ tag: "path", attrs: { d: "M20 6 9 17l-5-5" } }],
  "chevron-down": [{ tag: "path", attrs: { d: "m6 9 6 6 6-6" } }],
  "chevron-up": [{ tag: "path", attrs: { d: "m18 15-6-6-6 6" } }],
  "circle-alert": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "line", attrs: {} },
    { tag: "line", attrs: {} },
  ],
  "circle-check": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "m16 9-5.5 5.5L8 12" } },
  ],
  "circle-dashed": [
    { tag: "path", attrs: { d: "M10.1 2.182a10 10 0 0 1 3.8 0" } },
    { tag: "path", attrs: { d: "M13.9 21.818a10 10 0 0 1-3.8 0" } },
    { tag: "path", attrs: { d: "M17.609 3.721a10 10 0 0 1 2.69 2.7" } },
    { tag: "path", attrs: { d: "M2.182 13.9a10 10 0 0 1 0-3.8" } },
    { tag: "path", attrs: { d: "M20.279 17.609a10 10 0 0 1-2.7 2.69" } },
    { tag: "path", attrs: { d: "M21.818 10.1a10 10 0 0 1 0 3.8" } },
    { tag: "path", attrs: { d: "M3.721 6.391a10 10 0 0 1 2.7-2.69" } },
    { tag: "path", attrs: { d: "M6.391 20.279a10 10 0 0 1-2.69-2.7" } },
  ],
  "circle-x": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "m15 9-6 6" } },
    { tag: "path", attrs: { d: "m9 9 6 6" } },
  ],
  clock: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "M12 6v6l4 2" } },
  ],
  copy: [
    {
      tag: "rect",
      attrs: { width: "14", height: "14", x: "8", y: "8", rx: "2", ry: "2" },
    },
    {
      tag: "path",
      attrs: { d: "M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" },
    },
  ],
  "external-link": [
    { tag: "path", attrs: { d: "M15 3h6v6" } },
    { tag: "path", attrs: { d: "M10 14 21 3" } },
    {
      tag: "path",
      attrs: { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" },
    },
  ],
  "eye-off": [
    {
      tag: "path",
      attrs: {
        d: "M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.8 10.8 0 0 1-1.444 2.49",
      },
    },
    { tag: "path", attrs: { d: "M14.084 14.158a3 3 0 0 1-4.242-4.242" } },
    {
      tag: "path",
      attrs: {
        d: "M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143",
      },
    },
    { tag: "path", attrs: { d: "m2 2 20 20" } },
  ],
  eye: [
    {
      tag: "path",
      attrs: {
        d: "M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",
      },
    },
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "3" } },
  ],
  "file-diff": [
    {
      tag: "path",
      attrs: {
        d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      },
    },
    { tag: "path", attrs: { d: "M9 10h6" } },
    { tag: "path", attrs: { d: "M12 13V7" } },
    { tag: "path", attrs: { d: "M9 17h6" } },
  ],
  "file-minus": [
    {
      tag: "path",
      attrs: {
        d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      },
    },
    { tag: "path", attrs: { d: "M14 2v4a2 2 0 0 0 2 2h4" } },
    { tag: "path", attrs: { d: "M9 15h6" } },
  ],
  "file-plus": [
    {
      tag: "path",
      attrs: {
        d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      },
    },
    { tag: "path", attrs: { d: "M14 2v4a2 2 0 0 0 2 2h4" } },
    { tag: "path", attrs: { d: "M9 15h6" } },
    { tag: "path", attrs: { d: "M12 18v-6" } },
  ],
  "file-symlink": [
    { tag: "path", attrs: { d: "m10 18 3-3-3-3" } },
    { tag: "path", attrs: { d: "M14 2v4a2 2 0 0 0 2 2h4" } },
    {
      tag: "path",
      attrs: {
        d: "M4 11V4a2 2 0 0 1 2-2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h7",
      },
    },
  ],
  file: [
    {
      tag: "path",
      attrs: {
        d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      },
    },
    { tag: "path", attrs: { d: "M14 2v4a2 2 0 0 0 2 2h4" } },
  ],
  "git-compare": [
    { tag: "circle", attrs: { cx: "18", cy: "18", r: "3" } },
    { tag: "circle", attrs: { cx: "6", cy: "6", r: "3" } },
    { tag: "path", attrs: { d: "M13 6h3a2 2 0 0 1 2 2v7" } },
    { tag: "path", attrs: { d: "M11 18H8a2 2 0 0 1-2-2V9" } },
  ],
  "message-square": [
    {
      tag: "path",
      attrs: {
        d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",
      },
    },
  ],
  moon: [
    {
      tag: "path",
      attrs: {
        d: "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401",
      },
    },
  ],
  "panel-left-close": [
    {
      tag: "rect",
      attrs: { width: "18", height: "18", x: "3", y: "3", rx: "2" },
    },
    { tag: "path", attrs: { d: "M9 3v18" } },
    { tag: "path", attrs: { d: "m16 15-3-3 3-3" } },
  ],
  "panel-left-open": [
    {
      tag: "rect",
      attrs: { width: "18", height: "18", x: "3", y: "3", rx: "2" },
    },
    { tag: "path", attrs: { d: "M9 3v18" } },
    { tag: "path", attrs: { d: "m14 9 3 3-3 3" } },
  ],
  pencil: [
    {
      tag: "path",
      attrs: {
        d: "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z",
      },
    },
    { tag: "path", attrs: { d: "m15 5 4 4" } },
  ],
  plug: [
    { tag: "path", attrs: { d: "M12 22v-5" } },
    { tag: "path", attrs: { d: "M15 8V2" } },
    {
      tag: "path",
      attrs: {
        d: "M17 8a1 1 0 0 1 1 1v4a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1z",
      },
    },
    { tag: "path", attrs: { d: "M9 8V2" } },
  ],
  "refresh-cw": [
    {
      tag: "path",
      attrs: { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" },
    },
    { tag: "path", attrs: { d: "M21 3v5h-5" } },
    {
      tag: "path",
      attrs: { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" },
    },
    { tag: "path", attrs: { d: "M8 16H3v5" } },
  ],
  search: [
    { tag: "path", attrs: { d: "m21 21-4.34-4.34" } },
    { tag: "circle", attrs: { cx: "11", cy: "11", r: "8" } },
  ],
  sun: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "4" } },
    { tag: "path", attrs: { d: "M12 2v2" } },
    { tag: "path", attrs: { d: "M12 20v2" } },
    { tag: "path", attrs: { d: "m4.93 4.93 1.41 1.41" } },
    { tag: "path", attrs: { d: "m17.66 17.66 1.41 1.41" } },
    { tag: "path", attrs: { d: "M2 12h2" } },
    { tag: "path", attrs: { d: "M20 12h2" } },
    { tag: "path", attrs: { d: "m6.34 17.66-1.41 1.41" } },
    { tag: "path", attrs: { d: "m19.07 4.93-1.41 1.41" } },
  ],
  "triangle-alert": [
    {
      tag: "path",
      attrs: {
        d: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",
      },
    },
    { tag: "path", attrs: { d: "M12 9v4" } },
    { tag: "path", attrs: { d: "M12 17h.01" } },
  ],
  users: [
    { tag: "path", attrs: { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" } },
    { tag: "path", attrs: { d: "M16 3.128a4 4 0 0 1 0 7.744" } },
    { tag: "path", attrs: { d: "M22 21v-2a4 4 0 0 0-3-3.87" } },
    { tag: "circle", attrs: { cx: "9", cy: "7", r: "4" } },
  ],
} as const satisfies Record<string, readonly IconElement[]>;

export type IconName = keyof typeof ICONS;
