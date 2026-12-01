import {

  NextRequest,

  NextResponse,

} from "next/server";

import { cookies } from "next/headers";

import {

  PaymentMethod,

  PettyCashStatus,

  PettyCashType,

  Role,

} from "@prisma/client";

import { prisma } from "@/lib/prisma";

import {

  generatePettyCashNumber,

  roundMoney,

} from "@/lib/payment";

/*

===========================================================

PETTY CASH API

===========================================================

ACCOUNT

-----------------------------------------------------------

PUSAT

- outletId = null

OUTLET

- outletId = ID outlet

SALDO

-----------------------------------------------------------

Setiap account mempunyai saldo sendiri.

PUSAT TIDAK PERNAH DIGABUNG

DENGAN SALDO OUTLET.

PENDING

- tidak mengubah saldo account

APPROVED

- mengubah saldo account terkait

PETTY CASH BOLEH MINUS

-----------------------------------------------------------

OUT tetap dapat dibuat walaupun saldo tidak mencukupi.

Contoh:

Saldo       = Rp100.000

OUT         = Rp150.000

Saldo akhir = -Rp50.000

DATE / TIME RULE

-----------------------------------------------------------

trxDate

- tanggal mengikuti tanggal yang dipilih user

- jam mengikuti waktu transaksi saat POST dibuat

- timezone bisnis = Asia/Jakarta / WIB

Contoh:

User memilih:

2026-09-25

Transaksi dibuat:

2026-09-26 13:47:32 WIB

Maka:

trxDate =

2026-09-25 13:47:32 WIB

createdAt

- waktu sebenarnya record dibuat oleh sistem

approvedAt

- waktu transaksi di-approve

number

- menggunakan waktu sebenarnya saat record dibuat

- bukan business date

PAYMENT RULE

-----------------------------------------------------------

CASH

COD

CBD

    -> dapat mengurangi Petty Cash

TRANSFER

    -> tidak mengurangi Petty Cash

    -> tidak membuat hutang

TEMPO

    -> tidak mengurangi Petty Cash

    -> menjadi hutang supplier

===========================================================

*/

/*

===========================================================

BUSINESS TIMEZONE

===========================================================

*/

const BUSINESS_TIMEZONE =

  "Asia/Jakarta";

/*

===========================================================

CURRENT USER

===========================================================

*/

async function getCurrentUser() {

  try {

    const cookieStore =

      await cookies();

    const session =

      cookieStore.get(

        "erp-session"

      );

    if (!session?.value) {

      return null;

    }

    let sessionData: any;

    try {

      sessionData =

        JSON.parse(

          session.value

        );

    } catch {

      return null;

    }

    const sessionUser =

      sessionData?.user ??

      sessionData;

    const userId =

      Number(

        sessionUser?.id

      );

    if (

      !Number.isInteger(

        userId

      ) ||

      userId <= 0

    ) {

      return null;

    }

    const user =

      await prisma.user.findUnique(

        {

          where: {

            id: userId,

          },

          select: {

            id: true,

            fullname: true,

            role: true,

            active: true,

            outletId: true,

          },

        }

      );

    if (

      !user ||

      !user.active

    ) {

      return null;

    }

    return user;

  } catch (error) {

    console.error(

      "GET CURRENT USER PETTY CASH ERROR:",

      error

    );

    return null;

  }

}

/*

===========================================================

ACCOUNT BALANCE

===========================================================

*/

function getAccountBalance(account: {

  currentBalance?: unknown;

  openingBalance?: unknown;

}) {

  const value =

    Number(

      account.currentBalance ??

        account.openingBalance ??

        0

    );

  if (

    !Number.isFinite(

      value

    )

  ) {

    return 0;

  }

  return roundMoney(

    value

  );

}

/*

===========================================================

GET CURRENT WIB TIME

===========================================================

Mengambil waktu saat transaksi dibuat

berdasarkan timezone Asia/Jakarta.

Hasil:

{

  year,

  month,

  day,

  hour,

  minute,

  second,

  millisecond

}

Kita sengaja menggunakan Intl timezone

agar hasil tidak bergantung pada timezone

operating system/server.

===========================================================

*/

