import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { createPDF } from "@/lib/pdf";
import { getCompanyPdfBrand } from "@/lib/company-pdf";



export async function GET(

req:NextRequest,

context:{
params:Promise<{
id:string
}>
}

){


const {id} =
await context.params;



const delivery =
await prisma.delivery.findUnique({

where:{

id:Number(id)

},


include:{


customer:true,


items:{

include:{

barang: {
  include: {
    priceSummary: true,
  },
}

}

}


}


});





const doc =
createPDF();



const buffers:any[]=[];



doc.on(
"data",
(chunk)=>buffers.push(chunk)
);



const companyBrand = await getCompanyPdfBrand();

const pdf =
new Promise(
resolve=>{


doc.on(
"end",
()=>{

resolve(
Buffer.concat(buffers)
)

}

);


if (companyBrand.logoBuffer && companyBrand.logoFormat) {
  try { doc.image(companyBrand.logoBuffer, 50, 35, { fit: [64, 64] }); } catch (error) { console.error("PDF_COMPANY_LOGO_ERROR", error); }
  doc.fontSize(16).text(companyBrand.name, 125, 40, { width: 390, align: "left" });
  if (companyBrand.address) doc.fontSize(8).text(companyBrand.address, 125, 61, { width: 390 });
  doc.y = 105;
} else {
  doc.fontSize(18).text(companyBrand.name, { align: "center" });
}




doc.moveDown();



doc.fontSize(14)
.text(
"SURAT JALAN",
{
align:"center"
}
);



doc.moveDown();



doc.fontSize(11)
.text(
`Nomor : ${delivery?.number}`
);



doc.text(
`Customer : ${delivery?.customer.name}`
);



doc.moveDown();

const items = (delivery?.items ?? []).map((item: any) => {
  const qty = Math.max(0, Number(item.qty ?? 0));
  const voidedQty = Math.min(
    qty,
    Math.max(0, Number(item.voidedQty ?? 0) || (item.voided ? qty : 0))
  );
  const activeQty = Math.max(0, qty - voidedQty);
  const storedPrice = Number(item.price ?? 0);
  const summaryPrice = Number(item.barang?.priceSummary?.lastPrice ?? 0);
  const price = storedPrice > 0
    ? storedPrice
    : summaryPrice > 0
      ? summaryPrice
      : Number(item.barang?.purchasePrice ?? 0);

  return {
    name: item.barang?.name ?? "-",
    qty,
    activeQty,
    voidedQty,
    price,
    subtotal: activeQty * price,
  };
});

let totalValue = 0;

items.forEach((item: any, index: number) => {
  totalValue += item.subtotal;

  doc.fontSize(9).text(
    `${index + 1}. ${item.name} | Qty ${item.activeQty} | Harga Rp ${item.price.toLocaleString("id-ID")} | Subtotal Rp ${item.subtotal.toLocaleString("id-ID")}`
  );

  if (item.voidedQty > 0) {
    doc.fontSize(8).fillColor("#B42318").text(
      `   VOID ${item.voidedQty} dari ${item.qty}`,
    );
    doc.fillColor("#000000");
  }
});

doc.moveDown();
doc.fontSize(11).text(
  `TOTAL PENGIRIMAN : Rp ${totalValue.toLocaleString("id-ID")}`,
  { align: "right" }
);

doc.end();


}

);



return new Response(
await pdf as any,
{

headers:{

"Content-Type":
"application/pdf",

"Content-Disposition":
"inline; filename=surat-jalan.pdf"

}

}

);


}