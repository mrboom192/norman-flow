// Feedback photos and location in the browser (the app ships as a website
// and its home-screen install). Photos are drawn onto a canvas and saved as a
// new JPEG, at most 1600px on the long side and under 2 MB: re-encoding keeps
// only the pixels, so the photo's metadata (EXIF: GPS position, camera,
// time) is removed. The browser applies the photo's rotation before drawing.

export const photoMaxSide = 1600;
export const photoMaxBytes = 2 * 1024 * 1024;

export type PreparedPhoto = { blob: Blob; url: string };

/** Opens the camera (`camera`) or the photo library, and returns the files chosen. */
export function pickPhotos(camera: boolean, max: number): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = !camera && max > 1;
    if (camera) input.setAttribute("capture", "environment");
    input.style.display = "none";
    input.addEventListener("change", () => {
      resolve(Array.from(input.files ?? []).slice(0, max));
      input.remove();
    });
    input.addEventListener("cancel", () => {
      resolve([]);
      input.remove();
    });
    document.body.append(input);
    input.click();
  });
}

/** The size to draw at: the long side at most `max`, never enlarged. */
export function fitSize(width: number, height: number, max = photoMaxSide) {
  const scale = Math.min(1, max / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

async function decode(file: Blob) {
  if (typeof createImageBitmap === "function")
    return createImageBitmap(file, { imageOrientation: "from-image" });
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** A resized JPEG with no metadata, under 2 MB, and a preview link. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!file.type.startsWith("image/"))
    throw new Error("Only photos can be added.");
  const image = await decode(file);
  let { width, height } = fitSize(image.width, image.height);
  for (let attempt = 0; attempt < 6; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")!.drawImage(image, 0, 0, width, height);
    for (const quality of [0.85, 0.75, 0.65, 0.55]) {
      const blob = await new Promise<Blob | null>((r) =>
        canvas.toBlob(r, "image/jpeg", quality),
      );
      if (blob && blob.size <= photoMaxBytes)
        return { blob, url: URL.createObjectURL(blob) };
    }
    width = Math.round(width * 0.8);
    height = Math.round(height * 0.8);
  }
  throw new Error("That photo is too large to send.");
}

/** The device's location, if the person allows it. */
export function currentLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error("Location isn’t available on this device."));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: Math.round(p.coords.latitude * 1e5) / 1e5,
          lng: Math.round(p.coords.longitude * 1e5) / 1e5,
        }),
      () =>
        reject(
          new Error("Location wasn’t shared. Pick a road or drop a pin instead."),
        ),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  });
}