function getJakartaDateTime(

  now: Date = new Date()

) {

  const formatter =

    new Intl.DateTimeFormat(

      "en-US",

      {

        timeZone:

          BUSINESS_TIMEZONE,

        year: "numeric",

        month: "2-digit",

        day: "2-digit",

        hour: "2-digit",

        minute: "2-digit",

        second: "2-digit",

        hourCycle: "h23",

      }

    );

  const parts =

    formatter.formatToParts(

      now

    );

  const getPart = (

    type: string

  ) => {

    const part =

      parts.find(

        (item) =>

          item.type === type

      );

    return Number(

      part?.value ?? 0

    );

  };

  return {

    year: getPart("year"),

    month: getPart("month"),

    day: getPart("day"),

    hour: getPart("hour"),

    minute: getPart("minute"),

    second: getPart("second"),

    millisecond:

      now.getMilliseconds(),

  };

}

/*

===========================================================

PARSE TRANSACTION DATE

===========================================================

FRONTEND MENGIRIM:

YYYY-MM-DD

Contoh:

2026-09-25

ATURAN:

Tanggal:

-> dari tanggal pilihan user

Jam:

-> dari waktu transaksi saat POST

Timezone:

-> Asia/Jakarta / WIB

Contoh:

Sekarang:

2026-09-26 13:47:32 WIB

User memilih:

2026-09-25

Maka:

trxDate =

2026-09-25 13:47:32 WIB

PENTING:

Date JavaScript menyimpan instant UTC.

Karena itu kita tidak langsung menggunakan:

new Date(

  year,

  month - 1,

  day,

  hour,

  minute,

  second

)

karena timezone server dapat berbeda.

Sebagai gantinya kita membuat instant

yang merepresentasikan tanggal + jam WIB.

===========================================================

*/

function parseTransactionDate(

  value: unknown,

  now: Date = new Date()

): Date | null {

  if (

    typeof value !==

    "string"

  ) {

    return null;

  }

  const raw =

    value.trim();

  /*

  Hanya menerima:

  YYYY-MM-DD

  */

  const match =

    /^(\d{4})-(\d{2})-(\d{2})$/.exec(

      raw

    );

  if (!match) {

    return null;

  }

  const year =

    Number(

      match[1]

    );

  const month =

    Number(

      match[2]

    );

  const day =

    Number(

      match[3]

    );

  if (

    !Number.isInteger(

      year

    ) ||

    !Number.isInteger(

      month

    ) ||

    !Number.isInteger(

      day

    )

  ) {

    return null;

  }

  /*

  ==========================================================

  VALIDATE TANGGAL

  ==========================================================

  */

  /*

  Gunakan UTC untuk validasi

  calendar date supaya tidak terpengaruh

  timezone server.

  */

  const validationDate =

    new Date(

      Date.UTC(

        year,

        month - 1,

        day

      )

    );

  if (

    validationDate.getUTCFullYear() !==

      year ||

    validationDate.getUTCMonth() !==

      month - 1 ||

    validationDate.getUTCDate() !==

      day

  ) {

    return null;

  }

  /*

  ==========================================================

  AMBIL JAM TRANSAKSI WIB

  ==========================================================

  */

  const jakartaNow =

    getJakartaDateTime(

      now

    );

  /*

  ==========================================================

  BENTUK INSTANT WIB

  ==========================================================

  Date.UTC menghasilkan angka timestamp

  dengan angka tanggal/jam yang kita masukkan.

  Karena timezone bisnis adalah WIB (UTC+7),

  kita kurangi 7 jam untuk mendapatkan instant

  UTC yang benar.

  */

  const utcTimestamp =

    Date.UTC(

      year,

      month - 1,

      day,

      jakartaNow.hour,

      jakartaNow.minute,

      jakartaNow.second,

      jakartaNow.millisecond

    ) -

    7 * 60 * 60 * 1000;

  const transactionDate =

    new Date(

      utcTimestamp

    );

  if (

    Number.isNaN(

      transactionDate.getTime()

    )

  ) {

    return null;

  }

  return transactionDate;

}

/*

===========================================================

GET PETTY CASH

===========================================================

*/

