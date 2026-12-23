import Head from "next/head";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/router";
import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "@/context/useAuth";
import { isAdminEmail } from "@/lib/adminAccess";
import { prepareAdminImage } from "@/lib/adminImageUpload";
import { BENEFIT_ICONS, editorialSlug, type RetailEditorial } from "@/lib/retailEditorial";
import { OFFICIAL_CATEGORIES } from "@/lib/catalog";
import s from "@/styles/productEditor.module.css";

const Legacy = dynamic(() => import("@/components/AdminLegacyProducts"));
const tabs = ["Información general","Descripciones","Imágenes y videos","Especificaciones técnicas","Beneficios","Compatibilidad","Clasificación y búsqueda","SEO","Inventario y precios","Publicación e historial"];
const missingFields = { images:"Sin imágenes",description:"Sin descripción",specifications:"Sin especificaciones",benefits:"Sin beneficios",seo:"SEO incompleto" };
const iconNames = ["Destacado","Conexión","Protección","Batería","Audio","Compatibilidad"];
type Item = { sku:string; name:string; brand:string; state:string };
type Listing = { items:Item[]; page:number; pages:number; total:number; categories:string[]; subcategories:string[] };
type Editor = { sku:string; version:number; mode:string; form:RetailEditorial; permalink:string; commercial:{ upc:string; price:number; quantity:number|null }; history:Array<{version:number; by:string; at:string; action:string}> };
type ImportRow = { sku:string; error?:string; version?:number; saved?:boolean; changed?:string[]; differences?:Array<{field:string;before:string;after:string}> };
type Upload = { filename:string; file:string };
class FieldsBoundary extends Component<{children:ReactNode}, {failed:boolean}> {
  state = {failed:false};
  static getDerivedStateFromError() { return {failed:true}; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className={s.error}>
      <p>No se pudo mostrar esta sección. Podés cambiar de sección o volver a intentarlo.</p>
      <button type="button" onClick={()=>this.setState({failed:false})}>Reintentar</button>
    </div>;
  }
}
const split = (value:string) => value.split(/[\r\n|]+/).map(v=>v.trim()).filter(Boolean);
const dataUrl = (file:File) => new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(new Error("No se pudo leer el archivo."));reader.readAsDataURL(file);
});
function move<T>(items:T[],from:number,to:number) {
  if(from<0||to<0||from>=items.length||to>=items.length)return items;
  const result=[...items];result.splice(to,0,result.splice(from,1)[0]);return result;
}
function Order({ i, length, moveRow, remove }: {i:number;length:number;moveRow:(next:number)=>void;remove:()=>void}) {
  return <div className={s.buttons}><button type="button" disabled={i===0} onClick={()=>moveRow(i-1)} aria-label="Subir">↑</button><button type="button" disabled={i+1===length} onClick={()=>moveRow(i+1)} aria-label="Bajar">↓</button><button type="button" onClick={()=>{if(window.confirm("¿Quitar el elemento de esta ficha?"))remove();}}>Quitar</button></div>;
}

