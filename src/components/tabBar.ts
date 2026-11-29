/**
 * Height of the phone tab bar: 8 px above the icons, the icon pill and label
 * (about 50 px), and the home-indicator inset below (at least 8 px), so the
 * labels sit near the bottom edge instead of floating above empty space.
 */
export const tabBarContent = 58;
export function tabBarHeight(bottomInset: number) {
  return tabBarContent + Math.max(bottomInset, 8);
}
