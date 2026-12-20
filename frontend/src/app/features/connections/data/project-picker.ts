import { fuzzyRank } from "../../../shared/util/fuzzy";
import type { ProjectResponse } from "./connections.facade";

/** The most options the picker lists at once. */
export const MAX_PROJECT_OPTIONS = 50;

/** The project whose name is the typed text, ignoring case and outer spaces. */
export function matchProject(
  projects: readonly ProjectResponse[],
  text: string,
): ProjectResponse | undefined {
  const key = text.trim().toLowerCase();
  if (key === "") return undefined;
  return projects.find((p) => p.name.toLowerCase() === key);
}

/** Projects matching what is typed, best match first; all of them (capped) while the field is blank or names a project. */
export function filterProjects(
  projects: readonly ProjectResponse[],
  text: string,
): ProjectResponse[] {
  if (text.trim() === "" || matchProject(projects, text) !== undefined)
    return projects.slice(0, MAX_PROJECT_OPTIONS);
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
