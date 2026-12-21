/** IPv4 addresses as numbers. */

export function parseIp(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const v = Number(p);
    if (v > 255) return null;
    n = n * 256 + v;
  }
  return n;
}

export function sameSubnet(a: string, b: string, prefix: number): boolean {
  const x = parseIp(a);
  const y = parseIp(b);
  if (x === null || y === null) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (x & mask) >>> 0 === (y & mask) >>> 0;
}
