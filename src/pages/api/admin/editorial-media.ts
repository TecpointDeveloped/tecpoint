import type { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { getFirebaseAdmin } from "@/lib/firebaseAdmin";
import { isAdminEmail } from "@/lib/adminAccess";

export const config = { api: { bodyParser: { sizeLimit: "4mb" } } };
const fileLimit = 2_800_000;

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido." });
  const admin = getFirebaseAdmin();
  const token = req.headers.authorization?.match(/^Bearer ([^ ]+)$/i)?.[1];
  const identity = admin && token ? await admin.auth.verifyIdToken(token, true).catch(() => null) : null;
  if (!identity || !isAdminEmail(identity.email) || !admin) return res.status(403).json({ error: "Acceso administrativo requerido." });
  const bucket = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!bucket) return res.status(503).json({ error: "Almacenamiento no configurado." });
  const match = typeof req.body?.dataUrl === "string"
    ? req.body.dataUrl.match(/^data:(image\/(?:jpeg|png|webp|avif)|video\/(?:mp4|webm));base64,([0-9a-z+/=]+)$/i) : null;
  if (!match) return res.status(400).json({ error: "Elija JPG, PNG, WebP, AVIF, MP4 o WebM." });
  const input = Buffer.from(match[2], "base64");
  if (!input.length || input.length > fileLimit) return res.status(400).json({ error: "El archivo debe pesar menos de 2,8 MB. Para videos grandes use un enlace HTTPS." });
  const mime = match[1].toLowerCase();
  const video = mime.startsWith("video/");
  if (video && (mime === "video/mp4" ? input.toString("ascii", 4, 8) !== "ftyp" : !input.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])))) {
    return res.status(400).json({ error: "El archivo no coincide con el formato de video indicado." });
  }
  try {
    const bytes = video ? input : await sharp(input, { limitInputPixels: 24_000_000 }).rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 88 }).toBuffer();
    const key = randomUUID();
    const extension = video ? mime.split("/")[1] : "webp";
    const path = `retail-editorial-media/${key}.${extension}`;
    await admin.storage.bucket(bucket).file(path).save(bytes, { resumable: false, metadata: {
      contentType: video ? mime : "image/webp", cacheControl: "public,max-age=31536000,immutable",
      metadata: { firebaseStorageDownloadTokens: key },
    } });
    return res.json({ url: `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(path)}?alt=media&token=${key}`, video });
  } catch {
    return res.status(400).json({ error: "No se pudo procesar o almacenar ese archivo." });
  }
}
