// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
// A recorded API response (specs-use-recorded-api-responses): the backend tests write src/testing/recorded/<operationId>[.<case>].json
// from the real controller, so a spec sees the shape the API sends. Import the file and type it here:
//   import tree from "../../../../testing/recorded/getPageTree.json";
//   const nodes = recorded<TreeNodeResponse[]>(tree);
//   const page = { ...recorded<PageResponse>(detail), title: "Draft" };
// Each call returns a fresh deep copy, so a test that changes it leaves the next test's copy intact.
export function recorded<T>(json: object): T {
  const copy: T = JSON.parse(JSON.stringify(json));
  return copy;
}
