/** Only for looking at the app in a browser during development. The app ships on phones. */
export const load = async (key: string) => sessionStorage.getItem(key);
export const save = async (key: string, value: string | null) => (value === null ? sessionStorage.removeItem(key) : sessionStorage.setItem(key, value));
