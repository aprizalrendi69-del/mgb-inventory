
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertCircle, ArrowLeft, ArrowRight, Boxes, Building2,
  CalendarDays, Check, CheckCircle2, ChevronDown, ClipboardList,
  Clock3, FilePlus2, Filter, Loader2, Package, Plus, RefreshCw,
  Search, Send, Trash2, X, Save, Eye, LockKeyhole, Layers3, FileDown, FileCheck2,
} from "lucide-react";

type Outlet = { id: number; code: string; name: string };
type User = { id: number; fullname: string; role: string; outletId: number | null };
type OpnameItem = {
  id: number; barangId: number; systemQty: number; physicalQty: number;
  difference: number; note?: string | null;
  barang: { id: number; code: string; name: string; category?: any; unit?: string; baseUnit?: string | null; conversionRate?: number | null };
};
type Opname = {
  id: number; code: string; date: string; type: "WEEKLY" | "MONTHLY";
  status: string; outletId: number; outlet?: Outlet | null; items: OpnameItem[];
  createdAt?: string;
};

const GREEN = "#713F69";
const dateValue = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
};
const dateLabel = (v: string) => {
  if (!v) return "-";
  const d = new Date(`${String(v).slice(0,10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleDateString("id-ID",{day:"2-digit",month:"long",year:"numeric"});
};
const categoryName = (v: any) => typeof v === "string" ? v : v?.name || "-";
const qty = (v: number) => Number(v || 0).toLocaleString("id-ID",{maximumFractionDigits:4});

function StatusPill({status}:{status:string}) {
  const s = String(status || "").toUpperCase();
  const styles: Record<string,string> = {
    DRAFT: "border-slate-200 bg-slate-100 text-slate-600",
    COUNTING: "border-amber-200 bg-amber-50 text-amber-700",
    APPROVED: "border-emerald-200 bg-emerald-50 text-emerald-700",
    REJECTED: "border-rose-200 bg-rose-50 text-rose-700",
    COMPLETED: "border-sky-200 bg-sky-50 text-sky-700",
  };
  const labels: Record<string,string> = { DRAFT:"Draft", COUNTING:"Menunggu Approval", APPROVED:"Disetujui", REJECTED:"Ditolak", COMPLETED:"Selesai" };
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-extrabold ${styles[s] || styles.DRAFT}`}><span className="h-1.5 w-1.5 rounded-full bg-current"/>{labels[s] || s}</span>;
}

