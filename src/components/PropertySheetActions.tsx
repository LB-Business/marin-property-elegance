import { useState } from "react";
import type { SheetData } from "@/lib/propertySheetPdf";

export function PropertySheetActions(data: SheetData) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [manualLink, setManualLink] = useState("");
  const link = new URL("/propiedades/" + encodeURIComponent(data.property._id), window.location.origin).href;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage("Enlace copiado.");
      setManualLink("");
    } catch {
      setManualLink(link);
      setMessage("Seleccioná el enlace y copialo.");
    }
  }

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const { downloadPropertySheet } = await import("@/lib/propertySheetPdf");
      const missing = await downloadPropertySheet(data, link);
      setMessage(missing ? "PDF generado. Algunas fotos solo están disponibles en la ficha web." : "PDF generado.");
    } catch {
      setMessage("No se pudo generar el PDF. Intentá nuevamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Compartir ficha" className="mt-6 border-t border-line pt-5">
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn-outline-dark" onClick={copy}>Copiar enlace</button>
        <button type="button" className="btn-primary" onClick={download} disabled={busy}>
          {busy ? "Generando PDF…" : "Descargar ficha PDF"}
        </button>
      </div>
      <p role="status" className="mt-2 text-sm text-muted-foreground">{message}</p>
      {manualLink && <input aria-label="Enlace de la propiedad" className="w-full" readOnly value={manualLink} onFocus={e => e.target.select()} />}
    </section>
  );
}
