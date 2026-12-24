export interface ScreenCalloutPoint {
  x: number;
  y: number;
  visible: boolean;
}

const CALLOUT_MIN_X = 96;
const CALLOUT_TOP_CLEAR = 72;
const CALLOUT_BOTTOM_CLEAR = 150;

export function projectCalloutToViewport(
  ndcX: number,
  ndcY: number,
  ndcZ: number,
  width: number,
  height: number,
): ScreenCalloutPoint {
  if (ndcZ < -1 || ndcZ > 1 || width <= 0 || height <= 0) {
    return { x: 0, y: 0, visible: false };
  }
  const rawX = (ndcX * 0.5 + 0.5) * width;
  const rawY = (-ndcY * 0.5 + 0.5) * height;
  const minX = Math.min(CALLOUT_MIN_X, width * 0.5);
  const maxX = Math.max(minX, width - CALLOUT_MIN_X);
  const minY = Math.min(CALLOUT_TOP_CLEAR, height * 0.5);
  const maxY = Math.max(minY, height - CALLOUT_BOTTOM_CLEAR);
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, rawX))),
    y: Math.round(Math.max(minY, Math.min(maxY, rawY))),
    visible: true,
  };
}
