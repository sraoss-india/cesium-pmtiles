/**
 * Makes canvases return altered pixels, like browsers that protect against
 * fingerprinting: up to 3 more or less in each channel, always the same for the same
 * colour. With `selective`, only pixels whose red and green are both even change.
 * Uses nothing from outside, so that its source can be run in pages and workers.
 */
export function addCanvasNoise(selective = false): void {
  const scope = globalThis as unknown as Record<string, { prototype: CanvasImageData } | undefined>;
  for (const name of ["OffscreenCanvasRenderingContext2D", "CanvasRenderingContext2D"]) {
    const prototype = scope[name]?.prototype;
    if (!prototype) {
      continue;
    }
    const original = prototype.getImageData;
    prototype.getImageData = function (
      this: CanvasImageData,
      ...args: [number, number, number, number]
    ) {
      const image = original.apply(this, args);
      const { data } = image;
      for (let i = 0; i < data.length; i += 4) {
        if (selective) {
          if ((data[i] as number) % 2 === 0 && (data[i + 1] as number) % 2 === 0) {
            data[i] = (data[i] as number) + 1;
            data[i + 3] = (data[i + 3] as number) - 1;
          }
          continue;
        }
        const colour = new DataView(data.buffer, data.byteOffset + i, 4).getUint32(0);
        const hash = Math.imul(colour ^ (colour >>> 15), 0x2c1b3c6d) >>> 0;
        for (let k = 0; k < 4; k++) {
          data[i + k] = (data[i + k] as number) + (((hash >>> (k * 6 + 4)) % 7) - 3);
        }
      }
      return image;
    } as CanvasImageData["getImageData"];
  }
}
