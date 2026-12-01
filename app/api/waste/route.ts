import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

async function getCurrentUser() {
  const c = await cookies(); const s = c.get("erp-session") || c.get("session");
  if (!s) return null;
  let id = 0;
  try {
    const db = await prisma.session.findUnique({ where: { token: s.value }, select: { expiresAt: true, user: { select: { id: true } } } });
    if (db) { if (db.expiresAt <= new Date()) return null; id = db.user.id; }
  } catch {}
  if (!id) { try { const x = JSON.parse(s.value); id = Number(x?.user?.id ?? x?.id ?? 0); } catch { return null; } }
  if (!Number.isInteger(id) || id <= 0) return null;
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true, username: true, fullname: true, role: true, active: true } });
  return u?.active ? u : null;
}
const fail = (message: string, status = 400) => NextResponse.json({ success: false, message }, { status });
const monthRange = (v: string) => { const [y,m] = v.split("-").map(Number); return { gte: new Date(y,m-1,1), lt: new Date(y,m,1) }; };

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser(); if (!user) return fail("Tidak login.",401);
    const role = String(user.role).toUpperCase(); if (!["ADMIN","MANAGER","GUDANG"].includes(role)) return fail("Tidak memiliki akses.",403);
    const p = new URL(req.url).searchParams, month = p.get("month") || "all", status = (p.get("status") || "ALL").toUpperCase();
    const dateFilter = month === "all" ? undefined : monthRange(month);
    if (month !== "all" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail("Format bulan tidak valid.");
    const statusFilter = status === "ALL" ? undefined : status;

    const docs = await prisma.wasteDocument.findMany({
      where: { ...(statusFilter ? { status: statusFilter as any } : {}), ...(dateFilter ? { trxDate: dateFilter } : {}) },
      orderBy: { trxDate: "desc" },
      include: {
        stockWaste: { include: { user: { select: { id:true,username:true,fullname:true } } } },
        items: { include: { barang: { select: { id:true,code:true,name:true,unit:true,stock:true,category:true } } }, orderBy: { id:"asc" } },
      },
    });
    const anchorIds = docs.map(d => d.stockWasteId);
    const legacy = await prisma.stockWaste.findMany({
      where: { type:"WASTE", ...(anchorIds.length ? { id:{ notIn:anchorIds } } : {}), ...(statusFilter ? { status:statusFilter as any } : {}), ...(dateFilter ? { trxDate:dateFilter } : {}) },
      orderBy: { trxDate:"desc" },
      include: { barang:{select:{id:true,code:true,name:true,unit:true,stock:true,category:true}}, user:{select:{id:true,username:true,fullname:true}} },
    });
    const data = [
      ...docs.map(d => ({
        id:d.stockWasteId, number:d.number, trxDate:d.trxDate, status:d.status, note:d.note,
        user:d.stockWaste.user, approvedBy:d.approvedBy, approvedAt:d.approvedAt,
        items:d.items.map(i=>({id:i.id,barangId:i.barangId,wasteQty:i.wasteQty,unitCost:i.unitCost,totalCost:i.totalCost,barang:i.barang})),
      })),
      ...legacy.map(x=>({
        id:x.id,number:x.number,trxDate:x.trxDate,status:x.status,note:x.note,user:x.user,
        approvedBy:x.approvedBy,approvedAt:x.approvedAt,
        items:[{id:x.id,barangId:x.barangId,wasteQty:x.wasteQty,unitCost:x.unitCost,totalCost:x.totalCost,barang:x.barang}],
      })),
    ].map(d=>({...d,itemCount:d.items.length,totalWasteQty:d.items.reduce((s:number,i:any)=>s+Number(i.wasteQty||0),0),totalCost:d.items.reduce((s:number,i:any)=>s+Number(i.totalCost||0),0)})).sort((a,b)=>new Date(b.trxDate).getTime()-new Date(a.trxDate).getTime());
    const summary = {
      month,totalTransactions:data.length,totalWasteQty:data.reduce((s,d)=>s+d.totalWasteQty,0),
      totalWasteValue:data.reduce((s,d)=>s+d.totalCost,0),
      pendingCount:data.filter(d=>d.status==="PENDING").length,
      approvedCount:data.filter(d=>d.status==="APPROVED").length,
      rejectedCount:data.filter(d=>d.status==="REJECTED").length,
    };
    return NextResponse.json({success:true,role,data,summary});
  } catch(e:any) { console.error("WASTE GET",e); return fail(e?.message||"Gagal mengambil Waste.",500); }
}

