import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSign } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getAuthenticatedUser() {
  const store = await cookies();
  const raw = store.get("erp-session")?.value;
  if (!raw) return null;

  let session: { id?: number | string };
  try {
    session = JSON.parse(raw);
  } catch {
    return null;
  }

  const id = Number(session?.id);
  if (!Number.isInteger(id) || id <= 0) return null;

  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, active: true },
  });

  return user?.active ? user : null;
}

async function getCertificate() {
  const certificatePath = path.resolve(
    process.cwd(),
    process.env.QZ_CERTIFICATE_PATH || "./digital-certificate.txt"
  );
  const certificate = (await readFile(certificatePath, "utf8")).trim();

  if (!certificate.includes("-----BEGIN CERTIFICATE-----")) {
    throw new Error("Certificate QZ tidak valid.");
  }

  return certificate;
}

async function getPrivateKey() {
  const privateKeyPath = path.resolve(
    process.cwd(),
    process.env.QZ_PRIVATE_KEY_PATH || "./private-key.pem"
  );
  const privateKey = (await readFile(privateKeyPath, "utf8")).trim();

  if (!privateKey.includes("-----BEGIN")) {
    throw new Error("Private key QZ tidak valid.");
  }

  return privateKey;
}

// QZ Tray mengharapkan isi certificate PEM mentah, bukan JSON.
export async function GET() {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return new NextResponse("Tidak login atau user tidak aktif.", {
        status: 401,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }

    const certificate = await getCertificate();
    return new NextResponse(certificate, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("[QZ API] CERTIFICATE ERROR:", error);
    return new NextResponse("Gagal membaca certificate QZ.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

// QZ mengirim string mentah untuk ditandatangani.
export async function POST(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser();
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Tidak login atau user tidak aktif." },
        { status: 401 }
      );
    }

    const toSign = await request.text();
    if (!toSign || toSign.length > 200_000) {
      return NextResponse.json(
        { success: false, message: "Data signature kosong atau terlalu besar." },
        { status: 400 }
      );
    }

    const privateKey = await getPrivateKey();
    const signer = createSign("RSA-SHA512");
    signer.update(toSign, "utf8");
    signer.end();

    const signature = signer.sign(privateKey, "base64");

    return NextResponse.json({ success: true, signature });
  } catch (error) {
    console.error("[QZ API] SIGN ERROR:", error);
    return NextResponse.json(
      { success: false, message: "Gagal membuat signature QZ." },
      { status: 500 }
    );
  }
}
