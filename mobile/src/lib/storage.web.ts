/**
 * Browser preview only: expo-secure-store has no web implementation. sessionStorage keeps tokens for this tab only
 * (closing the tab signs out), which is the safer choice in a browser.
 */
function area(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export const storage = {
  get: async (key: string) => area()?.getItem(key) ?? null,
  set: async (key: string, value: string) => {
    area()?.setItem(key, value);
  },
  remove: async (key: string) => {
    area()?.removeItem(key);
  },
};