export default function OutletStockOpnamePage() {
  const [user,setUser] = useState<User|null>(null);
  const [outlets,setOutlets] = useState<Outlet[]>([]);
  const [selectedOutletId,setSelectedOutletId] = useState(0);
  const [opnames,setOpnames] = useState<Opname[]>([]);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [query,setQuery] = useState("");
  const [statusFilter,setStatusFilter] = useState("ALL");
  const [typeFilter,setTypeFilter] = useState("ALL");

  const [createOpen,setCreateOpen] = useState(false);
  const [createOutletId,setCreateOutletId] = useState(0);
  const [createType,setCreateType] = useState<"WEEKLY"|"MONTHLY">("WEEKLY");
  const [createDate,setCreateDate] = useState(dateValue());

  const [activeOpname,setActiveOpname] = useState<Opname|null>(null);
  const [countItems,setCountItems] = useState<OpnameItem[]>([]);
  const [countSearch,setCountSearch] = useState("");
  const [countCategory,setCountCategory] = useState("ALL");
  const [itemsModal,setItemsModal] = useState<Opname|null>(null);
  const [savingDraft,setSavingDraft] = useState(false);
  const [exportingPdf,setExportingPdf] = useState(false);
  const loadRequestRef = useRef(0);

  const role = String(user?.role || "").toUpperCase();
  const isAdmin = role === "ADMIN";
  const isOutletAdmin = role === "ADMIN_OUTLET" || role === "OUTLET_ADMIN";
  const canEdit = activeOpname?.status?.toUpperCase() === "DRAFT";

  const api = useCallback(async (url:string, init?:RequestInit) => {
    const res = await fetch(url,{cache:"no-store",...init});
    const json = await res.json().catch(()=>({}));
    if (!res.ok || json.success === false) throw new Error(json.message || "Permintaan gagal diproses.");
    return json;
  },[]);

  const load = useCallback(async (outletId?:number) => {
    const requestId = ++loadRequestRef.current;
    const id = outletId ?? 0;
    setLoading(true);
    setError("");
    try {
      const url = id > 0
        ? `/api/outlet/stock-opname?outletId=${encodeURIComponent(String(id))}`
        : "/api/outlet/stock-opname";
      const json = await api(url);
      if (requestId !== loadRequestRef.current) return;
      if (json.user) {
        setUser(json.user);
        const responseRole = String(json.user.role || "").toUpperCase();
        if (responseRole !== "ADMIN" && json.user.outletId) {
          const ownOutletId = Number(json.user.outletId);
          setSelectedOutletId(ownOutletId);
          setCreateOutletId(ownOutletId);
        }
      }
      // Halaman Stock Opname Outlet hanya membaca dokumen yang terikat ke outlet.
      // Stock Opname Pusat tidak memiliki outletId (null/0), jadi jangan tampilkan.
      const outletDocuments = (Array.isArray(json.opnames) ? json.opnames : [])
        .filter((doc: Opname) => Number(doc?.outletId) > 0);
      setOpnames(outletDocuments);
    } catch(e:any) {
      if (requestId === loadRequestRef.current) setError(e.message || "Gagal memuat dokumen.");
    } finally {
      if (requestId === loadRequestRef.current) setLoading(false);
    }
  },[api]);

  useEffect(() => { load(0); },[load]);

  useEffect(() => {
    if (isAdmin) {
      fetch("/api/outlet",{cache:"no-store"})
        .then(r=>r.json())
        .then(j=>setOutlets(Array.isArray(j.data)?j.data:Array.isArray(j.outlets)?j.outlets:[]))
        .catch(()=>setOutlets([]));
    }
  },[isAdmin]);

  const visibleOpnames = useMemo(() => opnames.filter(o => {
    const text = `${o.code} ${o.outlet?.code || ""} ${o.outlet?.name || ""}`.toLowerCase();
    return (!query || text.includes(query.toLowerCase())) &&
      (statusFilter === "ALL" || o.status.toUpperCase() === statusFilter) &&
      (typeFilter === "ALL" || o.type === typeFilter);
  }),[opnames,query,statusFilter,typeFilter]);

  const summary = useMemo(() => ({
    total: opnames.length,
    draft: opnames.filter(x=>x.status.toUpperCase()==="DRAFT").length,
    waiting: opnames.filter(x=>x.status.toUpperCase()==="COUNTING").length,
    approved: opnames.filter(x=>x.status.toUpperCase()==="APPROVED").length,
  }),[opnames]);

  async function createDocument() {
    if (isAdmin && createOutletId <= 0) { setError("Pilih outlet terlebih dahulu."); return; }
    if (!createDate) { setError("Tanggal dokumen wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      const body:any = { type:createType, date:createDate };
      if (isAdmin) body.outletId = createOutletId;
      const json = await api("/api/outlet/stock-opname",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      setCreateOpen(false);
      if (isAdmin) setSelectedOutletId(createOutletId);
      await load(isAdmin ? createOutletId : Number(user?.outletId || 0));
      if (json.data) setItemsModal(json.data as Opname);
    } catch(e:any) { setError(e.message || "Gagal membuat dokumen."); }
    finally { setSaving(false); }
  }

  async function openDocument(opname:Opname) {
    // Pengaman tambahan: dokumen pusat tanpa outletId tidak boleh dibuka dari halaman Outlet.
    if (Number(opname?.outletId) <= 0) return;
    setSavingDraft(true); setError("");
    try {
      const outletId = Number(opname.outletId);
      const json = await api(`/api/outlet/stock-opname?outletId=${outletId}&opnameId=${opname.id}`);
      const doc = json.opname as Opname | null;
      if (!doc) throw new Error("Detail dokumen tidak ditemukan.");
      setActiveOpname(doc);
      setCountItems((doc.items || []).map(item=>({...item,physicalQty:Number(item.physicalQty ?? 0),note:item.note || ""})));
      setCountSearch(""); setCountCategory("ALL");
    } catch(e:any) { setError(e.message || "Gagal membuka dokumen."); }
    finally { setSavingDraft(false); }
  }

  async function saveDraft(showMessage=true) {
    if (!activeOpname) return false;
    if (activeOpname.status.toUpperCase() !== "DRAFT") { setError("Dokumen sudah dikirim dan terkunci."); return false; }
    setSavingDraft(true); setError("");
    try {
      const json = await api("/api/outlet/stock-opname",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        opnameId:activeOpname.id,
        items:countItems.map(x=>({itemId:x.id,physicalQty:Number(x.physicalQty || 0),note:x.note || ""}))
      })});
      setActiveOpname(json.data);
      setCountItems(json.data.items || []);
      await load(Number(activeOpname.outletId));
      if (showMessage) window.alert("Draft berhasil disimpan.");
      return true;
    } catch(e:any) { setError(e.message || "Gagal menyimpan draft."); return false; }
    finally { setSavingDraft(false); }
  }

  async function submitDocument() {
    if (!activeOpname) return;
    const ok = window.confirm(`Kirim ${activeOpname.code} ke halaman Approval?\n\nSetelah dikirim, dokumen tidak dapat diedit atau dihapus.`);
    if (!ok) return;
    const saved = await saveDraft(false);
    if (!saved) return;
    setSavingDraft(true);
    try {
      await api("/api/outlet/stock-opname",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({opnameId:activeOpname.id})});
      setActiveOpname(null);
      await load(Number(activeOpname.outletId));
      window.alert("Dokumen berhasil dikirim ke Approval.");
    } catch(e:any) { setError(e.message || "Gagal mengirim dokumen."); }
    finally { setSavingDraft(false); }
  }

  async function submitFromList(opname:Opname) {
    if (opname.status.toUpperCase() !== "DRAFT") return;
    const ok = window.confirm(`Kirim ${opname.code} ke halaman Approval?\n\nDokumen yang dikirim akan terkunci dan tidak dapat diedit atau dihapus.`);
    if (!ok) return;
    setSaving(true); setError("");
    try {
      await api("/api/outlet/stock-opname",{
        method:"PATCH",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({opnameId:opname.id})
      });
      await load(selectedOutletId);
      window.alert("Dokumen berhasil dikirim ke Approval.");
    } catch(e:any) {
      setError(e.message || "Gagal mengirim dokumen.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteDocument(opname:Opname) {
    if (opname.status.toUpperCase() !== "DRAFT") return;
    if (!window.confirm(`Hapus dokumen ${opname.code}? Semua detail hitungan dalam dokumen ini akan ikut dihapus.`)) return;
    setSaving(true);
    try {
      await api(`/api/outlet/stock-opname?opnameId=${opname.id}`,{method:"DELETE"});
      await load(selectedOutletId);
    } catch(e:any) { setError(e.message || "Gagal menghapus dokumen."); }
    finally { setSaving(false); }
  }

  
async function exportManualPdfFor(opname: Opname, sourceItems: OpnameItem[]) {
  if (exportingPdf || sourceItems.length === 0) return;
  setExportingPdf(true);
  try {
    const { jsPDF } = await import("jspdf");
    const tableModule: any = await import("jspdf-autotable");
    const autoTable = tableModule.default ?? tableModule.autoTable ?? tableModule;
    if (typeof autoTable !== "function") {
      throw new Error("Plugin tabel PDF tidak berhasil dimuat.");
    }

    // Form manual menggunakan A4 portrait agar nyaman dicetak dan diisi.
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const w = pdf.internal.pageSize.getWidth();
    const h = pdf.internal.pageSize.getHeight();
    const m = 12;
    const contentW = w - m * 2;

    const dark: [number, number, number] = [24, 61, 49];
    const green: [number, number, number] = [57, 119, 101];
    const gold: [number, number, number] = [190, 157, 91];
    const border: [number, number, number] = [143, 166, 153];
    const lightBorder: [number, number, number] = [197, 211, 202];
    const muted: [number, number, number] = [91, 112, 101];
    const safe = opname.code.replace(/[^a-zA-Z0-9-_]/g, "-");

    pdf.setProperties({
      title: `Form Hitung Manual ${opname.code}`,
      subject: "Form penghitungan fisik barang outlet",
      author: "PT. Mitra Garam Bogatama",
      creator: "MGB Inventory",
    });

    // Header premium dengan aksen emas.
    pdf.setFillColor(...dark);
    pdf.roundedRect(m, 9, contentW, 29, 3, 3, "F");
    pdf.setFillColor(...gold);
    pdf.roundedRect(m, 9, 2.2, 29, 1, 1, "F");

    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text("FORM PENGHITUNGAN MANUAL", m + 8, 20);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(222, 237, 228);
    pdf.text("LEMBAR KERJA PENGHITUNGAN FISIK BARANG OUTLET", m + 8, 26);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    pdf.setTextColor(226, 197, 137);
    pdf.text("PT. MITRA GARAM BOGATAMA  |  MGB INVENTORY", m + 8, 33);

    // Informasi dokumen.
    let y = 44;
    pdf.setFillColor(246, 250, 247);
    pdf.setDrawColor(...lightBorder);
    pdf.setLineWidth(0.35);
    pdf.roundedRect(m, y, contentW, 30, 2.5, 2.5, "FD");

    const col1 = m + 6;
    const col2 = m + 68;
    const col3 = m + 132;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6);
    pdf.setTextColor(...muted);
    pdf.text("OUTLET", col1, y + 8);
    pdf.text("NOMOR DOKUMEN", col2, y + 8);
    pdf.text("TANGGAL", col3, y + 8);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.2);
    pdf.setTextColor(...dark);

    const outletText = `${opname.outlet?.code || ""} - ${opname.outlet?.name || `Outlet #${opname.outletId}`}`;

    pdf.text(pdf.splitTextToSize(outletText, 57), col1, y + 14);
    pdf.text(pdf.splitTextToSize(opname.code || "-", 58), col2, y + 14);
    pdf.text(
      pdf.splitTextToSize(dateLabel(String(opname.date).slice(0, 10)), 40),
      col3,
      y + 14
    );

    pdf.setDrawColor(211, 223, 215);
    pdf.setLineWidth(0.25);
    pdf.line(m + 6, y + 22, w - m - 6, y + 22);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.5);
    pdf.setTextColor(...muted);
    pdf.text(`PERIODE: ${opname.type === "WEEKLY" ? "WEEKLY" : "MONTHLY"}`, col1, y + 27);
    pdf.text(`TOTAL ITEM: ${sourceItems.length} BARANG`, col2, y + 27);

    y += 38;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(...dark);
    pdf.text("DAFTAR REFERENSI BARANG", m, y);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6);
    pdf.setTextColor(...muted);
    pdf.text(
      "Isi kolom Qty Fisik dan Catatan secara manual saat pemeriksaan.",
      m,
      y + 4
    );

    // TABEL PDF MANUAL
    // Lebar seluruh kolom = 186 mm, sama dengan contentW.
    // Margin kiri dan kanan masing-masing 12 mm.
    // Tinggi baris otomatis mengikuti isi tulisan.
    autoTable(pdf, {
      startY: y + 8,
      tableWidth: contentW,
      margin: {
        left: m,
        right: m,
        top: 10,
        bottom: 31,
      },
      head: [[
        "No",
        "Kode Barang",
        "Kategori",
        "Nama Barang",
        "Unit",
        "Qty Fisik",
        "Catatan",
      ]],
      body: sourceItems.map((it, i) => [
        String(i + 1),
        it.barang?.code || "-",
        categoryName(it.barang?.category),
        it.barang?.name || "-",
        it.barang?.unit || "-",
        "",
        "",
      ]),
      theme: "grid",
      showHead: "everyPage",
      styles: {
        font: "helvetica",
        fontSize: 6.4,

        // Padding vertikal lebih kecil agar tinggi baris tidak berlebihan.
        cellPadding: {
          top: 1.8,
          right: 1.8,
          bottom: 1.8,
          left: 1.8,
        },

        textColor: [43, 61, 52],
        lineColor: border,
        lineWidth: 0.35,

        // Tidak menggunakan minCellHeight.
        // Baris akan menyesuaikan tinggi teks secara otomatis.
        valign: "middle",
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: dark,
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 6.2,
        halign: "center",
        valign: "middle",
        lineColor: [103, 139, 119],
        lineWidth: 0.45,
        cellPadding: {
          top: 2.2,
          right: 1.5,
          bottom: 2.2,
          left: 1.5,
        },
      },
      alternateRowStyles: {
        fillColor: [244, 249, 246],
      },
      columnStyles: {
        0: { cellWidth: 9, halign: "center" },
        1: { cellWidth: 25 },
        2: { cellWidth: 27 },
        3: { cellWidth: 52 },
        4: { cellWidth: 17, halign: "center" },
        5: { cellWidth: 27, halign: "center" },
        6: { cellWidth: 29 },
      },
      didDrawPage: () => {
        const pageNo = pdf.getNumberOfPages();

        pdf.setDrawColor(...green);
        pdf.setLineWidth(0.45);
        pdf.line(m, h - 11, w - m, h - 11);

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(5.8);
        pdf.setTextColor(...dark);
        pdf.text("MGB INVENTORY", m, h - 6.5);

        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(...muted);
        pdf.text(`Form Hitung Manual • ${opname.code}`, m + 31, h - 6.5);
        pdf.text(`Halaman ${pageNo}`, w - m, h - 6.5, {
          align: "right",
        });
      },
    });

    // Posisi tanda tangan mengikuti tinggi tabel aktual.
    const finalY = (pdf as any).lastAutoTable?.finalY || y + 20;
    let signY = finalY + 10;

    if (signY + 27 > h - 14) {
      pdf.addPage();
      signY = 24;
    }

    pdf.setFillColor(247, 250, 248);
    pdf.setDrawColor(...lightBorder);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(m, signY, contentW, 25, 2, 2, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.5);
    pdf.setTextColor(...dark);
    pdf.text("PETUGAS PENGHITUNG", m + 8, signY + 6);
    pdf.text("SUPERVISOR / CHECKER", w - m - 68, signY + 6);

    pdf.setDrawColor(113, 139, 122);
    pdf.setLineWidth(0.35);
    pdf.line(m + 8, signY + 19, m + 62, signY + 19);
    pdf.line(w - m - 68, signY + 19, w - m - 8, signY + 19);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(5.5);
    pdf.setTextColor(...muted);
    pdf.text("Nama & tanda tangan", m + 8, signY + 23);
    pdf.text("Nama & tanda tangan", w - m - 68, signY + 23);

    pdf.save(`form-hitung-manual-${safe}.pdf`);
  } catch (e: any) {
    console.error("EXPORT MANUAL PDF", e);
    setError(e?.message || "Gagal membuat PDF Form Hitung Manual.");
  } finally {
    setExportingPdf(false);
  }
}

  async function exportManualPdf() {
    if (!activeOpname) return;
    await exportManualPdfFor(activeOpname, filteredCountItems);
  }

  async function exportResultPdf(opname:Opname) {
    if (exportingPdf) return;
    setExportingPdf(true); setError("");
    try {
      const detailJson=await api(`/api/outlet/stock-opname?outletId=${opname.outletId}&opnameId=${opname.id}`);
      const docData=(detailJson.opname||opname) as Opname;
      const items=docData.items||[];
      if (!items.length) throw new Error("Dokumen tidak memiliki detail barang untuk diekspor.");
      const { jsPDF } = await import("jspdf");
      const tableModule: any = await import("jspdf-autotable");
      const autoTable = tableModule.default ?? tableModule.autoTable ?? tableModule;
      if (typeof autoTable !== "function") throw new Error("Plugin tabel PDF tidak berhasil dimuat.");
      const pdf=new jsPDF({orientation:"landscape",unit:"mm",format:"a4"});
      const w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight(),m=12;
      const dark=[31,76,63],border=[218,231,224],muted=[123,139,132],gray=[82,101,94];
      const totalSystem=items.reduce((a,x)=>a+Number(x.systemQty||0),0);
      const totalPhysical=items.reduce((a,x)=>a+Number(x.physicalQty||0),0);
      const totalDiff=totalPhysical-totalSystem;
      const matched=items.filter(x=>Number(x.physicalQty||0)===Number(x.systemQty||0)).length;
      const different=items.length-matched;
      pdf.setProperties({title:`Hasil Stock Opname ${docData.code}`,author:"MGB Inventory",creator:"MGB Inventory"});
      pdf.setFillColor(...dark);pdf.roundedRect(m,9,w-m*2,32,4,4,"F");
      pdf.setTextColor(255,255,255);pdf.setFont("helvetica","bold");pdf.setFontSize(16);pdf.text("HASIL STOCK OPNAME",m+7,20);
      pdf.setFont("helvetica","normal");pdf.setFontSize(7);pdf.text("Rekap hasil pemeriksaan stock outlet",m+7,27);
      pdf.setFont("helvetica","bold");pdf.setFontSize(7);pdf.text("MGB INVENTORY",m+7,35);
      let y=48;pdf.setFillColor(247,251,249);pdf.setDrawColor(...border);pdf.roundedRect(m,y,w-m*2,34,3,3,"FD");
      const outletName=`${docData.outlet?.code||""} - ${docData.outlet?.name||`Outlet #${docData.outletId}`}`;
      const fields=[["OUTLET",outletName,m+6],["NOMOR DOKUMEN",docData.code,m+75],["TANGGAL",dateLabel(String(docData.date).slice(0,10)),m+145],["PERIODE",docData.type,m+210]];
      fields.forEach(([label,value,x])=>{pdf.setFont("helvetica","bold");pdf.setFontSize(6);pdf.setTextColor(...muted);pdf.text(String(label),Number(x),y+9);pdf.setFontSize(7.5);pdf.setTextColor(...dark);pdf.text(String(value),Number(x),y+17);});
      pdf.setFont("helvetica","bold");pdf.setFontSize(7);pdf.setTextColor(...gray);pdf.text(`TOTAL BARANG: ${qty(items.length)}     STOCK SISTEM: ${qty(totalSystem)}     STOCK FISIK: ${qty(totalPhysical)}     TOTAL SELISIH: ${totalDiff>0?"+":""}${qty(totalDiff)}`,m+6,y+28);
      y+=43;pdf.setFillColor(235,246,241);pdf.setDrawColor(210,229,219);pdf.roundedRect(m,y,w-m*2,16,3,3,"FD");pdf.setFont("helvetica","bold");pdf.setFontSize(7);pdf.setTextColor(...dark);pdf.text("RINGKASAN HASIL",m+5,y+6);pdf.setFont("helvetica","normal");pdf.setFontSize(6.5);pdf.setTextColor(...gray);pdf.text(`${matched} barang sesuai • ${different} barang selisih • Akurasi ${Math.round(matched/items.length*100)}%`,m+5,y+12);
      y+=24;pdf.setFont("helvetica","bold");pdf.setFontSize(8);pdf.setTextColor(...dark);pdf.text("DAFTAR HASIL OPNAME",m,y);
      autoTable(pdf,{startY:y+4,tableWidth:w-2*m,margin:{left:m,right:m,top:10,bottom:18},head:[["No","Kode Barang","Kategori","Nama Barang","Unit Pengisian","Stock Sistem","Stock Fisik","Selisih","Catatan","Status"]],body:items.map((it,i)=>{const diff=Number(it.physicalQty||0)-Number(it.systemQty||0);return [String(i+1),it.barang?.code||"-",categoryName(it.barang?.category),it.barang?.name||"-",it.barang?.unit||"-",qty(it.systemQty),qty(it.physicalQty),`${diff>0?"+":""}${qty(diff)}`,it.note||"-",diff===0?"SESUAI":"SELISIH"];}),theme:"grid",showHead:"everyPage",styles:{font:"helvetica",fontSize:5.8,cellPadding:1.8,textColor:gray,lineColor:border,lineWidth:.18,valign:"middle",overflow:"linebreak"},headStyles:{fillColor:dark,textColor:[255,255,255],fontStyle:"bold",fontSize:5.6,halign:"center"},alternateRowStyles:{fillColor:[249,251,250]},columnStyles:{0:{cellWidth:9,halign:"center"},1:{cellWidth:26},2:{cellWidth:31},3:{cellWidth:51},4:{cellWidth:15,halign:"center"},5:{cellWidth:24,halign:"right"},6:{cellWidth:24,halign:"right"},7:{cellWidth:23,halign:"right"},8:{cellWidth:48},9:{cellWidth:22,halign:"center"}},didDrawPage:()=>{pdf.setDrawColor(...border);pdf.line(m,h-10,w-m,h-10);pdf.setFont("helvetica","normal");pdf.setFontSize(6);pdf.setTextColor(...muted);pdf.text(`MGB Inventory • Hasil Stock Opname • ${docData.code}`,m,h-6);pdf.text(`Halaman ${pdf.getNumberOfPages()}`,w-m,h-6,{align:"right"});}});
      pdf.save(`hasil-opname-${docData.code.replace(/[^a-zA-Z0-9-_]/g,"-")}.pdf`);
    } catch(e:any) { console.error("EXPORT RESULT PDF",e); setError(e?.message||"Gagal membuat PDF hasil Stock Opname."); }
    finally { setExportingPdf(false); }
  }

  function updateCount(itemId:number, patch:Partial<OpnameItem>) {
    setCountItems(current=>current.map(x=>x.id===itemId?{...x,...patch}:x));
  }

  const categories = useMemo(()=>Array.from(new Set(countItems.map(x=>categoryName(x.barang?.category)).filter(x=>x && x!=="-"))).sort(),[countItems]);
  const filteredCountItems = useMemo(()=>countItems.filter(x=>{
    const term=countSearch.toLowerCase().trim();
    const text=`${x.barang?.code||""} ${x.barang?.name||""} ${categoryName(x.barang?.category)}`.toLowerCase();
    return (!term || text.includes(term)) && (countCategory==="ALL" || categoryName(x.barang?.category)===countCategory);
  }),[countItems,countSearch,countCategory]);
  const itemsWithDifference = countItems.filter(x=>Number(x.physicalQty||0)!==Number(x.systemQty||0)).length;

  if (activeOpname) {
    return <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-[var(--erp-tone-1e1624)]/70 px-3 pb-6 pt-7 backdrop-blur-md sm:px-5 sm:pt-9 md:px-7 md:pb-8 md:pt-12">
      <div className="w-full max-w-[1500px] space-y-5 rounded-[30px] border border-white/50 bg-[var(--erp-panel-tone-f5f4f6)] dark:bg-slate-950 p-3 shadow-[0_30px_100px_rgba(0,0,0,.38)] md:p-5">
        <section className="overflow-hidden rounded-[28px] border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-sm">
          <div className="bg-gradient-to-r from-[var(--erp-tone-2b2033)] via-[var(--erp-tone-453353)] to-[var(--erp-tone-7d4974)] p-6 text-white md:p-8">
            <button onClick={()=>setActiveOpname(null)} className="mb-5 inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold hover:bg-white/15"><ArrowLeft size={15}/> Kembali ke Dokumen</button>
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div><div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em] text-emerald-100"><ClipboardList size={15}/> Form Penghitungan</div>
                <h1 className="text-2xl font-black md:text-3xl">{activeOpname.code}</h1>
                <p className="mt-2 text-sm text-white/75">{activeOpname.outlet?.code} · {activeOpname.outlet?.name} · {dateLabel(String(activeOpname.date).slice(0,10))} · {activeOpname.type}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2"><StatusPill status={activeOpname.status}/><span className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-bold">{countItems.length} Barang</span></div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 p-5 md:grid-cols-4">
            {[
              ["Total Barang",countItems.length,"Daftar snapshot dokumen"],
              ["Sudah Dihitung",countItems.filter(x=>Number(x.physicalQty)>0).length,"Qty fisik terisi"],
              ["Selisih (+)",countItems.filter(x=>Number(x.physicalQty)>Number(x.systemQty)).length,"Fisik lebih besar"],
              ["Selisih (-)",countItems.filter(x=>Number(x.physicalQty)<Number(x.systemQty)).length,"Fisik lebih kecil"],
            ].map(([label,value,desc])=><div key={String(label)} className="rounded-2xl border border-[var(--erp-tone-e8e6ea)] dark:border-slate-700 bg-[#FBFBFB] dark:bg-slate-800 p-4"><p className="text-[11px] font-bold uppercase tracking-wide text-[#82928B] dark:text-slate-400">{label}</p><p className="mt-2 text-2xl font-black text-[#382943] dark:text-slate-100">{value}</p><p className="mt-1 text-[11px] text-[#91A099] dark:text-slate-400">{desc}</p></div>)}
          </div>
        </section>

        <section className="overflow-hidden rounded-[24px] border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-sm">
          <div className="border-b border-[var(--erp-tone-eceaed)] dark:border-slate-700 p-4 md:p-5">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0"><h2 className="font-extrabold text-[#30243A] dark:text-slate-100">Daftar Penghitungan Barang</h2><p className="mt-1 text-xs text-[#83928B] dark:text-slate-400">Masukkan jumlah fisik sesuai Unit yang tertera pada setiap barang.</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[190px] flex-1 xl:flex-none"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#91A099] dark:text-slate-400"/><input value={countSearch} onChange={e=>setCountSearch(e.target.value)} placeholder="Cari kode / barang..." className="h-10 w-full rounded-xl border border-[var(--erp-tone-e2dfe5)] bg-[#FCFCFC] pl-9 pr-3 text-xs outline-none transition focus:border-[#6A9D89] focus:ring-4 focus:ring-[#6A9D89]/10 dark:border-slate-700 dark:bg-slate-800"/></div>
                <select value={countCategory} onChange={e=>setCountCategory(e.target.value)} className="h-10 rounded-xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 bg-card dark:bg-slate-900 px-3 text-xs font-bold text-[#634C5F] dark:text-slate-200 outline-none"><option value="ALL">Semua Kategori</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}</select>
                <div className="flex flex-wrap items-center gap-2 border-l border-[var(--erp-tone-e7e4ea)] pl-2 dark:border-slate-700">
                  <button disabled={exportingPdf || savingDraft} onClick={exportManualPdf} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-d4ced8)] bg-card px-3.5 text-xs font-extrabold text-[#713F69] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f4f2f5)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{exportingPdf?<Loader2 size={14} className="animate-spin"/>:<FileDown size={14}/>}<span className="hidden sm:inline">PDF Manual</span><span className="sm:hidden">PDF</span></button>
                  {canEdit ? <>
                    <button disabled={savingDraft} onClick={()=>saveDraft(true)} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-d4ced8)] bg-card px-3.5 text-xs font-extrabold text-[#713F69] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--erp-panel-tone-f4f2f5)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">{savingDraft?<Loader2 size={14} className="animate-spin"/>:<Save size={14}/>}<span className="hidden sm:inline">Simpan Draft</span><span className="sm:hidden">Simpan</span></button>
                    <button disabled={savingDraft} onClick={submitDocument} className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-713f69)] to-[var(--erp-tone-42314f)] px-3.5 text-xs font-extrabold text-white shadow-md shadow-emerald-900/10 transition hover:-translate-y-0.5 disabled:opacity-50">{savingDraft?<Loader2 size={14} className="animate-spin"/>:<Send size={14}/>}<span>Kirim Opname</span><ArrowRight size={13}/></button>
                  </> : <span className="inline-flex h-10 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 text-[11px] font-bold text-amber-800"><LockKeyhole size={14}/> Terkunci</span>}
                </div>
              </div>
            </div>
          </div>

          {/* Petunjuk satuan: penghitungan dan saldo outlet menggunakan Barang.unit */}
          <div className="border-b border-emerald-100 dark:border-slate-700 bg-emerald-50/70 dark:bg-emerald-950/20 px-5 py-3 text-[11px] leading-5 text-emerald-900 dark:text-emerald-200">
            <strong>Petunjuk pengisian:</strong> isi Qty Fisik berdasarkan <strong>Unit barang yang ditampilkan di kolom Barang</strong> (contoh: Pcs, Kg, Jerigen, atau Dus). Stock Sistem, Qty Fisik, dan Selisih semuanya menggunakan Unit yang sama. <strong>Jangan mengisi menggunakan Base Unit</strong> jika berbeda dari Unit barang.
          </div>

          {/* Area daftar barang: scroll terpisah dari footer aksi */}
          <div className="max-h-[60vh] overflow-auto overscroll-contain">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="sticky top-0 z-20 bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-slate-800 text-[10px] uppercase tracking-wider text-[#7A8E85] dark:text-slate-200 shadow-sm">
                <tr><th className="px-5 py-4">Barang / Unit Pengisian</th><th className="px-4 py-4">Kategori</th><th className="px-4 py-4 text-right">Stock Sistem (Unit)</th><th className="px-4 py-4 text-right">Qty Fisik (Unit)</th><th className="px-4 py-4 text-right">Selisih (Unit)</th><th className="px-5 py-4">Catatan</th></tr>
              </thead>
              <tbody className="divide-y divide-[#F0EEF1] dark:divide-slate-800">
                {filteredCountItems.map(item=>{
                  const diff=Number(item.physicalQty||0)-Number(item.systemQty||0);
                  return <tr key={item.id} className="transition-colors hover:bg-[var(--erp-panel-tone-f8f7f8)] dark:bg-slate-800 dark:hover:bg-slate-800/80">
                    <td className="px-5 py-4"><div className="font-extrabold text-[#3B2F44] dark:text-slate-100">{item.barang?.name || `Barang #${item.barangId}`}</div><div className="mt-1 text-[10px] font-semibold text-[#92A099] dark:text-slate-200">{item.barang?.code || "-"}</div><div className="mt-2 inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">Unit pengisian: {item.barang?.unit || "Unit"}</div></td>
                    <td className="px-4 py-4 text-xs text-[#73867D] dark:text-slate-200">{categoryName(item.barang?.category)}</td>
                    <td className="px-4 py-4 text-right font-bold tabular-nums text-[#695566] dark:text-slate-200"><span className="block">{qty(item.systemQty)}</span><span className="text-[10px] font-semibold text-[#91A099] dark:text-slate-400">{item.barang?.unit || "Unit"}</span></td>
                    <td className="px-4 py-4 text-right"><div className="inline-flex items-center gap-2"><input type="number" min="0" step="any" disabled={!canEdit} value={item.physicalQty} onChange={e=>updateCount(item.id,{physicalQty:Math.max(0,Number(e.target.value)||0)})} aria-label={`Qty fisik ${item.barang?.name || item.barangId} dalam ${item.barang?.unit || "Unit"}`} title={`Masukkan jumlah dalam ${item.barang?.unit || "Unit"}`} className="h-10 w-28 rounded-xl border border-[var(--erp-tone-d8d3dc)] bg-[#FBFBFB] dark:bg-slate-800 px-3 text-right text-sm font-extrabold text-[#41304F] dark:text-slate-200 outline-none focus:border-[#5B9A80] dark:border-slate-700 disabled:bg-slate-100 disabled:text-slate-400"/><span className="min-w-12 text-left text-[11px] font-black text-emerald-700 dark:text-emerald-300">{item.barang?.unit || "Unit"}</span></div></td>
                    <td className={`px-4 py-4 text-right font-black tabular-nums ${diff>0?"text-emerald-700":diff<0?"text-rose-600":"text-slate-400"}`}><span className="block">{diff>0?"+":""}{qty(diff)}</span><span className="text-[10px] font-semibold text-[#91A099] dark:text-slate-400">{item.barang?.unit || "Unit"}</span></td>
                    <td className="px-5 py-4"><input value={item.note || ""} disabled={!canEdit} onChange={e=>updateCount(item.id,{note:e.target.value})} placeholder="Catatan..." className="h-10 w-full min-w-40 rounded-xl border border-[var(--erp-tone-e5e2e7)] px-3 text-xs outline-none focus:border-[#6A9D89] dark:border-slate-700 disabled:bg-slate-100"/></td>
                  </tr>
                })}
                {!filteredCountItems.length && <tr><td colSpan={6} className="p-10 text-center text-sm text-[#91A099] dark:text-slate-400">Barang tidak ditemukan.</td></tr>}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-[var(--erp-tone-eceaed)] dark:border-slate-700 bg-[#FBFBFB] dark:bg-slate-800 p-4 md:flex-row md:items-center md:justify-between md:px-6">
            <div className="text-xs text-[#75877F] dark:text-slate-200">Barang yang memiliki selisih: <strong className="text-[#553F67] dark:text-slate-200">{itemsWithDifference} barang</strong><span className="ml-2 text-[10px] text-[#91A099] dark:text-slate-400">(selisih dihitung per Unit masing-masing barang)</span></div>
            <div className="flex flex-wrap gap-2">
              <button disabled={exportingPdf || savingDraft} onClick={exportManualPdf} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-d4ced8)] dark:border-slate-700 bg-card px-4 text-xs font-extrabold text-[#713F69] dark:text-slate-200 hover:bg-[var(--erp-panel-tone-f4f2f5)] dark:bg-slate-800 disabled:opacity-50">{exportingPdf?<Loader2 size={15} className="animate-spin"/>:<FileDown size={15}/>} {exportingPdf?"Membuat PDF...":"PDF Form Hitung Manual"}</button>
              {canEdit ? <>
                <button disabled={savingDraft} onClick={()=>saveDraft(true)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[var(--erp-tone-d4ced8)] dark:border-slate-700 bg-card px-5 text-xs font-extrabold text-[#713F69] dark:text-slate-200 hover:bg-[var(--erp-panel-tone-f4f2f5)] dark:bg-slate-800 disabled:opacity-50">{savingDraft?<Loader2 size={15} className="animate-spin"/>:<Save size={15}/>} Simpan Draft</button>
                <button disabled={savingDraft} onClick={submitDocument} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-713f69)] to-[var(--erp-tone-42314f)] px-5 text-xs font-extrabold text-white shadow-lg shadow-emerald-900/10 hover:-translate-y-0.5 disabled:opacity-50">{savingDraft?<Loader2 size={15} className="animate-spin"/>:<Send size={15}/>} Kirim Opname <ArrowRight size={14}/></button>
              </> : <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-800"><LockKeyhole size={15}/> Dokumen terkunci setelah dikirim</div>}
            </div>
          </div>
        </section>
      </div>
      {error && <div className="fixed bottom-5 right-5 z-[80] max-w-md rounded-2xl border border-rose-200 bg-card dark:bg-slate-900 p-4 text-sm font-semibold text-rose-700 shadow-xl">{error}<button onClick={()=>setError("")} className="ml-3 underline">Tutup</button></div>}
    </div>;
  }

  return <main className="min-h-screen bg-[var(--erp-panel-tone-f5f4f6)] dark:bg-slate-950 p-4 md:p-7">
    <div className="mx-auto max-w-[1500px] space-y-6">
      <section className="relative overflow-hidden rounded-[30px] bg-gradient-to-br from-[var(--erp-tone-2a1f33)] via-[var(--erp-tone-41304f)] to-[var(--erp-tone-7d4d75)] p-6 text-white shadow-[0_18px_50px_rgba(27,72,55,.16)] md:p-8">
        <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full bg-white/10 blur-3xl"/>
        <div className="pointer-events-none absolute bottom-[-100px] left-[35%] h-64 w-64 rounded-full bg-emerald-200/10 blur-3xl"/>
        <div className="relative flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div><div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[.16em] text-emerald-100"><Activity size={13}/> Inventory Control · Outlet</div>
            <h1 className="text-3xl font-black tracking-tight md:text-[38px]">Stock Opname Outlet</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">Kelola dokumen pemeriksaan stock secara terstruktur. Buat dokumen terlebih dahulu, lakukan penghitungan, lalu kirim ke Approval.</p>
            {user && <div className="mt-4 flex flex-wrap gap-2 text-xs"><span className="rounded-lg border border-white/15 bg-white/10 px-3 py-2">{user.fullname}</span><span className="rounded-lg border border-white/15 bg-white/10 px-3 py-2">{role}</span>{user.outletId && <span className="rounded-lg border border-white/15 bg-white/10 px-3 py-2">Outlet #{user.outletId}</span>}</div>}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>load(selectedOutletId)} disabled={loading} className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 text-xs font-extrabold hover:bg-white/15 disabled:opacity-50"><RefreshCw size={15} className={loading?"animate-spin":""}/> Refresh</button>
            <button onClick={()=>{setCreateOutletId(isAdmin?selectedOutletId:Number(user?.outletId||0));setCreateOpen(true);setError("");}} className="inline-flex h-11 items-center gap-2 rounded-xl bg-card dark:bg-slate-900 px-5 text-xs font-black text-[#41304F] dark:text-slate-200 shadow-lg hover:-translate-y-0.5"><Plus size={16}/> Buat Dokumen</button>
          </div>
        </div>
      </section>

      {isAdmin && <section className="flex flex-col gap-3 rounded-2xl border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-efedf1)] text-[#713F69] dark:text-slate-200"><Building2 size={18}/></span><div><p className="text-sm font-extrabold text-[#372942] dark:text-slate-200">Filter Outlet</p><p className="text-[11px] text-[#8A9992] dark:text-slate-400">Pilih outlet atau tampilkan seluruh dokumen.</p></div></div>
        <select value={selectedOutletId} onChange={e=>{const id=Number(e.target.value);setSelectedOutletId(id);load(id);}} className="h-11 w-full rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-[#FCFCFC] dark:bg-slate-800 px-4 text-sm font-bold text-[#4A3C55] dark:text-slate-100 outline-none focus:border-[#6A9D89] dark:border-slate-700 md:max-w-sm"><option value={0}>Semua Outlet</option>{outlets.map(o=><option key={o.id} value={o.id}>{o.code} — {o.name}</option>)}</select>
      </section>}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {label:"Total Dokumen",value:summary.total,desc:"Semua dokumen opname",icon:ClipboardList},
          {label:"Draft",value:summary.draft,desc:"Belum dikirim",icon:FilePlus2},
          {label:"Menunggu Approval",value:summary.waiting,desc:"Sudah dikirim",icon:Clock3},
          {label:"Disetujui",value:summary.approved,desc:"Selesai diproses",icon:CheckCircle2},
        ].map(card=><div key={card.label} className="rounded-2xl border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 p-4 shadow-[0_4px_18px_rgba(28,63,51,.035)] md:p-5"><div className="flex items-center justify-between"><span className="text-[10px] font-extrabold uppercase tracking-wider text-[#82928B] dark:text-slate-400">{card.label}</span><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f2f0f3)] dark:bg-slate-800 text-[#7D4D75] dark:text-slate-200"><card.icon size={17}/></span></div><p className="mt-3 text-3xl font-black text-[#382943] dark:text-slate-100">{card.value}</p><p className="mt-1 text-[11px] text-[#9AA7A1] dark:text-slate-400">{card.desc}</p></div>)}
      </section>

      <section className="overflow-hidden rounded-[25px] border border-[var(--erp-tone-e3dfe6)] dark:border-slate-700 bg-card dark:bg-slate-900 shadow-[0_8px_30px_rgba(28,63,51,.045)]">
        <div className="flex flex-col gap-4 border-b border-[var(--erp-tone-ebe9ed)] dark:border-slate-700 p-5 md:flex-row md:items-center md:justify-between md:p-6">
          <div><h2 className="text-lg font-black text-[#31253A] dark:text-slate-200">Daftar Dokumen Stock Opname</h2><p className="mt-1 text-xs text-[#8B9993] dark:text-slate-200">Pilih dokumen untuk melihat barang, mengisi hitungan, atau mengirim ke Approval.</p></div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9AA8A1] dark:text-slate-200"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Cari nomor / outlet..." className="h-10 w-full rounded-xl border border-[var(--erp-tone-e2dfe5)] pl-9 pr-3 text-xs outline-none focus:border-[#6A9D89] dark:border-slate-700 sm:w-56"/></div>
            <select value={typeFilter} onChange={e=>setTypeFilter(e.target.value)} className="h-10 rounded-xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 bg-card dark:bg-slate-900 px-3 text-xs font-bold text-[#6E5A6B] dark:text-slate-200"><option value="ALL">Semua Jenis</option><option value="WEEKLY">Weekly</option><option value="MONTHLY">Monthly</option></select>
            <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)} className="h-10 rounded-xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 bg-card dark:bg-slate-900 px-3 text-xs font-bold text-[#6E5A6B] dark:text-slate-200"><option value="ALL">Semua Status</option><option value="DRAFT">Draft</option><option value="COUNTING">Menunggu Approval</option><option value="APPROVED">Disetujui</option><option value="REJECTED">Ditolak</option></select>
          </div>
        </div>
        {error && <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700"><AlertCircle size={15} className="mt-0.5 shrink-0"/>{error}<button onClick={()=>setError("")} className="ml-auto"><X size={14}/></button></div>}
        {loading ? <div className="flex items-center justify-center gap-3 p-16 text-sm font-semibold text-[#789087] dark:text-slate-200"><Loader2 className="animate-spin" size={19}/> Memuat dokumen...</div> :
          visibleOpnames.length ? <div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-[var(--erp-panel-tone-f9f8f9)] dark:bg-slate-800 text-[10px] uppercase tracking-wider text-[#81938A] dark:text-slate-400"><tr><th className="px-6 py-4">Dokumen</th><th className="px-4 py-4">Outlet</th><th className="px-4 py-4">Tanggal</th><th className="px-4 py-4">Jenis</th><th className="px-4 py-4 text-center">Total Barang</th><th className="px-4 py-4">Status</th><th className="px-6 py-4 text-right">Aksi</th></tr></thead>
            <tbody className="divide-y divide-[#F0EEF1] dark:divide-slate-800">
              {visibleOpnames.map(doc=><tr key={doc.id} className="transition hover:bg-[#FCFCFC] dark:bg-slate-800">
                <td className="px-6 py-4"><div className="font-black text-[#3B2F44] dark:text-slate-100">{doc.code}</div><div className="mt-1 text-[10px] text-[#9AA7A1] dark:text-slate-400">ID Dokumen #{doc.id}</div></td>
                <td className="px-4 py-4"><div className="font-bold text-[#564C5D] dark:text-slate-200">{doc.outlet?.name || `Outlet #${doc.outletId}`}</div><div className="mt-1 text-[10px] text-[#9AA7A1] dark:text-slate-400">{doc.outlet?.code || "-"}</div></td>
                <td className="px-4 py-4 text-xs font-semibold text-[#80717E] dark:text-slate-200">{dateLabel(String(doc.date).slice(0,10))}</td>
                <td className="px-4 py-4"><span className={`rounded-lg px-2.5 py-1.5 text-[10px] font-black ${doc.type==="WEEKLY"?"bg-sky-50 text-sky-700":"bg-violet-50 text-violet-700"}`}>{doc.type==="WEEKLY"?"WEEKLY":"MONTHLY"}</span></td>
                <td className="px-4 py-4 text-center"><button onClick={()=>setItemsModal(doc)} className="inline-flex items-center gap-2 rounded-xl border border-[#DDD9E1] dark:border-slate-700 bg-[#F8F7F8] dark:bg-emerald-950/30 px-3 py-2 text-xs font-black text-[#713F69] dark:text-slate-200 hover:bg-[#EFEDF1]"><Boxes size={14}/>{doc.items?.length || 0} Barang<Eye size={13}/></button></td>
                <td className="px-4 py-4"><StatusPill status={doc.status}/></td>
                <td className="px-6 py-4"><div className="flex justify-end gap-2">
                  <button onClick={()=>openDocument(doc)} disabled={savingDraft} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#713F69] px-3 text-[11px] font-extrabold text-white hover:bg-[#4C385C] disabled:opacity-50"><ClipboardList size={13}/>{doc.status.toUpperCase()==="DRAFT"?"Isi Opname":"Lihat"}</button>
                  {doc.status.toUpperCase()==="DRAFT" && <>
                    <button onClick={()=>submitFromList(doc)} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--erp-tone-d9d4dd)] dark:border-slate-700 bg-[var(--erp-panel-tone-f7f5f8)] dark:bg-emerald-950/40 px-3 text-[11px] font-extrabold text-[#713F69] dark:text-slate-200 hover:bg-[var(--erp-panel-tone-eeebf0)] disabled:opacity-50"><Send size={13}/>Kirim Opname</button>
                    <button onClick={()=>deleteDocument(doc)} disabled={saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-card dark:bg-slate-900 px-3 text-[11px] font-extrabold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><Trash2 size={13}/>Hapus</button>
                  </>}
                  <button onClick={()=>exportResultPdf(doc)} disabled={exportingPdf || saving} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--erp-tone-ddd9e1)] dark:border-slate-700 bg-card px-3 text-[11px] font-extrabold text-[#713F69] dark:text-slate-200 hover:bg-[var(--erp-panel-tone-f5f3f6)] dark:bg-emerald-950/40 disabled:opacity-50">{exportingPdf?<Loader2 size={13} className="animate-spin"/>:<FileCheck2 size={13}/>} PDF Hasil</button>
                  {doc.status.toUpperCase()!=="DRAFT" && <span className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-100 px-3 text-[10px] font-bold text-slate-500"><LockKeyhole size={12}/>Terkunci</span>}
                </div></td>
              </tr>)}
            </tbody>
          </table></div> :
          <div className="flex flex-col items-center px-6 py-16 text-center"><div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-f2f0f3)] dark:bg-slate-800 text-[#7D4D75] dark:text-slate-200"><Layers3 size={28}/></div><h3 className="mt-4 text-base font-black text-[#3B2F44] dark:text-slate-100">Belum ada dokumen Stock Opname</h3><p className="mt-2 max-w-md text-xs leading-5 text-[#8C9B94] dark:text-slate-400">Buat dokumen pertama untuk memulai pemeriksaan stock outlet. Daftar barang akan diambil dari riwayat transaksi persediaan outlet terkait.</p><button onClick={()=>setCreateOpen(true)} className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--erp-tone-713f69)] px-5 text-xs font-black text-white hover:bg-[var(--erp-tone-4c385c)]"><Plus size={15}/> Buat Dokumen Pertama</button></div>}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--erp-tone-ebe9ed)] dark:border-slate-700 bg-[#FBFBFB] dark:bg-slate-800 px-5 py-3 text-[10px] text-[#98A69F] dark:text-slate-400"><span>Menampilkan {visibleOpnames.length} dari {opnames.length} dokumen</span><span>Draft dapat diedit dan dihapus · Dokumen terkirim terkunci</span></div>
      </section>
    </div>

    {createOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--erp-tone-1e1624)]/55 p-4 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)setCreateOpen(false);}}>
      <div className="w-full max-w-xl overflow-hidden rounded-[28px] border border-white/60 bg-card dark:bg-slate-900 shadow-[0_30px_90px_rgba(8,35,25,.28)]">
        <div className="relative overflow-hidden bg-gradient-to-r from-[var(--erp-tone-2c2035)] to-[var(--erp-tone-713f69)] p-6 text-white"><div className="absolute -right-8 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl"/><div className="relative flex items-start justify-between"><div><div className="mb-2 inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[.16em] text-emerald-100"><FilePlus2 size={14}/> Dokumen Baru</div><h2 className="text-2xl font-black">Buat Stock Opname</h2><p className="mt-1 text-xs text-white/70">Tentukan outlet dan periode pemeriksaan.</p></div><button onClick={()=>setCreateOpen(false)} className="rounded-xl border border-white/20 bg-white/10 p-2 hover:bg-white/20"><X size={17}/></button></div></div>
        <div className="space-y-5 p-6">
          {isAdmin && <div><label className="mb-2 block text-[11px] font-extrabold uppercase tracking-wide text-[#80707D] dark:text-slate-300">Outlet Tujuan</label><select value={createOutletId} onChange={e=>setCreateOutletId(Number(e.target.value))} className="h-12 w-full rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-[#FCFCFC] dark:bg-slate-800 px-4 text-sm font-bold text-[#4A3C55] dark:text-slate-100 outline-none focus:border-[#6A9D89] dark:border-slate-700"><option value={0}>Pilih outlet...</option>{outlets.map(o=><option key={o.id} value={o.id}>{o.code} — {o.name}</option>)}</select></div>}
          <div><label className="mb-2 block text-[11px] font-extrabold uppercase tracking-wide text-[#80707D] dark:text-slate-300">Jenis Periode</label><div className="grid grid-cols-2 gap-3"><button onClick={()=>setCreateType("WEEKLY")} className={`rounded-2xl border p-4 text-left transition ${createType==="WEEKLY"?"border-[#6B9D87] dark:border-slate-700 bg-[var(--erp-panel-tone-f3f2f4)] dark:bg-slate-800 dark:bg-emerald-950/40 ring-2 ring-[#6B9D87]/15":"border-[var(--erp-tone-e6e3e8)] dark:border-slate-700 bg-card dark:bg-slate-900 hover:bg-[#FBFBFB] dark:bg-slate-800 dark:hover:bg-slate-800 dark:bg-slate-800"}`}><div className="flex items-center justify-between"><CalendarDays className={createType==="WEEKLY"?"text-[#713F69] dark:text-slate-200":"text-[#91A099] dark:text-slate-200 dark:text-slate-400"} size={20}/>{createType==="WEEKLY"&&<CheckCircle2 size={16} className="text-[#713F69] dark:text-slate-200"/>}</div><p className="mt-3 text-sm font-black text-[#3B2F44] dark:text-slate-100">Weekly</p><p className="mt-1 text-[10px] text-[#8B9A93] dark:text-slate-400">Pemeriksaan mingguan</p></button><button onClick={()=>setCreateType("MONTHLY")} className={`rounded-2xl border p-4 text-left transition ${createType==="MONTHLY"?"border-[var(--erp-tone-9a85c5)] dark:border-slate-700 bg-[#F7F4FC] dark:bg-slate-800 ring-2 ring-[var(--erp-tone-9a85c5)]/15":"border-[var(--erp-tone-e6e3e8)] dark:border-slate-700 bg-card dark:bg-slate-900 hover:bg-[#FBFBFB] dark:bg-slate-800 dark:hover:bg-slate-800 dark:bg-slate-800"}`}><div className="flex items-center justify-between"><CalendarDays className={createType==="MONTHLY"?"text-[#8065B0] dark:text-slate-200":"text-[#91A099] dark:text-slate-200 dark:text-slate-400"} size={20}/>{createType==="MONTHLY"&&<CheckCircle2 size={16} className="text-[#8065B0] dark:text-slate-200"/>}</div><p className="mt-3 text-sm font-black text-[#3B2F44] dark:text-slate-100">Monthly</p><p className="mt-1 text-[10px] text-[#8B9A93] dark:text-slate-400">Pemeriksaan bulanan</p></button></div></div>
          <div><label className="mb-2 block text-[11px] font-extrabold uppercase tracking-wide text-[#80707D] dark:text-slate-300">Tanggal Stock Opname</label><input type="date" value={createDate} onChange={e=>setCreateDate(e.target.value)} className="h-12 w-full rounded-xl border border-[var(--erp-tone-dfdbe2)] bg-[#FCFCFC] dark:bg-slate-800 px-4 text-sm font-bold text-[#4A3C55] dark:text-slate-100 outline-none focus:border-[#6A9D89] dark:border-slate-700"/></div>
          <div className="flex items-start gap-2 rounded-xl border border-[var(--erp-tone-e4e0e7)] dark:border-slate-700 bg-[var(--erp-panel-tone-f8f7f8)] dark:bg-emerald-950/30 p-3 text-[11px] leading-5 text-[#7D677A] dark:text-slate-200"><Boxes size={15} className="mt-0.5 shrink-0 text-[#7D4D75] dark:text-slate-200"/>Daftar barang diambil dari riwayat transaksi persediaan outlet ini (barang masuk, keluar, transfer, penjualan, adjustment, produksi, dan mutasi stok). Barang master yang tidak pernah bertransaksi tidak akan dimasukkan.</div>
          {error && <p className="text-xs font-semibold text-rose-600">{error}</p>}
          <div className="flex gap-2 pt-1"><button onClick={()=>setCreateOpen(false)} className="h-12 flex-1 rounded-xl border border-[var(--erp-tone-e2dfe5)] dark:border-slate-700 text-xs font-extrabold text-[#71847A] dark:text-slate-300 hover:bg-[var(--erp-panel-tone-faf9fa)] dark:bg-slate-800 dark:hover:bg-slate-800">Batal</button><button onClick={createDocument} disabled={saving} className="inline-flex h-12 flex-[1.5] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-713f69)] to-[var(--erp-tone-42314f)] text-xs font-black text-white shadow-lg shadow-emerald-900/10 disabled:opacity-50">{saving?<Loader2 size={15} className="animate-spin"/>:<Plus size={15}/>} Buat Dokumen Draft</button></div>
        </div>
      </div>
    </div>}

    {itemsModal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--erp-tone-1e1624)]/55 p-4 backdrop-blur-sm" onMouseDown={e=>{if(e.target===e.currentTarget)setItemsModal(null);}}>
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-[26px] border border-white/60 bg-card dark:bg-slate-900 shadow-[0_30px_90px_rgba(8,35,25,.28)]">
        <div className="flex items-start justify-between bg-gradient-to-r from-[var(--erp-tone-2c2035)] to-[var(--erp-tone-713f69)] p-5 text-white"><div><div className="text-[10px] font-black uppercase tracking-[.15em] text-emerald-100">Ringkasan Barang</div><h3 className="mt-1 text-xl font-black">{itemsModal.code}</h3><p className="mt-1 text-xs text-white/70">{itemsModal.outlet?.name || `Outlet #${itemsModal.outletId}`} · {dateLabel(String(itemsModal.date).slice(0,10))}</p></div><button onClick={()=>setItemsModal(null)} className="rounded-xl border border-white/20 bg-white/10 p-2"><X size={17}/></button></div>
        <div className="flex items-center justify-between border-b border-[var(--erp-tone-ebe9ed)] dark:border-slate-700 bg-[#FBFBFB] dark:bg-slate-800 px-5 py-4"><div><p className="text-[10px] font-extrabold uppercase tracking-wide text-[#8A9992] dark:text-slate-400">Total barang dalam dokumen</p><p className="mt-1 text-3xl font-black text-[#41304F] dark:text-slate-200">{itemsModal.items?.length || 0}</p></div><div className="text-right"><StatusPill status={itemsModal.status}/><p className="mt-2 text-[10px] font-bold text-[#84938C] dark:text-slate-400">{itemsModal.type}</p></div></div>
        <div className="overflow-y-auto p-4"><div className="overflow-hidden rounded-xl border border-[var(--erp-tone-e8e6ea)] dark:border-slate-700"><table className="w-full text-left text-xs dark:text-slate-200"><thead className="bg-[var(--erp-panel-tone-f8f7f8)] dark:bg-slate-800 text-[10px] uppercase tracking-wide text-[#81938A] dark:text-slate-400"><tr><th className="px-4 py-3">Barang</th><th className="px-3 py-3">Kategori</th><th className="px-3 py-3 text-right">Stock Sistem (Unit)</th><th className="px-4 py-3 text-right">Qty Fisik (Unit)</th></tr></thead><tbody className="divide-y divide-[#F0EEF1] dark:divide-slate-800">{(itemsModal.items||[]).map(it=><tr key={it.id}><td className="px-4 py-3"><p className="font-bold text-[#483C52] dark:text-slate-100">{it.barang?.name || `Barang #${it.barangId}`}</p><p className="mt-0.5 text-[10px] text-[#9AA7A1] dark:text-slate-400">{it.barang?.code || "-"}</p></td><td className="px-3 py-3 text-[#7E9087] dark:text-slate-300">{categoryName(it.barang?.category)}</td><td className="px-3 py-3 text-right font-bold text-[#746271] dark:text-slate-300">{qty(it.systemQty)} <span className="text-[10px] text-slate-400">{it.barang?.unit || "Unit"}</span></td><td className="px-4 py-3 text-right font-black text-[#713F69] dark:text-slate-200">{qty(it.physicalQty)} {it.barang?.unit || "Unit"}</td></tr>)}</tbody></table></div></div>
        <div className="flex justify-end border-t border-[var(--erp-tone-ebe9ed)] dark:border-slate-700 bg-[#FBFBFB] dark:bg-slate-800 p-4"><button onClick={()=>setItemsModal(null)} className="h-10 rounded-xl bg-[var(--erp-tone-713f69)] px-5 text-xs font-extrabold text-white">Tutup</button></div>
      </div>
    </div>}
  </main>;
}
