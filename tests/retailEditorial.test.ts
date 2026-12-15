import assert from "node:assert/strict";
import { test } from "node:test";
import type { Firestore } from "firebase-admin/firestore";
import { approvedCatalogProducts, effectiveRetailPrice, isPublicProduct, preferredProductSlug, scoreProductSearch } from "../src/lib/catalog";
import { applyRetailEditorial, editorialFromProduct, legacySpecificationRows, validateEditorial } from "../src/lib/retailEditorial";
import { readRetailEditorialImport } from "../src/lib/retailEditorialImport.server";
import { saveRetailEditorial } from "../src/pages/api/admin/product-editor";

const catalog = new Map(approvedCatalogProducts().map(product => [product.sku, product]));
const hub = catalog.get("KR20121")!;
test("los atributos antiguos de KR20121 se leen como filas y nunca como letras sueltas", () => {
  const specs = legacySpecificationRows("Marca: Krieg\r\nModelo: KH-03\nConexión de entrada: USB-C y USB-A\nColor: Gris\ncolor: Repetido");
  assert.deepEqual(specs, [
    {label:"Marca",value:"Krieg"}, {label:"Modelo",value:"KH-03"},
    {label:"Conexión de entrada",value:"USB-C y USB-A"}, {label:"Color",value:"Gris"},
  ]);
  assert.deepEqual(legacySpecificationRows({Puerto:"USB-C", Ranuras:2, Incompleto:{bad:true}}), [
    {label:"Puerto",value:"USB-C"}, {label:"Ranuras",value:"2"},
  ]);
  assert.deepEqual(legacySpecificationRows("Compatible con USB-C"), [{label:"Detalles técnicos",value:"Compatible con USB-C"}]);
  assert.deepEqual(editorialFromProduct({...hub,extradata:{...hub.extradata,especificaciones:"Color: Gris" as unknown as Record<string,string>}}).specifications, [{label:"Color",value:"Gris"}]);
});

const hubContent = validateEditorial({
  ...editorialFromProduct(hub), name:"Hub Krieg KH-03 de conectividad", slug:"Hub Krieg KH-03",
  description:"Conexión de periféricos y lectura de tarjetas", brand:"Krieg", model:"KH-03",
  tags:["periféricos"], aliases:["conecta tarjetas"], seoTitle:"Hub KH-03", seoDescription:"Hub de conectividad Krieg.",
  compatibility:"Conector USB-C o USB-A según la ficha.", categories:["Smart Tech"],
  specifications:[{label:"Conectores",value:"USB-C y USB-A"},{label:"",value:"no publicar"}],
  images:[{url:"/images/products/KR20121.webp",alt:"Hub Krieg de perfil"}],
  benefits:[
    {icon:"connection",title:"Doble conexión",description:"USB-C y USB-A",hidden:false},
    {icon:"sparkles",title:"Interno",description:"No mostrar este punto",hidden:true},
  ],
}, true);

test("KR20121: la prioridad comercial no modifica identidad, precio, oferta ni existencias", () => {
  const updated = applyRetailEditorial(hub,hubContent);
  assert.equal(updated.sku, hub.sku);
  assert.equal(updated.extradata?.upc,hub.extradata?.upc);
  assert.equal(updated.extradata?.inventoryQuantity,hub.extradata?.inventoryQuantity);
  assert.deepEqual(updated.precio,hub.precio);
  assert.equal(effectiveRetailPrice(updated),effectiveRetailPrice(hub));
  assert.equal(updated.producto,hubContent.name);
  assert.equal(preferredProductSlug(updated),"hub-krieg-kh-03");
  assert.equal(updated.imagenes.imagen_01.alt,"Hub Krieg de perfil");
  assert.equal(updated.extradata?.retailEditorial?.seoTitle,"Hub KH-03");
  assert.deepEqual(updated.extradata?.especificaciones,{"Conectores":"USB-C y USB-A"});
  assert.equal(updated.extradata?.retailEditorial?.benefits.length,1);
  assert.ok(scoreProductSearch(updated,"conecta tarjetas") > 0);
  assert.equal(isPublicProduct(applyRetailEditorial(hub,{...hubContent,visible:false})),false);
  assert.equal(hub.extradata?.retailEditorial,undefined);
});

