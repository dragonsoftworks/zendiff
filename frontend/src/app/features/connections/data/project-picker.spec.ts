import {
  filterProjects,
  MAX_PROJECT_OPTIONS,
  sameServer,
} from "./project-picker";

const projects = [
  { id: "1", name: "Api" },
  { id: "2", name: "Billing Portal" },
];

describe("filterProjects", () => {
  it("lists all while blank, in the given order", () => {
    expect(filterProjects(projects, " ")).toEqual(projects);
  });

  it("filters fuzzily", () => {
    expect(filterProjects(projects, "portal")).toEqual([projects[1]]);
  });

  it("caps the options", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({
      id: String(i),
      name: `p${i}`,
    }));
    expect(filterProjects(many, "")).toHaveLength(MAX_PROJECT_OPTIONS);
  });
});

describe("sameServer", () => {
  it("ignores spaces and trailing slashes", () => {
    expect(sameServer(" https://a.example/o/ ", "https://a.example/o")).toBe(
      true,
    );
  });

  it("tells other servers apart and never matches blanks", () => {
    expect(sameServer("https://a.example/o", "https://a.example/p")).toBe(
      false,
    );
    expect(sameServer("", "")).toBe(false);
  });
});
