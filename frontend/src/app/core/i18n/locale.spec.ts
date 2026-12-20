import { loadMessages, pickLocale } from "./locale";

describe("pickLocale", () => {
  it("uses en for an unknown browser language or stored value", () => {
    expect(pickLocale("", "fr-FR")).toBe("en");
    expect(pickLocale("locale=xx", "de")).toBe("en");
  });

  it("accepts a listed stored choice or browser language", () => {
    expect(pickLocale("a=1; locale=en", "fr")).toBe("en");
    expect(pickLocale("", "en-GB")).toBe("en");
  });
});

describe("loadMessages", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("fetches the locale file and applies its translations", async () => {
    const file = { translations: { "fake.id": "Fake text" } };
    const fetchStub = vi
      .fn()
      .mockResolvedValue({ json: () => Promise.resolve(file) });
    vi.stubGlobal("fetch", fetchStub);
    await loadMessages("xx");
    expect(fetchStub).toHaveBeenCalledWith("assets/i18n/xx.json");
    expect($localize`:@@fake.id:Source`).toBe("Fake text");
  });
});
