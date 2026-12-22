import { smooth } from './rng';
/** >0 inside the hair-bearing scalp. Neutral base-mesh coordinates (dm). Shared with the hair generator. */
export function scalpField(x: number, y: number, z: number, eye: number[]) {
  const cx = Math.abs(x), dy = y - eye[1], az = Math.atan2(cx, z - 0.05); // 0 front, pi back
  const line = az < 0.55 ? 0.93 - 0.10 * (az / 0.55) : az < 1.15 ? 0.83 - 0.50 * smooth(0.55, 1.15, az) : az < 1.75 ? 0.33 - 0.45 * smooth(1.25, 1.75, az) : -0.12 - 0.62 * smooth(1.75, 2.5, az);
  return dy - line;
}
