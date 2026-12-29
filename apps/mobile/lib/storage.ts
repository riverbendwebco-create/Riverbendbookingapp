import * as SecureStore from "expo-secure-store";

/** The phone's keychain. Readable only while the phone is unlocked, and never copied to another phone. */
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const load = (key: string) => SecureStore.getItemAsync(key, options);
export const save = (key: string, value: string | null) =>
  value === null ? SecureStore.deleteItemAsync(key, options) : SecureStore.setItemAsync(key, value, options);
