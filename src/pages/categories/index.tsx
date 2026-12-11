import Head from "next/head";
import { RETAIL_CATEGORY_LABELS } from "@/lib/retailDiscovery";
import Link from "next/link";
import Image from "next/image";
import NavbarMenu from "@/components/navbarmenu/page";
import Footer from "@/components/Footer/page";
import { OFFICIAL_CATEGORIES, RETAIL_LIQUIDATION_SLUG } from "@/lib/catalog";
import styles from "@/styles/categories2026.module.css";
import { useSiteConfig, whatsappLink } from "@/lib/siteConfig";

export default function Categories() {
  const { onlineWhatsApp } = useSiteConfig();
  return (
    <>
      <Head>
        <title>Categorías de accesorios para celular y carro | TECPOINT</title>
        <meta
          name="description"
          content="Explorá las categorías de la tienda: protección para celulares, carga y energía, audio, accesorios para carro y organizadores para viajes."
        />
        <link rel="canonical" href="https://tecpoint.ws/categories" />
      </Head>
      <NavbarMenu />

      <main className={styles.page}>
        <section className={styles.hero}>
          <div>
            <p>SIETE FORMAS DE ENCONTRAR SU PUNTO</p>
            <h1>Accesorios para celular, carro y más.</h1>
          </div>
          <Image src="/brand/isologo.svg" alt="" width={170} height={170} />
        </section>

        <section className={styles.grid}>
          {OFFICIAL_CATEGORIES.map((category, index) => (
            <Link
              href={`/categories/${category.slug}`}
              key={category.slug}
              className={styles.card}
            >
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h2>{RETAIL_CATEGORY_LABELS[category.slug] ?? category.name}</h2>
                <p>{category.description}</p>
              </div>
              <strong>Explorar categoría →</strong>
            </Link>
          ))}
          <Link href={`/shop?category=${RETAIL_LIQUIDATION_SLUG}`} className={styles.card}>
            <span>Oferta</span>
            <div>
              <h2>Liquidación</h2>
              <p>Productos con una o dos unidades disponibles.</p>
            </div>
            <strong>Ver últimas unidades →</strong>
          </Link>
        </section>

        <section className={styles.help}>
          <div>
            <p>¿No sabe cuál elegir?</p>
            <h2>Un asesor puede confirmar compatibilidad por usted.</h2>
          </div>
          <a
            href={whatsappLink(onlineWhatsApp, "Hola TECPOINT, necesito ayuda para encontrar un producto compatible.")}
            target="_blank"
            rel="noreferrer"
          >
            Consultar por WhatsApp
          </a>
        </section>
      </main>
      <Footer />
    </>
  );
}
