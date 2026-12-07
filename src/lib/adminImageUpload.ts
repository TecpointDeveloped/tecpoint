export async function prepareAdminImage(file: File) {
  if (!/^(image\/(png|jpeg|webp|avif))$/i.test(file.type)) {
    throw new Error("Selecciona una imagen JPG, PNG, WebP o AVIF.");
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error("La imagen original no puede superar 15 MB.");
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("No se pudo abrir la imagen. Guardala como JPG o PNG y volvé a intentar.");
  });
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Tu navegador no pudo preparar la imagen.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/webp", 0.9);
    if (dataUrl.length > 3_500_000) throw new Error("La foto sigue siendo muy pesada. Probá con una versión más pequeña.");
    return dataUrl;
  } finally {
    bitmap.close();
  }
}
