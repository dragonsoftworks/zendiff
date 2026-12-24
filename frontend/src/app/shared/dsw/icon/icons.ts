// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-210-g957ce765; rerun bin/preset.
/*
 * Lucide icons (https://lucide.dev), ISC License.
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT).
 * All other copyright (c) for Lucide are held by Lucide Contributors 2022.
 * Permission to use, copy, modify, and/or distribute this software for any purpose with or without
 * fee is hereby granted, provided that the above copyright notice and this permission notice appear
 * in all copies. THE SOFTWARE IS PROVIDED "AS IS" WITHOUT WARRANTY OF ANY KIND.
 * Pinned Lucide version: 1.96.0 (https://github.com/lucide-icons/lucide/releases/tag/1.96.0).
 * Source: https://github.com/lucide-icons/lucide/tree/1.96.0/icons (<name>.svg). The filled
 * "brand-*" marks are the logos of simple-icons 16.41.0 (CC0-1.0), LinkedIn's and X's (bolder) from earlier releases of it. Inner elements only; viewBox 0 0 24 24, stroke style set
 * in IconComponent. "circle-alert" is the file circle-exclamation-point.svg (upstream rename).
 */
import { InjectionToken, type Provider } from "@angular/core";

/** One element inside the 24x24 icon box; the attributes are the SVG ones of that element. */
export interface DswIconElement {
  readonly tag: "path" | "circle" | "line" | "rect";
  /** A logo: a shape filled to the edges of the 24x24 box, drawn in the 20x20 the outline icons take. Paths only. */
  readonly filled?: true;
  readonly attrs: Readonly<Record<string, string>>;
}

/** Icons by name: the kit's set, or an app's extra set given with provideDswIcons(). */
export type DswIconSet = Readonly<Record<string, readonly DswIconElement[]>>;