test("conserva precios efectivos y stock de seis familias con o sin contenido comercial",()=>{
  for(const sku of ["GHOCAS4326","AS-36412","KR20121","HG-16181","DK-C15PRBK","FN-40103"]){
    const item=catalog.get(sku)!;
    assert.ok(item,sku);
    const manual=applyRetailEditorial(item,{...editorialFromProduct(item),description:"Texto comprobado",automatic:false});
    assert.equal(manual.sku,item.sku);
    assert.equal(manual.extradata?.inventoryQuantity,item.extradata?.inventoryQuantity);
    assert.deepEqual(manual.precio,item.precio);
    assert.equal(effectiveRetailPrice(manual),effectiveRetailPrice(item));
    assert.equal(manual.slug, item.slug);
  }
});

test("validación de URLs y detalles; ignora datos de inventario en el objeto comercial",()=>{
  assert.throws(()=>validateEditorial({...hubContent,images:[{url:"javascript:alert(1)",alt:""}]}),/HTTPS/);
  assert.throws(()=>validateEditorial({...hubContent,specifications:[{label:"Color",value:"A"},{label:"color",value:"B"}]}),/repetidos/);
  assert.throws(()=>validateEditorial({...hubContent,name:""},true),/obligatorios/);
  assert.equal("stock" in validateEditorial({...hubContent,stock:1000,precio:0}),false);
});

test("importación comercial no borra celdas vacías ni aplica códigos duplicados o precios",async()=>{
  const csv = "SKU,Nombre,Descripcion,Precio,Tags\r\nKR20121,Hub corregido,,5,USB|Hub\r\nFN-40103,Uno,,27,\r\nFN-40103,Dos,,32,";
  const rows=await readRetailEditorialImport({filename:"prueba.csv",file:Buffer.from(csv).toString("base64")});
  assert.deepEqual(rows[0].patch,{name:"Hub corregido",tags:["USB","Hub"]});
  assert.ok(rows.slice(1).every(row=>row.error?.includes("SKU duplicado")));
});

test("flujo transaccional: borrador privado, publicación, historial, renombre y exclusión de colisiones",async()=>{
  // Storage double: transactions are isolated until the callback completes.
  const docs = new Map<string,Record<string,unknown>>();
  function collection(path:string) { return {doc:(id:string)=>({path:`${path}/${id}`,collection:(next:string)=>collection(`${path}/${id}/${next}`)})}; }
  type Ref = ReturnType<ReturnType<typeof collection>["doc"]>;
  const fake = { collection, async runTransaction<T>(callback:(tx:unknown)=>Promise<T>){
    const pending=new Map(docs);
    const result=await callback({
      get:async(ref:Ref)=>({exists:pending.has(ref.path),data:()=>pending.get(ref.path)}),
      set:(ref:Ref,data:Record<string,unknown>,options?:{mergeFields:string[]})=>{
        pending.set(ref.path,options?{...pending.get(ref.path),...data}:data);
      },
      create:(ref:Ref,data:Record<string,unknown>)=>{assert.ok(!pending.has(ref.path));pending.set(ref.path,data);},
    });
    docs.clear();for(const [key,value] of pending) docs.set(key,value);return result;
  }} as unknown as Firestore;
  const key = "retail_product_editorial/KR20121";
  const reserved=new Map<string,string>();
  assert.equal((await saveRetailEditorial(fake,hub,hubContent,false,0,"editor@example.com",reserved)).version,1);
  assert.equal(docs.get(key)?.published,undefined);
  assert.deepEqual(docs.get(key)?.draft,hubContent);
  await assert.rejects(saveRetailEditorial(fake,hub,hubContent,true,0,"editor@example.com",reserved),/cambió/);
  await saveRetailEditorial(fake,hub,hubContent,true,1,"editor@example.com",reserved);
  assert.deepEqual(docs.get(key)?.published,hubContent);
  assert.equal(docs.get(key)?.draft,null);
  const renamed={...hubContent,slug:"krieg-kh03-hub-connect"};
  const result=await saveRetailEditorial(fake,hub,renamed,true,2,"editor@example.com",reserved);
  assert.equal(result.oldSlug,hubContent.slug);
  assert.ok(result.aliases.includes(hubContent.slug));
  assert.equal(docs.get(`retail_product_editorial_slugs/${hubContent.slug}`)?.sku,"KR20121");
  assert.equal(docs.get(`${key}/history/2`)?.actor,"editor@example.com");
  await assert.rejects(saveRetailEditorial(fake,catalog.get("AS-36412")!,renamed,true,0,"editor@example.com",reserved),/usó antes|usa este/);
  assert.ok([...docs.keys()].every(path=>path.startsWith("retail_product_editorial")));
});
