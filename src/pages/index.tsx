import Head from "next/head";
import Image from "next/image";
import Link from "next/link";
import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { db } from "../database/Config";
import { Product } from "@/types/ProductTypes";
import NavbarMenu from "@/components/navbarmenu/page";
import Footer from "@/components/Footer/page";
import styles from "@/styles/home2026.module.css";
import currentCatalog from "@/data/current-catalog-w50.json";
import {
  enrichProduct,
  approvedCatalogProducts,
  publicCatalog,
  OFFICIAL_CATEGORIES,
  preferredProductSlug,
  isNewProduct,
  isGenericProduct,
  productPromotion,
} from "@/lib/catalog";
import { brandAssets } from "@/lib/brands";
import {
  ArrowUpRight,
  BadgeCheck,
  BatteryCharging,
  BriefcaseBusiness,
  Headphones,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Star,
  Truck,
  Watch,
} from "lucide-react";
import { LiveMarketingContent, type MarketingAsset } from "@/components/MarketingContent/page";
import { useSiteConfig, whatsappLink } from "@/lib/siteConfig";
import dynamic from "next/dynamic";
import { productImageFallback } from "@/lib/imageFallback";
import ChristmasMotion from "@/components/ChristmasMotion/page";
import { FREE_RETAIL_SHIPPING_BANNER } from "@/lib/retailShipping";

const AppIntro = dynamic(() => import("@/components/AppIntro/page"), {
  ssr: false,
});

type MarketingDoc = Omit<MarketingAsset, "id"> & {
  active?: boolean;
  sortOrder?: number;
  startsAt?: { toDate?: () => Date };
  endsAt?: { toDate?: () => Date };
};

const FONENG_NEW_SKUS = new Set([
  "FN-40101",
  "FN-40102",
  "FN-40103",
  "FN-40104",
  "FN-40105",
  "FN-40106",
  "FN-40107",
  "FN-40108",
]);

const LOCATION_IMAGES = [
  {
    src: "/images/locations/plaza-carolina.webp",
    alt: "Fachada del punto TECPOINT en Plaza Carolina",
  },
  {
    src: "/images/locations/portal-viera.webp",
    alt: "Fachada del punto TECPOINT en Portal de Viera",
  },
  {
    src: "/brand/signal-field.svg",
    alt: "Sistema gráfico oficial de TECPOINT",
  },
];

function activeMarketingAssets(docs: Awaited<ReturnType<typeof getDocs>>["docs"]) {
  const now = Date.now();
  return docs
    .map((doc) => {
      const data = doc.data() as MarketingDoc;
      const startsAt = data.startsAt?.toDate?.()?.getTime?.() || 0;
      const endsAt = data.endsAt?.toDate?.()?.getTime?.() || Number.MAX_SAFE_INTEGER;
      return { id: doc.id, ...data, startsAt, endsAt };
    })
    .filter((item) => item.active !== false && (item.imageUrl || item.videoUrl) && item.startsAt <= now && item.endsAt >= now)
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));
}

