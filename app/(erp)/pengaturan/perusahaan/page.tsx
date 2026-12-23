"use client";

import { useEffect, useState } from "react";
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  Globe2,
  FileText,
  UserRound,
  Image as ImageIcon,
  Save,
  Loader2,
  CheckCircle2,
  AlertCircle,
  PencilLine,
} from "lucide-react";

type CompanyData = {
  id?: number;
  name?: string;
  logo?: string;
  address?: string;
  city?: string;
  province?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  website?: string;
  npwp?: string;
  director?: string;
  footer?: string;
};

/**
 * Menghapus background polos yang menyentuh tepi gambar, lalu mengubah hasilnya
 * menjadi PNG transparan. Paling efektif untuk background putih/warna rata;
 * bukan pengganti pemrosesan AI untuk foto dengan background kompleks.
 */
async function removeLogoBackground(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);

  try {
    const maxDimension = 1800;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Browser tidak mendukung pemrosesan gambar.");

    context.drawImage(bitmap, 0, 0, width, height);
    const image = context.getImageData(0, 0, width, height);
    const pixels = image.data;
    const total = width * height;

    // Ambil sampel dari sudut dan tepi untuk memperkirakan warna background.
    const samplePoints = [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1],
      [Math.floor(width / 2), 0],
      [Math.floor(width / 2), height - 1],
      [0, Math.floor(height / 2)],
      [width - 1, Math.floor(height / 2)],
    ];

    const samples = samplePoints.map(([x, y]) => {
      const i = (y * width + x) * 4;
      return [pixels[i], pixels[i + 1], pixels[i + 2]] as const;
    });

    const bg = [0, 1, 2].map((channel) => {
      const values = samples.map((sample) => sample[channel]).sort((a, b) => a - b);
      return values[Math.floor(values.length / 2)];
    });

    const colorDistance = (i: number) => {
      const dr = pixels[i] - bg[0];
      const dg = pixels[i + 1] - bg[1];
      const db = pixels[i + 2] - bg[2];
      return Math.sqrt(dr * dr + dg * dg + db * db);
    };

    // Flood fill hanya dari tepi agar warna serupa di bagian dalam logo tetap terjaga.
    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const enqueue = (pixelIndex: number) => {
      if (pixelIndex < 0 || pixelIndex >= total || visited[pixelIndex]) return;
      const i = pixelIndex * 4;
      if (pixels[i + 3] === 0) {
        visited[pixelIndex] = 1;
        return;
      }

      const distance = colorDistance(i);
      // Ambang cukup longgar untuk background putih/abu hasil kompresi JPEG.
      if (distance > 78) return;

      visited[pixelIndex] = 1;
      queue[tail++] = pixelIndex;
    };

    for (let x = 0; x < width; x++) {
      enqueue(x);
      enqueue((height - 1) * width + x);
    }
    for (let y = 0; y < height; y++) {
      enqueue(y * width);
      enqueue(y * width + width - 1);
    }

    while (head < tail) {
      const index = queue[head++];
      const x = index % width;
      const y = Math.floor(index / width);
      const i = index * 4;
      const distance = colorDistance(i);

      // Hilangkan background dan lembutkan pinggiran antialias.
      if (distance <= 48) {
        pixels[i + 3] = 0;
      } else {
        const blend = Math.min(1, Math.max(0, (distance - 48) / 30));
        pixels[i + 3] = Math.round(pixels[i + 3] * blend);
      }

      if (x > 0) enqueue(index - 1);
      if (x < width - 1) enqueue(index + 1);
      if (y > 0) enqueue(index - width);
      if (y < height - 1) enqueue(index + width);
    }

    context.putImageData(image, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error("Gagal membuat PNG transparan.")),
        "image/png",
      );
    });

    const baseName = file.name.replace(/\.[^.]+$/, "") || "logo";
    return new File([blob], `${baseName}-transparan.png`, {
      type: "image/png",
      lastModified: Date.now(),
    });
  } finally {
    bitmap.close();
  }
}

