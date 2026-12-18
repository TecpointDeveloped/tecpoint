import Head from "next/head";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/context/useAuth";
import { isAdminEmail } from "@/lib/adminAccess";
import { prepareAdminImage } from "@/lib/adminImageUpload";
import { maintenanceBrand, parseMaintenanceAttributes } from "@/lib/retailMaintenance";
import s from "@/styles/adminMaintenance.module.css";

type Item = { sku:string; name:string; brand:string; stock:number; photo:boolean; reference:boolean; attributes:boolean; image:string; version:number; draft:boolean; specificationCount:number; permalink:string };
type Draft = { files:File[]; attributes:string };
type Api = (path:string,body?:object)=>Promise<Response>;
const pending = (i:Item) => i.photo || i.reference || i.attributes;
const group = (brand:string) => maintenanceBrand(brand)==="deken"?"DEKËN":maintenanceBrand(brand).replace(/\s/g,"")==="rockspace"?"Rock Space":brand;
const empty:Draft = {files:[],attributes:""};
const limit = 18;

function Preview({file}:{file:File}) {
  const [src,setSrc]=useState("");
  useEffect(()=>{const url=URL.createObjectURL(file);setSrc(url);return()=>URL.revokeObjectURL(url);},[file]);
  // eslint-disable-next-line @next/next/no-img-element
  return src?<img src={src} alt={file.name}/>:null;
}

function Card({item,draft,update,publish,locked}:{item:Item;draft:Draft;update:(d:Draft)=>void;publish:()=>void;locked:boolean}) {
  const [expanded,setExpanded]=useState(false);
  const [warning,setWarning]=useState("");
  const dirty=draft.files.length>0||Boolean(draft.attributes.trim());
  return <article className={s.card}>
    <div className={s.identity}><div><small>{group(item.brand)} · {item.sku}</small><h3>{item.name}</h3><p>{item.stock>0?`${item.stock} disponibles`:"Agotado"}</p></div>
      {item.image&&/^https:\/\/|^\/[^/]/.test(item.image)&&
        // eslint-disable-next-line @next/next/no-img-element
        <img className={s.currentPhoto} src={item.image} alt="Foto actual" loading="lazy" onError={e=>{e.currentTarget.style.visibility="hidden";}}/>}</div>
    <div className={s.badges}>{item.photo&&<span>Sin foto</span>}{item.reference&&<span>Foto de referencia</span>}{item.attributes&&<span>Sin atributos</span>}{!pending(item)&&<span className={s.ok}>Completo</span>}{item.draft&&<span>Borrador en revisión</span>}</div>
    {item.draft?<p>Esta ficha tiene un borrador protegido. Finalizalo en el <Link href={`/admin/productos?sku=${encodeURIComponent(item.sku)}`}>editor completo</Link>.</p>:<>
      <button className={s.edit} aria-expanded={expanded||dirty} onClick={()=>setExpanded(!expanded)} type="button">{expanded||dirty?"Editar contenido":"Cargar fotos y atributos"}</button>
      {(expanded||dirty)&&<fieldset disabled={locked} className={s.form}>
        <label>Fotografías de fondo blanco <small>JPG, PNG, WebP o AVIF · hasta 8 imágenes</small>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={e=>{
            const selected=Array.from(e.target.files||[]),valid=selected.filter(f=>/^image\/(jpeg|png|webp|avif)$/i.test(f.type)&&f.size<=15*1024*1024);
            setWarning(valid.length!==selected.length?"Se omitieron archivos incompatibles o mayores de 15 MB.":"");
            update({...draft,files:[...draft.files,...valid].slice(0,8)});e.target.value="";
          }}/></label>
        {warning&&<p role="alert">{warning}</p>}
        {!!draft.files.length&&<div className={s.previews}>{draft.files.map((f,i)=><div key={i}><Preview file={f}/><button type="button" onClick={()=>update({...draft,files:draft.files.filter((_,n)=>n!==i)})}>Quitar</button></div>)}</div>}
        <label>Atributos comprobados <small>Un atributo por línea: Nombre: Valor. Se conservan los otros atributos existentes.</small>
          <textarea value={draft.attributes} onChange={e=>update({...draft,attributes:e.target.value})} placeholder={"Color: Negro\nMaterial: …\nCompatibilidad: …"}/></label>
        <button type="button" className={s.primary} disabled={!dirty||locked} onClick={publish}>Guardar y publicar</button>
      </fieldset>}
    </>}
    <a className={s.productLink} href={item.permalink} target="_blank" rel="noreferrer">Ver ficha publicada ↗</a>
  </article>;
}

