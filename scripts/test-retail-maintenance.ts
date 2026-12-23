import assert from "node:assert/strict";
import { maintenanceExcludedBrand, maintenanceFlags, mergeMaintenanceContent, parseMaintenanceAttributes } from "../src/lib/retailMaintenance";
import type { RetailEditorial } from "../src/lib/retailEditorial";

const base: RetailEditorial = {
  name:"Ejemplo", brand:"HyperGear", model:"A", slug:"ejemplo", description:"Descripción original",
  shortDescription:"Resumen", categories:["Audio"], subcategory:"Cables", tags:["original"], aliases:[],
  features:["Característica original"], compatibility:"Original", specifications:[], benefits:[],
  showBenefits:true, automatic:true, visible:true, images:[{url:"/brand/isologo.svg",alt:"pendiente"}],
  videos:[], seoTitle:"SEO original", seoDescription:"SEO descripción original", relatedSkus:[],
};
assert.deepEqual(maintenanceFlags(base),{photo:true,reference:false,attributes:true});
assert.deepEqual(maintenanceFlags({...base,images:[{url:"/images/products/generic-nanopolymer-watch-protector.png",alt:""}]}),{photo:false,reference:true,attributes:true});
assert(maintenanceExcludedBrand(" Genéricos "));
assert(maintenanceExcludedBrand("Fletes"));
assert(!maintenanceExcludedBrand("Ghostek"));
assert.throws(()=>parseMaintenanceAttributes("Color"));
assert.throws(()=>parseMaintenanceAttributes("Color: Azul\ncolor: Negro"));
const specs=parseMaintenanceAttributes("Color: Negro\nCompatibilidad: USB-C");
const photo={url:"https://example.com/photo.webp",alt:"Producto"};
const changed=mergeMaintenanceContent(base,[photo],specs);
assert.deepEqual(changed,{...base,images:[photo],specifications:specs});
assert.deepEqual(maintenanceFlags(changed),{photo:false,reference:false,attributes:false});
const extra={url:"https://example.com/second.webp",alt:"Otra foto"};
const existing=mergeMaintenanceContent(changed,[extra],parseMaintenanceAttributes("Color: Azul"));
assert.deepEqual(existing.images,[extra,photo]);
assert.deepEqual(existing.specifications,[{label:"Compatibilidad",value:"USB-C"},{label:"Color",value:"Azul"}]);
assert.deepEqual(mergeMaintenanceContent(changed,[],parseMaintenanceAttributes("Peso: 20g")).images,changed.images);
assert.deepEqual(mergeMaintenanceContent(changed,[extra],[]).specifications,changed.specifications);
console.log("Pruebas de mantenimiento de detalle superadas.");