export async function getServerSideProps({ res }: { res: { setHeader: (name: string, value: string) => void } }) {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=120");
  const [productDocs, bannerDocs, promotionDocs, settingsDoc] = await Promise.all([
    getDocs(collection(db, process.env.NEXT_PUBLIC_DATABASE_NAME as string)),
    getDocs(collection(db, "site_banners")).catch(() => null),
    getDocs(collection(db, "flash_promotions")).catch(() => null),
    getDoc(doc(db, "site_settings", "general")).catch(() => null),
  ]);

  const catalogProducts = publicCatalog([...productDocs.docs.map<Product>((doc) => {
    const data = doc.data();
    return enrichProduct({
      id: doc.id,
      ...data,
      fecha_agregado: data.fecha_agregado?.toDate
        ? data.fecha_agregado.toDate().toISOString()
        : null,
    } as Product);
  }), ...approvedCatalogProducts()])
    .filter((product) =>
      currentCatalog.records.some(
        (item) => item.sku === String(product.sku || "").trim(),
      ),
    )
    .sort((a, b) => {
      const dateA = a.fecha_agregado
        ? new Date(a.fecha_agregado).getTime()
        : 0;
      const dateB = b.fecha_agregado
        ? new Date(b.fecha_agregado).getTime()
        : 0;
      return dateB - dateA;
    });

  const completeProducts = catalogProducts.filter((product) => Boolean(product.extradata?.stock));
  const fonengNewProducts = catalogProducts.filter((product) => FONENG_NEW_SKUS.has(product.sku));

  const products = [
    ...fonengNewProducts,
    ...completeProducts.filter((product) => !FONENG_NEW_SKUS.has(product.sku)),
  ]
    .sort((a, b) => {
      const fonengA = FONENG_NEW_SKUS.has(a.sku);
      const fonengB = FONENG_NEW_SKUS.has(b.sku);
      if (fonengA !== fonengB) return fonengA ? -1 : 1;
      if (fonengA && fonengB) return a.sku.localeCompare(b.sku);
      const promotionA = productPromotion(a);
      const promotionB = productPromotion(b);
      if (promotionA && promotionB) {
        return promotionB.percent - promotionA.percent;
      }
      if (promotionA) return -1;
      if (promotionB) return 1;
      return 0;
    })
    .slice(0, 8);
  const offerProducts = completeProducts
    .filter((product) => productPromotion(product) && imageFor(product) !== "/default-product.png")
    .sort((a, b) => (productPromotion(b)?.percent || 0) - (productPromotion(a)?.percent || 0))
    .slice(0, 4);
  return {
    props: {
      products,
      offerProducts,
      rockSpaceCount: currentCatalog.records.filter(
        (item) => item.brand === "Rock Space" && item.stock > 0,
      ).length,
      homepageBanners: activeMarketingAssets(bannerDocs?.docs || []),
      flashPromotion: activeMarketingAssets(promotionDocs?.docs || [])[0] || null,
      googleSiteVerification:
        settingsDoc?.data()?.googleSiteVerification ||
        process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ||
        "rGu_PQAnMb87mm_8dS9oWQPpkuhg8eUwEuC8-3xKiDc",
    },
  };
}

function imageFor(product: Product) {
  return (
    product.imagenes?.imagen_01?.img ||
    Object.values(product.imagenes || {})[0]?.img ||
    "/default-product.png"
  );
}

function priceFor(product: Product) {
  const value = Number(product.precio?.detalle || 0);
  return priceForNumber(value);
}

