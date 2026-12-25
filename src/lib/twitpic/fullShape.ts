import { useEffect, useState } from "react";
import type { FullVideo } from "./seo";

/** Video shapes already measured from their thumbnails, by thumbnail. */
const thumbShapes = new Map<string, number | null>();

/**
 * Width over height of the picture inside a thumbnail padded with black bars down its sides
 * (Eporner pads upright videos' thumbnails that way); null when it has none or can't be read.
 */
async function paddedShape(src: string): Promise<number | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.referrerPolicy = "no-referrer";
  img.src = src;
  await img.decode();
  const W = 96;
  const H = Math.max(8, Math.round((W * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H).data;
  // A column is a bar when every pixel down it is near black.
  const dark = (x: number) => {
    for (let y = 0; y < H; y++) {
      const i = (y * W + x) * 4;
      if (Math.max(px[i]!, px[i + 1]!, px[i + 2]!) > 28) return false;
    }
    return true;
  };
  let left = 0;
  while (left < W / 2 && dark(left)) left++;
  let right = 0;
  while (right < W / 2 && dark(W - 1 - right)) right++;
  const inner = W - left - right;
  // Bars on both sides, about even, and a real share of the picture.
  if (left < 6 || right < 6 || Math.abs(left - right) > 4 || inner < 8) return null;
  return (inner / W) * (img.naturalWidth / img.naturalHeight);
}

/**
 * A full video's real shape (width over height) when it isn't widescreen: from the server when it
 * knows, else measured from the black bars in its thumbnail. Null for widescreen or unknown.
 */
export function useFullShape(v: Pick<FullVideo, "thumb" | "ratio">): number | null {
  const [shape, setShape] = useState<number | null>(
    () => v.ratio ?? thumbShapes.get(v.thumb) ?? null,
  );
  useEffect(() => {
    if (v.ratio) return setShape(v.ratio);
    if (thumbShapes.has(v.thumb)) return setShape(thumbShapes.get(v.thumb) ?? null);
    let live = true;
    paddedShape(v.thumb)
      .catch(() => null)
      .then((r) => {
        thumbShapes.set(v.thumb, r);
        if (live) setShape(r);
      });
    return () => {
      live = false;
    };
  }, [v.thumb, v.ratio]);
  return shape;
}
