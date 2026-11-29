// Native: the phone's text size comes from useWindowDimensions().fontScale
// (it updates when the setting changes), so there is nothing to read here.
export function webSystemTextScale(): number | null {
  return null;
}
