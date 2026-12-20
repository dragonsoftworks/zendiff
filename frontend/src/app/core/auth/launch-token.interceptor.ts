import type { HttpInterceptorFn } from "@angular/common/http";

declare global {
  interface Window {
    // Set by the Tauri shell's initialization script; absent under ng serve (the dev proxy adds the header).
    __APP_TOKEN__?: string;
  }
}

function isApiUrl(url: string): boolean {
  return (
    url === "/api" ||
    url.startsWith("/api/") ||
    url.startsWith("/api?") ||
    url.startsWith("/api#")
  );
}

/** Adds the launch token to same-origin API calls; nothing else ever sees it. */
export const launchTokenInterceptor: HttpInterceptorFn = (req, next) => {
  const token = window.__APP_TOKEN__;
  if (!token || !isApiUrl(req.url)) return next(req);
  return next(req.clone({ setHeaders: { "X-App-Token": token } }));
};