function priceForNumber(value: number) {
  return new Intl.NumberFormat("es-HN", {
    style: "currency",
    currency: "HNL",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

const QUICK_CATEGORIES = [
  { ...OFFICIAL_CATEGORIES[0], label: "Carga", icon: BatteryCharging },
  { ...OFFICIAL_CATEGORIES[1], label: "Protección", icon: ShieldCheck },
  { ...OFFICIAL_CATEGORIES[2], label: "Audio", icon: Headphones },
  { ...OFFICIAL_CATEGORIES[3], label: "Smart Tech", icon: Watch },
  { ...OFFICIAL_CATEGORIES[4], label: "Movilidad", icon: BriefcaseBusiness },
];

export default function Home({
  products,
  offerProducts,
  rockSpaceCount,
  homepageBanners,
  flashPromotion,
  googleSiteVerification,
}: {
  products: Product[];
  offerProducts: Product[];
  rockSpaceCount: number;
  homepageBanners: MarketingAsset[];
  flashPromotion: MarketingAsset | null;
  googleSiteVerification: string;
}) {
  const { locations, onlineWhatsApp } = useSiteConfig();
  const retailLocations = locations.filter(
    (location) => !location.name.toLowerCase().includes("mayoreo"),
  );
  const selectedProducts = products
    .filter(
      (product) =>
        product.producto &&
        product.slug &&
        product.precio?.detalle &&
        (product.extradata?.stock || FONENG_NEW_SKUS.has(product.sku)) &&
        !isGenericProduct(product) &&
        imageFor(product) !== "/default-product.png",
    )
    .slice(0, 8);

  return (
    <>
      <AppIntro />
      <ChristmasMotion />
      <Head>
        <title>TECPOINT | Tecnología bien elegida</title>
        <meta
          name="description"
          content="Accesorios tecnológicos seleccionados, compatibilidad clara y atención cercana en Honduras."
        />
        {googleSiteVerification && (
          <meta
            name="google-site-verification"
            content={googleSiteVerification}
          />
        )}
        <meta
          name="keywords"
          content="accesorios tecnológicos Honduras, cargadores, audífonos, power banks, protección de pantalla, TECPOINT"
        />
        <meta property="og:url" content="https://tecpoint.ws" />
        <meta property="og:title" content="TECPOINT | Tecnología bien elegida" />
        <meta
          property="og:description"
          content="Productos seleccionados y una experiencia cuidada para comprar tecnología con confianza."
        />
        <meta property="og:image" content="https://tecpoint.ws/images/og_image.png" />
        <meta property="og:locale" content="es_HN" />
        <meta name="twitter:card" content="summary_large_image" />
        <link rel="canonical" href="https://tecpoint.ws/" />
        <link rel="alternate" hrefLang="es-HN" href="https://tecpoint.ws/" />
        <link rel="alternate" hrefLang="x-default" href="https://tecpoint.ws/" />
        <link rel="icon" href="/brand/isologo.svg" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@graph": [
                {
                  "@type": "Organization",
                  "@id": "https://tecpoint.ws/#organization",
                  name: "TECPOINT",
                  url: "https://tecpoint.ws/",
                  logo: "https://tecpoint.ws/brand/logo-horizontal.svg",
                  sameAs: [
                    "https://www.instagram.com/tecpoint_distribucion/",
                    "https://www.facebook.com/Tecpoint.Distribucion/",
                    "https://www.tiktok.com/@tecpoint.ws",
                  ],
                },
                {
                  "@type": "WebSite",
                  "@id": "https://tecpoint.ws/#website",
                  url: "https://tecpoint.ws/",
                  name: "TECPOINT",
                  publisher: { "@id": "https://tecpoint.ws/#organization" },
                  potentialAction: {
                    "@type": "SearchAction",
                    target: {
                      "@type": "EntryPoint",
                      urlTemplate: "https://tecpoint.ws/shop?search={search_term_string}",
                    },
                    "query-input": "required name=search_term_string",
                  },
                },
                {
                  "@type": "Store",
                  name: "TECPOINT Plaza Carolina",
                  address: {
                    "@type": "PostalAddress",
                    addressLocality: "San Pedro Sula",
                    streetAddress: "Plaza Carolina, segundo nivel, bulevar Mackay",
                    addressCountry: "HN",
                  },
                  telephone: "+50493385732",
                  parentOrganization: { "@id": "https://tecpoint.ws/#organization" },
                },
                {
                  "@type": "Store",
                  name: "TECPOINT Portal de Viera",
                  address: {
                    "@type": "PostalAddress",
                    addressLocality: "Tegucigalpa",
                    streetAddress: "Portal de Viera, tercer nivel, km 3 carretera a El Hatillo",
                    addressCountry: "HN",
                  },
                  telephone: "+50495200523",
                  parentOrganization: { "@id": "https://tecpoint.ws/#organization" },
                },
              ],
            }),
          }}
        />
      </Head>

      <div className={styles.announcement}>
        <span><b>MERRY TECPOINT</b> · REGALOS QUE CONECTAN</span>
        <span>{FREE_RETAIL_SHIPPING_BANNER}</span>
      </div>

      <NavbarMenu />

      <LiveMarketingContent initialBanners={homepageBanners} initialPromotion={flashPromotion} />

      <main className={styles.page}>
        <section className={styles.quickPaths} aria-label="Comprar por necesidad">
          <div className={styles.quickPathsIntro}>
            <span>COMPRAR POR NECESIDAD</span>
            <strong>Encuentre más rápido.</strong>
          </div>
          <div className={styles.quickPathsGrid}>
            {QUICK_CATEGORIES.map(({ slug, label, icon: Icon }) => (
              <Link href={`/categories/${slug}`} key={slug}>
                <Icon size={22} strokeWidth={1.7} />
                <span>{label}</span>
                <b>↗</b>
              </Link>
            ))}
          </div>
          <Link className={styles.quickPathsAll} href="/categories">
            Ver todas
          </Link>
        </section>

        <section className={styles.hero}>
          <div className={styles.heroCopy}>
            <div className={styles.seasonalBadge}><span>MERRY TECPOINT</span><i>NAVIDAD 2026</i></div>
            <p className={styles.eyebrow}>EL PUNTO DE LA TECNOLOGÍA</p>
            <h1>
              Regalos
              <br />
              <span>que conectan.</span>
            </h1>
            <p className={styles.lead}>
              Tecnología para sorprender a quienes más querés, con productos
              seleccionados y una experiencia de compra cuidada.
            </p>
            <div className={styles.actions}>
              <Link className={styles.primaryButton} href="/shop">
                Explorar productos
              </Link>
              <a className={styles.secondaryButton} href="#experiencia">
                Conocer TECPOINT
              </a>
            </div>
            <div className={styles.proof}>
              <div><strong>3</strong><span>puntos de atención</span></div>
              <div><strong>HN</strong><span>cobertura nacional</span></div>
              <div><strong>+1,400</strong><span>productos registrados</span></div>
            </div>
          </div>
          <div className={styles.heroVisual}>
            <Image
              src="/images/producto-editorial-2026.webp"
              alt="Accesorios tecnológicos seleccionados por TECPOINT"
              fill
              priority={!homepageBanners.length}
              quality={85}
              sizes="(max-width: 900px) 100vw, 1200px"
            />
            <div className={styles.heroSignal} aria-hidden="true">
              <Image src="/brand/isologo.svg" alt="" width={190} height={190} />
            </div>
            <div className={styles.heroMotion} aria-hidden="true">
              <span>REGALA</span>
              <span>CELEBRA</span>
              <span>CONECTA</span>
            </div>
            <div className={styles.heroSeal}>
              <Image src="/brand/isologo.svg" alt="" width={62} height={62} />
              <span>SELECCIÓN TECPOINT</span>
            </div>
            <div className={styles.heroTicker} aria-hidden="true">
              <span>REGALOS</span>
              <span>MOMENTOS</span>
              <span>TECNOLOGÍA</span>
              <span>MERRY TECPOINT</span>
            </div>
          </div>
        </section>

        <section className={styles.casePromotion} aria-labelledby="case-promotion-title">
          <div className={styles.casePromotionBadge} aria-hidden="true">
            <strong>15%</strong>
            <span>DE DESCUENTO</span>
          </div>
          <div className={styles.casePromotionCopy}>
            <p className={`${styles.eyebrow} ${styles.light}`}>PROTECCIÓN EN PROMOCIÓN</p>
            <h2 id="case-promotion-title">Cobertores Ghostek + XBase.</h2>
            <p>
              Diseños resistentes y compatibles para proteger su teléfono con
              15% de descuento por tiempo limitado.
            </p>
            <Link href="/colecciones/cobertores-ghostek-xbase-15">
              Ver cobertores con 15% →
            </Link>
          </div>
          <div className={styles.casePromotionBrands} aria-label="Marcas participantes">
            <Image src="/logos/ghostek.png" alt="Ghostek" width={210} height={80} />
            <span />
            <Image src="/logos/xbase.png" alt="XBase" width={210} height={80} />
          </div>
        </section>

        <section className={styles.trustStrip} aria-label="Beneficios de comprar en TECPOINT">
          <div><Truck size={24} /><span><strong>Envíos nacionales</strong><small>Reciba donde esté</small></span></div>
          <div><BadgeCheck size={24} /><span><strong>Compatibilidad clara</strong><small>Elija con confianza</small></span></div>
          <div><ShieldCheck size={24} /><span><strong>Compra con respaldo</strong><small>Garantía y atención</small></span></div>
          <div><MessageCircle size={24} /><span><strong>Ayuda por WhatsApp</strong><small>Asesoría antes de comprar</small></span></div>
        </section>

        <section className={styles.categories}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>ENCUENTRE SU PUNTO</p>
              <h2>Comprar por necesidad.</h2>
            </div>
            <p>
              Una navegación sencilla que comienza por lo que usted necesita
              resolver.
            </p>
          </div>
          <div className={styles.categoryGrid}>
            {OFFICIAL_CATEGORIES.map((category, index) => (
              <Link
                className={styles.categoryCard}
                href={`/categories/${category.slug}`}
                key={category.slug}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <b>↘</b>
                <h3>{category.name}</h3>
                <p>{category.description}</p>
                <strong>Explorar →</strong>
              </Link>
            ))}
          </div>
        </section>

        <section className={styles.brands} aria-labelledby="brands-title">
          <div className={styles.brandIntro}>
            <p className={styles.eyebrow}>MARCAS SELECCIONADAS</p>
            <h2 id="brands-title">Tecnología con respaldo.</h2>
            <p>
              Explore el catálogo por marca y encuentre opciones compatibles
              con su dispositivo y su forma de usar la tecnología.
            </p>
          </div>
          <div className={styles.brandGrid}>
            {brandAssets.map((brand) => (
              <Link
                href={`/shop?page=1&brand=${encodeURIComponent(brand.name)}`}
                className={styles.brandCard}
                key={brand.name}
                data-brand={brand.name}
                aria-label={`Ver productos ${brand.name}`}
              >
                <Image
                  src={brand.logo}
                  alt={brand.name}
                  width={180}
                  height={70}
                />
              </Link>
            ))}
          </div>
        </section>

        {offerProducts.length > 0 && (
          <section className={styles.offers} aria-labelledby="offers-title">
            <div className={styles.sectionHeading}>
              <div>
                <p className={styles.eyebrow}>AHORRE AL ELEGIR MEJOR</p>
                <h2 id="offers-title">Ofertas TECPOINT.</h2>
              </div>
              <Link className={styles.darkButton} href="/shop">
                Ver todas las ofertas
              </Link>
            </div>
            <div className={styles.offerGrid}>
              {offerProducts.map((product) => {
                const promotion = productPromotion(product);
                if (!promotion) return null;
                return (
                  <article className={styles.offerCard} key={product.id}>
                    <Link className={styles.offerImage} href={`/shop/${preferredProductSlug(product)}`}>
                      <span>-{promotion.percent}%</span>
                      <Image
                        src={imageFor(product)}
                        alt={product.producto}
                        fill
                        sizes="(max-width: 680px) 100vw, (max-width: 1100px) 50vw, 25vw"
                        onError={productImageFallback}
                      />
                    </Link>
                    <div className={styles.offerInfo}>
                      <small>{product.marca_producto?.marca || "TECPOINT"} · {product.sku}</small>
                      <h3>{product.producto}</h3>
                      <div className={styles.offerPrices}>
                        <span>{priceForNumber(promotion.regularPrice)}</span>
                        <strong>{priceForNumber(promotion.promotionalPrice)}</strong>
                      </div>
                      <p>Ahorras {priceForNumber(promotion.regularPrice - promotion.promotionalPrice)}</p>
                      <Link href={`/shop/${preferredProductSlug(product)}`}>Ver oferta <ArrowUpRight size={15} /></Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        <section className={styles.products}>
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>NUEVA MARCA · FONENG</p>
              <h2>Energía que va con vos.</h2>
            </div>
            <Link className={styles.darkButton} href="/shop?search=Foneng">
              Ver productos FONENG
            </Link>
          </div>
          <div className={styles.productGrid}>
            {selectedProducts.map((product, index) => {
              const promotion = productPromotion(product);
              const savings = promotion
                ? promotion.regularPrice - promotion.promotionalPrice
                : 0;
              return (
              <article className={`${styles.productCard} ${promotion ? styles.offerCard : ""}`} key={product.id}>
                <Link
                  className={styles.productImage}
                  href={`/shop/${preferredProductSlug(product)}`}
                  aria-label={`Ver ${product.producto}`}
                >
                  {FONENG_NEW_SKUS.has(product.sku) ? (
                    <span>Nuevo · FONENG</span>
                  ) : promotion ? (
                    <span className={styles.offerBadge}>Merry TECPOINT · -{promotion.percent}%</span>
                  ) : isNewProduct(product) ? <span>Nuevo</span> : index < 2 && <span>Selección</span>}
                  <Image
                    src={imageFor(product)}
                    alt={product.producto}
                    fill
                    sizes="(max-width: 680px) 100vw, (max-width: 1100px) 50vw, 25vw"
                    onError={productImageFallback}
                  />
                </Link>
                <div className={styles.productInfo}>
                  <small>
                    {product.marca_producto?.marca || "TECPOINT"} · {product.sku}
                  </small>
                  <h3>{product.producto}</h3>
                  <div className={styles.productPriceRow}>
                    <div className={styles.productPrice}>
                      {promotion && <del>L {promotion.regularPrice.toFixed(2)}</del>}
                      <strong>
                        {promotion
                          ? `L ${promotion.promotionalPrice.toFixed(2)}`
                          : priceFor(product)}
                      </strong>
                      {promotion && <small>Ahorras L {savings.toFixed(2)}</small>}
                    </div>
                    <Link href={`/shop/${preferredProductSlug(product)}`}>Ver producto +</Link>
                  </div>
                </div>
              </article>
              );
            })}
          </div>
        </section>

        <section className={styles.rockSpace} aria-labelledby="rock-space-title">
          <div className={styles.rockSpaceCopy}>
            <Image
              src="/logos/rock-space-white.png"
              alt="Rock Space"
              width={210}
              height={76}
            />
            <p className={`${styles.eyebrow} ${styles.light}`}>
              CENTRO AUTORIZADO DE PROTECCIÓN
            </p>
            <h2 id="rock-space-title">
              Protección hecha
              <br />
              <span>para su dispositivo.</span>
            </h2>
            <p>
              Láminas, plotters y suministros Rock Space para una instalación
              precisa. Actualmente contamos con {rockSpaceCount} referencias
              disponibles.
            </p>
            <Link
              className={styles.rockSpaceButton}
              href="/shop?page=1&brand=Rock%20Space&search="
            >
              Explorar Rock Space
            </Link>
          </div>
          <div className={styles.rockSpaceMotion} aria-hidden="true">
            <div className={styles.motionOrb} />
            <div className={styles.motionFilm}>
              <span>SELF HEALING</span>
              <span>PRIVACY</span>
              <span>MATTE</span>
              <span>UV HD</span>
              <span>SELF HEALING</span>
            </div>
            <div className={styles.motionPhone}>
              <div />
            </div>
            <div className={styles.motionGrid} />
          </div>
        </section>

        <section className={styles.experience} id="experiencia">
          <div className={styles.experienceImage}>
            <Image
              src="/images/campaign-next-generation-devices.webp"
              alt="Dispositivos móviles premium de nueva generación en un ambiente lifestyle"
              fill
              quality={85}
              sizes="(max-width: 900px) 100vw, 1200px"
            />
          </div>
          <div className={styles.experienceCopy}>
            <p className={`${styles.eyebrow} ${styles.light}`}>SIEMPRE ACTUALIZADOS</p>
            <h2>Accesorios para todos.</h2>
            <p>
              Desde los formatos clásicos hasta los plegables más recientes:
              encuentre protección, energía y audio para acompañar su tecnología.
              Si no está seguro de la compatibilidad, un asesor le orientará sin presión.
            </p>
            <ol>
              <li><span>01</span><div><strong>Selección con criterio</strong><p>Productos elegidos por utilidad, calidad y diseño.</p></div></li>
              <li><span>02</span><div><strong>Confianza al elegir</strong><p>Información y compatibilidad presentadas con claridad.</p></div></li>
              <li><span>03</span><div><strong>Experiencia cuidada</strong><p>Atención cercana antes, durante y después de la compra.</p></div></li>
            </ol>
          </div>
        </section>

        <section className={styles.advisor}>
          <div className={styles.advisorCopy}>
            <p className={`${styles.eyebrow} ${styles.light}`}>COMPATIBILIDAD PRIMERO</p>
            <h2>¿No sabe cuál elegir?</h2>
            <p>
              Envíenos el modelo exacto de su dispositivo. Un asesor le ayudará
              a identificar la opción adecuada.
            </p>
          </div>
          <div className={styles.advisorAction}>
            <div className={styles.advisorMark}>
              <Image src="/brand/isologo.svg" alt="" width={120} height={120} />
            </div>
            <span>ASESORÍA PERSONALIZADA</span>
            <strong>Confirme antes de comprar.</strong>
            <a
              className={styles.advisorButton}
              href={whatsappLink(onlineWhatsApp, "Hola, necesito ayuda para elegir un accesorio compatible.")}
              target="_blank"
              rel="noreferrer"
            >
              Consultar compatibilidad <b>↗</b>
            </a>
          </div>
        </section>

        <section className={styles.locations} id="ubicaciones">
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>CERCA DE USTED</p>
              <h2>Dos puntos de atención.</h2>
            </div>
            <p>
              Visítenos, solicite pick up o reciba su pedido en cualquier lugar
              de Honduras.
            </p>
          </div>
          <div className={styles.locationGrid}>
            {retailLocations.map((location, index) => (
              <article key={location.name}>
                <div className={styles.locationVisual}>
                  <Image
                    className={styles.locationPhoto}
                    src={LOCATION_IMAGES[index].src}
                    alt={LOCATION_IMAGES[index].alt}
                    fill
                    sizes="(max-width: 680px) 100vw, 33vw"
                  />
                  <span className={styles.locationShade} aria-hidden="true" />
                  <strong>0{index + 1}</strong>
                  <Image className={styles.locationMark} src="/brand/isologo.svg" alt="" width={58} height={58} />
                </div>
                <div className={styles.locationContent}>
                  <small><MapPin size={13} />{location.city}</small>
                  <h3>{location.name}</h3>
                  <p>{location.detail}</p>
                  <div className={styles.locationActions}>
                    <a href={location.maps} target="_blank" rel="noreferrer">
                      <MapPin size={16} /> Cómo llegar
                    </a>
                    <a href={whatsappLink(location.phone, `Hola TECPOINT, deseo comunicarme con ${location.name}.`)} target="_blank" rel="noreferrer">
                      <MessageCircle size={16} /> WhatsApp
                    </a>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.opinions} aria-labelledby="opiniones-title">
          <div className={styles.opinionIntro}>
            <p className={`${styles.eyebrow} ${styles.light}`}>OPINIONES REALES</p>
            <h2 id="opiniones-title">Su experiencia también cuenta.</h2>
            <p>Consulte lo que otras personas comparten en Google o deje su opinión después de visitarnos.</p>
            <div className={styles.opinionStars} aria-label="Opiniones disponibles en Google">
              {[0, 1, 2, 3, 4].map((star) => <Star key={star} size={18} fill="currentColor" />)}
              <span>Opiniones en Google</span>
            </div>
          </div>
          <div className={styles.opinionLinks}>
            {retailLocations.map((location) => (
              <a key={location.name} href={location.maps} target="_blank" rel="noreferrer">
                <span>{location.city}</span>
                <strong>{location.name}</strong>
                <small>Ver ubicación y opiniones <ArrowUpRight size={16} /></small>
              </a>
            ))}
          </div>
        </section>

        <section className={styles.closing}>
          <div className={styles.closingMark} aria-hidden="true">
            <Image src="/brand/isologo.svg" alt="" width={96} height={96} />
          </div>
          <div>
            <p className={`${styles.eyebrow} ${styles.light}`}>TECNOLOGÍA QUE SE SIENTE</p>
            <h2>Encuentre la opción adecuada para usted.</h2>
          </div>
          <Link className={styles.whiteButton} href="/shop">Comprar ahora</Link>
        </section>
      </main>

      <Footer hideWholesaleLocation />
    </>
  );
}
