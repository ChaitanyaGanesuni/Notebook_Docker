import * as SecureStore from 'expo-secure-store';

/** The sign-in token lives in the Android Keystore or iOS Keychain. */
export const secret = {
  get: (key: string) => SecureStore.getItemAsync(key),
  set: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  remove: (key: string) => SecureStore.deleteItemAsync(key),
};
