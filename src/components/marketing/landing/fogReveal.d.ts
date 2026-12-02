export interface FogReveal {
  rebuild(): Promise<void>;
  destroy(): void;
}
export function createFogReveal(
  canvas: HTMLCanvasElement,
  host: HTMLElement,
  buildScene: (width: number, height: number, dpr: number) => Promise<HTMLCanvasElement | null> | HTMLCanvasElement | null,
): FogReveal | null;