export async function GET() {

  try {

    const user =

      await getCurrentUser();

    if (!user) {

      return NextResponse.json(

        {

          success: false,

          message:

            "Tidak login",

        },

        {

          status: 401,

        }

      );

    }

    /*

    ========================================================

    1. TRANSACTION FILTER

    ========================================================

    */

    const transactionWhere: any =

      {};

    /*

    --------------------------------------------------------

    OUTLET ADMIN

    --------------------------------------------------------

    */

    if (

      user.role ===

      Role.OUTLET_ADMIN

    ) {

      if (!user.outletId) {

        return NextResponse.json(

          {

            success: true,

            data: [],

            accounts: [],

            outlets: [],

            outletBalances: [],

            summary: {

              totalIn: 0,

              totalOut: 0,

              currentBalance: 0,

              totalOutletBalance: 0,

              pusatBalance: 0,

            },

          }

        );

      }

      transactionWhere.outletId =

        user.outletId;

    }

    /*

    ========================================================

    2. GET TRANSACTIONS

    ========================================================

    */

    const pettyCash =

      await prisma.pettyCash.findMany(

        {

          where:

            transactionWhere,

          include: {

            outlet: {

              select: {

                id: true,

                code: true,

                name: true,

              },

            },

            account: {

              select: {

                id: true,

                code: true,

                name: true,

                outletId: true,

                openingBalance:

                  true,

                currentBalance:

                  true,

                isActive: true,

                outlet: {

                  select: {

                    id: true,

                    code: true,

                    name: true,

                  },

                },

              },

            },

          },

          /*

          Rekening koran berdasarkan

          tanggal + jam transaksi.

          */

          orderBy: [

            {

              trxDate:

                "desc",

            },

            {

              id: "desc",

            },

          ],

        }

      );

    /*

    ========================================================

    3. GET PETTY CASH ACCOUNTS

    ========================================================

    */

    const accountWhere: any =

      {

        isActive: true,

      };

    if (

      user.role ===

      Role.OUTLET_ADMIN

    ) {

      accountWhere.outletId =

        user.outletId ?? -1;

    }

    const rawAccounts =

      await prisma.pettyCashAccount.findMany(

        {

          where:

            accountWhere,

          select: {

            id: true,

            code: true,

            name: true,

            outletId: true,

            openingBalance:

              true,

            currentBalance:

              true,

            isActive: true,

            outlet: {

              select: {

                id: true,

                code: true,

                name: true,

                active: true,

              },

            },

          },

          orderBy: [

            {

              outletId:

                "asc",

            },

            {

              id: "asc",

            },

          ],

        }

      );

    /*

    ========================================================

    4. NORMALIZE ACCOUNTS

    ========================================================

    */

    const accounts =

      rawAccounts.map(

        (account) => {

          const balance =

            getAccountBalance(

              account

            );

          return {

            ...account,

            balance,

            saldo:

              balance,

            currentBalance:

              balance,

          };

        }

      );

    /*

    ========================================================

    5. GET ACTIVE OUTLETS

    ========================================================

    */

    const outletWhere: any =

      {

        active: true,

      };

    if (

      user.role ===

      Role.OUTLET_ADMIN

    ) {

      outletWhere.id =

        user.outletId ?? -1;

    }

    const outlets =

      await prisma.outlet.findMany(

        {

          where:

            outletWhere,

          select: {

            id: true,

            code: true,

            name: true,

            active: true,

          },

          orderBy: {

            id: "asc",

          },

        }

      );

    /*

    ========================================================

    6. BUILD OUTLET BALANCE MAP

    ========================================================

    */

    const outletBalanceMap =

      new Map<

        string,

        {

          outletId:

            number | null;

          outletCode:

            string;

          outletName:

            string;

          openingBalance:

            number;

          balance:

            number;

          accountCount:

            number;

          accountId:

            number | null;

        }

      >();

    /*

    ========================================================

    7. PUSAT

    ========================================================

    */

    if (

      user.role !==

      Role.OUTLET_ADMIN

    ) {

      const pusatAccounts =

        accounts.filter(

          (account) =>

            account.outletId ===

            null

        );

      let pusatBalance =

        0;

      let pusatOpening =

        0;

      let pusatAccountId:

        | number

        | null = null;

      for (

        const account of

          pusatAccounts

      ) {

        pusatBalance =

          roundMoney(

            pusatBalance +

              getAccountBalance(

                account

              )

          );

        pusatOpening =

          roundMoney(

            pusatOpening +

              Number(

                account.openingBalance ??

                  0

              )

          );

        if (

          pusatAccountId ===

          null

        ) {

          pusatAccountId =

            account.id;

        }

      }

      outletBalanceMap.set(

        "PUSAT",

        {

          outletId:

            null,

          outletCode:

            "PUSAT",

          outletName:

            "Pusat",

          openingBalance:

            pusatOpening,

          balance:

            pusatBalance,

          accountCount:

            pusatAccounts.length,

          accountId:

            pusatAccountId,

        }

      );

    }

    /*

    ========================================================

    8. SEMUA OUTLET

    ========================================================

    */

    for (

      const outlet of

        outlets

    ) {

      const outletAccounts =

        accounts.filter(

          (account) =>

            account.outletId ===

            outlet.id

        );

      let balance =

        0;

      let openingBalance =

        0;

      let accountId:

        | number

        | null = null;

      for (

        const account of

          outletAccounts

      ) {

        balance =

          roundMoney(

            balance +

              getAccountBalance(

                account

              )

          );

        openingBalance =

          roundMoney(

            openingBalance +

              Number(

                account.openingBalance ??

                  0

              )

          );

        if (

          accountId ===

          null

        ) {

          accountId =

            account.id;

        }

      }

      outletBalanceMap.set(

        `OUTLET-${outlet.id}`,

        {

          outletId:

            outlet.id,

          outletCode:

            outlet.code,

          outletName:

            outlet.name,

          openingBalance,

          balance,

          accountCount:

            outletAccounts.length,

          accountId,

        }

      );

    }

    /*

    ========================================================

    9. OUTLET BALANCES

    ========================================================

    */

    const outletBalances =

      Array.from(

        outletBalanceMap.values()

      ).map(

        (item) => ({

          ...item,

          saldo:

            roundMoney(

              item.balance

            ),

          currentBalance:

            roundMoney(

              item.balance

            ),

        })

      );

    /*

    ========================================================

    10. PUSAT BALANCE

    ========================================================

    */

    const pusatBalance =

      roundMoney(

        outletBalances.find(

          (item) =>

            item.outletId ===

            null

        )?.balance ??

          0

      );

    /*

    ========================================================

    11. TOTAL OUTLET BALANCE

    ========================================================

    */

    const totalOutletBalance =

      roundMoney(

        outletBalances

          .filter(

            (item) =>

              item.outletId !==

              null

          )

          .reduce(

            (

              total,

              item

            ) =>

              roundMoney(

                total +

                  item.balance

              ),

            0

          )

      );

    /*

    ========================================================

    12. CURRENT BALANCE

    ========================================================

    */

    let currentBalance =

      0;

    if (

      user.role ===

      Role.OUTLET_ADMIN

    ) {

      currentBalance =

        roundMoney(

          outletBalances.find(

            (item) =>

              item.outletId ===

              user.outletId

          )?.balance ??

            0

        );

    } else {

      currentBalance =

        pusatBalance;

    }

    /*

    ========================================================

    13. APPROVED TRANSACTIONS

    ========================================================

    */

    const approvedWhere: any =

      {

        status:

          PettyCashStatus.APPROVED,

      };

    if (

      user.role ===

      Role.OUTLET_ADMIN

    ) {

      approvedWhere.outletId =

        user.outletId ?? -1;

    } else {

      approvedWhere.outletId =

        null;

    }

    const approvedTransactions =

      await prisma.pettyCash.findMany(

        {

          where:

            approvedWhere,

          select: {

            type: true,

            amount: true,

          },

        }

      );

    let totalIn =

      0;

    let totalOut =

      0;

    for (

      const trx of

        approvedTransactions

    ) {

      const amount =

        roundMoney(

          Number(

            trx.amount

          )

        );

      if (

        trx.type ===

        PettyCashType.IN

      ) {

        totalIn =

          roundMoney(

            totalIn +

              amount

          );

      }

      if (

        trx.type ===

        PettyCashType.OUT

      ) {

        totalOut =

          roundMoney(

            totalOut +

              amount

          );

      }

    }

    /*

    ========================================================

    14. RESPONSE

    ========================================================

    */

    return NextResponse.json({

      success: true,

      data:

        pettyCash,

      accounts,

      outlets,

      outletBalances,

      summary: {

        totalIn:

          roundMoney(

            totalIn

          ),

        totalOut:

          roundMoney(

            totalOut

          ),

        currentBalance:

          roundMoney(

            currentBalance

          ),

        totalOutletBalance:

          roundMoney(

            totalOutletBalance

          ),

        pusatBalance:

          roundMoney(

            pusatBalance

          ),

      },

    });

  } catch (error) {

    console.error(

      "GET PETTY CASH ERROR:",

      error

    );

    return NextResponse.json(

      {

        success: false,

        message:

          "Gagal mengambil data Petty Cash",

      },

      {

        status: 500,

      }

    );

  }

}

