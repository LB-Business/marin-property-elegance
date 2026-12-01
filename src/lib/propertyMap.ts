import type { PropertyAddress } from "@/types/property";

async function mapTile(x: number, y: number, signal: AbortSignal) {
  const url = `https://tile.openstreetmap.org/15/${x}/${y}.png`;
  const response = await fetch(url, { signal, referrerPolicy: "strict-origin-when-cross-origin" });
  if (!response.ok) throw new Error("Mapa no disponible");
  const src = URL.createObjectURL(await response.blob());
  try {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(src);
  }
}

export async function propertyMap(address?: PropertyAddress) {
  if (address?.showExactLocation !== true) return null;
  const { latitude, longitude } = address;
  const label = [[address.street, address.number].filter(Boolean).join(" "),
    address.neighborhood, address.city, address.state].filter(Boolean).join(", ");
  const textOnly = { label, image: null };
  if (typeof latitude !== "number" || typeof longitude !== "number" ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 85.05112878 || Math.abs(longitude) > 180) return label ? textOnly : null;

  const tileCount = 2 ** 15;
  const world = 256 * tileCount;
  const width = 768, height = 320;
  const left = Math.round((longitude + 180) / 360 * world - width / 2);
  const top = Math.round((1 - Math.asinh(Math.tan(latitude * Math.PI / 180)) / Math.PI) / 2 * world - height / 2);
  const caption = label || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return { label: caption, image: null };
    const signal = AbortSignal.timeout(10000);
    const tiles = [];
    for (let y = Math.max(0, Math.floor(top / 256)); y <= Math.min(tileCount - 1, Math.floor((top + height - 1) / 256)); y++) {
      for (let x = Math.floor(left / 256); x <= Math.floor((left + width - 1) / 256); x++) {
        tiles.push(mapTile((x + tileCount) % tileCount, y, signal).then(image =>
          ctx.drawImage(image, x * 256 - left, y * 256 - top)));
      }
    }
    await Promise.all(tiles);
    ctx.translate(width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-4, -8, -16, -20, -16, -30);
    ctx.arc(0, -30, 16, Math.PI, 2 * Math.PI);
    ctx.bezierCurveTo(16, -20, 4, -8, 0, 0);
    ctx.fillStyle = "#338641";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "white";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -30, 5, 0, 2 * Math.PI);
    ctx.fillStyle = "white";
    ctx.fill();
    return { label: caption, image: canvas.toDataURL("image/png") };
  } catch {
    return { label: caption, image: null };
  }
}
