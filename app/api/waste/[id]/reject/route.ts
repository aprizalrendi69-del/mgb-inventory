import { NextRequest,NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cookies } from "next/headers";

async function currentUser(){
 const c=await cookies(),s=c.get("erp-session")||c.get("session");if(!s)return null;let id=0;
 try{const db=await prisma.session.findUnique({where:{token:s.value},select:{expiresAt:true,user:{select:{id:true}}}});if(db){if(db.expiresAt<=new Date())return null;id=db.user.id;}}catch{}
 if(!id){try{const x=JSON.parse(s.value);id=Number(x?.user?.id??x?.id??0);}catch{return null;}}
 if(!Number.isInteger(id)||id<=0)return null;const u=await prisma.user.findUnique({where:{id},select:{id:true,role:true,active:true}});return u?.active?u:null;
}
export async function PUT(req:NextRequest,context:{params:Promise<{id:string}>}){
 try{
  const user=await currentUser();if(!user)return NextResponse.json({success:false,message:"Tidak login."},{status:401});
  if(!["ADMIN","MANAGER"].includes(String(user.role).toUpperCase()))return NextResponse.json({success:false,message:"Tidak memiliki akses reject."},{status:403});
  const id=Number((await context.params).id);if(!Number.isInteger(id)||id<=0)return NextResponse.json({success:false,message:"ID tidak valid."},{status:400});
  const body=await req.json().catch(()=>({})),reason=typeof body?.reason==="string"?body.reason.trim():"";if(reason.length<3)return NextResponse.json({success:false,message:"Alasan reject minimal 3 karakter."},{status:400});
  const result=await prisma.$transaction(async tx=>{
   const anchor=await tx.stockWaste.findUnique({where:{id}});if(!anchor||anchor.type!=="WASTE")throw new Error("Dokumen Waste tidak ditemukan.");
   const doc=await tx.wasteDocument.findUnique({where:{stockWasteId:id}});
   const status=doc?.status??anchor.status;if(status!=="PENDING")throw new Error(`Waste sudah berstatus ${status}.`);
   const note=[doc?.note??anchor.note,`Alasan Reject: ${reason}`].filter(Boolean).join("\n");
   if(doc)await tx.wasteDocument.update({where:{id:doc.id},data:{status:"REJECTED",note}});
   await tx.stockWaste.update({where:{id},data:{status:"REJECTED",note}});
   await tx.history.create({data:{transactionType:"ADJUSTMENT",referenceNumber:anchor.number,userId:user.id,description:`Reject Waste Pusat ${anchor.number}. Alasan: ${reason}`}});
   return {number:anchor.number,status:"REJECTED"};
  });
  return NextResponse.json({success:true,message:`Waste ${result.number} berhasil ditolak.`,data:result});
 }catch(e:any){console.error("WASTE REJECT",e);return NextResponse.json({success:false,message:e?.message||"Gagal reject Waste."},{status:400});}
}
