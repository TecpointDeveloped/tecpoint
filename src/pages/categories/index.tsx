import Head from "next/head";
import { RETAIL_CATEGORY_GROUPS, RETAIL_CATEGORY_LABELS, RETAIL_WATCH_CATEGORY } from "@/lib/retailDiscovery";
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
            <p>ENCUENTRE SU PRODUCTO POR TIPO</p>
            <h1>Accesorios para celular, carro y más.</h1>
          </div>
          <Image src="/brand/isologo.svg" alt="" width={170} height={170} />
        </section>

        <div className={styles.groups}>
          {RETAIL_CATEGORY_GROUPS.map((group, index) => (
            <section key={group.title} aria-labelledby={`group-${index}`}>
              <h2 id={`group-${index}`} className={styles.groupTitle}>{group.title}</h2>
              <div className={styles.groupGrid}>
                {group.categories.map((categorySlug) => {
                  const category = OFFICIAL_CATEGORIES.find((item) => item.slug === categorySlug);
                  const watches = categorySlug === RETAIL_WATCH_CATEGORY;
                  if (!category && !watches) return null;
                  return (
                    <Link key={categorySlug} href={watches ? `/shop?category=${RETAIL_WATCH_CATEGORY}` : `/categories/${categorySlug}`} className={styles.groupCard}>
                      <h3>{watches ? "Relojes inteligentes" : (RETAIL_CATEGORY_LABELS[categorySlug] ?? category?.name)}</h3>
                      <p>{watches ? "Smartwatches y relojes deportivos." : category?.description}</p>
                      <strong>Ver productos <span aria-hidden="true">→</span></strong>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
          <section aria-labelledby="liquidacion-heading">
            <h2 id="liquidacion-heading" className={styles.groupTitle}>Últimas unidades</h2>
            <Link href={`/shop?category=${RETAIL_LIQUIDATION_SLUG}`} className={styles.groupCard}>
              <h3>Liquidación</h3>
              <p>Productos con una o dos unidades disponibles.</p>
              <strong>Ver liquidación <span aria-hidden="true">→</span></strong>
            </Link>
          </section>
        </div>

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
