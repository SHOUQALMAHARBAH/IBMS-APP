/**
 * MODULE 3 item 5 (owner decision 232 ruling 6): a phone photo is larger than the 2 MB a stored file
 * may be, so a larger image is made smaller here before it is sent.
 *
 * It keeps the page readable: 2200 pixels on the long side is an A4 sheet at about 190 per inch. The
 * size goes down before the quality does, and never below 1400 pixels. A file already within the
 * limit is sent untouched, and so is one the browser cannot read as an image — the api then refuses
 * it by name.
 */
const STEPS: readonly { side: number; quality: number }[] = [
  { side: 2200, quality: 0.82 },
  { side: 2200, quality: 0.7 },
  { side: 1800, quality: 0.7 },
  { side: 1400, quality: 0.6 },
];

/** The drawn size: never enlarged, always at least one pixel. */
export function fittedSize(
  width: number,
  height: number,
  side: number,
): { width: number; height: number } {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function shrinkImage(file: File, limit: number): Promise<File> {
  if (file.size <= limit || !file.type.startsWith('image/')) return file;
  const image = await createImageBitmap(file, {
    imageOrientation: 'from-image',
  }).catch(() => null);
  if (image === null) return file;
  try {
    for (const { side, quality } of STEPS) {
      const size = fittedSize(image.width, image.height, side);
      const canvas = document.createElement('canvas');
      canvas.width = size.width;
      canvas.height = size.height;
      const context = canvas.getContext('2d');
      if (context === null) return file;
      // A transparent image would otherwise turn black as a JPEG.
      context.fillStyle = 'white';
      context.fillRect(0, 0, size.width, size.height);
      context.drawImage(image, 0, 0, size.width, size.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', quality),
      );
      if (blob !== null && blob.size <= limit)
        return new File([blob], 'report.jpg', { type: 'image/jpeg' });
    }
    return file;
  } finally {
    image.close();
  }
}