function EditorPage() {
  const router=useRouter();
  const {currentUser,loading}=useAuth();
  const authorized=isAdminEmail(currentUser?.email);
  const [query,setQuery]=useState(""),[missing,setMissing]=useState(""),[category,setCategory]=useState(""),[sub,setSub]=useState(""),[page,setPage]=useState(1);
  const [listing,setListing]=useState<Listing>({items:[],page:1,pages:1,total:0,categories:[],subcategories:[]});
  const [selected,setSelected]=useState<Editor|null>(null),[form,setForm]=useState<RetailEditorial|null>(null),[tab,setTab]=useState(0);
  const [error,setError]=useState(""),[note,setNote]=useState(""),[busy,setBusy]=useState(false),[preview,setPreview]=useState(false),[progress,setProgress]=useState("");
  const [upload,setUpload]=useState<Upload|null>(null),[importRows,setImportRows]=useState<ImportRow[]>([]),[importApplied,setImportApplied]=useState(false);
  const dirty=Boolean(selected&&form&&JSON.stringify(selected.form)!==JSON.stringify(form));
  const mayLeave=()=>!dirty||window.confirm("Hay cambios sin guardar. ¿Desea descartarlos?");
  const api=useCallback(async(path:string,body?:object,signal?:AbortSignal)=>{
    if(!currentUser||!isAdminEmail(currentUser.email))throw new Error("Acceso administrativo requerido.");
    const bearer=await currentUser.getIdToken();
    const result=await fetch(path,{signal,method:body?"POST":"GET",headers:{Authorization:`Bearer ${bearer}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
    if(!result.ok)throw new Error(await result.json().then(r=>r.error).catch(()=>null)||"No se pudo completar la solicitud.");
    return result;
  },[currentUser]);
  const params=useCallback(()=>new URLSearchParams({query,category,subcategory:sub,filter:missing,page:String(page)}),[query,category,sub,missing,page]);
  const refresh=useCallback(async(signal?:AbortSignal)=>setListing(await api(`/api/admin/product-editor?${params()}`,undefined,signal).then(r=>r.json())),[api,params]);
  useEffect(()=>{if(typeof router.query.sku==="string"){setQuery(router.query.sku);setPage(1);}},[router.query.sku]);
  useEffect(()=>{if(!authorized)return;const c=new AbortController();const timer=window.setTimeout(()=>refresh(c.signal).catch(e=>{if(!c.signal.aborted)setError(e.message);}),220);return()=>{c.abort();clearTimeout(timer);};},[authorized,refresh]);
  useEffect(()=>{
    if(!dirty)return;
    const block=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
    window.addEventListener("beforeunload",block);router.beforePopState(()=>window.confirm("Hay cambios sin guardar. ¿Desea salir?"));
    return()=>{window.removeEventListener("beforeunload",block);router.beforePopState(()=>true);};
  },[dirty,router]);
  async function run(task:()=>Promise<void>){setBusy(true);setError("");try{await task();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  async function open(sku:string,reset=true) {
    const entry:Editor=await api(`/api/admin/product-editor?sku=${encodeURIComponent(sku)}`).then(r=>r.json());
    setSelected(entry);setForm(entry.form);setPreview(false);if(reset)setTab(0);
  }
  function put<K extends keyof RetailEditorial>(key:K,value:RetailEditorial[K]){setForm(current=>current&&{...current,[key]:value});}
  async function save(action:"save-draft"|"publish"|"restore",restoreVersion?:number){
    if(!selected||!form)return;
    if(action==="restore"&&!window.confirm("¿Recuperar esta versión como borrador?"))return;
    await run(async()=>{
      setNote("");
      const result=await api("/api/admin/product-editor",{action,sku:selected.sku,version:selected.version,content:form,restoreVersion}).then(r=>r.json());
      setNote(action==="publish"?result.refreshed?"Ficha publicada y actualizada.":"Ficha guardada; algunas páginas aún pueden estar en caché.":"Borrador guardado. No se publicó en la tienda.");
      await open(selected.sku,false);await refresh();
    });
  }
  async function uploadFiles(files:File[],type:"images"|"videos") {
    if(!files.length)return;
    await run(async()=>{
      try{
        for(const [i,file] of files.entries()){
          setProgress(`Subiendo ${i+1} de ${files.length}: ${file.name}`);
          const encoded=type==="images"?await prepareAdminImage(file):await dataUrl(file);
          const {url}=await api("/api/admin/editorial-media",{dataUrl:encoded}).then(r=>r.json());
          setForm(v=>v&&{...v,[type]:[...v[type],{url,alt:""}].slice(0,15)});
        }
        setNote("Archivos cargados. Guardá o publicá para aplicar a la ficha.");
      }finally{setProgress("");}
    });
  }
  async function importPreview(file:File|undefined) {
    if(!file)return;
    setUpload(null);setImportRows([]);setImportApplied(false);
    await run(async()=>{if(file.size>1_300_000)throw new Error("Archivo demasiado grande (límite: 1,3 MB).");
      const input={filename:file.name,file:(await dataUrl(file)).split(",")[1]};
      const result=await api("/api/admin/product-editor",{action:"preview-import",...input}).then(r=>r.json());
      setUpload(input);setImportRows(result.rows);});
  }
  async function applyImport() {
    if(!upload||!window.confirm("¿Guardar las filas revisadas como borradores?"))return;
    await run(async()=>{
      const versions=Object.fromEntries(importRows.filter(r=>!r.error).map(r=>[r.sku,r.version]));
      const result=await api("/api/admin/product-editor",{action:"apply-import",...upload,versions}).then(r=>r.json());
      setImportRows(result.rows);setImportApplied(true);await refresh();});
  }
  async function download(){
    await run(async()=>{const q=params();q.set("download","csv");const url=URL.createObjectURL(await api(`/api/admin/product-editor?${q}`).then(r=>r.blob()));
      const a=document.createElement("a");a.href=url;a.download="tecpoint-catalogo-comercial.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  }
  if(loading)return <main className={s.page}>Verificando acceso…</main>;
  if(!authorized)return <main className={s.page}><h1>Acceso reservado</h1><Link href="/my-account">Iniciar sesión</Link></main>;

  function input<K extends "name"|"brand"|"model"|"shortDescription"|"description"|"compatibility"|"subcategory"|"seoTitle"|"seoDescription"|"slug">(label:string,key:K,multi=false) {
    const props={value:form?.[key]||"",onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>put(key,e.target.value)};
    return <label>{label}{multi?<textarea {...props}/>:<input {...props}/>}</label>;
  }
  function multi(label:string,key:"tags"|"aliases"|"features"|"relatedSkus") {
    return <label>{label}<textarea key={`${selected?.sku}:${selected?.version}:${key}`} defaultValue={form?.[key].join("\n")} onChange={e=>put(key,split(e.target.value))}/></label>;
  }
  function media(field:"images"|"videos") {
    const items=form?.[field]||[];
    return <fieldset><legend>{field==="images"?"Imágenes. La primera es la portada.":"Videos"}</legend>
      <label>Subir archivos<input type="file" multiple disabled={busy||items.length>=15} accept={field==="images"?"image/jpeg,image/png,image/webp,image/avif":"video/mp4,video/webm"} onChange={e=>{void uploadFiles(Array.from(e.target.files||[]).slice(0,15-items.length),field);e.target.value="";}}/></label>
      {items.map((row,i)=><div key={i} className={s.row} draggable onDragStart={e=>e.dataTransfer.setData("text/x-tp-"+field,String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();const from=e.dataTransfer.getData("text/x-tp-"+field);if(from!=="")put(field,move(items,Number(from),i));}}>
        {field==="images"&&/^https:\/\/|^\/(?:images|brand|logos)\//.test(row.url)&&<div className={s.thumb}>{/* eslint-disable-next-line @next/next/no-img-element */}<img loading="lazy" src={row.url} alt={row.alt||"Vista previa"}/></div>}
        <label>Enlace<input value={row.url} onChange={e=>put(field,items.map((item,n)=>n===i?{...item,url:e.target.value}:item))}/></label>
        <label>Texto ALT / título<input value={row.alt} onChange={e=>put(field,items.map((item,n)=>n===i?{...item,alt:e.target.value}:item))}/></label>
        <Order i={i} length={items.length} moveRow={to=>put(field,move(items,i,to))} remove={()=>put(field,items.filter((_,n)=>i!==n))}/>
        {field==="images"&&i>0&&<button type="button" onClick={()=>put(field,move(items,i,0))}>Usar como portada</button>}
      </div>)}
      <button type="button" disabled={items.length>=15} onClick={()=>put(field,[...items,{url:"",alt:""}])}>Agregar enlace</button>
    </fieldset>;
  }
  return <><Head><title>Editor de productos | TECPOINT</title><meta name="robots" content="noindex,nofollow"/></Head><main className={s.page}>
    <header><div><Link href="/admin" onClick={e=>{if(!mayLeave())e.preventDefault();}}>← Panel central</Link><h1>Editor de productos</h1><p>Contenido comercial de la tienda de detalle.</p></div><Link href="/admin/pendientes" onClick={e=>{if(!mayLeave())e.preventDefault();}}>Fotos y atributos por marca</Link><Link href="/admin/productos?legacy=1" onClick={e=>{if(!mayLeave())e.preventDefault();}}>Herramientas anteriores</Link></header>
    {error&&<p className={s.error} role="alert">{error}</p>}{note&&<p className={s.notice} role="status">{note}</p>}
    <div className={s.layout}><aside className={s.list}>
      <label>Buscar<input type="search" value={query} placeholder="SKU, UPC, nombre, marca o modelo" onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
      <label>Categoría<select value={category} onChange={e=>{setCategory(e.target.value);setSub("");setPage(1);}}><option value="">Todas</option>{listing.categories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Subcategoría<select value={sub} onChange={e=>{setSub(e.target.value);setPage(1);}}><option value="">Todas</option>{listing.subcategories.map(c=><option key={c}>{c}</option>)}</select></label>
      <label>Contenido pendiente<select value={missing} onChange={e=>{setMissing(e.target.value);setPage(1);}}><option value="">Todos</option>{Object.entries(missingFields).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
      <p>{listing.total} productos</p>{listing.items.map(item=><button type="button" className={s.product} key={item.sku} aria-pressed={item.sku===selected?.sku} disabled={busy} onClick={()=>{if(mayLeave())void run(()=>open(item.sku));}}><strong>{item.name||item.sku}</strong><span>{item.sku} · {item.brand} · {item.state}</span></button>)}
      <div className={s.buttons}><button type="button" disabled={listing.page<=1} onClick={()=>setPage(listing.page-1)}>Anterior</button><span>{listing.page} / {listing.pages}</span><button type="button" disabled={listing.page>=listing.pages} onClick={()=>setPage(listing.page+1)}>Siguiente</button></div>
      <details className={s.bulk}><summary>Importación y exportación de contenido</summary><button type="button" disabled={busy} onClick={()=>void download()}>Exportar CSV</button>
        <label>Revisar un Excel o CSV<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={e=>{void importPreview(e.target.files?.[0]);e.target.value="";}}/></label><small>Hasta 150 SKU por lote. Las celdas vacías no reemplazan datos. Se guardan borradores.</small>
        {importRows.length>0&&<><ul>{importRows.map((row,i)=><li key={i}>{row.sku}: {row.error||row.changed?.join(", ")||"Sin cambios"}{row.saved?" · Guardado":""}
          {Boolean(row.differences?.length)&&<details><summary>Antes y después</summary>{row.differences?.map(change=><p key={change.field}>{change.field}: {change.before||"(vacío)"} → {change.after||"(vacío)"}</p>)}</details>}</li>)}</ul>
          {!importApplied&&<button type="button" disabled={busy||!importRows.some(row=>!row.error&&row.changed?.length)} onClick={()=>void applyImport()}>Guardar lote como borradores</button>}</>}
      </details>
    </aside>
    {selected&&form?<section className={s.editor} aria-label={`Editar ${selected.sku}`}><h2>{form.name||selected.sku}</h2><p>{selected.sku} · {dirty?"Cambios sin guardar":selected.mode==="draft"?"Borrador guardado":"Sin cambios pendientes"}</p>
      <nav className={s.tabs} aria-label="Secciones">{tabs.map((label,i)=><button type="button" key={i} aria-pressed={i===tab} onClick={()=>{setTab(i);setPreview(false);}}>{label}</button>)}</nav>
      <div className={s.fields}><FieldsBoundary key={`${selected.sku}:${tab}:${preview}`}>
        {tab===0&&<>{input("Nombre comercial","name")}{input("Marca","brand")}{input("Modelo","model")}</>}
        {tab===1&&<>{input("Descripción corta","shortDescription",true)}{input("Descripción completa","description",true)}{multi("Características (una por línea)","features")}<label className={s.check}><input type="checkbox" checked={form.automatic} onChange={e=>put("automatic",e.target.checked)}/>Permitir textos descriptivos automáticos cuando falte información comercial</label></>}
        {tab===2&&<>{progress&&<p role="status">{progress}</p>}{media("images")}{media("videos")}<small>Para videos grandes, usá un enlace HTTPS directo.</small></>}
        {tab===3&&<><p>Escribí una característica y su valor. Ejemplo: «Color» → «Gris».</p>{form.specifications.map((row,i)=><div key={i} className={s.row}>
          <label>Atributo<input value={row.label} onChange={e=>put("specifications",form.specifications.map((r,n)=>n===i?{...r,label:e.target.value}:r))}/></label>
          <label>Valor<input value={row.value} onChange={e=>put("specifications",form.specifications.map((r,n)=>n===i?{...r,value:e.target.value}:r))}/></label>
          <Order i={i} length={form.specifications.length} moveRow={to=>put("specifications",move(form.specifications,i,to))} remove={()=>put("specifications",form.specifications.filter((_,n)=>i!==n))}/>
        </div>)}<button type="button" onClick={()=>put("specifications",[...form.specifications,{label:"",value:""}])}>Agregar atributo</button></>}
        {tab===4&&<><label className={s.check}><input type="checkbox" checked={form.showBenefits} onChange={e=>put("showBenefits",e.target.checked)}/>Mostrar sección de beneficios</label>
          {form.benefits.map((r,i)=><div key={i} className={s.row}>
            <label>Icono<select value={r.icon} onChange={e=>put("benefits",form.benefits.map((b,n)=>n===i?{...b,icon:e.target.value as typeof r.icon}:b))}>{BENEFIT_ICONS.map((key,n)=><option key={key} value={key}>{iconNames[n]}</option>)}</select></label>
            <label>Título<input value={r.title} onChange={e=>put("benefits",form.benefits.map((b,n)=>n===i?{...b,title:e.target.value}:b))}/></label>
            <label>Descripción<textarea value={r.description} onChange={e=>put("benefits",form.benefits.map((b,n)=>n===i?{...b,description:e.target.value}:b))}/></label>
            <label className={s.check}><input type="checkbox" checked={r.hidden} onChange={e=>put("benefits",form.benefits.map((b,n)=>n===i?{...b,hidden:e.target.checked}:b))}/>Ocultar beneficio</label>
            <Order i={i} length={form.benefits.length} moveRow={to=>put("benefits",move(form.benefits,i,to))} remove={()=>put("benefits",form.benefits.filter((_,n)=>i!==n))}/>
          </div>)}<button type="button" onClick={()=>put("benefits",[...form.benefits,{icon:"sparkles",title:"",description:"",hidden:false}])}>Agregar beneficio</button></>}
        {tab===5&&input("Compatibilidad comprobada","compatibility",true)}
        {tab===6&&<><fieldset><legend>Categorías (la primera es principal)</legend>{OFFICIAL_CATEGORIES.map(c=><label className={s.check} key={c.slug}><input type="checkbox" checked={form.categories.includes(c.name)} onChange={e=>put("categories",e.target.checked?[...form.categories,c.name]:form.categories.filter(m=>m!==c.name))}/>{c.name}</label>)}</fieldset>{input("Subcategoría","subcategory")}{multi("Etiquetas, una por línea","tags")}{multi("Variantes y palabras de búsqueda","aliases")}{multi("Productos relacionados (SKU)","relatedSkus")}</>}
        {tab===7&&<>{input("Título SEO","seoTitle")}{input("Meta descripción","seoDescription",true)}{input("Slug","slug")}<p>Permalink: tecpoint.ws/shop/{editorialSlug(form.slug)}</p></>}
        {tab===8&&<dl><dt>SKU</dt><dd>{selected.sku}</dd><dt>UPC</dt><dd>{selected.commercial.upc||"Sin UPC"}</dd><dt>Precio regular</dt><dd>L {Number(selected.commercial.price).toFixed(2)}</dd><dt>Existencias</dt><dd>{selected.commercial.quantity??"No informado"}</dd><dt>Origen</dt><dd>Inventario y promociones se sincronizan por separado. Este editor no los modifica.</dd></dl>}
        {tab===9&&<><label className={s.check}><input type="checkbox" checked={form.visible} onChange={e=>put("visible",e.target.checked)}/>Visible en tienda después de publicar</label>
          <h3>Historial</h3>{selected.history.map(v=><div key={v.version}>Versión {v.version} · {v.action} · {v.at?new Date(v.at).toLocaleString("es-HN"):""} · {v.by} <button type="button" disabled={busy} onClick={()=>void save("restore",v.version)}>Recuperar en borrador</button></div>)}</>}
        {preview&&<section className={s.preview} aria-label="Vista previa local"><h3>{form.name}</h3><p>{form.shortDescription}</p><p>{form.description}</p>
          {form.images.slice(0,2).map((item,i)=>/^https:\/\/|^\/(?:images|brand|logos)\//.test(item.url)&&<div className={s.thumb} key={i}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={item.url} alt={item.alt}/></div>)}
          {form.showBenefits&&form.benefits.filter(b=>!b.hidden).map((b,i)=><p key={i}><strong>{b.title}</strong> {b.description}</p>)}
          {form.specifications.map((r,i)=><p key={i}>{r.label}: {r.value}</p>)}<p>{form.compatibility}</p><p>{form.seoTitle} · {form.seoDescription}</p></section>}
      </FieldsBoundary></div>
      <div className={s.buttons}><button type="button" className={s.primary} disabled={busy||!dirty} onClick={()=>void save(selected.mode==="published"?"publish":"save-draft")}>Guardar cambios</button>
        <button type="button" disabled={busy} onClick={()=>void save("save-draft")}>Guardar como borrador</button><button type="button" className={s.primary} disabled={busy} onClick={()=>void save("publish")}>Publicar</button>
        <button type="button" aria-expanded={preview} onClick={()=>setPreview(p=>!p)}>Vista previa</button><a href={selected.permalink} target="_blank" rel="noreferrer">Ver producto en tienda</a>
        <button type="button" disabled={busy} onClick={()=>{if(mayLeave())void run(()=>open(selected.sku,false));}}>Cancelar cambios</button></div>
    </section>:<section className={s.editor}>Buscá un producto por SKU o nombre para editarlo.</section>}</div>
  </main></>;
}

export default function Page(){
  const router=useRouter();
  return router.query.legacy==="1"?<Legacy/>:<EditorPage/>;
}
