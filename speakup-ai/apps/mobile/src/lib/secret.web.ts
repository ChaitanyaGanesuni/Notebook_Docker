/** Browsers have no keychain. The page's content policy allows no third-party scripts, which is what protects this. */
export const secret = {
  get: async (key: string) => localStorage.getItem(`speakup:secret:${key}`),
  set: async (key: string, value: string) => localStorage.setItem(`speakup:secret:${key}`, value),
  remove: async (key: string) => localStorage.removeItem(`speakup:secret:${key}`),
};
