
import {
  createPrivateKey,
  createSign,
  type KeyObject,
} from "node:crypto";

import {
  getGoogleSheetsConfig,
  GOOGLE_SHEETS_SCOPE,
} from "./config";

let cachedToken: {
  value: string;
  expiresAt: number;
} | null = null;

function base64url(value: string | Buffer) {
  return Buffer.from(value)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function normalizePrivateKey(raw: string): string {
  let key = raw
    .replace(/^\uFEFF/, "")
    .trim();

  // Mendukung format literal \n dari file .env.
  key = key
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  // Menghapus tanda kutip luar jika ikut terbaca.
  if (
    (key.startsWith('"') && key.endsWith('"')) ||
    (key.startsWith("'") && key.endsWith("'"))
  ) {
    key = key.slice(1, -1).trim();
  }

  return key.trim() + "\n";
}

function getSigningKey(raw: string): KeyObject {
  const pem = normalizePrivateKey(raw);

  if (
    !pem.includes("-----BEGIN PRIVATE KEY-----") ||
    !pem.includes("-----END PRIVATE KEY-----")
  ) {
    throw new Error(
      "Format Google Private Key tidak valid. Gunakan private_key asli dari JSON Service Account."
    );
  }

  try {
    const key = createPrivateKey({
      key: pem,
      format: "pem",
    });

    if (key.asymmetricKeyType !== "rsa") {
      throw new Error("Private key bukan RSA.");
    }

    return key;
  } catch (error) {
    if (error instanceof Error && error.message.includes("bukan RSA")) {
      throw error;
    }

    throw new Error(
      "Google Private Key gagal dibaca. Periksa format PEM, karakter \\n, dan kelengkapan private key."
    );
  }
}

export async function getGoogleAccessToken(
  forceRefresh = false
): Promise<string> {
  const config = getGoogleSheetsConfig();

  if (!config.configured) {
    throw new Error(
      `Konfigurasi Google Sheets belum lengkap: ${config.missing.join(", ")}`
    );
  }

  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.expiresAt > Date.now() + 60_000
  ) {
    return cachedToken.value;
  }

  const signingKey = getSigningKey(config.privateKey);

  const now = Math.floor(Date.now() / 1000);

  const header = base64url(
    JSON.stringify({
      alg: "RS256",
      typ: "JWT",
    })
  );

  const claim = base64url(
    JSON.stringify({
      iss: config.clientEmail,
      scope: GOOGLE_SHEETS_SCOPE,
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const unsigned = `${header}.${claim}`;

  const signer = createSign("RSA-SHA256");

  signer.update(unsigned);
  signer.end();

  const signature = signer.sign(signingKey);

  const assertion = `${unsigned}.${base64url(signature)}`;

  const response = await fetch(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type:
          "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(20_000),
    }
  );

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || !payload.access_token) {
    throw new Error(
      payload.error_description ||
        payload.error ||
        `Google OAuth gagal (${response.status})`
    );
  }

  cachedToken = {
    value: String(payload.access_token),
    expiresAt:
      Date.now() +
      Number(payload.expires_in || 3600) * 1000,
  };

  return cachedToken.value;
}
