/** Set in every webview by the intranet desktop build before settings are registered. */
export function usesIntranetUpdates(): boolean {
  return Reflect.get(globalThis, "__OPENIDEA_INTRANET_UPDATES__") === true;
}
