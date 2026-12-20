import {
  filterProjects,
  matchProject,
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

describe("matchProject and the match-all rule", () => {
  const projects = [
    { id: "1", name: "Customer Portal" },
    { id: "2", name: "Api" },
  ];
  it("matches the exact name ignoring case and outer spaces", () => {
    expect(matchProject(projects, " customer portal ")?.id).toBe("1");
    expect(matchProject(projects, "customer")).toBeUndefined();
  });
  it("lists all projects while the text names one", () => {
    expect(filterProjects(projects, "api")).toHaveLength(2);
  });
});