export async function POST(req: NextRequest) {
  try {
    const user=await getCurrentUser(); if(!user)return fail("Tidak login.",401);
    if(!["ADMIN","GUDANG"].includes(String(user.role).toUpperCase()))return fail("Hanya ADMIN atau GUDANG yang dapat membuat Waste.",403);
    const body=await req.json().catch(()=>null); if(!body)return fail("Body tidak valid.");
    const raw=Array.isArray(body.items)?body.items:[{barangId:body.barangId,wasteQty:body.wasteQty,unitCost:body.unitCost}];
    if(!raw.length)return fail("Tambahkan minimal satu barang."); if(raw.length>100)return fail("Maksimal 100 item per dokumen.");
    const note=typeof body.note==="string"&&body.note.trim()?body.note.trim():null;
    const seen=new Set<number>(), parsed=raw.map((r:any)=>{
      const barangId=Number(r?.barangId),wasteQty=Number(r?.wasteQty),unitCost=Number(r?.unitCost||0);
      if(!Number.isInteger(barangId)||barangId<=0||!Number.isFinite(wasteQty)||wasteQty<=0||!Number.isFinite(unitCost)||unitCost<0)throw new Error("Periksa barang, Qty Waste, dan Unit Cost setiap baris.");
      if(seen.has(barangId))throw new Error("Barang yang sama tidak boleh dimasukkan dua kali."); seen.add(barangId);
      return {barangId,wasteQty,requestedCost:unitCost};
    });
    const ids=parsed.map(x=>x.barangId);
    const masters=await prisma.barang.findMany({where:{id:{in:ids}},select:{id:true,code:true,name:true,category:true,unit:true,stock:true,purchasePrice:true,active:true,inventory:{select:{averageCost:true,stock:true}}}});
    if(masters.length!==ids.length)return fail("Barang tidak ditemukan.",404);
    const prepared=parsed.map(x=>{
      const b=masters.find(y=>y.id===x.barangId)!; if(!b.active)throw new Error(`Barang ${b.name} tidak aktif.`);
      const stock=Number(b.stock??b.inventory?.stock??0); if(x.wasteQty>stock)throw new Error(`Qty ${b.name} melebihi stock pusat (${stock} ${b.unit}).`);
      const unitCost=x.requestedCost>0?x.requestedCost:Number(b.inventory?.averageCost??b.purchasePrice??0);
      return {...x,unitCost,totalCost:x.wasteQty*unitCost};
    });
    const now=new Date(), wib=new Date(now.getTime()+7*3600000), period=`${wib.getUTCFullYear()}${String(wib.getUTCMonth()+1).padStart(2,"0")}${String(wib.getUTCDate()).padStart(2,"0")}`, prefix=`WSP-${period}-`;
    const result=await prisma.$transaction(async tx=>{
      const seqRow=await tx.documentNumber.findUnique({where:{type_period:{type:"WASTE_CENTRAL",period}}});
      let seq=1;
      if(seqRow){seq=seqRow.lastNumber+1;await tx.documentNumber.update({where:{id:seqRow.id},data:{lastNumber:seq}});}
      else {
        const last=await tx.stockWaste.findFirst({where:{number:{startsWith:prefix}},orderBy:{number:"desc"},select:{number:true}});
        const n=Number(last?.number.split("-").pop()); if(Number.isInteger(n)&&n>0)seq=n+1;
        await tx.documentNumber.create({data:{type:"WASTE_CENTRAL",prefix:"WSP",period,lastNumber:seq}});
      }
      const number=`${prefix}${String(seq).padStart(4,"0")}`, first=prepared[0];
      // One StockWaste anchor keeps existing unique number and legacy audit compatibility.
      const anchor=await tx.stockWaste.create({data:{number,barangId:first.barangId,userId:user.id,trxDate:now,type:"WASTE",status:"PENDING",qtyProcessed:first.wasteQty,wasteQty:first.wasteQty,netQty:0,unitCost:first.unitCost,totalCost:first.totalCost,note}});
      const doc=await tx.wasteDocument.create({data:{number,stockWasteId:anchor.id,trxDate:now,status:"PENDING",note,createdBy:user.id}});
      await tx.wasteDocumentItem.createMany({data:prepared.map(i=>({documentId:doc.id,barangId:i.barangId,wasteQty:i.wasteQty,unitCost:i.unitCost,totalCost:i.totalCost}))});
      return {id:anchor.id,number,trxDate:now,status:"PENDING",note,items:prepared.map(i=>({...i,barang:masters.find(b=>b.id===i.barangId)})),totalWasteQty:prepared.reduce((s,i)=>s+i.wasteQty,0),totalCost:prepared.reduce((s,i)=>s+i.totalCost,0)};
    });
    return NextResponse.json({success:true,message:`Waste ${result.number} dibuat dan menunggu approval.`,data:result},{status:201});
  } catch(e:any) { console.error("WASTE POST",e); return fail(e?.message||"Gagal membuat Waste.",500); }
}
