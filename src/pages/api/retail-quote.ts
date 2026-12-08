import type { NextApiRequest, NextApiResponse } from "next";
import { retailQuote } from "@/lib/retailQuote.server";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Método no permitido." });
  try {
    return res.status(200).json({ items: await retailQuote(req.body?.items) });
  } catch {
    return res.status(422).json({ error: "No pudimos verificar todos los productos de tu pedido." });
  }
}
