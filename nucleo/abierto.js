// TaxiCun abierto (8-dic-2026; servidor 0.21.0, src/conductor-abierto.js): cualquier taxista de un municipio de
// Cundinamarca se registra en «TaxiCun <municipio>» con la empresa a la que está afiliado su taxi, los términos para
// conductores y las fotos de sus documentos; interOS lo revisa y lo aprueba.
//  - TERMINOS_CONDUCTOR: la versión de taxicun.com/terminos-conductores/ que la app muestra y manda al registrarse (la misma
//    del servidor; si no coinciden, el servidor responde terminos_pendientes).
//  - DOCUMENTOS: los que se piden, en orden, con su texto para la persona.
//  - fotoParaSubir(archivo): la foto del celular achicada (lado mayor 1600 px) y en JPEG, en base64 (lo que espera
//    PUT /api/conductor/documentos/:tipo). El servidor la vuelve a revisar y le quita los metadatos.

export const TERMINOS_CONDUCTOR = 'conductor-0.1-borrador';

export const DOCUMENTOS = Object.freeze([
  { tipo: 'cedula', nombre: 'Cédula', detalle: 'El frente de tu cédula, que se lea bien.' },
  { tipo: 'licencia', nombre: 'Licencia de conducción', detalle: 'El lado de las categorías (C1, C2 o C3).' },
  { tipo: 'tarjeta_operacion', nombre: 'Tarjeta de operación', detalle: 'La del taxi, vigente.' },
  { tipo: 'soat', nombre: 'SOAT', detalle: 'El del taxi, vigente.' },
  { tipo: 'tecnomecanica', nombre: 'Revisión técnico-mecánica', detalle: 'Si tu taxi ya la necesita.', opcional: true },
  { tipo: 'taxi', nombre: 'Foto del taxi', detalle: 'De frente o de lado, con la placa a la vista.' },
]);

export const LADO_MAXIMO = 1600;
const CALIDAD = 0.85;

// Lee el archivo como imagen (respetando la orientación de la cámara), la achica y la devuelve en base64 (JPEG).
export async function fotoParaSubir(archivo, { lado = LADO_MAXIMO, calidad = CALIDAD } = {}) {
  if (!archivo || !/^image\//.test(archivo.type || 'image/')) throw new Error('foto_invalida');
  let img;
  try {
    img = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
  } catch {
    img = await cargarComoImagen(archivo);
  }
  const ancho = img.width || img.naturalWidth;
  const alto = img.height || img.naturalHeight;
  if (!ancho || !alto) throw new Error('foto_invalida');
  const escala = Math.min(1, lado / Math.max(ancho, alto));
  const w = Math.max(1, Math.round(ancho * escala));
  const h = Math.max(1, Math.round(alto * escala));
  const lienzo = document.createElement('canvas');
  lienzo.width = w;
  lienzo.height = h;
  const ctx = lienzo.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  img.close?.();
  const datos = lienzo.toDataURL('image/jpeg', calidad);
  const base64 = datos.slice(datos.indexOf(',') + 1);
  if (!base64) throw new Error('foto_invalida');
  return base64;
}

function cargarComoImagen(archivo) {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      ok(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      mal(new Error('foto_invalida'));
    };
    img.src = url;
  });
}
