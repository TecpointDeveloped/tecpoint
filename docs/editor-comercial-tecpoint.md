# Editor comercial de TECPOINT

Entrada: `/admin/productos`. Solo la cuenta administrativa autorizada puede leer borradores, subir archivos, consultar historial o publicar. El vínculo **Herramientas anteriores** conserva la auditoría y operaciones previas; el nuevo editor no cambia precios ni existencias.

## Diagnóstico y propiedad de datos

- Antes, el catálogo validado reasignaba nombre, categoría y slug durante el render de una ficha. Algunos textos de beneficios se elegían únicamente por categoría y la sincronización de inventario podía reemplazar los campos comerciales de la ficha base.
- Inversiones Eliezer y los mecanismos existentes siguen administrando SKU, UPC, disponibilidad, precios, descuentos y mayoreo. El editor comercial no escribe en la colección de productos ni altera esos cálculos.
- Marketing administra nombre, marca, modelo, descripciones, categorías, tags, búsquedas alternativas, especificaciones, compatibilidad, beneficios, fotos y ALT, videos, SEO, productos relacionados, slug y visibilidad. La versión publicada se aplica por SKU después de escoger el producto base, sin afectar cómo se elige el precio.
- El borrador y el historial se almacenan aparte. Las páginas públicas leen solo la versión publicada; un producto sin versión comercial conserva su ficha base, sin los beneficios genéricos.

## Uso

1. Busque por SKU, UPC, nombre, modelo o marca. Use categoría, subcategoría o filtros de información pendiente.
2. Revise los cambios en **Vista previa**. **Guardar como borrador** no cambia la tienda. **Publicar** aplica los cambios; **Guardar cambios** conserva el estado actual de edición.
3. Para editar el slug, revise el permalink. La API comprueba los slugs y registra al propietario. El permalink anterior responde con redirección 301 hacia el actual; las redirecciones históricas de código se conservan. Se revalidan las fichas modificadas y las categorías alcanzables, con una ventana breve de caché en portada/sitemap.
4. La primera foto es la portada; arrastre para reordenar o use las flechas. Quitar una foto solo la quita de la ficha: no borra el archivo almacenado. Videos: subir MP4/WebM pequeños (hasta 2,8 MB) o usar un enlace HTTPS directo a un video para archivos grandes.
5. **Exportar CSV** entrega las columnas comerciales. Excel/CSV acepta hasta 150 SKU por lote, muestra un antes y un después y guarda solo borradores. Los campos vacíos no borran los datos anteriores. Las columnas de precios e inventario no se aplican.
6. El historial registra usuario, fecha y acción. Recuperar una versión prepara un borrador; se necesita publicar nuevamente para que se vea en la tienda.

## Archivos y migración

- Editor: `src/pages/admin/productos.tsx`, `src/styles/productEditor.module.css`, `src/components/AdminLegacyProducts.tsx`.
- Persistencia y archivos: `src/pages/api/admin/product-editor.ts`, `src/pages/api/admin/editorial-media.ts`, `src/lib/retailEditorial.server.ts`, `src/lib/retailEditorialImport.server.ts`, `src/lib/retailEditorial.ts`.
- Tienda: catálogo y buscador en `src/lib/catalog.ts`, ficha/listado, inicio, categorías, colecciones y sitemap.
- No requiere una migración masiva. Firestore crea los documentos de `retail_product_editorial`, su subcolección `history` y `retail_product_editorial_slugs` al guardar/publicar. El archivo cargado vive en `retail-editorial-media/` de Firebase Storage.

## Verificación y límites

- Pruebas automatizadas de edición de KR20121, borrador, publicación, historial, colisión de slugs, datos manuales, confirmación de CSV y precios/stock protegidos para seis categorías. La prueba de transacción usa almacenamiento simulado; no modifica fichas comerciales reales.
- Para una prueba operativa autenticada, abrir KR20121, preparar un borrador de prueba y comprobar que el público no cambia; publicar únicamente contenido confirmado del producto. Google decide cuándo vuelve a rastrear las URLs y el sitemap.
- El importador edita campos de la plantilla en lote y deja borradores revisables; no publica automáticamente ni sustituye precios o medios en masa.
