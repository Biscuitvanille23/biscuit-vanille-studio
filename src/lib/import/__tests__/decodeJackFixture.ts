import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';

export type DecodedFixture = Readonly<{
  width: number;
  height: number;
  data: Uint8ClampedArray;
  sha256: string;
}>;

type ChannelCount = 0 | 2 | 6;

/**
 * Test-only decoder for noninterlaced 8-bit RGBA PNGs, following the same
 * rules as decodePhotoFixture but for the client-provided jack.png.
 */
export function decodeRealPngFixture(fileName: string): DecodedFixture {
  const bytes = readFileSync(`src/lib/import/__tests__/fixtures/photos/${fileName}`);
  if (!bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error('Not a PNG fixture');
  let width = 0, height = 0, colorType: ChannelCount | undefined;
  const compressed: Buffer[] = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      if (chunk[8] !== 8 || chunk[10] !== 0 || chunk[11] !== 0 || chunk[12] !== 0) throw new Error('Unsupported PNG format');
      if (chunk[9] !== 6) throw new Error('Expected an RGBA fixture');
      colorType = 6;
    }
    if (type === 'IDAT') compressed.push(chunk);
    offset += length + 12;
  }
  if (!width || !height || !colorType || width * height > 4_000_000) throw new Error('Invalid fixture dimensions');
  const stride = width * 4;
  const raw = inflateSync(Buffer.concat(compressed));
  if (raw.length !== height * (stride + 1)) throw new Error('Invalid fixture scanlines');
  const decoded = new Uint8Array(width * height * 4);
  function paeth(left: number, above: number, upperLeft: number): number {
    const prediction = left + above - upperLeft;
    const a = Math.abs(prediction - left), b = Math.abs(prediction - above), c = Math.abs(prediction - upperLeft);
    return a <= b && a <= c ? left : b <= c ? above : upperLeft;
  }
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new Error('Invalid PNG filter');
    for (let x = 0; x < stride; x++) {
      const index = y * stride + x;
      const left = x >= 4 ? decoded[index - 4] : 0;
      const above = y > 0 ? decoded[index - stride] : 0;
      const upperLeft = y > 0 && x >= 4 ? decoded[index - stride - 4] : 0;
      const prediction = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? above : filter === 3 ? Math.floor((left + above) / 2) : paeth(left, above, upperLeft);
      decoded[index] = (raw[y * (stride + 1) + x + 1] + prediction) & 255;
    }
  }
  return {
    width, height,
    data: new Uint8ClampedArray(decoded.buffer, decoded.byteOffset, decoded.length),
    sha256: createHash('sha256').update(bytes).digest('hex')
  };
}
