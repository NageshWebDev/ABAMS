/**
 * Resolve when a URL loads as an image; reject on error or timeout.
 * Checks browser image decode success (onload / onerror).
 */
export function probeImageUrl(
  src: string,
  timeoutMs = 12000
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      if (ok) {
        resolve({
          width: img.naturalWidth || 0,
          height: img.naturalHeight || 0,
        });
      } else {
        reject(new Error("Image failed to load"));
      }
    };

    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = src;
  });
}
