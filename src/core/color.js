export function shade(color, factor) {
  const channel = (shift) => Math.min(255, Math.max(0, Math.round(((color >> shift) & 255) * factor)));
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}
