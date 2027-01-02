// A picture on its way to a site's upload route, from the site's own editor (/admin) and from Tzohar Studio.
// Vercel refuses a request over 4.5 MB before the site's code sees it, so a larger picture is scaled down in the
// browser first; the server still does its own checks and resizing.

/** The most a picture may weigh when it is sent: under Vercel's 4.5 MB, with room for the form around it. */
export const SEND_LIMIT_BYTES = 4_000_000;

/** The long edges tried, largest first. 2400px is what the engine keeps. */
const EDGES = [2400, 2000, 1600, 1200];
const QUALITIES = [0.9, 0.8];

type Bitmap = { width: number; height: number; close?: () => void };

export type FitTools = {
  decode: (file: File) => Promise<Bitmap>;
  /** The bitmap at that size in that format, or null when the browser cannot write it. */
  draw: (bitmap: Bitmap, width: number, height: number, type: string, quality: number) => Promise<Blob | null>;
};

const browserTools: FitTools = {
  decode: (file) => createImageBitmap(file, { imageOrientation: "from-image" }),
  draw: (bitmap, width, height, type, quality) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return Promise.resolve(null);
    // JPEG has no transparency: without a ground, clear pixels turn black.
    if (type === "image/jpeg") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
    }
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap as ImageBitmap, 0, 0, width, height);
    return new Promise((done) => canvas.toBlob(done, type, quality));
  },
};

const megabytes = (bytes: number) => (bytes / 1_000_000).toFixed(1);
const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/webp": "webp", "image/png": "png" };

/**
 * The file as it should be sent: itself when it is small enough, else a scaled copy under the limit. Throws with a
 * sentence for the person when this browser cannot make it small enough. `keepAlpha` keeps a transparent PNG or WebP
 * transparent, for a route that stores the format it is given.
 */
export async function fitForUpload(file: File, { keepAlpha = false }: { keepAlpha?: boolean } = {}, tools: FitTools = browserTools): Promise<File> {
  if (file.size <= SEND_LIMIT_BYTES) return file;
  const size = `This picture is ${megabytes(file.size)} MB`;
  if (file.type === "image/gif") throw new Error(`${size}. A GIF can be up to 4 MB, so save a smaller copy and upload that.`);
  let bitmap: Bitmap;
  try {
    bitmap = await tools.decode(file);
  } catch {
    throw new Error(`${size} and this browser cannot make it smaller. Save it as a JPEG under 4 MB and upload that.`);
  }
  const type = keepAlpha && file.type !== "image/jpeg" ? "image/webp" : "image/jpeg";
  try {
    for (const edge of EDGES) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
      for (const quality of QUALITIES) {
        const out = await tools.draw(bitmap, Math.round(bitmap.width * scale), Math.round(bitmap.height * scale), type, quality);
        // A browser that cannot write WebP hands back a PNG, which keeps the transparency too.
        if (out && out.size <= SEND_LIMIT_BYTES) {
          const name = file.name.replace(/\.[^.]+$/, "") || "picture";
          return new File([out], `${name}.${EXTENSIONS[out.type] ?? "jpg"}`, { type: out.type });
        }
      }
    }
  } finally {
    bitmap.close?.();
  }
  throw new Error(`${size} and is still over 4 MB after scaling it down. Save a smaller copy and upload that.`);
}

/** An upload route's JSON answer, or a plain sentence when something in front of it answered instead. */
export async function uploadAnswer<T extends { error?: string }>(res: Response): Promise<T> {
  try {
    return (await res.json()) as T;
  } catch {
    const error =
      res.status === 413
        ? "The server refused the picture as too large. Save a smaller copy and upload that."
        : `The upload did not go through (${res.status}). Try again in a minute.`;
    return { error } as T;
  }
}
