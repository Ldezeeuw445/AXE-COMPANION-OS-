export type FluidReveal = {
  pointer(px: number, py: number, dpx: number, dpy: number, cssW: number, cssH: number): void;
  setScene(source: TexImageSource): void;
  resize(): void;
  start(): void;
  stop(): void;
  destroy(): void;
};
export function createFluidReveal(
  canvas: HTMLCanvasElement,
  opts?: { tints?: number[][]; simRes?: number; dyeRes?: number; ambient?: boolean },
): FluidReveal | null;
