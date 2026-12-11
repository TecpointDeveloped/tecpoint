// Same SKU, UPC and retail price verified on both published routes.
// Keep the URL selected by Google; leave distinct variants untouched.
const duplicatePairs = [
  ["AS-36412", "cargador-rapido-25-w-color-negro-as-36412", "cargador-samsung-rapido-25w-en-color-negro-as-36412"],
  ["BS-BC17PRMB", "forro-boulder-con-magsafe-para-iphone-17-pro-max-color-negro-bs-bc17prmb", "forro-xbase-boulder-con-magsafe-para-iphone-17-pro-max-en-color-negro-bs-bc17prmb"],
  ["BS-CKS26UC", "forro-crystal-skin-con-magsafe-para-samsung-s26-ultra-color-transparente-bs-cks26uc", "forro-xbase-crystal-skin-con-magsafe-para-samsung-s26-ultra-color-transparente"],
  ["BS-CL17PCL", "forro-crystalline-pro-con-magsafe-para-iphone-17-pro-color-transparente-bs-cl17pcl", "forro-xbase-crystalline-pro-con-magsafe-para-iphone-17-pro-color-transparente"],
  ["BS-DHK17C", "forro-duohybrid-con-base-para-iphone-17-color-transparente-bs-dhk17c", "forro-xbase-duohybrid-con-base-para-iphone-17-color-transparente"],
  ["BS-DHK17PMC", "forro-duohybrid-con-base-para-iphone-17-pro-max-color-transparente-bs-dhk17pmc", "forro-xbase-duohybrid-con-base-para-iphone-17-pro-max-color-transparente"],
  ["BS-DHKS26UCL", "forro-duohybrid-con-base-para-samsung-s26-ultra-color-transparente-bs-dhks26ucl", "forro-xbase-duohybrid-con-base-para-samsung-s26-ultra-color-transparente"],
  ["BS-DHP17PSB", "forro-duohybrid-para-iphone-17-pro-color-plateado-con-negro-bs-dhp17psb", "forro-xbase-duohybrid-para-iphone-17-pro-color-plateado-con-en-color-negro"],
  ["BS-L14PMPK", "forro-de-silicona-liquida-con-magsafe-para-iphone-14-pro-max-color-rosado-bs-l14pmpk", "forro-xbase-silicona-liquida-con-magsafe-para-iphone-14-pro-max-en-color-rosado"],
  ["BS-L15PMBK", "forro-de-silicona-liquida-con-magsafe-para-iphone-15-pro-max-color-negro-bs-l15pmbk", "forro-xbase-silicona-liquida-con-magsafe-para-iphone-15-pro-max-en-color-negro"],
  ["BS-L15PMGR", "forro-de-silicona-liquida-con-magsafe-para-iphone-15-pro-max-color-verde-bs-l15pmgr", "forro-xbase-silicona-liquida-con-magsafe-para-iphone-15-pro-max-color-verde"],
  ["BS-L17DG", "forro-de-silicona-liquida-con-magsafe-para-iphone-17-color-oro-desierto-bs-l17dg", "forro-xbase-silicona-liquida-con-magsafe-para-iphone-17-color-oro-desierto"],
  ["BS-L17PROBK", "forro-de-silicona-liquida-con-magsafe-para-iphone-17-pro-color-negro-bs-l17probk", "forro-xbase-silicona-liquida-con-magsafe-para-iphone-17-pro-en-color-negro"],
  ["BS-L17PROMBK", "forro-de-silicona-liquida-con-magsafe-para-iphone-17-pro-max-color-negro-bs-l17prombk", "forro-xbase-silicona-liquida-con-magsafe-para-iphone-17-pro-max-en-color-negro"],
  ["BS-PI17BK", "forro-protech-con-magsafe-para-iphone-17-color-negro-bs-pi17bk", "forro-xbase-protech-con-magsafe-para-iphone-17-en-color-negro"],
  ["BS-PI17PMB", "forro-protech-con-magsafe-para-iphone-17-pro-max-color-negro-bs-pi17pmb", "forro-xbase-protech-con-magsafe-para-iphone-17-pro-max-en-color-negro"],
  ["BS-PSS26UB", "forro-protech-con-magsafe-para-samsung-s26-ultra-color-negro-bs-pss26ub", "forro-xbase-protech-con-magsafe-para-samsung-s26-ultra-en-color-negro"],
  ["BS-S17IR", "forro-sparkle-con-magsafe-para-iphone-17-color-iridiscente-bs-s17ir", "forro-xbase-sparkle-con-magsafe-para-iphone-17-color-iridiscente"],
  ["GHOCAS4151", "forro-covert-7-con-con-magsafe-para-iphone-16e-color-transparente-matte-ghocas4151", "forro-ghostek-covert-7-con-magsafe-para-iphone-16e-color-transparente-matte"],
  ["GHOCAS4210", "forro-covert-7-con-con-magsafe-para-iphone-17-color-transparente-ghocas4210", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-color-transparente"],
  ["GHOCAS4213", "forro-covert-7-con-con-magsafe-para-iphone-17-color-humo-matte-ghocas4213", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-color-humo-matte"],
  ["GHOCAS4215", "forro-covert-7-con-con-magsafe-para-iphone-17-air-color-transparente-matte-ghocas4215", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-air-color-transparente-matte"],
  ["GHOCAS4216", "forro-covert-7-con-con-magsafe-para-iphone-17-air-color-humo-ghocas4216", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-air-color-humo"],
  ["GHOCAS4219", "forro-covert-7-con-con-magsafe-para-iphone-17-pro-color-transparente-matte-ghocas4219", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-pro-color-transparente-matte"],
  ["GHOCAS4221", "forro-covert-7-con-con-magsafe-para-iphone-17-pro-color-humo-matte-ghocas4221", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-pro-color-humo-matte"],
  ["GHOCAS4229", "forro-covert-7-con-con-magsafe-para-iphone-17-pro-max-color-transparente-matte-ghocas4229", "forro-ghostek-covert-7-con-magsafe-para-iphone-17-pro-max-color-transparente-matte"],
  ["HO-10113", "localizador-inteligente-color-blanco-ho-10113", "dispositivo-inteligente-hoco-localizador-inteligente-en-color-blanco"],
  ["HO-10115", "camara-deportiva-color-negro-ho-10115", "camara-hoco-deportiva-en-color-negro"],
  ["HO-10118", "gt3-idol-multifunctional-magnetic-card-holder-black-color-negro-ho-10118", "hoco-idol-multifunctional-magnetic-card-holder-negro-en-color-negro"],
  ["PP-PENPR", "pencil-pro-white-color-blanco-pp-penpr", "powerpeak-pencil-pro-blanco-en-color-blanco"],
  ["XO-30119", "cb02-bag-15-6-inch-computer-backpack-black-color-negro-xo-30119", "xo-bag-15-6-inch-computer-backpack-negro-en-color-negro"],
  ["XO-30149", "lp01-bluetooth-anti-loss-locator-bidirectional-search-to-apple-android-white-color-blanco-xo-30149", "xo-bluetooth-anti-loss-locator-bidirectional-search-to-apple-android-blanco-en-color-blanco"],
  ["XO-30193", "base-giratoria-para-laptop-color-negro-xo-30193", "xo-base-giratoria-para-laptop-en-color-negro"],
] as const;

// From the "Discovered" report: four retired Foneng slugs resolve to exact
// model/capacity/color matches in the inventory, and three Dekën aliases
// match the SKU and UPC of the current sitemap URL.
const historicalAliases = [
  ["FN-40103", "foneng-power-bank-10-000-mah-con-2-cables-integrados-22-5w-gris-oscuro", "foneng-power-bank-10-000-mah-with-2-built-in-cables-22-5w-dark-gray"],
  ["FN-40104", "foneng-power-bank-20-000-mah-con-2-cables-integrados-22-5w-gris-oscuro", "foneng-power-bank-20-000-mah-with-2-built-in-cables-22-5w-dark-gray"],
  ["FN-40106", "foneng-power-bank-10-000-mah-metalica-qi2-2-magnetica-inalambrica-25w-gris", "foneng-power-bank-10-000mah-metal-qi-2-magnetic-wireless-power-bank-25w-gray"],
  ["FN-40108", "foneng-power-bank-10-000-mah-ultradelgada-metalica-magnetica-inalambrica-20w-15w-gris-oscuro", "foneng-power-bank-10-000mah-ultra-thin-metal-magnetic-wireless-20w-15w-dark-gray"],
  ["DK-PVIP17AIR", "vidrio-templado-deken-privacy-iphone-17-air-3d-dk-pvip17air", "vidrio-templado-deken-privacy-iphone-17-air-3d"],
  ["DK-PVSS24U", "vidrio-templado-deken-privacy-samsung-s24-ultra-3d-dk-pvss24u", "protector-de-pantalla-deken-con-privacidad-3d-para-samsung-galaxy-s24-ultra"],
  ["DK-S25EG", "vidrio-templado-deken-samsung-s25-edge-hd-3d-dk-s25eg", "vidrio-templado-deken-samsung-s25-edge-hd-3d"],
] as const;

export const searchConsoleCanonicalPairs = [...duplicatePairs, ...historicalAliases] as const;
