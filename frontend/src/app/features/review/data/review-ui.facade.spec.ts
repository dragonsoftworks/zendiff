import {
  AnchorKind,
  ChangeKind,
  ContentStatus,
  FileClass,
  ThreadScope,
  ThreadStatus,
} from "./review-ui.facade";

describe("review-ui facade", () => {
  it("re-exports the review models used by the UI", () => {
    expect(ThreadScope.Active).toBe("active");
    expect(ThreadStatus.OPEN).toBe("open");
    expect(ChangeKind.MODIFY).toBe("modify");
    expect(FileClass.App).toBe("app");
    expect(AnchorKind.LINE).toBe("line");
    expect(ContentStatus.Ready).toBe("ready");
  });
});
