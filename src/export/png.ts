/** Minimal PNG encoder. Canvas encoders premultiply alpha and would destroy the colour under transparent hair texels. */
const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Uint8Array) {
  const o = new Uint8Array(12 + data.length), v = new DataView(o.buffer);
  v.setUint32(0, data.length); for (let i = 0; i < 4; i++) o[4 + i] = type.charCodeAt(i);
  o.set(data, 8); v.setUint32(8 + data.length, crc(o.subarray(4, 8 + data.length))); return o;
}
export async function deflate(raw: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream('deflate')); return new Uint8Array(await new Response(s).arrayBuffer());
}
/** rgba is top row first. Fully opaque images are stored without the alpha channel. */
export async function encodePNG(rgba: Uint8Array, w: number, h: number): Promise<Uint8Array> {
  let alpha = false; for (let i = 3; i < rgba.length; i += 4) if (rgba[i] !== 255) { alpha = true; break; }
  const n = alpha ? 4 : 3, stride = w * n, src = alpha ? rgba : new Uint8Array(w * h * 3);
  if (!alpha) for (let i = 0, o = 0; i < rgba.length; i += 4) { src[o++] = rgba[i]; src[o++] = rgba[i + 1]; src[o++] = rgba[i + 2]; }
  const raw = new Uint8Array((stride + 1) * h), line = [new Uint8Array(stride), new Uint8Array(stride), new Uint8Array(stride)];
  for (let y = 0; y < h; y++) {
    const at = y * stride, cost = [0, 0, 0];
    for (let x = 0; x < stride; x++) {
      const v = src[at + x], a = x >= n ? src[at + x - n] : 0, b = y ? src[at + x - stride] : 0, c = x >= n && y ? src[at + x - stride - n] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c), pred = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      line[0][x] = v - a; line[1][x] = v - b; line[2][x] = v - pred;
      for (let k = 0; k < 3; k++) { const q = line[k][x]; cost[k] += q < 128 ? q : 256 - q; }
    }
    const best = cost[0] <= cost[1] && cost[0] <= cost[2] ? 0 : cost[1] <= cost[2] ? 1 : 2;
    raw[y * (stride + 1)] = [1, 2, 4][best]; raw.set(line[best], y * (stride + 1) + 1);
  }
  return file(raw, w, h, alpha ? 6 : 2);
}
/** one byte per pixel, for flat areas */
export async function encodeGrey(grey: Uint8Array, w: number, h: number): Promise<Uint8Array> {
  const raw = new Uint8Array((w + 1) * h); for (let y = 0; y < h; y++) { raw[y * (w + 1)] = 2; for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = grey[y * w + x] - (y ? grey[(y - 1) * w + x] : 0); }
  return file(raw, w, h, 0);
}
/** `raw`: filtered rows. `type`: 0 grey, 2 colour, 6 colour with alpha */
async function file(raw: Uint8Array, w: number, h: number, type: number): Promise<Uint8Array> {
  const head = new Uint8Array(13), hv = new DataView(head.buffer); hv.setUint32(0, w); hv.setUint32(4, h); head[8] = 8; head[9] = type;
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', await deflate(raw)), chunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
