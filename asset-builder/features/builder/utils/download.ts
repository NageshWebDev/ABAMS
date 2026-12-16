export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function downloadText(
  content: string,
  filename: string,
  mime = "text/plain"
) {
  downloadBlob(new Blob([content], { type: mime }), filename);
}

export function safeFilename(name: string) {
  return name.replace(/[^\w\-]+/g, "_").replace(/_+/g, "_") || "asset";
}
