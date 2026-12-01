import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

async function currentUser() {
  const c=await cookies(),s=c.get("erp-session")||c.get("session"); if(!s)return null;
  let id=0;
  try{const db=await prisma.session.findUnique({where:{token:s.value},select:{expiresAt:true,user:{select:{id:true}}}});if(db){if(db.expiresAt<=new Date())return null;id=db.user.id;}}catch{}
  if(!id){try{const x=JSON.parse(s.value);id=Number(x?.user?.id??x?.id??0);}catch{return null;}}
  if(!Number.isInteger(id)||id<=0)return null;
  const u=await prisma.user.findUnique({where:{id},select:{id:true,role:true,active:true}});return u?.active?u:null;
}
const json=(body:any,status=200)=>NextResponse.json(body,{status});

export async function PUT(_req:NextRequest,context:{params:Promise<{id:string}>}) {
  try {
    const user=await currentUser();if(!user)return json({success:false,message:"Tidak login."},401);
    if(!["ADMIN","MANAGER"].includes(String(user.role).toUpperCase()))return json({success:false,message:"Tidak memiliki akses approval."},403);
    const id=Number((await context.params).id);if(!Number.isInteger(id)||id<=0)return json({success:false,message:"ID Waste tidak valid."},400);
    const result=await prisma.$transaction(async tx=>{
      const anchor=await tx.stockWaste.findUnique({where:{id}});if(!anchor||anchor.type!=="WASTE")throw new Error("Dokumen Waste tidak ditemukan.");
      const doc=await tx.wasteDocument.findUnique({where:{stockWasteId:id},include:{items:{include:{barang:{include:{inventory:true}}}}}});
      if(!doc){
        // Legacy one-row Waste remains approvable using its original stock logic.
        if(anchor.status!=="PENDING")throw new Error(`Waste sudah berstatus ${anchor.status}.`);
        const b=await tx.barang.findUnique({where:{id:anchor.barangId},include:{inventory:true}});
        if(!b||!b.active)throw new Error("Barang tidak ditemukan atau tidak aktif.");
        const qty=Number(anchor.wasteQty),before=Number(b.stock||0);if(!(qty>0)||qty>before)throw new Error(`Stock ${b.name} tidak mencukupi.`);
        if(b.hasExpired){const batches=await tx.batchStock.findMany({where:{barangId:b.id,qty:{gt:0}},orderBy:[{expiredDate:"asc"},{id:"asc"}]});const total=batches.reduce((s,x)=>s+Number(x.qty),0);if(total<qty)throw new Error(`Stock batch ${b.name} tidak mencukupi.`);let rem=qty;for(const batch of batches){if(rem<=0)break;const take=Math.min(Number(batch.qty),rem);await tx.batchStock.update({where:{id:batch.id},data:{qty:{decrement:take}}});rem-=take;}}
        const after=before-qty;await tx.stockWaste.update({where:{id},data:{status:"APPROVED",approvedBy:user.id,approvedAt:new Date()}});
        await tx.barang.update({where:{id:b.id},data:{stock:after}});
        if(b.inventory)await tx.inventory.update({where:{id:b.inventory.id},data:{stock:after,availableStock:after}});else await tx.inventory.create({data:{barangId:b.id,stock:after,availableStock:after,minimumStock:0}});
        await tx.stockCard.create({data:{barangId:b.id,trxDate:new Date(),trxType:"WASTE",trxNumber:anchor.number,referenceId:id,warehouse:"MAIN",qtyIn:0,qtyOut:qty,balance:after,unitPrice:anchor.unitCost,totalValue:qty*anchor.unitCost,note:anchor.note||"Waste Pusat"}});
        await tx.stockMutation.create({data:{barangId:b.id,type:"WASTE",qty,stockBefore:before,stockAfter:after,reference:anchor.number,description:anchor.note||"Waste Pusat"}});
        await tx.history.create({data:{transactionType:"STOCK_OUT",referenceNumber:anchor.number,userId:user.id,description:`Approve Waste Pusat ${anchor.number}: ${b.name} ${qty} ${b.unit}.`}});
        return {number:anchor.number,itemCount:1};
      }
      if(doc.status!=="PENDING")throw new Error(`Waste sudah berstatus ${doc.status}.`);
      if(!doc.items.length)throw new Error("Dokumen tidak memiliki item.");
      // Validate all stock first, then mutate inside the same DB transaction.
      for(const item of doc.items){const b=item.barang;const qty=Number(item.wasteQty);if(!b.active)throw new Error(`Barang ${b.name} tidak aktif.`);if(!(qty>0)||qty>Number(b.stock||0))throw new Error(`Stock ${b.name} tidak mencukupi. Tersedia ${b.stock} ${b.unit}.`);if(b.hasExpired){const batches=await tx.batchStock.findMany({where:{barangId:b.id,qty:{gt:0}}});if(batches.reduce((s,x)=>s+Number(x.qty),0)<qty)throw new Error(`Stock batch ${b.name} tidak mencukupi.`);}}
      const approvedAt=new Date();
      for(const item of doc.items){
        const b=item.barang,qty=Number(item.wasteQty),before=Number(b.stock||0),after=before-qty;
        if(b.hasExpired){const batches=await tx.batchStock.findMany({where:{barangId:b.id,qty:{gt:0}},orderBy:[{expiredDate:"asc"},{id:"asc"}]});let rem=qty;for(const batch of batches){if(rem<=0)break;const take=Math.min(Number(batch.qty),rem);await tx.batchStock.update({where:{id:batch.id},data:{qty:{decrement:take}}});rem-=take;}}
        await tx.barang.update({where:{id:b.id},data:{stock:after}});
        if(b.inventory)await tx.inventory.update({where:{id:b.inventory.id},data:{stock:after,availableStock:after}});else await tx.inventory.create({data:{barangId:b.id,stock:after,availableStock:after,minimumStock:0}});
        await tx.stockCard.create({data:{barangId:b.id,trxDate:approvedAt,trxType:"WASTE",trxNumber:doc.number,referenceId:id,warehouse:"MAIN",qtyIn:0,qtyOut:qty,balance:after,unitPrice:item.unitCost,totalValue:item.totalCost,note:doc.note||"Waste Pusat"}});
        await tx.stockMutation.create({data:{barangId:b.id,type:"WASTE",qty,stockBefore:before,stockAfter:after,reference:doc.number,description:doc.note||"Waste Pusat"}});
      }
      await tx.wasteDocument.update({where:{id:doc.id},data:{status:"APPROVED",approvedBy:user.id,approvedAt}});
      await tx.stockWaste.update({where:{id},data:{status:"APPROVED",approvedBy:user.id,approvedAt}});
      await tx.history.create({data:{transactionType:"STOCK_OUT",referenceNumber:doc.number,userId:user.id,description:`Approve Waste Pusat ${doc.number}: ${doc.items.length} item, total ${doc.items.reduce((s,x)=>s+Number(x.wasteQty),0)} unit.`}});
      return {number:doc.number,itemCount:doc.items.length};
    });
    return json({success:true,message:`Waste ${result.number} berhasil di-approve (${result.itemCount} item).`,data:result});
  }catch(e:any){console.error("WASTE APPROVE",e);return json({success:false,message:e?.message||"Gagal approve Waste."},400);}
}
