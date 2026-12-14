import Head from "next/head";
import { getPublicRetailEditorial } from "@/lib/retailEditorial.server";
import Image from "next/image";
import Link from "next/link";
import type { GetServerSideProps } from "next";
import { collection, getDocs } from "firebase/firestore";
import Footer from "@/components/Footer/page";
import NavbarMenu from "@/components/navbarmenu/page";
import { db } from "@/database/Config";
import { getFirebaseAdmin } from "@/lib/firebaseAdmin";
import {
  approvedCatalogProducts,
  enrichProduct,
  effectiveRetailPrice,
  productPromotion,
  getCurrentInventory,
  preferredProductSlug,
  publicRetailEditorialCatalog,
} from "@/lib/catalog";
import styles from "@/styles/collectionLanding.module.css";
import type { Product } from "@/types/ProductTypes";
import { productImageFallback } from "@/lib/imageFallback";

type CommercialCollection = {
  name: string;
  slug: string;
  description: string;
  heroImageUrl: string;
  productSkus: string[];
  keywords: string[];
  active: boolean;
  archived: boolean;
  startsAt: string | null;
  endsAt: string | null;
  discountPercent?: number;
};
type Props = { campaign: CommercialCollection; products: Product[] };

const CHILDRENS_DAY: CommercialCollection = {
  name: "Día del Niño",
  slug: "dia-del-nino",
  description:
    "Tecnología y accesorios para celebrar, aprender, jugar y compartir.",
  heroImageUrl: "",
  productSkus: [],
  keywords: [
    "audifono",
    "auricular",
    "parlante",
    "gaming",
    "smartwatch",
    "tablet",
    "juego",
  ],
  active: true,
  archived: false,
  startsAt: null,
  endsAt: null,
};
const CASES_GHOSTEK_XBASE: CommercialCollection = {
  name: "Cobertores Ghostek + XBase",
  slug: "cobertores-ghostek-xbase-15",
  description:
    "Protección seleccionada para su teléfono. Consulte el precio vigente de cada modelo.",
  heroImageUrl: "",
  productSkus: [],
  keywords: [],
  active: true,
  archived: false,
  startsAt: null,
  endsAt: null,
  discountPercent: 15,
};
const plain = (value: unknown) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const image = (product: Product) =>
  product.imagenes?.imagen_01?.img ||
  Object.values(product.imagenes || {})[0]?.img ||
  "/default-product.png";
const price = (value: number) =>
  new Intl.NumberFormat("es-HN", {
    style: "currency",
    currency: "HNL",
  }).format(value);

export const getServerSideProps: GetServerSideProps<Props> = async ({
  params,
}) => {
  const slug = String(params?.slug || "");
  try {
    const admin = getFirebaseAdmin();
    const snapshot = admin
      ? await admin.db.collection("site_collections").doc(slug).get()
      : null;
    const fallback = slug === "dia-del-nino"
      ? CHILDRENS_DAY
      : slug === CASES_GHOSTEK_XBASE.slug
        ? CASES_GHOSTEK_XBASE
        : null;
    const data = snapshot?.exists ? snapshot.data() : fallback;
    if (!data) return { notFound: true };
    const campaign: CommercialCollection = {
      name: String(data.name || ""),
      slug: String(data.slug || slug),
      description: String(data.description || ""),
      heroImageUrl: String(data.heroImageUrl || ""),
      productSkus: Array.isArray(data.productSkus)
        ? data.productSkus.map(String)
        : [],
      keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : [],
      active: data.active !== false,
      archived: data.archived === true,
      startsAt:
        data.startsAt?.toDate?.().toISOString?.() || data.startsAt || null,
      endsAt: data.endsAt?.toDate?.().toISOString?.() || data.endsAt || null,
      discountPercent: Number(data.discountPercent || 0),
    };
    const now = Date.now();
    if (
      !campaign.active ||
      campaign.archived ||
      (campaign.startsAt && new Date(campaign.startsAt).getTime() > now) ||
      (campaign.endsAt && new Date(campaign.endsAt).getTime() < now)
    )
      return { notFound: true };
    const databaseName = process.env.NEXT_PUBLIC_DATABASE_NAME;
    const productsSnapshot = databaseName
      ? await getDocs(collection(db, databaseName))
      : null;
    const { contents } = await getPublicRetailEditorial();
    const all = publicRetailEditorialCatalog([
          ...(productsSnapshot?.docs || []).map((item) => {
            const value = item.data();
            return enrichProduct({
              id: item.id,
              ...value,
              fecha_agregado:
                value.fecha_agregado?.toDate?.().toISOString() || null,
            } as Product);
          }),
          ...approvedCatalogProducts(),
        ], contents);
    const skus = new Set(campaign.productSkus.map(plain));
    const keywords = campaign.keywords.map(plain).filter(Boolean);
    const products = all
      .filter(
        (product) =>
          Boolean(getCurrentInventory(product.sku)) &&
          product.extradata?.stock === true,
      )
      .filter((product) => {
        if (campaign.slug === CASES_GHOSTEK_XBASE.slug) {
          const brand = plain(product.marca_producto?.marca);
          const productType = plain(`${product.producto} ${product.descripcion || ""}`);
          return (
            (brand === "ghostek" || brand === "xbase") &&
            /forro|cobertor|funda|protector cover|phone case/.test(productType)
          );
        }
        if (skus.size) return skus.has(plain(product.sku));
        const haystack = plain(
          [
            product.producto,
            product.descripcion,
            product.marca_producto?.marca,
            ...(product.categorias || []),
            product.Subcategorias,
            product.sku,
            ...(Array.isArray(product.extradata?.tags)
              ? product.extradata.tags
              : []),
          ].join(" "),
        );
        return keywords.some((keyword) => haystack.includes(keyword));
      })
      .slice(0, 24);
    return { props: { campaign, products } };
  } catch (error) {
    console.error("No se pudo cargar la colección comercial", error);
    if (slug === CASES_GHOSTEK_XBASE.slug)
      return { props: { campaign: CASES_GHOSTEK_XBASE, products: [] } };
    if (slug !== "dia-del-nino") return { notFound: true };
    return { props: { campaign: CHILDRENS_DAY, products: [] } };
  }
};

