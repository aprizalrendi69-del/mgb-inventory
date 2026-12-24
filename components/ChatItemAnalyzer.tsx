"use client";

import { useMemo, useState } from "react";
import { Sparkles, ClipboardPaste, Check, AlertTriangle, Search, Plus, X } from "lucide-react";

type Product = { id: number; name: string; code?: string | null; unit?: string | null; barcode?: string | null; transactionCount?: number | null; lastTransactionAt?: string | Date | null };
type Candidate = { product: Product; score: number };
type Row = { key: number; raw: string; query: string; qty: string; unit: string; selected: number | null; price?: string; candidates: Candidate[]; added: boolean };

const units = "pcs|pc|buah|bh|dus|dos|karton|kartoon|ctn|box|pak|pack|bungkus|bks|kg|gram|gr|liter|ltr|lt|botol|btl|kaleng|klg|sachet|sac|roll|rim|lembar|lbr|ikat|karung|sak|pail|galon|jerigen|unit|cup|tray";
const unitRe = new RegExp(`\\b(${units})\\b`, "i");
const normalize = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
const synonyms: Record<string,string> = { saos:"saus", sos:"saus", sambel:"sambal", gulu:"gula", minyak:"minyak", liter:"l", ltr:"l", lt:"l", kilogram:"kg", kartoon:"karton", ctn:"karton", dos:"dus", box:"dus", pcs:"pcs", pc:"pcs", buah:"pcs", bh:"pcs", bks:"bungkus", pak:"pack", gr:"gram" };
const tokens = (s: string) => normalize(s.replace(/(\d)\s*(ml|kg|gr|g|l)\b/gi, "$1$2")).split(/\s+/).filter(Boolean).map(t => synonyms[t] || t);
// Statistics are supplied by the existing catalog API, not inferred from the match score.
function transactionLabel(p: Product) {
  if (p.transactionCount == null || !Number.isFinite(Number(p.transactionCount))) return "Statistik transaksi belum tersedia";
  return `${Number(p.transactionCount).toLocaleString("id-ID")} transaksi`;
}
function lastTransactionLabel(p: Product) {
  if (!p.lastTransactionAt) return p.transactionCount === 0 ? "Belum ada transaksi" : "Tanggal terakhir tidak tersedia";
  const date = new Date(p.lastTransactionAt);
  return Number.isNaN(date.getTime()) ? "Tanggal terakhir tidak tersedia" : `Terakhir: ${date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}`;
}
function distance(a: string,b: string) {
  if (a === b) return 0;
  let prev = Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const cur=[i];
    for(let j=1;j<=b.length;j++) cur[j]=Math.min(cur[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));
    prev=cur;
  }
  return prev[b.length];
}
function score(query: string, p: Product) {
  const q=tokens(query), t=tokens(p.name);
  if(!q.length || !t.length) return 0;
  const exact=normalize(query);
  if(exact && [p.code,p.barcode].some(v=>v && normalize(v)===exact)) return 100;
  if(q.join(" ")===t.join(" ")) return 100;
  // Numbers and sizes are significant: never silently equate different variants.
  const numeric=(a:string[])=>a.filter(x=>/\d/.test(x)).sort().join("|");
  const qn=numeric(q), tn=numeric(t);
  const numericConflict=!!qn && !!tn && qn!==tn;
  let sum=0;
  const used=new Set<number>();
  for(const word of q){
    let best=0, idx=-1;
    t.forEach((w,i)=>{
      if(used.has(i)) return;
      let v=word===w?1:0;
      if(!v && !/\d/.test(word+w) && Math.min(word.length,w.length)>=3){
        const d=distance(word,w);
        v=d<=1 && Math.max(word.length,w.length)>=4 ? .78 : d<=2 && Math.max(word.length,w.length)>=7 ? .65 : 0;
      }
      if(v>best){best=v;idx=i;}
    });
    if(idx>=0) used.add(idx);
    sum+=best;
  }
  let result=100*(.72*sum/q.length+.28*sum/t.length);
  if(numericConflict) result=Math.min(result,49);
  if(qn && !tn) result=Math.min(result,72);
  if(!qn && tn) result=Math.min(result,86);
  return Math.round(result);
}
function parse(raw:string, key:number):Row {
  let s=raw.replace(/^\s*(?:[-•*✓✔]|\d+[.)])\s*/, "").trim();
  let qty="";
  let unit="";
  // Accept "5 dus minyak", "minyak 5 dus", "minyak : 5", and "minyak x 5".
  const prefix=s.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)(?=\\s|[x×])\\s*(?:(${units})\\b\\s*)?\\s*(?:[x×]\\s*)?(.+)$`,"i"));
  const suffix=s.match(new RegExp(`^(.+?)\\s*(?:[:=]|\\s+[x×])\\s*(\\d+(?:[.,]\\d+)?)\\s*(${units})?\\s*$`,"i"));
  const tail=s.match(new RegExp(`^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*(${units})\\s*$`,"i"));
  if(prefix){qty=prefix[1].replace(",",".");unit=prefix[2]||"";s=prefix[3];}
  else if(suffix){s=suffix[1];qty=suffix[2].replace(",",".");unit=suffix[3]||"";}
  else if(tail){s=tail[1];qty=tail[2].replace(",",".");unit=tail[3];}
  s=s.replace(/^[\s:–-]+|[\s:–-]+$/g,"");
  return {key,raw,query:s,qty,unit,selected:null,candidates:[],added:false};
}

export default function ChatItemAnalyzer({ products, disabled=false, onAdd, getPrice }: {
  products: Product[]; disabled?: boolean;
  getPrice?: (id:number) => number;
  onAdd: (rows: { id:number; qty:number; price?:number }[]) => string | void;
}) {
  const [message,setMessage]=useState("");
  const [rows,setRows]=useState<Row[]>([]);
  const [notice,setNotice]=useState("");
  const [open,setOpen]=useState(true);
  const [analyzed,setAnalyzed]=useState(false);
  const [manual,setManual]=useState<Record<number,string>>({});
  const catalog=useMemo(()=>products.filter(p=>p && Number(p.id)>0),[products]);
  function rank(q:string):Candidate[]{
    if(!q.trim()) return [];
    return catalog.map(product=>({product,score: (normalize(q).length >= 2 && [product.code,product.barcode].some(v=>v && normalize(v).includes(normalize(q)))) ? 100 : score(q,product)})).filter(x=>x.score>=35).sort((a,b)=>b.score-a.score).slice(0,6);
  }
  function analyze(){
    const lines=message.split(/\r?\n/).map(x=>x.trim()).filter(x=>x && !/^(?:hi|halo|pak|bu|pagi|siang|sore|malam|terima kasih|thanks|thank you)[!.,\s]*$/i.test(x));
    if(!lines.length){setNotice("Tempel daftar barang terlebih dahulu.");return;}
    const next=lines.map((raw,key)=>{
      const r=parse(raw,key), candidates=rank(r.query);
      const best=candidates[0], second=candidates[1];
      // Only preselect strong, unambiguous matches; all rows still require review.
      const selected=best && best.score>=92 && (!second || best.score-second.score>=12) ? best.product.id : null;
      return {...r,candidates,selected};
    });
    setRows(next);setManual({});setAnalyzed(true);setNotice("");
  }
  function update(key:number, patch:Partial<Row>){setRows(old=>old.map(r=>r.key===key?{...r,...patch}:r));}
  function add(){
    const pending=rows.filter(r=>!r.added && r.selected!==null && Number.isFinite(Number(r.qty)) && Number(r.qty)>0);
    if(!pending.length){setNotice("Pilih barang dan isi jumlah lebih dari 0 terlebih dahulu.");return;}
    if(getPrice && pending.some(r=>{ const price=Number(r.price ?? getPrice(r.selected!)); return !Number.isFinite(price) || price<=0; })) {setNotice("Isi harga lebih dari 0 untuk setiap barang yang dipilih.");return;}
    const result=onAdd(pending.map(r=>({id:r.selected!,qty:Number(r.qty), ...(getPrice ? {price:Number(r.price ?? getPrice(r.selected!))} : {})})));
    if(result){setNotice(result);return;}
    const keys=new Set(pending.map(r=>r.key));
    setRows(old=>old.map(r=>keys.has(r.key)?{...r,added:true}:r));
    setNotice(`${pending.length} baris diproses ke detail. Periksa jumlah, satuan dan harga sebelum menyimpan.`);
  }
  const remaining=rows.filter(r=>!r.added).length;
  return <section className="rounded-2xl border border-[var(--erp-tone-e3e0e6,#d8d8d8)] bg-card p-4 shadow-sm sm:p-5">
    <button type="button" onClick={()=>setOpen(!open)} className="flex w-full items-center gap-3 text-left">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf0,#8882)] text-[var(--erp-legacy-7a4e73,inherit)]"><Sparkles size={20}/></span>
      <span className="flex-1"><span className="block font-bold">Analisa Chat Barang</span><span className="block text-xs opacity-70">Tempel pesan WhatsApp, cocokkan dengan katalog, lalu periksa hasilnya.</span></span>
      <span className="text-xs opacity-70">{open?"Tutup":"Buka"}</span>
    </button>
    {open && <div className="mt-4 space-y-3">
      <textarea value={message} disabled={disabled} onChange={e=>{setMessage(e.target.value);setAnalyzed(false);setRows([]);setNotice("");}} rows={5}
        placeholder={"Contoh:\n5 dus minyak bimoli 2 liter\n10 kg gula pasir\n3 karton saus sambal ABC"}
        className="w-full rounded-xl border border-current/20 bg-transparent p-3 text-sm outline-none focus:ring-2 focus:ring-[var(--erp-legacy-7a4e73,#888)]"/>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled || !message.trim()} onClick={analyze} className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73,#555)] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"><Sparkles size={16}/> Analisa Barang</button>
        <button type="button" onClick={()=>{setMessage("");setRows([]);setAnalyzed(false);setNotice("");}} className="rounded-xl border border-current/20 px-4 py-2 text-sm">Bersihkan</button>
      </div>
      <p className="text-xs opacity-70">Pencocokan nama, kode, merek, ukuran dan kemiripan kata. Persentase adalah skor kemiripan, bukan kepastian. Satuan harus sesuai katalog; tidak ada konversi otomatis.</p>
      {analyzed && <div className="space-y-3 border-t border-current/15 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">Hasil analisa · {rows.length} baris</strong><span className="text-xs opacity-70">{remaining} belum dimasukkan</span></div>
        {rows.map(r=>{
          const chosen=catalog.find(p=>p.id===r.selected);
          const extra=manual[r.key]?.trim();
          const options=extra?rank(extra):r.candidates;
          const best=r.candidates[0];
          return <div key={r.key} className="space-y-2 rounded-xl border border-current/15 p-3">
            <div className="flex items-start justify-between gap-2"><span className="break-words text-sm font-semibold">{r.raw}</span>
              <span className="shrink-0 text-xs opacity-75">{r.added?"✓ Masuk":best?`${best.score}% teratas`:"Tidak ditemukan"}</span></div>
            {!r.added && <>
              {!chosen && <div className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"><AlertTriangle size={14}/> Pilih barang yang benar</div>}
              <input value={manual[r.key]||""} onChange={e=>setManual(old=>({...old,[r.key]:e.target.value}))} placeholder="Cari kandidat lain (nama/kode)" className="w-full rounded-lg border border-current/20 bg-transparent p-2 text-sm"/>
              <select value={r.selected??""} onChange={e=>update(r.key,{selected:e.target.value?Number(e.target.value):null,price:undefined})} className="w-full rounded-lg border border-current/20 bg-card p-2 text-sm">
                <option value="">-- Pilih barang --</option>
                {chosen && !options.some(c=>c.product.id===chosen.id) && <option value={chosen.id}>{chosen.code} · {chosen.name} · {transactionLabel(chosen)}</option>}
                {options.map(c=><option key={c.product.id} value={c.product.id}>{c.product.code||c.product.id} · {c.product.name} ({c.score}%) · {transactionLabel(c.product)}</option>)}
              </select>
              {chosen && <div className="flex flex-wrap items-center gap-2 text-xs opacity-80">
                <span className="rounded-lg border border-current/20 px-2 py-1 font-semibold">{transactionLabel(chosen)}</span>
                <span>{lastTransactionLabel(chosen)}</span>
              </div>}
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs">Qty <input type="number" min="0.001" step="any" value={r.qty} onChange={e=>update(r.key,{qty:e.target.value})} className="ml-1 w-24 rounded-lg border border-current/20 bg-transparent p-2 text-sm"/></label>
                {getPrice && r.selected!==null && <label className="text-xs">Harga satuan (Rp) <input type="number" min="0" step="any" value={r.price ?? (getPrice(r.selected)||"")} onChange={e=>update(r.key,{price:e.target.value})} className="ml-1 w-32 rounded-lg border border-current/20 bg-transparent p-2 text-sm"/></label>}
                <span className="text-xs opacity-75">Chat: {r.unit||"tidak disebut"} · Katalog: {chosen?.unit||"—"}</span>
              </div>
            </>}
          </div>;
        })}
        <button type="button" disabled={disabled || !remaining} onClick={add} className="inline-flex items-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73,#555)] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"><Plus size={16}/> Masukkan pilihan ke detail</button>
      </div>}
      {notice && <p role="status" className="text-sm">{notice}</p>}
    </div>}
  </section>;
}
