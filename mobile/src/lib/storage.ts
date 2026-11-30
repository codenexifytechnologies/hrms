import * as SecureStore from 'expo-secure-store';

/**
 * Small key/value store. On phones and tablets values live in the OS keychain / keystore (encrypted);
 * storage.web.ts is used instead in the browser preview.
 */
export const storage = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
