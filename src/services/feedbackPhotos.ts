// Native builds don't ship (the app is a website and its home-screen
// install); feedbackPhotos.web.ts is the real one. These keep native
// typechecks and tests working.
export const photoMaxSide = 1600;
export const photoMaxBytes = 2 * 1024 * 1024;
export type PreparedPhoto = { blob: Blob; url: string };
const unavailable = () =>
  Promise.reject(new Error("Photos can be added in the web app."));
export const pickPhotos = (_camera: boolean, _max: number): Promise<File[]> =>
  Promise.resolve([]);
export function fitSize(width: number, height: number, max = photoMaxSide) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}
export const preparePhoto = (_file: File): Promise<PreparedPhoto> =>
  unavailable();
export const currentLocation = (): Promise<{ lat: number; lng: number }> =>
  Promise.reject(new Error("Location is available in the web app."));
