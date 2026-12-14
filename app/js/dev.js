// Local development detection. Developer tools (such as "Load demo data")
// appear only when the app is opened from this Mac's local preview server,
// never on the live GitHub Pages site.

const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isLocalDev(hostname = globalThis.location?.hostname) {
  return LOCAL_HOSTS.has(hostname);
}