const KIT_ICONS = {
  "arrow-left": [
    { tag: "path", attrs: { d: "m12 19-7-7 7-7" } },
    { tag: "path", attrs: { d: "M19 12H5" } },
  ],
  bold: [
    {
      tag: "path",
      attrs: {
        d: "M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8",
      },
    },
  ],
  "brand-github": [
    {
      tag: "path",
      filled: true,
      attrs: {
        d: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
      },
    },
  ],
  "brand-linkedin": [
    {
      tag: "path",
      filled: true,
      attrs: {
        d: "M20.447 20.452h-3.554v-5.569c0-1.327-.027-3.037-1.849-3.037-1.851 0-2.132 1.445-2.132 2.939v5.667H9.358V9h3.414v1.561h.049c.476-.899 1.637-1.849 3.37-1.849 3.602 0 4.267 2.368 4.267 5.455v6.285zM5.337 7.433a2.062 2.062 0 1 1 0-4.124 2.062 2.062 0 0 1 0 4.124zM7.119 20.452H3.554V9h3.565v11.452zM22.225 0H1.771C.792 0 0 .771 0 1.723v20.549C0 23.229.792 24 1.771 24h20.451C23.2 24 24 23.229 24 22.271V1.723C24 .771 23.2 0 22.222 0z",
      },
    },
  ],
  "brand-rss": [
    {
      tag: "path",
      filled: true,
      attrs: {
        d: "M19.199 24C19.199 13.467 10.533 4.8 0 4.8V0c13.165 0 24 10.835 24 24h-4.801zM3.291 17.415c1.814 0 3.293 1.479 3.293 3.295 0 1.813-1.485 3.29-3.301 3.29C1.47 24 0 22.526 0 20.71s1.475-3.294 3.291-3.295zM15.909 24h-4.665c0-6.169-5.075-11.245-11.244-11.245V8.09c8.727 0 15.909 7.184 15.909 15.91z",
      },
    },
  ],
  "brand-x": [
    {
      tag: "path",
      filled: true,
      attrs: {
        d: "M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z",
      },
    },
  ],
  "brand-youtube": [
    {
      tag: "path",
      filled: true,
      attrs: {
        d: "M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z",
      },
    },
  ],
  calendar: [
    { tag: "path", attrs: { d: "M8 2v3" } },
    { tag: "path", attrs: { d: "M16 2v3" } },
    {
      tag: "rect",
      attrs: { x: "3", y: "3", width: "18", height: "18", rx: "2" },
    },
    { tag: "path", attrs: { d: "M3 9h18" } },
  ],
  captions: [
    {
      tag: "path",
      attrs: {
        d: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
      },
    },
    { tag: "path", attrs: { d: "M7 15h4" } },
    { tag: "path", attrs: { d: "M15 15h2" } },
    { tag: "path", attrs: { d: "M7 11h2" } },
    { tag: "path", attrs: { d: "M13 11h4" } },
  ],
  check: [{ tag: "path", attrs: { d: "M20 6 9 17l-5-5" } }],
  "chevron-down": [{ tag: "path", attrs: { d: "m6 9 6 6 6-6" } }],
  "chevron-left": [{ tag: "path", attrs: { d: "m15 18-6-6 6-6" } }],
  "chevron-right": [{ tag: "path", attrs: { d: "m9 18 6-6-6-6" } }],
  "chevron-up": [{ tag: "path", attrs: { d: "m18 15-6-6-6 6" } }],
  "circle-alert": [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "line", attrs: { x1: "12", x2: "12", y1: "8", y2: "12" } },
    { tag: "line", attrs: { x1: "12", x2: "12.01", y1: "16", y2: "16" } },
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
  code: [
    { tag: "path", attrs: { d: "m16 18 6-6-6-6" } },
    { tag: "path", attrs: { d: "m8 6-6 6 6 6" } },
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
  ellipsis: [
    { tag: "path", attrs: { d: "M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M18 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M4 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
  ],
  "ellipsis-vertical": [
    { tag: "path", attrs: { d: "M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M11 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M11 19a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
  ],
  "external-link": [
    { tag: "path", attrs: { d: "M15 3h6v6" } },
    { tag: "path", attrs: { d: "M10 14 21 3" } },
    {
      tag: "path",
      attrs: { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" },
    },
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
  file: [
    {
      tag: "path",
      attrs: {
        d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z",
      },
    },
    { tag: "path", attrs: { d: "M14 2v4a2 2 0 0 0 2 2h4" } },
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
  "git-compare": [
    { tag: "circle", attrs: { cx: "18", cy: "18", r: "3" } },
    { tag: "circle", attrs: { cx: "6", cy: "6", r: "3" } },
    { tag: "path", attrs: { d: "M13 6h3a2 2 0 0 1 2 2v7" } },
    { tag: "path", attrs: { d: "M11 18H8a2 2 0 0 1-2-2V9" } },
  ],
  "grip-vertical": [
    { tag: "path", attrs: { d: "M8 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M8 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M8 19a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M14 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M14 5a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
    { tag: "path", attrs: { d: "M14 19a1 1 0 1 0 2 0a1 1 0 1 0-2 0" } },
  ],
  heading: [
    { tag: "path", attrs: { d: "M6 12h12" } },
    { tag: "path", attrs: { d: "M6 20V4" } },
    { tag: "path", attrs: { d: "M18 20V4" } },
  ],
  image: [
    {
      tag: "path",
      attrs: {
        d: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",
      },
    },
    { tag: "path", attrs: { d: "M7 9a2 2 0 1 0 4 0a2 2 0 1 0-4 0" } },
    { tag: "path", attrs: { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" } },
  ],
  info: [
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "10" } },
    { tag: "path", attrs: { d: "M12 16v-4" } },
    { tag: "path", attrs: { d: "M12 8h.01" } },
  ],
  italic: [
    { tag: "path", attrs: { d: "M19 4h-9" } },
    { tag: "path", attrs: { d: "M14 20H5" } },
    { tag: "path", attrs: { d: "M15 4 9 20" } },
  ],
  keyboard: [
    { tag: "path", attrs: { d: "M2 6h20v12H2z" } },
    {
      tag: "path",
      attrs: { d: "M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" },
    },
  ],
  link: [
    {
      tag: "path",
      attrs: {
        d: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71",
      },
    },
    {
      tag: "path",
      attrs: {
        d: "M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
      },
    },
  ],
  list: [
    { tag: "path", attrs: { d: "M8 6h13" } },
    { tag: "path", attrs: { d: "M8 12h13" } },
    { tag: "path", attrs: { d: "M8 18h13" } },
    { tag: "path", attrs: { d: "M3 6h.01" } },
    { tag: "path", attrs: { d: "M3 12h.01" } },
    { tag: "path", attrs: { d: "M3 18h.01" } },
  ],
  "list-ordered": [
    { tag: "path", attrs: { d: "M11 5h10" } },
    { tag: "path", attrs: { d: "M11 12h10" } },
    { tag: "path", attrs: { d: "M11 19h10" } },
    { tag: "path", attrs: { d: "M4 4h1v5" } },
    { tag: "path", attrs: { d: "M4 9h2" } },
    { tag: "path", attrs: { d: "M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" } },
  ],
  mail: [
    {
      tag: "path",
      attrs: {
        d: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
      },
    },
    { tag: "path", attrs: { d: "m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" } },
  ],
  maximize: [
    { tag: "path", attrs: { d: "M15 3h6v6" } },
    { tag: "path", attrs: { d: "M9 21H3v-6" } },
    { tag: "path", attrs: { d: "M21 3l-7 7" } },
    { tag: "path", attrs: { d: "M3 21l7-7" } },
  ],
  menu: [
    { tag: "path", attrs: { d: "M4 6h16" } },
    { tag: "path", attrs: { d: "M4 12h16" } },
    { tag: "path", attrs: { d: "M4 18h16" } },
  ],
  "message-square": [
    {
      tag: "path",
      attrs: {
        d: "M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z",
      },
    },
  ],
  minimize: [
    { tag: "path", attrs: { d: "M4 14h6v6" } },
    { tag: "path", attrs: { d: "M20 10h-6V4" } },
    { tag: "path", attrs: { d: "M14 10l7-7" } },
    { tag: "path", attrs: { d: "M3 21l7-7" } },
  ],
  monitor: [
    {
      tag: "rect",
      attrs: { width: "20", height: "14", x: "2", y: "3", rx: "2" },
    },
    { tag: "line", attrs: { x1: "8", x2: "16", y1: "21", y2: "21" } },
    { tag: "line", attrs: { x1: "12", x2: "12", y1: "17", y2: "21" } },
  ],
  moon: [
    {
      tag: "path",
      attrs: {
        d: "M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401",
      },
    },
  ],
  "panel-left": [
    { tag: "path", attrs: { d: "M3 3h18v18H3z" } },
    { tag: "path", attrs: { d: "M9 3v18" } },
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
  plus: [
    { tag: "path", attrs: { d: "M5 12h14" } },
    { tag: "path", attrs: { d: "M12 5v14" } },
  ],
  quote: [
    {
      tag: "path",
      attrs: {
        d: "M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z",
      },
    },
    {
      tag: "path",
      attrs: {
        d: "M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z",
      },
    },
  ],
  redo: [
    { tag: "path", attrs: { d: "m15 14 5-5-5-5" } },
    {
      tag: "path",
      attrs: { d: "M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" },
    },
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
  strikethrough: [
    { tag: "path", attrs: { d: "M16 4H9a3 3 0 0 0-2.83 4" } },
    { tag: "path", attrs: { d: "M14 12a4 4 0 0 1 0 8H6" } },
    { tag: "path", attrs: { d: "M4 12h16" } },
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
  undo: [
    { tag: "path", attrs: { d: "M9 14 4 9l5-5" } },
    {
      tag: "path",
      attrs: { d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" },
    },
  ],
  "undo-2": [
    { tag: "path", attrs: { d: "M9 14 4 9l5-5" } },
    {
      tag: "path",
      attrs: { d: "M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11" },
    },
  ],
  upload: [
    { tag: "path", attrs: { d: "M12 3v12" } },
    { tag: "path", attrs: { d: "m17 8-5-5-5 5" } },
    { tag: "path", attrs: { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" } },
  ],
  user: [
    { tag: "path", attrs: { d: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" } },
    { tag: "path", attrs: { d: "M8 7a4 4 0 1 0 8 0a4 4 0 1 0-8 0" } },
  ],
  users: [
    { tag: "path", attrs: { d: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" } },
    { tag: "path", attrs: { d: "M16 3.128a4 4 0 0 1 0 7.744" } },
    { tag: "path", attrs: { d: "M22 21v-2a4 4 0 0 0-3-3.87" } },
    { tag: "circle", attrs: { cx: "9", cy: "7", r: "4" } },
  ],
  video: [
    {
      tag: "path",
      attrs: {
        d: "M4 6h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z",
      },
    },
    {
      tag: "path",
      attrs: {
        d: "m16 10.5 5.248-3.062a.5.5 0 0 1 .752.432v8.26a.5.5 0 0 1-.777.416L16 13",
      },
    },
  ],
  x: [
    { tag: "path", attrs: { d: "M18 6 6 18" } },
    { tag: "path", attrs: { d: "m6 6 12 12" } },
  ],
} satisfies DswIconSet;

/**
 * The names every icon input takes: the kit's, and those an app adds for its own set (`APP_ICONS`, given with
 * provideDswIcons()):
 *
 *     declare module "../shared/dsw/icon/icons" {
 *       interface DswIconNames extends Record<keyof typeof APP_ICONS, true> {}
 *     }
 */
export interface DswIconNames extends Record<keyof typeof KIT_ICONS, true> {}
export type DswIconName = keyof DswIconNames;

export const DSW_KIT_ICONS: DswIconSet = KIT_ICONS;

/** App-specific icons, added to the kit's set (an app icon with a kit name replaces the kit's). */
export const DSW_ICONS = new InjectionToken<readonly DswIconSet[]>("DSW_ICONS");

/** Adds app icons, e.g. `providers: [provideDswIcons({ logo: [{ tag: "path", attrs: { d: "..." } }] })]`. */
export function provideDswIcons(icons: DswIconSet): Provider {
  return { provide: DSW_ICONS, useValue: icons, multi: true };
}
