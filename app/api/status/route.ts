
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStatusUser } from "@/lib/status-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;

const THEMES = new Set([
  "emerald",
  "violet",
  "sunset",
  "ocean",
  "rose",
  "midnight",
]);

const MAX_CONTENT_LENGTH = 1500;
const STATUS_IMAGE_PREFIX = "/uploads/status/";
const STATUS_EXPIRY_DATE = new Date("9999-12-31T23:59:59.999Z");

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

function errorResponse(
  message: string,
  status: number
) {
  return NextResponse.json(
    {
      success: false,
      message,
    },
    {
      status,
      headers: NO_CACHE_HEADERS,
    }
  );
}

// ==========================================
// GET STATUS + ACTIVITY FOR HEADER
// ==========================================

export async function GET() {
  try {
    const user = await getStatusUser();

    if (!user) {
      return errorResponse(
        "Sesi login tidak valid.",
        401
      );
    }

    const posts = await prisma.statusPost.findMany({
      orderBy: {
        createdAt: "desc",
      },
      take: 200,
      include: {
        author: {
          select: {
            id: true,
            fullname: true,
            username: true,
            photo: true,
            role: true,
            outlet: {
              select: {
                name: true,
              },
            },
          },
        },

        // Data like diperlukan Header untuk
        // mendeteksi aktivitas like terbaru.
        likes: {
          select: {
            userId: true,
          },
        },

        // Ambil 30 komentar TERBARU.
        // Sebelumnya menggunakan ASC sehingga ketika
        // jumlah komentar melebihi 30, komentar terbaru
        // tidak pernah terbaca oleh Header.
        comments: {
          orderBy: {
            createdAt: "desc",
          },
          take: 30,
          include: {
            author: {
              select: {
                id: true,
                fullname: true,
                username: true,
                photo: true,
              },
            },
          },
        },

        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
      },
    });

    const statuses = posts.map((post) => ({
      id: post.id,
      content: post.content,
      imageUrl: post.imageUrl,
      theme: post.theme,
      createdAt: post.createdAt,

      author: post.author,

      likeCount: post._count.likes,
      commentCount: post._count.comments,

      likedByMe: post.likes.some(
        (like) => like.userId === user.id
      ),

      // Kembalikan komentar ke urutan lama ke baru
      // agar tampilan halaman Status tetap kronologis.
      comments: [...post.comments].reverse(),

      // Header menggunakan authorId untuk
      // membedakan postingan milik pengguna sendiri.
      isMine: post.authorId === user.id,
    }));

    return NextResponse.json(
      {
        success: true,

        currentUser: {
          id: user.id,
          fullname: user.fullname,
          username: user.username,
          photo: user.photo,
        },

        statuses,
      },
      {
        headers: NO_CACHE_HEADERS,
      }
    );
  } catch (error) {
    console.error("STATUS_GET_ERROR:", error);

    return errorResponse(
      "Gagal memuat status.",
      500
    );
  }
}

// ==========================================
// POST STATUS
// ==========================================

export async function POST(request: NextRequest) {
  try {
    const user = await getStatusUser();

    if (!user) {
      return errorResponse(
        "Sesi login tidak valid.",
        401
      );
    }

    let body: {
      content?: unknown;
      imageUrl?: unknown;
      theme?: unknown;
    };

    try {
      body = await request.json();
    } catch {
      return errorResponse(
        "Format data permintaan tidak valid.",
        400
      );
    }

    const content =
      typeof body.content === "string"
        ? body.content.trim()
        : "";

    const imageUrl =
      typeof body.imageUrl === "string"
        ? body.imageUrl.trim()
        : "";

    const theme =
      typeof body.theme === "string" &&
      THEMES.has(body.theme)
        ? body.theme
        : "emerald";

    // ------------------------------------------
    // VALIDASI KONTEN
    // ------------------------------------------

    if (!content && !imageUrl) {
      return errorResponse(
        "Isi status atau pilih foto terlebih dahulu.",
        400
      );
    }

    if (content.length > MAX_CONTENT_LENGTH) {
      return errorResponse(
        `Teks status maksimal ${MAX_CONTENT_LENGTH.toLocaleString("id-ID")} karakter.`,
        400
      );
    }

    // ------------------------------------------
    // VALIDASI FOTO
    // ------------------------------------------

    if (
      imageUrl &&
      !imageUrl.startsWith(STATUS_IMAGE_PREFIX)
    ) {
      return errorResponse(
        "Alamat foto status tidak valid.",
        400
      );
    }

    // ------------------------------------------
    // SIMPAN STATUS
    // ------------------------------------------

    const post = await prisma.statusPost.create({
      data: {
        authorId: user.id,
        content,
        imageUrl: imageUrl || null,
        theme,

        // Postingan feed tidak kedaluwarsa.
        // Mempertahankan kompatibilitas field story lama.
        expiresAt: STATUS_EXPIRY_DATE,
      },

      include: {
        author: {
          select: {
            id: true,
            fullname: true,
            username: true,
            photo: true,
            role: true,
            outlet: {
              select: {
                name: true,
              },
            },
          },
        },

        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
      },
    });

    // ------------------------------------------
    // RESPONSE UNTUK HALAMAN STATUS
    // ------------------------------------------

    return NextResponse.json(
      {
        success: true,

        status: {
          ...post,

          likeCount: post._count.likes,
          commentCount: post._count.comments,

          likedByMe: false,
          comments: [],
          isMine: true,
        },
      },
      {
        status: 201,
        headers: NO_CACHE_HEADERS,
      }
    );
  } catch (error) {
    console.error("STATUS_CREATE_ERROR:", error);

    return errorResponse(
      "Gagal menerbitkan postingan.",
      500
    );
  }
}

// ==========================================
// DELETE STATUS POST
// ==========================================

export async function DELETE(request: NextRequest) {
  try {
    const user = await getStatusUser();

    if (!user) {
      return errorResponse(
        "Sesi login tidak valid.",
        401
      );
    }

    let rawId: unknown =
      request.nextUrl.searchParams.get("id");

    // Mendukung ID dari JSON body jika
    // tidak tersedia di query parameter.
    if (!rawId) {
      try {
        const body = await request.json();
        rawId = body?.id;
      } catch {
        rawId = null;
      }
    }

    const postId = Number(rawId);

    if (
      !rawId ||
      !Number.isSafeInteger(postId) ||
      postId <= 0
    ) {
      return errorResponse(
        "ID postingan tidak valid.",
        400
      );
    }

    // Hanya pemilik postingan yang dapat menghapusnya.
    // ID dan authorId diperiksa sekaligus.
    const deleted = await prisma.statusPost.deleteMany({
      where: {
        id: postId,
        authorId: user.id,
      },
    });

    if (deleted.count === 0) {
      return errorResponse(
        "Postingan tidak ditemukan atau kamu tidak memiliki akses untuk menghapusnya.",
        404
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Postingan berhasil dihapus.",
        deletedId: postId,
      },
      {
        headers: NO_CACHE_HEADERS,
      }
    );
  } catch (error) {
    console.error("STATUS_DELETE_ERROR:", error);

    return errorResponse(
      "Gagal menghapus postingan. Silakan coba kembali.",
      500
    );
  }
}