export default function CompanyPage() {
  const [data, setData] = useState<CompanyData>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    try {
      setLoading(true);
      setError("");

      const res = await fetch("/api/company", {
        cache: "no-store",
      });

      const json = await res.json();

      if (json.success) {
        setData(json.data ?? {});
      } else {
        setError(json.message || "Gagal mengambil data perusahaan.");
      }
    } catch (err) {
      console.error(err);
      setError("Tidak dapat terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function updateField(
    field: keyof CompanyData,
    value: string
  ) {
    setData((prev) => ({
      ...prev,
      [field]: value,
    }));
  }

  async function save() {
    try {
      setSaving(true);
      setMessage("");
      setError("");

      const res = await fetch("/api/company", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const json = await res.json();

      if (json.success) {
        setMessage("Profil perusahaan berhasil disimpan.");

        if (json.data) {
          setData(json.data);
        }

        setTimeout(() => {
          setMessage("");
        }, 4000);
      } else {
        setError(json.message || "Gagal menyimpan data.");
      }
    } catch (err) {
      console.error(err);
      setError("Tidak dapat menyimpan data ke server.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)] p-5 md:p-8 lg:p-10">
        <div className="mx-auto max-w-[1500px]">

          <div className="flex min-h-[500px] items-center justify-center rounded-[28px] border border-slate-200 bg-card shadow-sm">
            <div className="flex flex-col items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-tone-281d30)]">
                <Loader2
                  size={25}
                  className="animate-spin text-white"
                />
              </div>

              <div className="text-center">
                <p className="text-sm font-black text-[var(--erp-arb-281d30)]">
                  Memuat Profil Perusahaan
                </p>

                <p className="mt-1 text-xs text-slate-400">
                  Mohon tunggu sebentar...
                </p>
              </div>
            </div>
          </div>

        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f7)]">

      {/* =====================================================
          BACKGROUND DECORATION
      ====================================================== */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -right-40 -top-40 h-[420px] w-[420px] rounded-full bg-[var(--erp-tone-7a4e73)]/5 blur-3xl" />
        <div className="absolute -left-40 top-[50%] h-[360px] w-[360px] rounded-full bg-[var(--erp-tone-281d30)]/5 blur-3xl" />
      </div>

      <div className="relative p-5 md:p-8 lg:p-10">
        <div className="mx-auto max-w-[1500px]">

          {/* =====================================================
              HEADER
          ====================================================== */}
          <div className="mb-8 overflow-hidden rounded-[28px] border border-white/80 bg-card shadow-[0_18px_55px_rgba(24,53,45,0.08)]">

            <div className="relative">

              <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[var(--erp-tone-281d30)] via-[var(--erp-tone-7a4e73)] to-[#8db7a9]" />

              <div className="flex flex-col gap-5 p-6 md:p-8 lg:flex-row lg:items-center lg:justify-between">

                <div className="flex items-start gap-4">

                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-281d30)] shadow-lg shadow-[var(--erp-arb-281d30)]/20">
                    <Building2
                      size={27}
                      strokeWidth={1.8}
                      className="text-white"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-[10px] font-black uppercase tracking-[0.22em] text-[var(--erp-legacy-7a4e73)]">
                        Company Configuration
                      </span>

                      <span className="h-1 w-1 rounded-full bg-[var(--erp-tone-7a4e73)]" />

                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        MGB ERP
                      </span>
                    </div>

                    <h1 className="text-2xl font-black tracking-tight text-[var(--erp-arb-281d30)] md:text-3xl">
                      Profil Perusahaan
                    </h1>

                    <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">
                      Kelola informasi identitas perusahaan yang digunakan
                      pada dokumen, laporan, invoice, dan kebutuhan cetak ERP.
                    </p>
                  </div>

                </div>

                <div className="flex w-fit items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 px-4 py-3">

                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-card shadow-sm">
                    <CheckCircle2
                      size={19}
                      className="text-[var(--erp-legacy-7a4e73)]"
                      strokeWidth={2}
                    />
                  </div>

                  <div>
                    <p className="text-[9px] font-black uppercase tracking-widest text-emerald-700">
                      Company Profile
                    </p>

                    <p className="mt-0.5 text-xs font-bold text-[var(--erp-arb-281d30)]">
                      Konfigurasi Aktif
                    </p>
                  </div>

                </div>

              </div>
            </div>
          </div>

          {/* =====================================================
              ALERT
          ====================================================== */}
          {message && (
            <div className="mb-6 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-sm text-emerald-800 shadow-sm">
              <CheckCircle2
                size={19}
                className="shrink-0"
              />

              <span className="font-semibold">
                {message}
              </span>
            </div>
          )}

          {error && (
            <div className="mb-6 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-sm">
              <AlertCircle
                size={19}
                className="shrink-0"
              />

              <span className="font-semibold">
                {error}
              </span>
            </div>
          )}

          {/* =====================================================
              MAIN CONTENT
          ====================================================== */}
          <div className="grid gap-6 xl:grid-cols-[360px_minmax(0,1fr)]">

            {/* ===================================================
                LOGO CARD
            ==================================================== */}
            <div className="h-fit overflow-hidden rounded-[26px] border border-slate-200/80 bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">

              <div className="border-b border-slate-100 px-6 py-5">
                <div className="flex items-center gap-3">

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)]/10 text-[var(--erp-legacy-7a4e73)]">
                    <ImageIcon
                      size={19}
                      strokeWidth={1.8}
                    />
                  </div>

                  <div>
                    <h2 className="text-sm font-black text-[var(--erp-arb-281d30)]">
                      Logo Perusahaan
                    </h2>

                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Identitas visual perusahaan
                    </p>
                  </div>

                </div>
              </div>

              <div className="p-6">

                {/* LOGO PREVIEW */}
                <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[22px] border border-slate-200 bg-gradient-to-br from-slate-50 to-white">

                  <div className="absolute inset-4 rounded-[18px] border border-dashed border-slate-200" />

                  <img
                    src={data.logo || "/no-image.png"}
                    alt="Logo perusahaan"
                    className="relative z-10 max-h-[70%] max-w-[78%] object-contain"
                    onError={(e) => {
                      e.currentTarget.src = "/no-image.png";
                    }}
                  />

                  <div className="absolute bottom-3 left-3 right-3 rounded-xl border border-white/80 bg-white/90 px-3 py-2 text-center shadow-sm backdrop-blur-sm">
                    <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                      Logo Preview
                    </p>
                  </div>

                </div>

                {/* LOGO PATH */}
                <div className="mt-5">

                  <label className="mb-2 block text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Path Logo
                  </label>

                  <div className="relative">
                    <ImageIcon
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-300"
                    />

                    <input
                      type="text"
                      placeholder="/uploads/logo.png"
                      value={data.logo ?? ""}
                      onChange={(e) =>
                        updateField("logo", e.target.value)
                      }
                      className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-xs font-medium text-slate-700 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                    />
                  </div>

                  <div className="mt-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3">
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">Unggah logo langsung</label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="mt-2 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--erp-tone-281d30)] file:px-3 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-[var(--erp-tone-40304c)]"
                      onChange={async (event) => {
                        const input = event.currentTarget;
                        const file = input.files?.[0];
                        if (!file) return;

                        setError("");
                        setMessage("");

                        if (file.size > 5 * 1024 * 1024) {
                          setError("Ukuran gambar asli maksimal 5 MB.");
                          input.value = "";
                          return;
                        }

                        const allowedTypes = ["image/png", "image/jpeg", "image/webp"];
                        if (!allowedTypes.includes(file.type)) {
                          setError("Format gambar harus PNG, JPG, atau WEBP.");
                          input.value = "";
                          return;
                        }

                        try {
                          setSaving(true);
                          setMessage("Memproses gambar dan menghapus background polos...");

                          let processedFile: File;
                          try {
                            processedFile = await removeLogoBackground(file);
                          } catch (processingError) {
                            console.error("Pemrosesan background logo gagal:", processingError);
                            throw new Error(
                              "Gambar tidak dapat diproses untuk menghapus background. Coba gunakan file PNG/JPG/WEBP lain.",
                            );
                          }

                          const form = new FormData();
                          form.append("file", processedFile);

                          const response = await fetch("/api/upload/company-logo", {
                            method: "POST",
                            body: form,
                            credentials: "include",
                          });
                          const result = await response.json();

                          if (!response.ok || !result.success || !result.logo) {
                            throw new Error(result.message || "Unggah logo gagal.");
                          }

                          updateField("logo", result.logo);
                          setMessage(
                            "Logo diproses dan berhasil diunggah sebagai PNG transparan. Periksa pratinjau, lalu klik Simpan Perubahan.",
                          );
                        } catch (uploadError) {
                          setMessage("");
                          setError(
                            uploadError instanceof Error
                              ? uploadError.message
                              : "Gagal memproses atau mengunggah logo.",
                          );
                        } finally {
                          setSaving(false);
                          input.value = "";
                        }
                      }}
                    />
                    <p className="mt-2 text-[10px] leading-4 text-slate-500">PNG, JPG, atau WEBP · maksimal 5 MB. Sistem akan mencoba menghapus background polos dan menyimpan hasil sebagai PNG transparan. Background foto yang kompleks mungkin masih memerlukan pemrosesan khusus. Setelah upload, klik Simpan Perubahan.</p>
                  </div>

                </div>

              </div>
            </div>

            {/* ===================================================
                COMPANY INFORMATION
            ==================================================== */}
            <div className="overflow-hidden rounded-[26px] border border-slate-200/80 bg-card shadow-[0_8px_30px_rgba(24,53,45,0.045)]">

              {/* CARD HEADER */}
              <div className="border-b border-slate-100 px-6 py-5 md:px-7">

                <div className="flex items-center gap-3">

                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--erp-tone-7a4e73)]/10 text-[var(--erp-legacy-7a4e73)]">
                    <PencilLine
                      size={19}
                      strokeWidth={1.8}
                    />
                  </div>

                  <div>
                    <h2 className="text-sm font-black text-[var(--erp-arb-281d30)]">
                      Informasi Perusahaan
                    </h2>

                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Informasi resmi perusahaan
                    </p>
                  </div>

                </div>

              </div>

              <div className="space-y-7 p-6 md:p-7">

                {/* ===============================================
                    IDENTITAS
                ================================================ */}
                <section>

                  <div className="mb-4 flex items-center gap-2">
                    <Building2
                      size={15}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <h3 className="text-[11px] font-black uppercase tracking-widest text-[var(--erp-arb-281d30)]">
                      Identitas
                    </h3>

                    <div className="h-px flex-1 bg-slate-100" />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">

                    <FormField
                      label="Nama Perusahaan"
                      value={data.name}
                      placeholder="PT. Mitra Garam Bogatama"
                      onChange={(value) =>
                        updateField("name", value)
                      }
                      icon={<Building2 size={15} />}
                    />

                    <FormField
                      label="NPWP"
                      value={data.npwp}
                      placeholder="00.000.000.0-000.000"
                      onChange={(value) =>
                        updateField("npwp", value)
                      }
                      icon={<FileText size={15} />}
                    />

                    <FormField
                      label="Direktur"
                      value={data.director}
                      placeholder="Nama Direktur"
                      onChange={(value) =>
                        updateField("director", value)
                      }
                      icon={<UserRound size={15} />}
                    />

                  </div>

                </section>

                {/* ===============================================
                    ALAMAT
                ================================================ */}
                <section>

                  <div className="mb-4 flex items-center gap-2">
                    <MapPin
                      size={15}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <h3 className="text-[11px] font-black uppercase tracking-widest text-[var(--erp-arb-281d30)]">
                      Alamat Perusahaan
                    </h3>

                    <div className="h-px flex-1 bg-slate-100" />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">

                    <div className="md:col-span-2">
                      <FormField
                        label="Alamat"
                        value={data.address}
                        placeholder="Alamat lengkap perusahaan"
                        onChange={(value) =>
                          updateField("address", value)
                        }
                        icon={<MapPin size={15} />}
                      />
                    </div>

                    <FormField
                      label="Kota"
                      value={data.city}
                      placeholder="Kota"
                      onChange={(value) =>
                        updateField("city", value)
                      }
                    />

                    <FormField
                      label="Provinsi"
                      value={data.province}
                      placeholder="Provinsi"
                      onChange={(value) =>
                        updateField("province", value)
                      }
                    />

                    <FormField
                      label="Kode Pos"
                      value={data.postalCode}
                      placeholder="00000"
                      onChange={(value) =>
                        updateField("postalCode", value)
                      }
                    />

                  </div>

                </section>

                {/* ===============================================
                    KONTAK
                ================================================ */}
                <section>

                  <div className="mb-4 flex items-center gap-2">
                    <Phone
                      size={15}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <h3 className="text-[11px] font-black uppercase tracking-widest text-[var(--erp-arb-281d30)]">
                      Kontak
                    </h3>

                    <div className="h-px flex-1 bg-slate-100" />
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">

                    <FormField
                      label="Telepon"
                      value={data.phone}
                      placeholder="08xxxxxxxxxx"
                      onChange={(value) =>
                        updateField("phone", value)
                      }
                      icon={<Phone size={15} />}
                    />

                    <FormField
                      label="Email"
                      value={data.email}
                      placeholder="email@perusahaan.com"
                      onChange={(value) =>
                        updateField("email", value)
                      }
                      icon={<Mail size={15} />}
                    />

                    <FormField
                      label="Website"
                      value={data.website}
                      placeholder="https://website.com"
                      onChange={(value) =>
                        updateField("website", value)
                      }
                      icon={<Globe2 size={15} />}
                    />

                  </div>

                </section>

                {/* ===============================================
                    PRINT
                ================================================ */}
                <section>

                  <div className="mb-4 flex items-center gap-2">
                    <FileText
                      size={15}
                      className="text-[var(--erp-legacy-7a4e73)]"
                    />

                    <h3 className="text-[11px] font-black uppercase tracking-widest text-[var(--erp-arb-281d30)]">
                      Dokumen & Print
                    </h3>

                    <div className="h-px flex-1 bg-slate-100" />
                  </div>

                  <div>

                    <label className="mb-2 block text-[10px] font-black uppercase tracking-wider text-slate-500">
                      Footer Print
                    </label>

                    <textarea
                      rows={4}
                      placeholder="Footer yang akan digunakan pada dokumen cetak..."
                      value={data.footer ?? ""}
                      onChange={(e) =>
                        updateField("footer", e.target.value)
                      }
                      className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium leading-5 text-slate-700 outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                    />

                    <p className="mt-2 text-[10px] text-slate-400">
                      Footer ini dapat digunakan sebagai informasi
                      tambahan pada dokumen yang dicetak oleh sistem.
                    </p>

                  </div>

                </section>

              </div>

              {/* ===============================================
                  ACTION FOOTER
              ================================================ */}
              <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 px-6 py-5 sm:flex-row sm:items-center sm:justify-between md:px-7">

                <div className="text-[10px] leading-5 text-slate-400">
                  Pastikan informasi perusahaan sudah benar sebelum
                  menyimpan perubahan.
                </div>

                <button
                  type="button"
                  onClick={save}
                  disabled={saving}
                  className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[var(--erp-tone-281d30)] px-6 text-xs font-black text-white shadow-lg shadow-[var(--erp-arb-281d30)]/15 transition-all hover:-translate-y-0.5 hover:bg-[var(--erp-tone-7a4e73)] hover:shadow-[var(--erp-legacy-7a4e73)]/20 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
                >
                  {saving ? (
                    <>
                      <Loader2
                        size={16}
                        className="animate-spin"
                      />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Save
                        size={16}
                        strokeWidth={2}
                        className="transition-transform group-hover:scale-110"
                      />
                      Simpan Perubahan
                    </>
                  )}
                </button>

              </div>

            </div>

          </div>

          {/* =====================================================
              FOOTER
          ====================================================== */}
          <div className="mt-6 flex flex-col gap-2 rounded-2xl border border-slate-200/80 bg-white/70 px-5 py-4 shadow-sm backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between">

            <div className="flex items-center gap-2">
              <Building2
                size={14}
                className="text-[var(--erp-legacy-7a4e73)]"
              />

              <span className="text-[10px] font-bold text-slate-500">
                PT. Mitra Garam Bogatama
              </span>
            </div>

            <span className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
              Company Configuration • MGB Inventory
            </span>

          </div>

        </div>
      </div>
    </div>
  );
}

/* ============================================================
   FORM FIELD COMPONENT
============================================================ */

function FormField({
  label,
  value,
  placeholder,
  onChange,
  icon,
}: {
  label: string;
  value?: string;
  placeholder?: string;
  onChange: (value: string) => void;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <label className="mb-2 block text-[10px] font-black uppercase tracking-wider text-slate-500">
        {label}
      </label>

      <div className="relative">

        {icon && (
          <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-300">
            {icon}
          </div>
        )}

        <input
          type="text"
          value={value ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={`h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-3 text-xs font-medium text-slate-700 outline-none transition placeholder:text-slate-300 focus:border-[var(--erp-tone-7a4e73)] focus:bg-white focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10 ${
            icon ? "pl-10" : "pl-3"
          }`}
        />

      </div>
    </div>
  );
}