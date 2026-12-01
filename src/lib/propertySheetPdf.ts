import { propertyMap } from "./propertyMap";
import pdfMake from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { Content, TDocumentDefinitions } from "pdfmake/interfaces";
import type { PropertyImage, PublicProperty } from "@/types/property";

export type SheetData = {
  property: PublicProperty;
  images: PropertyImage[];
  location: string;
  price: string;
  expenses: string;
  operation: string;
  kind: string;
};

async function photo(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const bitmap = await createImageBitmap(await response.blob());
    try {
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.80);
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

// Publicaciones antiguas pueden incluir la firma comercial dentro del texto libre.
function neutralText(value = "") {
  return value.split(/\r?\n/).map(line => line
    .replace(/(?:https?:\/\/)?(?:www\.)?marinpropiedades\.com\.ar\S*|[\w.+-]+@[\w.-]*marin[\w.-]*\.[a-z]{2,}/gi, "")
    .replace(/(?:https?:\/\/)?wa\.me\/5491173610605\S*/gi, "")
    .replace(/(?:\+?54[\s().-]*9?[\s().-]*)?\(?11\)?[\s.-]*(?:15[\s.-]*)?7361[\s.-]*0605/g, "")
    .replace(/\b(?:propiedades\s+mar[ií]n|mar[ií]n(?:\s+propiedades)?)\b/gi, "")
    .trim())
    .filter(line => line && !/^(?:whatsapp|tel[eé]fono|contacto|tel\.?|web|email|e-mail)?[\s:|·–—-]*$/i.test(line))
    .join("\n");
}

export async function downloadPropertySheet(data: SheetData) {
  const { property, images, operation, kind, location, price, expenses } = data;
  const navy = "#0E2442";
  const f = property.features ?? {};
  const facts = [
    ["Ambientes", f.rooms], ["Dormitorios", f.bedrooms], ["Baños", f.bathrooms],
    ["Cocheras", f.garages], ["Sup. total", f.totalArea == null ? null : f.totalArea + " m²"],
    ["Sup. cubierta", f.coveredArea == null ? null : f.coveredArea + " m²"],
  ].filter(([, value]) => value != null);
  const amenities = [
    [f.hasPool, "Piscina"], [f.hasGrill, "Parrilla"], [f.hasGarden, "Jardín"],
    [f.hasSecurity, "Seguridad"], [f.hasElevator, "Ascensor"], [f.hasBalcony, "Balcón"],
    [f.hasTerrace, "Terraza"], [property.acceptsFinancing, "Acepta financiación"],
    [property.acceptsExchange, "Acepta permuta"],
  ].filter(([enabled]) => enabled).map(([, label]) => label).join(" · ");
  const date = new Date().toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" });
  const selected = images.slice(0, 5);
  const [photos, map] = await Promise.all([
    Promise.all(selected.map(image => photo(image.url))), propertyMap(property.address),
  ]);
  const available = photos.filter((value): value is string => value !== null);
  const content: Content[] = [
    { text: operation.toUpperCase() + "   /   " + kind.toUpperCase(), characterSpacing: 1, fontSize: 9 },
    { text: neutralText(property.title) || kind, fontSize: 26, bold: true, margin: [0, 5, 0, 2] },
    { text: neutralText(location), color: "#566475" },
    { text: price, fontSize: 21, bold: true, margin: [0, 12, 0, 2] },
  ];
  if (Number(property.expenses) > 0) content.push({ text: "+ " + expenses + " de expensas" });
  if (available.length) content.push({ image: available[0], fit: [507, 248], alignment: "center", margin: [0, 12, 0, 0] });
  if (facts.length) content.push({
    margin: [0, 14, 0, 6], layout: "lightHorizontalLines",
    table: { widths: ["*", "auto"], body: facts.map(([name, value]) => [String(name), { text: String(value), bold: true }]) },
  });
  if (amenities) content.push({ text: amenities, margin: [0, 8, 0, 0] });
  const description = neutralText(property.description);
  if (description) content.push({ text: description, margin: [0, 12, 0, 0], lineHeight: 1.2 });
  if (available.length > 1) {
    content.push({ text: "Galería", pageBreak: "before", bold: true, fontSize: 19, margin: [0, 0, 0, 15] });
    for (let i = 1; i < available.length; i += 2) {
      content.push({ columns: available.slice(i, i + 2).map(image => ({ image, fit: [245, 230] })), columnGap: 12, margin: [0, 0, 0, 12] });
    }
  }
  if (map) {
    const section: Content[] = [{ text: "Ubicación", bold: true, fontSize: 17, margin: [0, 0, 0, 6] }];
    if (map.image) section.push({ image: map.image, width: 507 });
    section.push({ text: neutralText(map.label), bold: true, margin: [0, 6, 0, 0] });
    if (map.image) section.push({ text: "© Colaboradores de OpenStreetMap · openstreetmap.org/copyright",
      fontSize: 8, color: "#566475", margin: [0, 3, 0, 0] });
    content.push({ unbreakable: true, margin: [0, 16, 0, 0], stack: section });
  }
  const doc: TDocumentDefinitions = {
    info: { title: "Ficha de propiedad" },
    pageSize: "A4", pageMargins: [44, 75, 44, 55], defaultStyle: { color: navy, fontSize: 10.5 },
    header: { text: "Ficha de propiedad  ·  " + date, margin: [44, 30, 44, 0], fontSize: 9 },
    footer: (page, pages) => ({ text: page + " / " + pages, alignment: "right", margin: [44, 15, 44, 0], fontSize: 9 }),
    content,
  };
  const pdf = pdfMake.createPdf(doc, undefined, undefined, fonts);
  const blob = await new Promise<Blob>((resolve) => {
    pdf.getBlob(resolve);
  });
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = "Ficha-de-propiedad.pdf";
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
  return available.length < selected.length;
}