export default function CollectionLanding({ campaign, products }: Props) {
  const canonical = `https://tecpoint.ws/colecciones/${campaign.slug}`;
  const isChildrensDay = campaign.slug === "dia-del-nino";
  const isCasesSale = campaign.slug === CASES_GHOSTEK_XBASE.slug;
  const heroImage = isChildrensDay
    ? "/images/collections/dia-del-nino-lifestyle-v2.png"
    : campaign.heroImageUrl;
  return (
    <>
      <Head>
        <title>{campaign.name} | TECPOINT</title>
        <meta name="description" content={campaign.description} />
        <meta name="robots" content="index,follow" />
        <link rel="canonical" href={canonical} />
        <meta property="og:title" content={`${campaign.name} | TECPOINT`} />
        <meta property="og:description" content={campaign.description} />
        {heroImage && (
          <meta property="og:image" content={heroImage.startsWith("http") ? heroImage : `https://tecpoint.ws${heroImage}`} />
        )}
      </Head>
      <NavbarMenu />
      <main
        className={`${styles.page} ${isChildrensDay ? styles.childrensDay : ""} ${isCasesSale ? styles.caseSale : ""}`}
      >
        {isChildrensDay && (
          <div className={styles.celebration} aria-hidden="true">
            {Array.from({ length: 14 }, (_, index) => <i key={`confetti-${index}`} />)}
            {Array.from({ length: 5 }, (_, index) => <b key={`balloon-${index}`} />)}
          </div>
        )}
        <section className={styles.hero}>
          {isChildrensDay && (
            <div className={styles.heroDecor} aria-hidden="true">
              <i />
              <i />
              <i />
            </div>
          )}
          <div className={styles.copy}>
            <p>COLECCIÓN ESPECIAL</p>
            <h1>
              {isChildrensDay ? (
                <>
                  <span>Día</span>
                  <em>del Niño</em>
                </>
              ) : (
                campaign.name
              )}
            </h1>
            <h2>{isCasesSale ? "Protección que sí se nota." : "Accesorios para celebrar a lo grande."}</h2>
            <span>{campaign.description}</span>
            <a href="#productos">Explorar selección</a>
          </div>
          <div className={styles.visual}>
            {isCasesSale ? (
              <div className={styles.caseBrandStage} aria-label="Ghostek y XBase">
                <Image src="/logos/ghostek.png" alt="Ghostek" width={220} height={90} priority />
                <i />
                <Image src="/logos/xbase.png" alt="XBase" width={220} height={90} priority />
              </div>
            ) : heroImage ? (
              <Image
                src={heroImage}
                alt={`Colección ${campaign.name}`}
                fill
                priority
                sizes="(max-width: 800px) 100vw, 48vw"
              />
            ) : (
              <>
                {isChildrensDay ? (
                  <div className={styles.logoStage}>
                    <Image
                      src="/brand/isologo.svg"
                      alt=""
                      width={220}
                      height={220}
                      priority
                    />
                  </div>
                ) : (
                  <Image
                    src="/brand/isologo.svg"
                    alt=""
                    width={220}
                    height={220}
                    priority
                  />
                )}
                <b>TECPOINT</b>
              </>
            )}
          </div>
        </section>
        <section id="productos" className={styles.products}>
          <header>
            <div>
              <p>SELECCIÓN TECPOINT</p>
              <h2>{isCasesSale ? "Explore los cobertores de la selección." : "Regalos que conectan con su mundo."}</h2>
            </div>
            <Link href="/shop">Ver toda la tienda →</Link>
          </header>
          {products.length ? (
            <div className={styles.grid}>
              {products.map((product) => {
                const promotion = productPromotion(product);
                return (
                <Link
                  href={`/shop/${preferredProductSlug(product)}`}
                  className={styles.card}
                  key={product.id}
                >
                  <div>
                    <Image
                      src={image(product)}
                      unoptimized={Boolean(product.extradata?.retailEditorial)}
                      alt={product.producto}
                      width={520}
                      height={520}
                      sizes="(max-width: 760px) 90vw, 24vw"
                      onError={productImageFallback}
                    />
                  </div>
                  <small>{product.marca_producto?.marca || "TECPOINT"}</small>
                  <h3>{product.producto}</h3>
                  {promotion && <b className={styles.discountBadge}>OFERTA MERRY TECPOINT</b>}
                  {promotion ? (
                    <div className={styles.promoPrice}>
                      <del>{price(promotion.regularPrice)}</del>
                      <strong>{price(promotion.promotionalPrice)}</strong>
                    </div>
                  ) : <strong>{price(effectiveRetailPrice(product))}</strong>}
                  <span>Ver producto →</span>
                </Link>
              ); })}
            </div>
          ) : (
            <div className={styles.empty}>
              <h3>Estamos preparando esta selección.</h3>
              <p>
                Muy pronto encontrará aquí los productos disponibles para{" "}
                {campaign.name}.
              </p>
              <Link href="/shop">Explorar el catálogo</Link>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </>
  );
}
