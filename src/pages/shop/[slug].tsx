import Head from "next/head";
import Image from "next/image";
import Link from "next/link";
import Footer from "@/components/Footer/page";
import NavbarMenu from "@/components/navbarmenu/page";
import { GetStaticPaths, GetStaticProps } from "next";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "@/database/Config";
import { Product, BannerInterface } from "../../types/ProductTypes";
import { Separator } from "@/components/ui/separator";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, } from "@/components/ui/carousel";
import { useEffect, useState } from "react";
import { useCartStore } from "../../lib/cartStore";
import { trackAddToCart, trackContact, trackViewContent } from "@/lib/tracking";
import {
  BatteryCharging,
  Cable,
  Headphones,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import detailStyles from "@/styles/productDetail2026.module.css";
import {
  enrichProduct,
  approvedCatalogProducts,
  isPublicProduct,
  preferredProductSlug,
  isNewProduct,
  productPromotion,
} from "@/lib/catalog";
import { retailProductsSubtotalCents, retailShippingEligibility, retailShippingWhatsApp } from "@/lib/retailShipping";
import { auditedRetailSku } from "@/lib/retailAuditDec09";
import { brandLogo, canonicalBrandName } from "@/lib/brands";
import { retailProductSeo } from "@/lib/retailProductSeo";
import { useSiteConfig, whatsappLink } from "@/lib/siteConfig";
import { productImageFallback } from "@/lib/imageFallback";
import { applyRetailEditorial, legacySpecificationRows, retailSkuKey, type RetailEditorialMap } from "@/lib/retailEditorial";
import { getPublicRetailEditorial } from "@/lib/retailEditorial.server";
import { retailAvailabilityPoints } from "@/lib/retailAvailability.server";

interface ProductDetailProps {
  related?: Array<{ name: string; slug: string }>;
  product: Product | null;
  availabilityPoints: string[];
  Banners: BannerInterface[]
  ghostekVariants?: Array<{ sku: string; slug: string; color: string; device: string; image: string }>;
}

function ghostekVariantParts(description: string) {
  const [name, ...colorParts] = description.split(/\s+-\s+/);
  const deviceAt = name.search(/\b(?:iPhone|Samsung|AirPods?)\b/i);
  if (deviceAt < 0 || colorParts.length === 0) return null;
  return {
    family: name.slice(0, deviceAt).replace(/\bApple\s*$/i, "").trim().toLowerCase(),
    device: name.slice(deviceAt).trim(),
    color: colorParts.join(" - ").trim(),
  };
}

function ghostekVariantsFor(product: Product, contents: RetailEditorialMap) {
  if (product.marca_producto?.marca.toLowerCase() !== "ghostek" || !/case|cover|cobertor|funda|forro/i.test(product.producto)) return [];
  const all = approvedCatalogProducts();
  const source = all.find((item) => item.sku === product.sku);
  if (!source) return [];
  const selected = ghostekVariantParts(source.descripcion);
  if (!selected) return [];
  return all
    .filter((item) => item.marca_producto?.marca.toLowerCase() === "ghostek" && ghostekVariantParts(item.descripcion)?.family === selected.family && isPublicProduct(item) && item.extradata?.stock)
    .map((item) => {
      const parts = ghostekVariantParts(item.descripcion)!;
      const display = applyRetailEditorial(item, contents.get(retailSkuKey(item.sku)));
      return display.extradata?.retailEditorial?.visible === false ? null : { sku: item.sku, slug: preferredProductSlug(display), color: parts.color, device: parts.device, image: display.imagenes?.imagen_01?.img || "/brand/isologo.svg" };
    }).filter(item => item !== null);
}

interface CartItem {
  id: string;
  quantity: number;
  sku?: string;
  imagenes?: object;
  precio?: number;
  producto?: string;
}

export const getStaticPaths: GetStaticPaths = async () => {
  // Product pages are generated on first request and cached with ISR. Building
  // every catalog entry made deployments unnecessarily slow and fragile as the
  // inventory grew. `blocking` still returns complete HTML on the first visit,
  // so customers never see a temporary "Producto no encontrado" state.
  return { paths: [], fallback: "blocking" };
};

import BannersData from "@/data/banners.json";

const editorialIcons = { sparkles: Sparkles, connection: Cable, shield: ShieldCheck, battery: BatteryCharging, sound: Headphones, compatibility: Smartphone };

export const getStaticProps: GetStaticProps = async ({ params }) => {
  const slug = String(params?.slug || "");
  const { contents, routes } = await getPublicRetailEditorial();
  const routedSku = routes.get(slug) || auditedRetailSku(slug);
  const candidates = approvedCatalogProducts();
  const approved = candidates.find(product => routedSku ? retailSkuKey(product.sku) === retailSkuKey(routedSku) : preferredProductSlug(product) === slug);
  const finish = (base?: Product) => {
    if (!base) return { notFound: true as const, revalidate: 30 };
    const product = applyRetailEditorial(base, contents.get(retailSkuKey(base.sku)));
    if (!isPublicProduct(product)) return { notFound: true as const, revalidate: 30 };
    const destination = preferredProductSlug(product);
    if (slug !== destination) {
      return product.extradata?.retailEditorial
        ? { redirect: { destination: "/shop/" + destination, statusCode: 301 as const }, revalidate: 30 }
        : { redirect: { destination: "/shop/" + destination, permanent: true }, revalidate: 30 };
    }
    const productBanner = BannersData.find(banner => banner.marca === product.marca_producto?.marca);
    const related = (product.extradata?.retailEditorial?.relatedSkus || []).flatMap(sku => {
      const found = candidates.find(item => retailSkuKey(item.sku) === sku);
      if (!found || sku === retailSkuKey(product.sku)) return [];
      const item = applyRetailEditorial(found, contents.get(sku));
      return isPublicProduct(item) ? [{ name: item.producto, slug: preferredProductSlug(item) }] : [];
    });
    return { props: { product, Banners: productBanner ? [productBanner] : [],
      availabilityPoints: retailAvailabilityPoints(product.sku, product.extradata?.stock === true),
      ghostekVariants: ghostekVariantsFor(product, contents), related }, revalidate: 30 };
  };
  try {
    const collectionName = process.env.NEXT_PUBLIC_DATABASE_NAME;
    if (!collectionName) return finish(approved);
    const products = collection(db, collectionName);
    const q = query(products, routedSku ? where("sku", "==", routedSku) : where("slug", "==", slug));
    const snapshot = await getDocs(q);
    let record: (typeof snapshot.docs)[number] | undefined = snapshot.docs.find(item => item.data().slug === slug) || snapshot.docs[0];
    if (!record && approved && !routedSku) {
      const matching = await getDocs(query(products, where("sku", "==", approved.sku)));
      record = matching.docs.find(item => preferredProductSlug(item.data() as Product) === slug) || matching.docs[0];
    }
    if (!record && !routedSku) {
      const all = await getDocs(products);
      record = all.docs.find(item => preferredProductSlug(item.data() as Product) === slug);
    }
    if (!record) return finish(approved);
    const data = record.data();
    const base = enrichProduct({
      ...data, id: record.id, fecha_agregado: data.fecha_agregado?.toDate?.().toISOString() || null,
    } as Product);
    return finish(isPublicProduct(base) ? base : approved);
  } catch (error) {
    console.error("Error fetching product by slug:", error);
    return finish(approved);
  }
};

const ProductDetail = ({ product, Banners, ghostekVariants = [], related = [], availabilityPoints = [] }: ProductDetailProps) => {
  const { mainWhatsApp } = useSiteConfig();
  const [isAddedToCart, setIsAddedToCart] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [showRemaining, setShowRemaining] = useState(false);
  const [added, setAdded] = useState(false);
  const [activeInfoTab, setActiveInfoTab] = useState<"features" | "description" | "specs">("features");
  // const route = useRouter();
  const addToCart = useCartStore((state) => state.addToCart);
  const promotion = product ? productPromotion(product) : null;
  const retailPrice = product
    ? promotion?.promotionalPrice ?? Number(product.precio.detalle || 0)
    : 0;

  const handleAddToCart = () => {
    if (product?.extradata?.stock === true && retailPrice > 0) {
      addToCart({
        id: product.id,
        quantity: quantity,
        sku: product.sku,
        imagenes: product.imagenes?.imagen_01?.img ||
          Object.values(product.imagenes || {}).find(image => image?.img)?.img ||
          "/brand/isologo.svg",
        precio: retailPrice,
        producto: product.producto,
      });
      trackAddToCart({
        id: product.sku || product.id,
        name: product.producto,
        price: retailPrice,
        quantity,
      });
      setIsAddedToCart(true);
    }
  };

  useEffect(() => {
    if (product) {
      trackViewContent({
        id: product.sku || product.id,
        name: product.producto,
        price: retailPrice,
      });
      const cart: CartItem[] = JSON.parse(localStorage.getItem("cart_tecpoint") || "[]");
      if (!Array.isArray(cart)) {
        setIsAddedToCart(false);
        return;
      }
      const isProductInCart = cart.some((item) => item.id === product.id);
      setIsAddedToCart(isProductInCart);
    }
  }, [product, retailPrice]);

  const handleQuantityChange = (operation: "increase" | "decrease") => {
    setQuantity((prev) => {
      if (operation === "increase") {
        if ((Number(product?.precio.detalle ?? 0) > 1000) && prev >= 10) {
          setAdded(true);
          return prev;
        }
        return prev + 1;
      } else {
        setAdded(false);
        return prev > 1 ? prev - 1 : 1;
      }
    });
  };

  if (!product) {
    return (
      <div>
        <NavbarMenu />

        <div className="h-[70vh] w-full grid place-content-center">
          <p className="text-center">Producto no encontrado</p>
        </div>
        <Footer />
      </div>
    );
  }

  const imagenesArray = Object.entries(product.imagenes || {})
    .filter(([, value]) => Boolean(value?.img?.trim()))
    .sort(([keyA], [keyB]) => {
      if (keyA === "imagen_01") return -1;
      if (keyB === "imagen_01") return 1;
      return keyA.localeCompare(keyB);
    })
    .map(([, value]) => value);
  const primaryImage = imagenesArray[0]?.img || "/brand/isologo.svg";
  const canAddToCart =
    product.extradata?.stock === true && Number(product.precio?.detalle) > 0;
  const shipping = retailShippingEligibility(retailProductsSubtotalCents([{ price: retailPrice, quantity }]));
  const editorial = product.extradata?.retailEditorial;
  const specificationEntries = editorial?.specifications || legacySpecificationRows(product.extradata?.especificaciones);
  const technicalEntries = [...specificationEntries, { label: "SKU", value: product.sku || "" },
    { label: "UPC", value: product.extradata?.upc || "" },
    { label: "Color", value: product.extradata?.color || "" },
  ].filter((item, index, all) => item.value && all.findIndex(row => row.label.toLowerCase() === item.label.toLowerCase()) === index);
  const compatibleWith = editorial ? editorial.compatibility
    : specificationEntries.find(entry => /compat/i.test(entry.label))?.value || "";
  const purchaseReasons = editorial?.showBenefits ? editorial.benefits.filter(item => !item.hidden) : [];
  const hasDescription = Boolean(product.descripcion || editorial?.features.length);
  const visibleTab = activeInfoTab === "features" && !purchaseReasons.length ? (hasDescription ? "description" : "specs")
    : activeInfoTab === "description" && !hasDescription ? "specs" : activeInfoTab;

  const suggestedSeo = retailProductSeo({
    name: product.producto,
    brand: product.marca_producto?.marca,
    sku: product.sku,
    description: product.descripcion,
  });
  const seo = {
    title: editorial?.seoTitle || (editorial?.automatic === false ? `${product.producto} | TECPOINT` : suggestedSeo.title),
    description: editorial?.seoDescription || (editorial?.automatic === false ? editorial.shortDescription || product.descripcion : suggestedSeo.description),
    alternate: editorial?.automatic === false ? undefined : suggestedSeo.alternate,
  };

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.producto || "",
    sku: product.sku || "",
    mpn: product.sku || "",
    ...(product.extradata?.upc
      ? { gtin: String(product.extradata.upc) }
      : {}),
    image: primaryImage || "",
    description: seo.description,
    category: product.categorias?.[0] || "",
    color: product.extradata?.color || undefined,
    brand: {
      "@type": "Brand",
      name: product.marca_producto?.marca || "Marca no disponible",
    },
    offers: {
      "@type": "Offer",
      url: `https://tecpoint.ws/shop/${product.slug}` || "#",
      priceCurrency: "HNL",
      price: retailPrice,
      availability:
        product.extradata?.stock === true
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  const handleToggleImages = () => {
    setShowRemaining((prevState) => !prevState);
  };

  const imagesToShow = showRemaining ? imagenesArray.slice(2) : imagenesArray.slice(0, 3);

  const banner =
    Banners.find(
      (item) =>
        canonicalBrandName(item.marca) ===
        canonicalBrandName(product.marca_producto?.marca),
    ) || {
      color: "000000",
      ImageBanner:
        brandLogo(product.marca_producto?.marca) || "/default-product.png",
    };

  return (
    <>
      <Head>
        <title>{seo.title}</title>
        <meta name="description" content={seo.description} />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema).replace(/</g, "\\u003c") }}
        />

        <meta property="og:type" content="product" />
        <meta property="og:title" content={seo.title} />
        <meta property="og:description" content={seo.description} />
        <meta property="og:url" content={`https://tecpoint.ws/shop/${product.slug}`} />
        <meta property="og:image" content={primaryImage} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:site_name" content="Tecpoint Distribucion - Honduras" />
        <meta property="og:locale" content="es_HN" />

        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={seo.title} />
        <meta name="twitter:description" content={seo.description} />
        <meta name="twitter:image" content={primaryImage} />
        <meta name="twitter:image:alt" content={imagenesArray[0]?.alt || product.producto || "Imagen del producto"} />

        <link rel="canonical" href={`https://tecpoint.ws/shop/${product.slug}`} />
        <link rel="alternate" hrefLang="es-HN" href={`https://tecpoint.ws/shop/${product.slug}`} />
        <link rel="alternate" hrefLang="x-default" href={`https://tecpoint.ws/shop/${product.slug}`} />
      </Head>

      <NavbarMenu />

      <main>
        <section className="flex flex-col lg:flex-row h-fit w-full gap-x-28 justify-center items-center overflow-hidden">
          <div className="flex flex-col gap-y-3 p-2 sm:pt-4">

            <Carousel className="border rounded-xl flex-1 sm:size-[480px] md:size-[500px]" opts={{ loop: true }}>
              <CarouselContent className="">
                {imagenesArray.length > 0 ?
                  imagenesArray.map((img, index) => (
                    <CarouselItem key={index}>
                      <Image
                        rel="noopener noreferrer"
                        quality={82}
                        priority={index === 0}
                        src={img.img || "/default-product.png"}
                        alt={img.alt || product.producto || `Imagen ${index + 1}`}
                        unoptimized={Boolean(editorial)}
                        className="flex-1 sm:size-[480px] md:size-[500px] aspect-square object-contain rounded-xl"
                        width={1100}
                        height={1100}
                        sizes="(max-width: 640px) 100vw, 500px"
                        onError={productImageFallback}
                      />
                    </CarouselItem>
                  )) :
                  <Image width={1100} height={1100} src="/default-product.png" className="flex-1 sm:size-[480px] md:size-[500px] aspect-square object-contain rounded-xl" alt="Default product image" />
                }
              </CarouselContent>
              <CarouselPrevious />
              <CarouselNext />
            </Carousel>

            <div className="flex p-2 md:p-0 w-full gap-x-2 flex-1 overflow-y-scroll sm:overflow-hidden md:overflow-hidden">
              {imagesToShow.map((img, index) => (
                <Image
                  key={index}
                  quality={65}
                  src={img.img || "/default-product.png"}
                  alt={img.alt || product.producto || `Imagen ${index + 1}`}
                  unoptimized={Boolean(editorial)}
                  className="size-[110px] md:size-[110px] aspect-square object-contain border cursor-pointer rounded-lg"
                  width={110}
                  height={110}
                  sizes="110px"
                  onError={productImageFallback}
                />
              ))}

              {/* Cuadro adicional para alternar entre las primeras y las restantes imágenes */}
              {imagenesArray.length > 3 && !showRemaining && (
                <button
                  type="button"
                  aria-label={`Mostrar ${imagenesArray.length - 3} imágenes adicionales`}
                  className="size-[110px] md:size-[110px] rounded-lg aspect-square flex items-center justify-center border bg-gray-200 cursor-pointer"
                  onClick={handleToggleImages}
                >
                  <span className="text-sm font-medium text-gray-600">
                    +{imagenesArray.length - 3}
                  </span>
                </button>
              )}

              {/* Botón para volver a las primeras imágenes */}
              {showRemaining && (
                <button
                  type="button"
                  className="size-[110px] md:size-[110px] rounded-lg aspect-square flex items-center justify-center border bg-gray-200 cursor-pointer"
                  onClick={handleToggleImages}
                >
                  <span className="text-sm font-medium text-gray-600">Ver menos</span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:w-[40%] p-3">
            <div className="flex flex-col gap-y-5">
              <Image
                quality={96}
                src={banner.ImageBanner || "/default-logo.png"}
                alt={`Logo de marca ${product.marca_producto?.marca || "desconocida"}`}
                height={28}
                width={150}
                priority
                unoptimized={true}
                className="h-[28px] w-[150px] aspect-[28/150] object-contain object-left"
              />
              {isNewProduct(product) && (
                <span className="w-fit rounded-full bg-[#c8102e] px-4 py-2 text-[10px] font-extrabold uppercase tracking-[.12em] text-white shadow-lg">
                  Nuevo ingreso
                </span>
              )}
              <h1 className="text-[26px] font-semibold max-w-full md:w-[450px] lg:w-[560px] leading-8 2xl:text-4xl break-words [overflow-wrap:anywhere]">
                {product.producto}
              </h1>
              {seo.alternate && <p className="text-sm text-gray-600">{seo.alternate}</p>}
              {editorial?.model && <p className="text-sm">Modelo: {editorial.model}</p>}
              {editorial?.shortDescription && <p className="text-sm text-gray-700">{editorial.shortDescription}</p>}

              {ghostekVariants.length > 0 && (() => {
                const selected = ghostekVariants.find((variant) => variant.sku === product.sku) || ghostekVariants[0];
                const devices = [...new Set(ghostekVariants.map((variant) => variant.device))];
                const colors = ghostekVariants.filter((variant) => variant.device === selected.device);
                return <div className={detailStyles.ghostekVariants} aria-label="Modelos y colores disponibles de este cobertor Ghostek">
                  <strong>Compatible con: {selected.device}</strong>
                  {devices.length > 1 && <div>{devices.map((device) => {
                    const variant = ghostekVariants.find((item) => item.device === device)!;
                    return <Link key={device} href={`/shop/${variant.slug}`} aria-current={device === selected.device ? "page" : undefined}>{device}</Link>;
                  })}</div>}
                  <strong>Color: {selected.color}</strong>
                  <div>{colors.map((variant) => <Link key={variant.sku} href={`/shop/${variant.slug}`} aria-current={variant.sku === product.sku ? "page" : undefined}>
                    <Image src={variant.image} alt="" width={38} height={38} unoptimized className={detailStyles.ghostekVariantImage} />
                    {variant.color}
                  </Link>)}</div>
                  <small>Selecciona el dispositivo antes de agregar al carrito. Solo aparecen variantes disponibles.</small>
                </div>;
              })()}

              <Separator />
            </div>

            <div className="flex flex-col gap-y-3 mt-3">
              <span className="flex justify-center items-center gap-x-2 w-fit">
                <p className="bg-black tracking-[-0.4px] w-fit h-fit md:text-[12px] 2xl:text-[17px] px-3 py-1 text-white rounded-[6px]">
                  SKU
                </p>
                <p className="text-md font-bold 2xl:text-[20px]">{product.sku}</p>
              </span>

              <span>
                {product.extradata?.stock ? (
                  <div className="bg-[#72ff56] w-fit px-4 py-1 rounded-[8px]">
                    <p className="font-bold text-[14px] text-[#287518]">Disponible</p>
                  </div>
                ) : (
                  <div className="bg-[#fcb9b9] w-fit px-4 py-1 rounded-[8px]">
                    <p className="text-[#b51d1d] font-bold text-[14px]">Agotado</p>
                  </div>
                )}
              </span>

              {availabilityPoints.length > 0 && (
                <section aria-label="Disponibilidad por bodega" className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900">
                    <MapPin className="size-4 text-[#c8102e]" aria-hidden="true" />
                    Disponible en
                  </h2>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {availabilityPoints.map(point => (
                      <li key={point} className="rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-semibold text-gray-800">
                        {point}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-gray-600">Confirmá disponibilidad antes de visitar.</p>
                </section>
              )}

              <div className="flex gap-x-12 md:py-4">
                <span className="flex flex-col gap-1">
                  <p className="text-[#696969]">Precio Detalle</p>
                  {promotion && (
                    <b className="w-fit rounded-lg bg-black px-3 py-1 text-[11px] font-black uppercase tracking-[.1em] text-white ring-2 ring-[#c8102e]">
                      <span className="text-[#ff334f]">Merry TECPOINT</span> · {promotion.percent}% OFF
                    </b>
                  )}
                  {promotion && <del className="text-sm text-[#7b8587]">HNL. {promotion.regularPrice.toFixed(2)}</del>}
                  <p className="text-2xl font-bold leading-6 text-[#c8102e]">
                    HNL. {retailPrice.toFixed(2)}
                  </p>
                  {promotion && (
                    <small className="font-bold text-[#c8102e]">
                      Ahorras HNL. {(promotion.regularPrice - promotion.promotionalPrice).toFixed(2)}
                    </small>
                  )}
                </span>

                {/* <span className="flex flex-col">
                <p className="text-[#696969]">Precio Mayoreo</p>
                <p className="text-2xl font-bold leading-4 text-[#42c928]">
                  {product.precio.mayoreo}.00
                </p>
              </span> */}
              </div>
            </div>

            <div className="flex items-center gap-x-2 mt-6">
              <button
                onClick={() => handleQuantityChange("decrease")}
                className="size-10 border rounded-[10px] text-lg hover:bg-[#ebebeb]"
              >
                -
              </button>
              <span className="text-lg font-semibold w-[30px] text-center">{quantity}</span>
              <button
                onClick={() => handleQuantityChange("increase")}
                className={`size-10 border rounded-[10px] text-lg ${added ? "bg-gray-200 cursor-not-allowed border-none" : "hover:bg-[#ebebeb]"}`}
                disabled={added}
              >
                +
              </button>
            </div>

            <div className="w-full flex flex-col mt-6 md:w-[470px]">
              <button
                onClick={handleAddToCart}
                disabled={!canAddToCart}
                className={`flex gap-x-3 px-6 items-center justify-center py-3 rounded-[6px] w-full border-[1.4px] transition-colors ${
                  canAddToCart
                    ? "bg-black text-white hover:bg-white border-black hover:text-black"
                    : "bg-[#e4e7e8] text-[#657074] border-[#d1d6d8] cursor-not-allowed"
                }`}
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.5" stroke="currentColor" className="size-6">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 0 0-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 0 0-16.536-1.84M7.5 14.25 5.106 5.272M6 20.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Zm12.75 0a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0Z" />
                </svg>

                {!canAddToCart
                  ? product.extradata?.stock
                    ? "Consultar precio por WhatsApp"
                    : "Producto agotado"
                  : isAddedToCart
                    ? "Agregar otra vez"
                    : "Agregar al carrito"}
              </button>

              <button
                onClick={() => {
                  const offer = promotion ? `\nPromoción: MERRY TECPOINT ${promotion.percent}% OFF\nPrecio normal: HNL. ${promotion.regularPrice.toFixed(2)}\nPrecio promocional mostrado: HNL. ${retailPrice.toFixed(2)}` : "";
                  const message = `https://tecpoint.ws/shop/${product.slug}\n\nHola Tecpoint, quiero ordenar un: \n \n${product.producto}\nSKU : ${product.sku}\ncantidad : ${quantity}${offer}${retailPrice > 0 ? `\n${retailShippingWhatsApp(shipping)}` : ""}`;
                  trackContact("WhatsApp producto");
                  const whatsappUrl = whatsappLink(mainWhatsApp, message);
                  window.open(whatsappUrl, "_blank");
                }}
                className={`flex gap-x-3 mt-1 px-16 items-center justify-center py-3 rounded-[6px] w-full 
              bg-[#25d366] text-white hover:bg-[#2cc564af] transition-colors
              `}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56.693 56.693" width="26" height="26" fill="currentColor">
                  <g>
                    <path fillRule="evenodd" clipRule="evenodd" d="M46.3802,10.7138c-4.6512-4.6565-10.8365-7.222-17.4266-7.2247c-13.5785,0-24.63,11.0506-24.6353,24.6333c-0.0019,4.342,1.1325,8.58,3.2884,12.3159l-3.495,12.7657l13.0595-3.4257c3.5982,1.9626,7.6495,2.9971,11.7726,2.9985h0.01c0.0008,0-0.0006,0,0.0002,0c13.5771,0,24.6293-11.0517,24.635-24.6347C53.5914,21.5595,51.0313,15.3701,46.3802,10.7138z M28.9537,48.6163h-0.0083c-3.674-0.0014-7.2777-0.9886-10.4215-2.8541l-0.7476-0.4437l-7.7497,2.0328l2.0686-7.5558l-0.4869-0.7748c-2.0496-3.26-3.1325-7.028-3.1305-10.8969c0.0044-11.2894,9.19-20.474,20.4842-20.474c5.469,0.0017,10.6101,2.1344,14.476,6.0047c3.8658,3.8703,5.9936,9.0148,5.9914,14.4859C49.4248,39.4307,40.2395,48.6163,28.9537,48.6163z" />
                    <path fillRule="evenodd" clipRule="evenodd" d="M40.1851,33.281c-0.6155-0.3081-3.6419-1.797-4.2061-2.0026c-0.5642-0.2054-0.9746-0.3081-1.3849,0.3081c-0.4103,0.6161-1.59,2.0027-1.9491,2.4136c-0.359,0.4106-0.7182,0.4623-1.3336,0.1539c-0.6155-0.3081-2.5989-0.958-4.95-3.0551c-1.83-1.6323-3.0653-3.6479-3.4245-4.2643c-0.359-0.6161-0.0382-0.9492,0.27-1.2562c0.2769-0.2759,0.6156-0.7189,0.9234-1.0784c0.3077-0.3593,0.4103-0.6163,0.6155-1.0268c0.2052-0.4109,0.1027-0.7704-0.0513-1.0784c-0.1539-0.3081-1.3849-3.3379-1.8978-4.5706c-0.4998-1.2001-1.0072-1.0375-1.3851-1.0566c-0.3585-0.0179-0.7694-0.0216-1.1797-0.0216s-1.0773,0.1541-1.6414,0.7702c-0.5642,0.6163-2.1545,2.1056-2.1545,5.1351c0,3.0299,2.2057,5.9569,2.5135,6.3676c0.3077,0.411,4.3405,6.6282,10.5153,9.2945c1.4686,0.6343,2.6152,1.013,3.5091,1.2966c1.4746,0.4686,2.8165,0.4024,3.8771,0.2439c1.1827-0.1767,3.6419-1.489,4.1548-2.9267c0.513-1.438,0.513-2.6706,0.359-2.9272C41.211,33.7433,40.8006,33.5892,40.1851,33.281z" />
                  </g>
                </svg>
                Ordenar Ahora
              </button>
            </div>

            {retailPrice > 0 && <div className="mt-3" role="status">
              <div className={detailStyles.shippingStatus}>
                <span className={shipping.qualifies ? detailStyles.truckDrive : detailStyles.truckProgress}><Image unoptimized height={28} width={28} src="/icons/truck.svg" alt="" /></span>
                <p>{shipping.message}</p>
              </div>
            </div>}
          </div>
        </section>

        <section className={detailStyles.motionBanner}>
          <div className={detailStyles.motionGrid} aria-hidden="true" />
          <div className={detailStyles.motionOrbit} aria-hidden="true">
            <Image src="/brand/isologo.svg" alt="" width={190} height={190} />
          </div>
          <Image
            className={detailStyles.brandWatermark}
            src={banner.ImageBanner || product.marca_producto?.logo || "/brand/isologo.svg"}
            alt=""
            width={760}
            height={280}
            unoptimized
          />
          <div className={detailStyles.motionCopy}>
            <p>{product.marca_producto?.marca} · SELECCIÓN TECPOINT</p>
            <h2>{product.producto}</h2>
            <span>Diseñado para conectar con su día.</span>
          </div>
          <div className={detailStyles.motionRail} aria-hidden="true">
            <span>TECNOLOGÍA QUE SE SIENTE</span>
            <span>CALIDAD</span>
            <span>COMPATIBILIDAD</span>
            <span>EXPERIENCIA</span>
          </div>
        </section>

        <article className={detailStyles.productStory}>
          <nav className={detailStyles.infoTabs} role="tablist" aria-label="Información del producto">
            {purchaseReasons.length > 0 && <button
              type="button"
              role="tab"
              aria-selected={visibleTab === "features"}
              aria-controls="product-features"
              className={activeInfoTab === "features" ? detailStyles.activeTab : ""}
              onClick={() => setActiveInfoTab("features")}
            >
              ¿Por qué elegir este producto?
            </button>}
            {hasDescription && <button
              type="button"
              role="tab"
              aria-selected={visibleTab === "description"}
              aria-controls="product-description"
              className={activeInfoTab === "description" ? detailStyles.activeTab : ""}
              onClick={() => setActiveInfoTab("description")}
            >
              Conozca el producto
            </button>}
            <button
              type="button"
              role="tab"
              aria-selected={visibleTab === "specs"}
              aria-controls="product-specs"
              className={activeInfoTab === "specs" ? detailStyles.activeTab : ""}
              onClick={() => setActiveInfoTab("specs")}
            >
              Ficha técnica
            </button>
          </nav>

          {visibleTab === "features" && <section id="product-features" role="tabpanel" className={detailStyles.features} aria-labelledby="feature-title">
            <div className={detailStyles.sectionIntro}>
              <p>LO ESENCIAL</p>
              <div><h2 id="feature-title">¿Por qué elegir este producto?</h2></div>
            </div>
            <div className={detailStyles.featureGrid}>
              {purchaseReasons.map((reason, index) => {
                const Icon = editorialIcons[reason.icon] || Sparkles;
                return (
                  <div className={detailStyles.featureCard} key={`${reason.title}-${index}`}>
                    <span>
                      <Icon aria-hidden="true" strokeWidth={1.8} />
                    </span>
                    <small>0{index + 1}</small>
                    <h3>{reason.title}</h3>
                    <p>{reason.description}</p>
                  </div>
                );
              })}
            </div>
          </section>}

          {visibleTab === "description" && <section id="product-description" role="tabpanel" className={detailStyles.singlePanel} aria-labelledby="description-title">
            <div className={detailStyles.description}>
              <p>DESCRIPCIÓN</p>
              <h2 id="description-title">Conozca el producto.</h2>
              <div className={detailStyles.descriptionRule} />
              {product.descripcion && <p className="whitespace-pre-line">{product.descripcion}</p>}
              {Boolean(editorial?.features.length) && <ul>{editorial?.features.map((feature,index)=><li key={index}>{feature}</li>)}</ul>}
            </div>
          </section>}

          {visibleTab === "specs" && <section id="product-specs" role="tabpanel" className={detailStyles.singlePanel} aria-labelledby="technical-title">
            <div className={detailStyles.specificationPanel}>
              <p>DATOS DEL PRODUCTO</p>
              <h2 id="technical-title">Ficha técnica.</h2>
              <p className={detailStyles.specificationLead}>Información para comparar el producto con su equipo y elegir con mayor seguridad.</p>
              <dl>
                {technicalEntries.map((entry) => (
                  <div key={entry.label}>
                    <dt>{entry.label}</dt>
                    <dd><strong>{entry.value}</strong></dd>
                  </div>
                ))}
              </dl>
              {compatibleWith && <div className={detailStyles.compatibilityGuide}>
                <div><span>Compatible con</span><strong>{compatibleWith}</strong></div>
                <a href={whatsappLink(mainWhatsApp, `Hola TECPOINT, necesito confirmar la compatibilidad de ${product.producto} (SKU ${product.sku}) con mi dispositivo.`)} target="_blank" rel="noreferrer">¿No está seguro? Hablar con un asesor →</a>
              </div>}
            </div>
          </section>}

          {Boolean(editorial?.videos.length) && <section className={detailStyles.singlePanel} aria-label="Videos del producto">
            <h2>Videos</h2>{editorial?.videos.map((video,index)=><figure key={index}><video className="max-w-full" controls playsInline preload="none" src={video.url} aria-label={video.alt||"Video del producto"} />{video.alt&&<figcaption>{video.alt}</figcaption>}</figure>)}
          </section>}
          {related.length > 0 && <section className={detailStyles.singlePanel} aria-label="Productos relacionados">
            <h2>Productos relacionados</h2><ul>{related.map(item=><li key={item.slug}><Link href={`/shop/${item.slug}`}>{item.name}</Link></li>)}</ul>
          </section>}
          {!editorial && <section
            className={`bg-[#ECECEC] flex flex-col md:gap-y-12 md:mt-10 ${(!product.secciones?.seccion_01?.imagenUrl || typeof product.secciones?.seccion_01?.imagenUrl !== 'string' || !product.secciones?.seccion_01?.imagenUrl.trim()) &&
              (!product.secciones?.seccion_02?.imagenUrl || typeof product.secciones?.seccion_02?.imagenUrl !== 'string' || !product.secciones?.seccion_02?.imagenUrl.trim()) &&
              (!product.secciones?.ficha_descriptiva?.ficha_image || typeof product.secciones?.ficha_descriptiva?.ficha_image !== 'string' || !product.secciones?.ficha_descriptiva?.ficha_image.trim()) ? 'hidden' : ''}`}
          >
            <div className="flex flex-col sm:flex-row gap-2 p-3 justify-center m-auto w-full max-w-[1600px]">
              {/* Primera Sección */}
              {product.secciones?.seccion_01?.imagenUrl && typeof product.secciones?.seccion_01?.imagenUrl === 'string' && product.secciones?.seccion_01?.imagenUrl.trim() && product.secciones?.seccion_01?.title?.trim() ? (
                <div className="flex size-full sm:size-1/2 md:w-1/2 lg:h-1/2 items-center justify-center relative cursor-pointer overflow-hidden group">
                  <Image
                    className="flex-1 size-full aspect-square object-cover"
                    width={800}
                    height={800}
                    src={product.secciones?.seccion_01?.imagenUrl || "/default-product.png"}
                    alt="Imagen de la primera sección"
                  />
                  <span className="flex-1 inset-0 bg-[#000000a4] backdrop-blur-sm absolute grid place-content-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <p className="text-center md:font-black text-3xl w-[300px] md:w-[280px] tracking-[-0.17px] text-white transform translate-y-8 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-500 ease-out">
                      {product.secciones?.seccion_01?.title}
                    </p>
                  </span>
                </div>
              ) : null}

              {/* Segunda Sección */}
              {product.secciones?.seccion_02?.imagenUrl && typeof product.secciones?.seccion_02?.imagenUrl === 'string' && product.secciones?.seccion_02?.imagenUrl.trim() && product.secciones?.seccion_02?.title?.trim() ? (
                <div className="flex size-full sm:size-1/2 md:w-1/2 lg:h-1/2 items-center justify-center relative cursor-pointer overflow-hidden group">
                  <Image
                    className="flex-1 w-full aspect-square object-cover"
                    width={800}
                    height={800}
                    src={product.secciones?.seccion_02?.imagenUrl || "/default-product.png"}
                    alt="Imagen de la segunda sección"
                  />
                  <span className="flex-1 inset-0 bg-[#000000a4] backdrop-blur-sm absolute grid place-content-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <p className="text-center md:font-black text-3xl w-[300px] md:w-[280px] tracking-[-0.17px] text-white transform translate-y-8 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition-all duration-500 ease-out">
                      {product.secciones?.seccion_02?.title}
                    </p>
                  </span>
                </div>
              ) : null}
            </div>

            <section className="flex flex-col gap-4 sm:flex-row md:flex-row p-3 items-center justify-center">
              {/* Ficha descriptiva */}
              {product.secciones?.ficha_descriptiva?.ficha_image && typeof product.secciones?.ficha_descriptiva?.ficha_image === 'string' && product.secciones?.ficha_descriptiva?.ficha_image.trim() ? (
                <picture className="md:size-[700px] overflow-hidden">
                  <Image
                    src={product.secciones?.ficha_descriptiva.ficha_image.trim() || "/default-product.png"}
                    width={800}
                    height={800}
                    alt="Ficha descriptiva"
                    className="hover:scale-110 transition-transform aspect-square object-cover"
                    quality={82}
                  />
                </picture>
              ) : null}

              {product.secciones?.ficha_descriptiva ? (
                <div className="w-full md:w-[700px] md:pl-12 flex flex-col gap-y-4 md:gap-y-6 text-balance">
                  {product.secciones?.ficha_descriptiva.ficha_title && typeof product.secciones?.ficha_descriptiva.ficha_title === 'string' && product.secciones?.ficha_descriptiva.ficha_title.trim() ? (
                    <h3 className="text-3xl md:text-[38px] font-black">
                      {product.secciones?.ficha_descriptiva.ficha_title}
                    </h3>
                  ) : null}

                  {product.secciones?.ficha_descriptiva.ficha_description && typeof product.secciones?.ficha_descriptiva.ficha_description === 'string' && product.secciones?.ficha_descriptiva.ficha_description.trim() ? (
                    <p className="text-[17px] lg:w-[580px] md:text-[20px] tracking-[-0.9px] leading-7 text-[#3c3c3c]">
                      {product.secciones?.ficha_descriptiva.ficha_description}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </section>
          </section>}

        </article>
      </main>

      <Footer />
    </>
  );
};

export default ProductDetail;