/*

===========================================================

CREATE PETTY CASH

===========================================================

*/

export async function POST(

  req: NextRequest

) {

  try {

    /*

    ========================================================

    1. CURRENT USER

    ========================================================

    */

    const user =

      await getCurrentUser();

    if (!user) {

      return NextResponse.json(

        {

          success: false,

          message:

            "Tidak login",

        },

        {

          status: 401,

        }

      );

    }

    /*

    ========================================================

    2. BODY

    ========================================================

    */

    const body =

      await req.json();

    /*

    ========================================================

    3. BASIC DATA

    ========================================================

    */

    const typeRaw =

      String(

        body.type ?? ""

      )

        .trim()

        .toUpperCase();

    const category =

      String(

        body.category ?? ""

      ).trim();

    const description =

      body.description ===

        undefined ||

      body.description ===

        null ||

      String(

        body.description

      ).trim() === ""

        ? null

        : String(

            body.description

          ).trim();

    const amount =

      roundMoney(

        Number(

          body.amount ?? 0

        )

      );

    const paymentId =

      body.paymentId ===

        undefined ||

      body.paymentId ===

        null ||

      body.paymentId ===

        ""

        ? null

        : Number(

            body.paymentId

          );

    /*

    ========================================================

    4. TRANSACTION DATE + TIME

    ========================================================

    Frontend mengirim:

      trxDate: "YYYY-MM-DD"

    Backend:

      tanggal = tanggal pilihan user

      jam     = jam transaksi saat POST

    Contoh:

      User pilih 2026-09-25

      Saat POST = 2026-09-26 13:47:32 WIB

    Maka:

      trxDate =

      2026-09-25 13:47:32 WIB

    Ini berbeda dengan createdAt.

    createdAt:

      2026-09-26 13:47:32 WIB

    trxDate:

      2026-09-25 13:47:32 WIB

    ========================================================

    */

    const now =

      new Date();

    const trxDate =

      parseTransactionDate(

        body.trxDate,

        now

      );

    if (!trxDate) {

      return NextResponse.json(

        {

          success: false,

          message:

            "Tanggal transaksi tidak valid. Gunakan format YYYY-MM-DD.",

        },

        {

          status: 400,

        }

      );

    }

    /*

    ========================================================

    5. VALIDATE TYPE

    ========================================================

    */

    if (

      !Object.values(

        PettyCashType

      ).includes(

        typeRaw as PettyCashType

      )

    ) {

      return NextResponse.json(

        {

          success: false,

          message:

            "Tipe Petty Cash tidak valid",

        },

        {

          status: 400,

        }

      );

    }

    const type =

      typeRaw as PettyCashType;

    /*

    ========================================================

    6. CATEGORY

    ========================================================

    */

    if (!category) {

      return NextResponse.json(

        {

          success: false,

          message:

            "Kategori wajib diisi",

        },

        {

          status: 400,

        }

      );

    }

    /*

    ========================================================

    6A. TOP UP ACCESS

    ========================================================

    TOP_UP hanya boleh dilakukan oleh:

    - ADMIN

    - MANAGER

    - OUTLET_ADMIN

    OUTLET_ADMIN:

    - hanya outlet miliknya sendiri

    - tidak boleh Top Up Pusat

    - account harus milik outlet session

    - outletId dari request tidak boleh diarahkan ke outlet lain

    ========================================================

    */

    const isTopUp =

      category.trim().toUpperCase() ===

      "TOP_UP";

    if (isTopUp) {

      if (

        user.role !== Role.ADMIN &&

        user.role !== Role.MANAGER &&

        user.role !== Role.OUTLET_ADMIN

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Tidak memiliki akses Top Up Petty Cash",

          },

          {

            status: 403,

          }

        );

      }

      if (

        type !== PettyCashType.IN

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Top Up Petty Cash harus menggunakan tipe IN",

          },

          {

            status: 400,

          }

        );

      }

      if (

        user.role === Role.OUTLET_ADMIN

      ) {

        if (

          !user.outletId ||

          !Number.isInteger(

            Number(user.outletId)

          ) ||

          Number(user.outletId) <= 0

        ) {

          return NextResponse.json(

            {

              success: false,

              message:

                "OUTLET_ADMIN belum memiliki outlet yang valid",

            },

            {

              status: 403,

            }

          );

        }

        /*

        ------------------------------------------------------

        JIKA FRONTEND MENGIRIM outletId,

        outlet HARUS SAMA DENGAN SESSION USER.

        ------------------------------------------------------

        */

        const rawTopUpOutletId =

          body.outletId;

        if (

          rawTopUpOutletId !==

            undefined &&

          rawTopUpOutletId !==

            null &&

          rawTopUpOutletId !==

            ""

        ) {

          const requestedTopUpOutletId =

            Number(

              rawTopUpOutletId

            );

          if (

            !Number.isInteger(

              requestedTopUpOutletId

            ) ||

            requestedTopUpOutletId !==

              Number(user.outletId)

          ) {

            return NextResponse.json(

              {

                success: false,

                message:

                  "OUTLET_ADMIN hanya dapat Top Up Petty Cash untuk outlet miliknya sendiri",

              },

              {

                status: 403,

              }

            );

          }

        }

      }

    }

    /*

    ========================================================

    7. AMOUNT

    ========================================================

    */

    if (

      !Number.isFinite(

        amount

      ) ||

      amount <= 0

    ) {

      return NextResponse.json(

        {

          success: false,

          message:

            "Nominal Petty Cash tidak valid",

        },

        {

          status: 400,

        }

      );

    }

    /*

    ========================================================

    8. DETERMINE OUTLET

    ========================================================

    */

    let outletId:

      | number

      | null = null;

    if (

      user.role ===

      Role.OUTLET_ADMIN

    ) {

      /*

      OUTLET ADMIN SELALU

      MENGGUNAKAN OUTLET SESSION

      */

      if (!user.outletId) {

        return NextResponse.json(

          {

            success: false,

            message:

              "User outlet belum ditentukan",

          },

          {

            status: 400,

          }

        );

      }

      outletId =

        user.outletId;

      /*

      --------------------------------------------------------

      TOP UP OUTLET_ADMIN TIDAK BOLEH MENGGUNAKAN PUSAT.

      Karena outletId berasal dari session, nilai ini selalu

      menjadi outlet milik user.

      --------------------------------------------------------

      */

      if (

        isTopUp &&

        (

          outletId === null ||

          outletId !==

            Number(user.outletId)

        )

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "OUTLET_ADMIN hanya dapat Top Up Petty Cash untuk outlet miliknya sendiri",

          },

          {

            status: 403,

          }

        );

      }

    } else {

      /*

      ADMIN / MANAGER

      outletId kosong

      = PUSAT

      outletId berisi

      = OUTLET tersebut

      */

      const rawOutletId =

        body.outletId;

      outletId =

        rawOutletId ===

            undefined ||

        rawOutletId ===

            null ||

        rawOutletId ===

            ""

          ? null

          : Number(

              rawOutletId

            );

    }

    /*

    ========================================================

    9. VALIDATE OUTLET

    ========================================================

    */

    if (

      outletId !== null

    ) {

      if (

        !Number.isInteger(

          outletId

        ) ||

        outletId <= 0

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Outlet tidak valid",

          },

          {

            status: 400,

          }

        );

      }

      const outlet =

        await prisma.outlet.findUnique(

          {

            where: {

              id: outletId,

            },

            select: {

              id: true,

              code: true,

              name: true,

              active: true,

            },

          }

        );

      if (!outlet) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Outlet tidak ditemukan",

          },

          {

            status: 404,

          }

        );

      }

      if (!outlet.active) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Outlet tidak aktif",

          },

          {

            status: 400,

          }

        );

      }

    }

    /*

    ========================================================

    10. ACCOUNT ID

    ========================================================

    */

    let accountId:

      | number

      | null = null;

    if (

      body.accountId !==

        undefined &&

      body.accountId !==

        null &&

      body.accountId !==

        ""

    ) {

      accountId =

        Number(

          body.accountId

        );

    }

    if (isTopUp && accountId === null) {
      return NextResponse.json(
        { success: false, message: "Rekening tujuan Top Up wajib dipilih" },
        { status: 400 }
      );
    }

    let account:

      | any

      | null = null;

    /*

    ========================================================

    11. ACCOUNT DIPILIH

    ========================================================

    */

    if (

      accountId !== null

    ) {

      if (

        !Number.isInteger(

          accountId

        ) ||

        accountId <= 0

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Akun Petty Cash tidak valid",

          },

          {

            status: 400,

          }

        );

      }

      account =

        await prisma.pettyCashAccount.findUnique(

          {

            where: {

              id: accountId,

            },

          }

        );

      if (!account) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Akun Petty Cash tidak ditemukan",

          },

          {

            status: 404,

          }

        );

      }

      if (

        !account.isActive

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Akun Petty Cash tidak aktif",

          },

          {

            status: 400,

          }

        );

      }

      /*
      Untuk Top Up ADMIN / MANAGER / FINANCE, rekening tujuan
      menjadi sumber kebenaran lokasi. Jangan gunakan lokasi tab aktif.
      OUTLET_ADMIN tetap dikunci ke outlet dari session.
      */
      if (isTopUp && user.role !== Role.OUTLET_ADMIN) {
        outletId = account.outletId;
      }

      if (isTopUp && user.role === Role.OUTLET_ADMIN && account.outletId !== Number(user.outletId)) {
        return NextResponse.json(
          { success: false, message: "OUTLET_ADMIN hanya dapat Top Up ke rekening outlet miliknya sendiri" },
          { status: 403 }
        );
      }

      /*
      ACCOUNT HARUS SAMA DENGAN LOKASI TRANSAKSI
      */

      if (

        account.outletId !==

        outletId

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              account.outletId ===

              null

                ? "Akun Petty Cash Pusat hanya dapat digunakan untuk transaksi Pusat"

                : "Akun Petty Cash Outlet tidak sesuai dengan outlet transaksi",

          },

          {

            status: 403,

          }

        );

      }

      /*

      OUTLET ADMIN

      */

      if (

        user.role ===

          Role.OUTLET_ADMIN &&

        account.outletId !==

          user.outletId

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Anda hanya dapat menggunakan akun Petty Cash outlet sendiri",

          },

          {

            status: 403,

          }

        );

      }

    } else {

      /*

      ======================================================

      12. CARI ACCOUNT BERDASARKAN OUTLET

      ======================================================

      */

      account =

        await prisma.pettyCashAccount.findFirst(

          {

            where: {

              outletId:

                outletId,

              isActive:

                true,

            },

            orderBy: {

              id: "asc",

            },

          }

        );

      /*

      ======================================================

      13. BUAT ACCOUNT OTOMATIS

      ======================================================

      */

      if (!account) {

        let code =

          outletId ===

          null

            ? "PC-PUSAT"

            : `PC-${outletId}`;

        const existingCode =

          await prisma.pettyCashAccount.findUnique(

            {

              where: {

                code,

              },

              select: {

                id: true,

              },

            }

          );

        if (existingCode) {

          code =

            outletId ===

            null

              ? `PC-PUSAT-${Date.now()}`

              : `PC-${outletId}-${Date.now()}`;

        }

        account =

          await prisma.pettyCashAccount.create(

            {

              data: {

                code,

                name:

                  outletId ===

                  null

                    ? "Petty Cash Pusat"

                    : `Petty Cash Outlet ${outletId}`,

                openingBalance:

                  0,

                currentBalance:

                  0,

                outletId,

                isActive:

                  true,

              },

            }

          );

      }

      accountId =

        account.id;

    }

    /*

    ========================================================

    14. PAYMENT VALIDATION

    ========================================================

    */

    if (

      paymentId !==

      null

    ) {

      if (

        !Number.isInteger(

          paymentId

        ) ||

        paymentId <= 0

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Payment tidak valid",

          },

          {

            status: 400,

          }

        );

      }

      const payment =

        await prisma.payment.findUnique(

          {

            where: {

              id: paymentId,

            },

            include: {

              purchase:

                true,

              outletPurchase:

                true,

            },

          }

        );

      if (!payment) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Payment tidak ditemukan",

          },

          {

            status: 404,

          }

        );

      }

      /*

      PAYMENT HARUS APPROVED

      */

      if (

        payment.status !==

        "APPROVED"

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Payment harus APPROVED sebelum masuk Petty Cash",

          },

          {

            status: 400,

          }

        );

      }

      /*

      TRANSFER / TEMPO

      */

      if (

        payment.method ===

          PaymentMethod.TRANSFER ||

        payment.method ===

          PaymentMethod.TEMPO

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              payment.method ===

              PaymentMethod.TRANSFER

                ? "Payment TRANSFER tidak mengurangi Petty Cash"

                : "Payment TEMPO tidak mengurangi Petty Cash dan menjadi hutang supplier",

          },

          {

            status: 400,

          }

        );

      }

      /*

      ======================================================

      PAYMENT OUTLET

      ======================================================

      */

      if (

        payment.outletPurchaseId

      ) {

        const poOutlet =

          payment.outletPurchase;

        if (!poOutlet) {

          return NextResponse.json(

            {

              success: false,

              message:

                "PO outlet tidak ditemukan",

            },

            {

              status: 404,

            }

          );

        }

        if (

          outletId !==

          poOutlet.outletId

        ) {

          return NextResponse.json(

            {

              success: false,

              message:

                "Payment outlet tidak sesuai dengan Petty Cash outlet",

            },

            {

              status: 403,

            }

          );

        }

        if (

          account.outletId !==

          poOutlet.outletId

        ) {

          return NextResponse.json(

            {

              success: false,

              message:

                "Akun Petty Cash tidak sesuai dengan outlet Payment",

            },

            {

              status: 403,

            }

          );

        }

      }

      /*

      ======================================================

      PAYMENT PUSAT

      ======================================================

      */

      if (

        payment.purchaseId

      ) {

        if (

          outletId !==

          null

        ) {

          return NextResponse.json(

            {

              success: false,

              message:

                "Payment PO pusat harus menggunakan Petty Cash Pusat",

            },

            {

              status: 403,

            }

          );

        }

        if (

          account.outletId !==

          null

        ) {

          return NextResponse.json(

            {

              success: false,

              message:

                "Payment PO pusat harus menggunakan akun Petty Cash Pusat",

            },

            {

              status: 403,

            }

          );

        }

      }

    }

    /*

    ========================================================

    15A. FINAL TOP UP ACCOUNT SECURITY

    ========================================================

    OUTLET_ADMIN:

    - Top Up hanya account outlet sendiri.

    - account Pusat selalu ditolak.

    ========================================================

    */

    if (

      isTopUp &&

      user.role === Role.OUTLET_ADMIN

    ) {

      if (

        outletId === null ||

        outletId !==

          Number(user.outletId)

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "OUTLET_ADMIN hanya dapat Top Up Petty Cash untuk outlet miliknya sendiri",

          },

          {

            status: 403,

          }

        );

      }

      if (

        !account ||

        account.outletId !==

          Number(user.outletId)

      ) {

        return NextResponse.json(

          {

            success: false,

            message:

              "Akun Petty Cash tidak sesuai dengan outlet user",

          },

          {

            status: 403,

          }

        );

      }

    }

    /*

    ========================================================

    16. BALANCE BEFORE

    ========================================================

    */

    const balanceBefore =

      getAccountBalance(

        account

      );

    /*

    ========================================================

    16. BALANCE AFTER

    ========================================================

    */

    const balanceAfter =

      type ===

      PettyCashType.IN

        ? roundMoney(

            balanceBefore +

              amount

          )

        : roundMoney(

            balanceBefore -

              amount

          );

    /*

    ========================================================

    17. NUMBER

    ========================================================

    Nomor menggunakan waktu

    sebenarnya saat transaksi dibuat.

    BUKAN trxDate business date.

    Misalnya:

    trxDate:

    2026-09-25 13:47:32 WIB

    dibuat:

    2026-09-26 13:47:32 WIB

    generate number tetap menggunakan

    waktu dibuat 26 September.

    ========================================================

    */

    const number =

      await generatePettyCashNumber(

        prisma,

        now

      );

    /*

    ========================================================

    18. CREATE

    ========================================================

    trxDate:

      tanggal pilihan user

      + jam transaksi WIB

    createdAt:

      otomatis dari Prisma

    approvedAt:

      diisi saat approval

    ========================================================

    */

    const autoApprove = paymentId === null;
    const created = await prisma.$transaction(async (tx) => {
      const freshAccount = await tx.pettyCashAccount.findUnique({
        where: { id: account.id },
      });

      if (!freshAccount || !freshAccount.isActive) {
        throw new Error("Akun Petty Cash tidak ditemukan atau tidak aktif");
      }

      if (freshAccount.outletId !== outletId) {
        throw new Error("Akun Petty Cash tidak sesuai dengan lokasi transaksi");
      }

      const freshBalanceBefore = getAccountBalance(freshAccount);
      const freshBalanceAfter =
        type === PettyCashType.IN
          ? roundMoney(freshBalanceBefore + amount)
          : roundMoney(freshBalanceBefore - amount);

      if (autoApprove) {
        await tx.pettyCashAccount.update({
          where: { id: freshAccount.id },
          data: { currentBalance: freshBalanceAfter },
        });
      }

      const row = await tx.pettyCash.create({
        data: {
          number,
          trxDate,
          type,
          category,
          description,
          amount,
          balanceBefore: freshBalanceBefore,
          balanceAfter: autoApprove ? freshBalanceAfter : freshBalanceBefore,
          accountId: freshAccount.id,
          paymentId,
          outletId,
          createdBy: user.id,
          status: autoApprove
            ? PettyCashStatus.APPROVED
            : PettyCashStatus.PENDING,
        },
        include: {
          account: {
            include: {
              outlet: true,
            },
          },
          outlet: true,
        },
      });

      return row;
    });

    const pettyCash = created;

    /*
    ========================================================
    19. RESPONSE
    ========================================================
    */

    return NextResponse.json(

      {

        success: true,

        message:

          autoApprove
            ? "Transaksi Petty Cash berhasil dibuat dan saldo langsung diperbarui"
            : "Transaksi Petty Cash berhasil dibuat dan menunggu approval",

        data:

          pettyCash,

      },

      {

        status: 201,

      }

    );

  } catch (error) {

    console.error(

      "CREATE PETTY CASH ERROR:",

      error

    );

    const message =

      error instanceof Error

        ? error.message

        : "Gagal membuat Petty Cash";

    return NextResponse.json(

      {

        success: false,

        message,

      },

      {

        status: 500,

      }

    );

  }

}