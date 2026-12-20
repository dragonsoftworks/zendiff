import { fuzzyRank } from "../../../shared/util/fuzzy";
import type { ProjectResponse } from "./connections.facade";

/** The most options the picker lists at once. */
export const MAX_PROJECT_OPTIONS = 50;

/** Projects matching what is typed, best match first; all of them (capped) while the field is blank. */
export function filterProjects(
  projects: readonly ProjectResponse[],
  text: string,
): ProjectResponse[] {
  if (text.trim() === "") return projects.slice(0, MAX_PROJECT_OPTIONS);
  const ranked = fuzzyRank(
    projects.map((p) => p.name),
    text,
  );
  const out: ProjectResponse[] = [];
  for (const index of ranked.slice(0, MAX_PROJECT_OPTIONS)) {
    const project = projects[index];
    if (project !== undefined) out.push(project);
  }
  return out;
}

/** Whether two server URLs are the same to the backend: trimmed, trailing slashes ignored, nothing else. */
export function sameServer(a: string, b: string): boolean {
  const key = (url: string) => url.trim().replace(/\/+$/, "");
  return key(a) !== "" && key(a) === key(b);
}
