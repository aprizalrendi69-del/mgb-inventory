import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

async function hasActiveSession() {
  const store = await cookies();
  const raw = store.get("erp-session")?.value;
  if (!raw) return false;

  try {
    const session = JSON.parse(raw) as { id?: number | string };
    const id = Number(session.id);
    if (!Number.isInteger(id) || id <= 0) return false;
    const user = await prisma.user.findUnique({
      where: { id },
      select: { active: true },
    });
    return user?.active === true;
  } catch {
    return false;
  }
}

export async function POST(request: NextRequest) {
  try {
    if (!(await hasActiveSession())) {
      return NextResponse.json(
        { success: false, message: "Tidak login atau user tidak aktif." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const data = body?.data;

    if (typeof data !== "string" || !data || data.length > 200_000) {
      return NextResponse.json(
        { success: false, message: "Data signature tidak valid." },
        { status: 400 }
      );
    }

    const privateKeyPath = path.resolve(
      process.cwd(),
      process.env.QZ_PRIVATE_KEY_PATH || "./private-key.pem"
    );
    const privateKey = (await readFile(privateKeyPath, "utf8")).trim();

    if (!privateKey.includes("-----BEGIN")) {
      throw new Error("QZ private key tidak valid.");
    }

    const signer = createSign("RSA-SHA512");
    signer.update(data, "utf8");
    signer.end();

    return NextResponse.json({
      success: true,
      signature: signer.sign(privateKey, "base64"),
    });
  } catch (error) {
    console.error("QZ SIGN ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Gagal membuat signature QZ." },
      { status: 500 }
    );
  }
}
