/** Native builds need no web setup. See webApp.web.ts. */
export function setupWebApp() {}
/** Native builds set their status bar with expo-status-bar. */
export function syncWebChrome(
  _headerColor: string,
  _dark: boolean,
  _installedTop?: string,
  _pageColor?: string,
) {}
export function setScrolledTop(_scrolled: boolean) {}
export function pageColorTop(_pageColor: string) {
  return () => {};
}
export function tabBarBehind(_color: string | null) {
  return () => {};
}
