/** A `ConnectionSwitcher` stand-in for shell specs: no connections, no error, revision 0; override what a test needs. */
export function shellSwitcherStub(overrides: Record<string, unknown> = {}) {
  return {
    items: () => [],
    activeName: () => "",
    error: () => undefined,
    revision: () => 0,
    ...overrides,
  };
}