export default function Pendientes() {
  const {currentUser,loading}=useAuth();
  const authorized=isAdminEmail(currentUser?.email);
  const [items,setItems]=useState<Item[]>([]),[drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [brand,setBrand]=useState(""),[query,setQuery]=useState(""),[type,setType]=useState("pending"),[stock,setStock]=useState("in"),[page,setPage]=useState(1);
  const [busy,setBusy]=useState(""),[error,setError]=useState(""),[note,setNote]=useState(""),[fetching,setFetching]=useState(true);
  const api:Api=useCallback(async(path,body)=>{
    if(!currentUser||!isAdminEmail(currentUser.email))throw new Error("Acceso administrativo requerido.");
    const token=await currentUser.getIdToken();
    const r=await fetch(path,{method:body?"POST":"GET",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
    if(!r.ok)throw new Error(await r.json().then(x=>x.error).catch(()=>null)||"No se pudo completar la solicitud.");
    return r;
  },[currentUser]);
  const refresh=useCallback(async()=>{
    setFetching(true);setError("");
    try{setItems((await api("/api/admin/product-editor?view=maintenance").then(r=>r.json())).items);}
    catch(e){setError((e as Error).message);}
    finally{setFetching(false);}
  },[api]);
  useEffect(()=>{if(authorized)void refresh();},[authorized,refresh]);
  const dirty=Object.values(drafts).some(d=>d.files.length||d.attributes.trim());
  useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);return()=>window.removeEventListener("beforeunload",warn);},[dirty]);
  const scope=useMemo(()=>items.filter(i=>stock==="all"||(stock==="in"?i.stock>0:i.stock<=0)),[items,stock]);
  const brands=useMemo(()=>[...new Set(items.map(i=>group(i.brand)))].sort((a,b)=>a.localeCompare(b,"es")),[items]);
  const selected=scope.filter(i=>!brand||group(i.brand)===brand);
  const q=maintenanceBrand(query);
  const filtered=selected.filter(i=>(type==="all"||type==="pending"&&pending(i)||type==="photo"&&i.photo||type==="reference"&&i.reference||type==="attr"&&i.attributes||type==="both"&&i.photo&&i.attributes||type==="prepared"&&Boolean(drafts[i.sku]?.files.length||drafts[i.sku]?.attributes.trim()))&&
    (!q||q.split(/\s+/).every(word=>maintenanceBrand(`${i.sku} ${i.name} ${i.brand}`).includes(word))||q.replace(/[^a-z0-9]/g,"").length>=4&&maintenanceBrand(i.sku).replace(/[^a-z0-9]/g,"").includes(q.replace(/[^a-z0-9]/g,""))))
    .sort((a,b)=>Number(b.photo&&b.attributes)-Number(a.photo&&a.attributes)||b.stock-a.stock||a.sku.localeCompare(b.sku));
  const pages=Math.max(1,Math.ceil(filtered.length/limit)),current=Math.min(page,pages);
  async function importBackup(file:File) {
    setError("");setNote("");
    try{
      if(file.size>80*1024*1024)throw new Error("El respaldo supera 80 MB. Exportá una marca a la vez.");
      const data=JSON.parse(await file.text());
      if(data.version!==1||!Array.isArray(data.records)||data.records.length>2000)throw new Error("Respaldo HTML inválido.");
      const imported:Record<string,Draft>={};
      for(const record of data.records){
        if(!record||typeof record.sku!=="string"||record.published===true||!items.some(i=>i.sku===record.sku&&!i.draft))continue;
        if(drafts[record.sku]?.files.length||drafts[record.sku]?.attributes.trim()||imported[record.sku])continue;
        const files:File[]=[];
        for(const image of Array.isArray(record.images)?record.images.slice(0,8):[]){
          const match=typeof image?.data==="string"?image.data.match(/^data:(image\/(?:jpeg|png|webp|avif));base64,([a-z0-9+/=]+)$/i):null;
          if(!match||match[2].length>16*1024*1024)continue;
          const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
          files.push(new File([bytes],String(image.name||record.sku).slice(0,180),{type:match[1]}));
        }
        const attributes=typeof record.attributes==="string"?record.attributes.slice(0,51000):"";
        if(files.length||attributes.trim())imported[record.sku]={files,attributes};
      }
      setDrafts(old=>({...imported,...old}));setType("prepared");setStock("all");setBrand("");setQuery("");setPage(1);
      setNote(`${Object.keys(imported).length} SKU importados para revisar y publicar. No se cambió ninguna ficha todavía.`);
    }catch(e){setError((e as Error).message);}
  }
  async function publish(item:Item) {
    if(busy)return;
    const d=drafts[item.sku]||empty;
    setError("");setNote("");
    try{parseMaintenanceAttributes(d.attributes);}catch(e){setError((e as Error).message);return;}
    if(!d.files.length&&!d.attributes.trim())return;
    if(!window.confirm(`¿Publicar los cambios de ${item.sku} en la tienda de detalle?`))return;
    setBusy(item.sku);
    try{
      const photos:string[]=[];
      for(const [index,file] of d.files.entries()){
        setNote(`Subiendo foto ${index+1} de ${d.files.length} para ${item.sku}…`);
        const dataUrl=await prepareAdminImage(file);
        const media=await api("/api/admin/editorial-media",{dataUrl}).then(r=>r.json());
        photos.push(media.url);
      }
      const result=await api("/api/admin/product-editor",{action:"publish-maintenance",sku:item.sku,version:item.version,photos,attributes:d.attributes}).then(r=>r.json());
      setDrafts(old=>{const next={...old};delete next[item.sku];return next;});
      setItems(old=>old.map(i=>i.sku===item.sku?{...i,photo:result.photo,reference:result.reference,attributes:result.attributes,version:result.version,image:photos[0]||i.image}:i));
      setNote(`${item.sku}: publicado correctamente.${result.refreshed?"":" La ficha puede tardar unos instantes en actualizarse."}`);
    }catch(e){setError(`${item.sku}: ${(e as Error).message}`);setNote("");}
    finally{setBusy("");}
  }
  const head=<Head><title>Fotos y atributos por marca | TECPOINT</title><meta name="robots" content="noindex,nofollow"/></Head>;
  if(loading)return <>{head}<main className={s.page}>Verificando acceso…</main></>;
  if(!authorized)return <>{head}<main className={s.page}><h1>Acceso reservado</h1><p>Iniciá sesión con tu correo administrador de TECPOINT.</p><Link href="/my-account">Iniciar sesión</Link></main></>;
  return <>{head}<main className={s.page}>
    <header className={s.hero}><div><p>TECPOINT / MANTENIMIENTO DEL CATÁLOGO</p><h1>Fotos y atributos por marca</h1><p>Publicá directamente en la tienda de detalle. Sin tocar precios, stock ni mayoreo.</p></div><Link href="/admin">← Panel central</Link></header>
    <div className={s.metrics}>{[[selected.filter(pending).length,"SKU pendientes"],[selected.filter(i=>i.photo).length,"Sin fotografía"],[selected.filter(i=>i.attributes).length,"Sin atributos"],[selected.filter(i=>i.reference).length,"Fotos de referencia"]].map(([value,label])=><div key={label}><b>{value}</b><span>{label}</span></div>)}</div>
    <div className={s.workspace}><nav className={s.brands} aria-label="Marcas">{["",...brands].map(b=><button type="button" key={b} aria-pressed={brand===b} onClick={()=>{setBrand(b);setPage(1);}}>{b||"Todas las marcas"}<span>{scope.filter(i=>(!b||group(i.brand)===b)&&pending(i)).length}</span></button>)}</nav>
      <section className={s.content}><div className={s.controls}>
        <label>Buscar por SKU, nombre o marca<input type="search" value={query} placeholder="Ej. HG-16350" onChange={e=>{setQuery(e.target.value);setPage(1);}}/></label>
        <label>Contenido<select value={type} onChange={e=>{setType(e.target.value);setPage(1);}}><option value="pending">Todos los pendientes</option><option value="photo">Sin foto</option><option value="reference">Fotos de referencia</option><option value="attr">Sin atributos</option><option value="both">Ambos</option><option value="prepared">Preparados para publicar</option><option value="all">Todos los productos</option></select></label>
        <label>Existencias<select value={stock} onChange={e=>{setStock(e.target.value);setPage(1);}}><option value="in">Con stock</option><option value="all">Todos</option><option value="out">Agotados</option></select></label>
        <button type="button" disabled={Boolean(busy)||fetching} onClick={()=>void refresh()}>Actualizar lista</button>
      </div><p className={s.help}>Solo productos de detalle. Empaques, genéricos y fletes excluidos. El listado refleja las fichas publicadas, no los borradores.</p>
      <label className={s.backup}>Importar respaldo del HTML anterior<input type="file" accept=".json,application/json" disabled={fetching||Boolean(busy)} onChange={e=>{const f=e.target.files?.[0];if(f)void importBackup(f);e.target.value="";}}/></label>
      {error&&<p className={s.error} role="alert">{error}</p>}{note&&<p className={s.notice} role="status">{note}</p>}
      <div className={s.heading}><h2>{brand||"Todas las marcas"}</h2><span>{fetching?"Consultando catálogo…":`${filtered.length} resultados`}</span></div>
      {!fetching&&!filtered.length&&<p>No hay productos con estos filtros.</p>}
      <div className={s.grid}>{filtered.slice((current-1)*limit,current*limit).map(item=><Card key={item.sku} item={item} draft={drafts[item.sku]||empty} update={d=>setDrafts(old=>({...old,[item.sku]:d}))} publish={()=>void publish(item)} locked={Boolean(busy)}/>)}</div>
      <div className={s.pager}><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>Anterior</button><span>{current} / {pages}</span><button type="button" disabled={current>=pages} onClick={()=>setPage(current+1)}>Siguiente</button></div>
      </section></div>
  </main></>;
}
