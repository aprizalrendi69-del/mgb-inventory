
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const editableFields = [
  "name",
  "logo",
  "address",
  "city",
  "province",
  "postalCode",
  "phone",
  "email",
  "website",
  "npwp",
  "director",
  "footer",
] as const;

type EditableField = (typeof editableFields)[number];

async function currentUser() {
  try {
    const store = await cookies();
    const cookie = store.get("erp-session");

    if (!cookie?.value) return null;

    const session = JSON.parse(cookie.value) as { id?: number };

    if (!session.id || !Number.isInteger(Number(session.id))) {
      return null;
    }

    return await prisma.user.findUnique({
      where: {
        id: Number(session.id),
      },
      select: {
        id: true,
        role: true,
        active: true,
      },
    });
  } catch {
    return null;
  }
}

// ============================================================
// GET COMPANY PROFILE
// PUBLIC ACCESS - CAN BE ACCESSED BEFORE LOGIN
// ============================================================

export async function GET() {
  try {
    // Tidak membutuhkan session untuk membaca profil perusahaan.
    // Dibutuhkan agar logo bisa tampil di halaman login.

    let company = await prisma.company.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    if (!company) {
      company = await prisma.company.create({
        data: {
          name: "PT. Mitra Garam Bogatama",
        },
      });
    }

    return NextResponse.json(
      {
        success: true,
        data: company,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      }
    );
  } catch (error) {
    console.error("COMPANY_GET_ERROR", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal mengambil profil perusahaan.",
      },
      {
        status: 500,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}

// ============================================================
// PUT COMPANY PROFILE
// AUTHENTICATED ACCESS ONLY
// ============================================================

export async function PUT(request: NextRequest) {
  try {
    const user = await currentUser();

    if (!user?.active) {
      return NextResponse.json(
        {
          success: false,
          message: "Silakan login kembali.",
        },
        {
          status: 401,
        }
      );
    }

    if (!["ADMIN", "MANAGER"].includes(user.role)) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak memiliki akses mengubah profil perusahaan.",
        },
        {
          status: 403,
        }
      );
    }

    const body: unknown = await request.json();

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          message: "Format data tidak valid.",
        },
        {
          status: 400,
        }
      );
    }

    const input = body as Record<string, unknown>;

    const data: Partial<Record<EditableField, string | null>> = {};

    for (const field of editableFields) {
      if (!(field in input)) continue;

      const value = input[field];

      if (value !== null && typeof value !== "string") {
        return NextResponse.json(
          {
            success: false,
            message: `Field ${field} harus berupa teks.`,
          },
          {
            status: 400,
          }
        );
      }

      const normalized =
        typeof value === "string" ? value.trim() : null;

      const maxLength =
        field === "footer" || field === "address" ? 2000 : 500;

      if (normalized && normalized.length > maxLength) {
        return NextResponse.json(
          {
            success: false,
            message: `Nilai ${field} terlalu panjang.`,
          },
          {
            status: 400,
          }
        );
      }

      data[field] = normalized || null;
    }

    // Validasi nama perusahaan
    if ("name" in data && !data.name) {
      return NextResponse.json(
        {
          success: false,
          message: "Nama perusahaan wajib diisi.",
        },
        {
          status: 400,
        }
      );
    }

    // Validasi logo
    if (typeof data.logo === "string" && data.logo) {
      const isUploadPath = data.logo.startsWith("/uploads/company/");

      const isHttpsUrl = /^https:\/\/[^\s]+$/i.test(data.logo);

      if (!isUploadPath && !isHttpsUrl) {
        return NextResponse.json(
          {
            success: false,
            message:
              "Logo harus berupa path upload perusahaan atau URL HTTPS.",
          },
          {
            status: 400,
          }
        );
      }
    }

    // Ambil data perusahaan
    const company = await prisma.company.findFirst({
      orderBy: {
        id: "asc",
      },
    });

    // Update atau create
    const updated = company
      ? await prisma.company.update({
          where: {
            id: company.id,
          },
          data,
        })
      : await prisma.company.create({
          data: {
            ...data,
            name:
              typeof data.name === "string" && data.name
                ? data.name
                : "PT. Mitra Garam Bogatama",
          },
        });

    return NextResponse.json(
      {
        success: true,
        message: "Profil perusahaan berhasil disimpan.",
        data: updated,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    console.error("COMPANY_PUT_ERROR", error);

    return NextResponse.json(
      {
        success: false,
        message: "Gagal menyimpan profil perusahaan.",
      },
      {
        status: 500,
      }
    );
  }
}
