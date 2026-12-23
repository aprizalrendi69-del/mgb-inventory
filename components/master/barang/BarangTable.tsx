"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Barcode,
  Pencil,
  Trash2,
  Printer,
  Warehouse,
  Store,
  ShieldCheck,
  ShieldAlert,
  History,
  Power,
  RotateCcw,
  Loader2,
  X,
  Save,
  Package,
} from "lucide-react";

export default function BarangTable({
  data,
  reload,
}: {
  data: any[];
  reload: () => void | Promise<void>;
}) {
  const router = useRouter();

  const [selected, setSelected] = useState<number[]>([]);
  const [deletingId, setDeletingId] =
    useState<number | null>(null);

  const [activatingId, setActivatingId] =
    useState<number | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editForm, setEditForm] = useState<any>(null);

  async function bukaEditBarang(id: number) {
    if (deletingId !== null || activatingId !== null) return;
    setEditingId(id);
    setEditLoading(true);
    setEditForm(null);
    try {
      const res = await fetch(`/api/master/barang/${id}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok || !json?.success || !json?.data) {
        throw new Error(json?.message || "Data barang tidak ditemukan.");
      }
      const b = json.data;
      setEditForm({
        code: b.code ?? "", barcode: b.barcode ?? "", name: b.name ?? "",
        category: typeof b.category === "object" ? (b.category?.name ?? "") : (b.category ?? ""),
        unit: b.unit ?? "", baseUnit: b.baseUnit ?? b.unit ?? "",
        conversionRate: Number(b.conversionRate ?? 1) || 1,
        minimumStock: Number(b.minimumStock ?? 0),
        purchasePrice: Number(b.purchasePrice ?? 0),
        sellingPrice: Number(b.sellingPrice ?? 0),
        hasExpired: Boolean(b.hasExpired),
      });
    } catch (error: any) {
      alert(error?.message || "Gagal mengambil data barang.");
      setEditingId(null);
    } finally {
      setEditLoading(false);
    }
  }

  function updateEdit(field: string, value: any) {
    setEditForm((old: any) => ({ ...old, [field]: value }));
  }

  async function simpanEditBarang() {
    if (!editForm?.name?.trim() || !editForm?.unit?.trim() || !editForm?.baseUnit?.trim()) {
      alert("Nama barang, satuan transaksi, dan satuan dasar wajib diisi.");
      return;
    }
    if (!Number.isFinite(Number(editForm.conversionRate)) || Number(editForm.conversionRate) <= 0) {
      alert("Konversi harus lebih besar dari 0.");
      return;
    }
    try {
      setEditSaving(true);
      const res = await fetch(`/api/master/barang/${editingId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...editForm, conversionRate: Number(editForm.conversionRate), minimumStock: Number(editForm.minimumStock || 0), purchasePrice: Number(editForm.purchasePrice || 0), sellingPrice: Number(editForm.sellingPrice || 0) }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.message || "Gagal memperbarui barang.");
      setEditingId(null);
      setEditForm(null);
      await reload();
    } catch (error: any) {
      alert(error?.message || "Terjadi kesalahan saat menyimpan perubahan.");
    } finally {
      setEditSaving(false);
    }
  }

  /*
   * =========================================================
   * SELECT BARANG
   * =========================================================
   */

  function toggle(id: number) {
    setSelected((old) =>
      old.includes(id)
        ? old.filter((x) => x !== id)
        : [...old, id]
    );
  }

  /*
   * =========================================================
   * SELECT SEMUA
   * =========================================================
   */

  function toggleAll() {
    if (selected.length === data.length) {
      setSelected([]);
    } else {
      setSelected(
        data.map((item) => Number(item.id))
      );
    }
  }

  /*
   * =========================================================
   * CETAK BARCODE
   * =========================================================
   */

  function cetakBarcode() {
    if (selected.length === 0) {
      alert("Pilih minimal satu barang");
      return;
    }

    const ids = selected.join(",");

    router.push(
      `/master-barang/barcode?ids=${ids}`
    );
  }

  /*
   * =========================================================
   * CETAK BARCODE SATU BARANG
   * =========================================================
   */

  function cetakBarcodeSatu(id: number) {
    router.push(
      `/master-barang/barcode?ids=${id}`
    );
  }

  /*
   * =========================================================
   * FORMAT HISTORY
   * =========================================================
   */

  function getHistoryText(item: any) {
    if (
      !item?.deleteUsage ||
      !Array.isArray(item.deleteUsage)
    ) {
      return "";
    }

    return item.deleteUsage
      .map((usage: any) => {
        const label =
          usage?.label || "Data lain";

        const count =
          Number(usage?.count || 0);

        return `${label}: ${count}`;
      })
      .join("\n");
  }

  /*
   * =========================================================
   * AKTIFKAN BARANG
   * =========================================================
   *
   * Hanya mengubah:
   *
   * Barang.active = true
   *
   * Tidak menyentuh:
   * - stock
   * - harga
   * - histori
   * - BOM
   * - recipe
   * - POS
   * - transfer
   * - purchase
   * - relasi lainnya
   */

  async function aktifkanBarang(id: number) {
    if (
      activatingId !== null ||
      deletingId !== null
    ) {
      return;
    }

    const item = data.find(
      (barang) =>
        Number(barang.id) === Number(id)
    );

    if (!item) {
      alert("Data barang tidak ditemukan.");
      return;
    }

    if (item.active === true) {
      return;
    }

    const namaBarang =
      `${item.code ?? ""} - ${item.name ?? ""}`;

    const ok = confirm(
      `Barang berikut saat ini NONAKTIF:\n\n` +
        `${namaBarang}\n\n` +
        `Aktifkan kembali barang ini?\n\n` +
        `Data stock dan histori tidak akan diubah.`
    );

    if (!ok) {
      return;
    }

    try {
      setActivatingId(id);

      const res = await fetch(
        `/api/master/barang?id=${encodeURIComponent(
          id
        )}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            active: true,
          }),
          cache: "no-store",
        }
      );

      let json: any = null;

      try {
        json = await res.json();
      } catch {
        json = null;
      }

      console.log(
        "AKTIFKAN MASTER BARANG:",
        {
          status: res.status,
          response: json,
        }
      );

      if (
        !res.ok ||
        !json?.success
      ) {
        alert(
          json?.message ||
            "Barang gagal diaktifkan."
        );

        return;
      }

      alert(
        json.message ||
          `Barang "${namaBarang}" berhasil diaktifkan kembali.`
      );

      /*
       * Jika sebelumnya dipilih,
       * keluarkan dari selected.
       */

      setSelected((old) =>
        old.filter(
          (selectedId) =>
            Number(selectedId) !==
            Number(id)
        )
      );

      await reload();
    } catch (error) {
      console.error(
        "AKTIFKAN MASTER BARANG ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat mengaktifkan barang. Silakan coba lagi."
      );
    } finally {
      setActivatingId(null);
    }
  }

  /*
   * =========================================================
   * NONAKTIFKAN BARANG
   * =========================================================
   *
   * Disediakan supaya status bisa dikelola dari tabel.
   *
   * Tidak menghapus data.
   */

  async function nonaktifkanBarang(id: number) {
    if (
      activatingId !== null ||
      deletingId !== null
    ) {
      return;
    }

    const item = data.find(
      (barang) =>
        Number(barang.id) === Number(id)
    );

    if (!item) {
      alert("Data barang tidak ditemukan.");
      return;
    }

    if (item.active === false) {
      return;
    }

    const namaBarang =
      `${item.code ?? ""} - ${item.name ?? ""}`;

    const ok = confirm(
      `Nonaktifkan barang berikut?\n\n` +
        `${namaBarang}\n\n` +
        `Barang tidak akan dihapus.\n` +
        `Stock dan histori tetap aman.`
    );

    if (!ok) {
      return;
    }

    try {
      setActivatingId(id);

      const res = await fetch(
        `/api/master/barang?id=${encodeURIComponent(
          id
        )}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            active: false,
          }),
          cache: "no-store",
        }
      );

      let json: any = null;

      try {
        json = await res.json();
      } catch {
        json = null;
      }

      if (
        !res.ok ||
        !json?.success
      ) {
        alert(
          json?.message ||
            "Barang gagal dinonaktifkan."
        );

        return;
      }

      alert(
        json.message ||
          `Barang "${namaBarang}" berhasil dinonaktifkan.`
      );

      setSelected((old) =>
        old.filter(
          (selectedId) =>
            Number(selectedId) !==
            Number(id)
        )
      );

      await reload();
    } catch (error) {
      console.error(
        "NONAKTIFKAN MASTER BARANG ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menonaktifkan barang."
      );
    } finally {
      setActivatingId(null);
    }
  }

  /*
   * =========================================================
   * HAPUS BARANG
   * =========================================================
   */

  async function hapus(id: number) {
    if (deletingId !== null) {
      return;
    }

    const item = data.find(
      (barang) =>
        Number(barang.id) === Number(id)
    );

    if (!item) {
      alert("Data barang tidak ditemukan.");
      return;
    }

    if (item.canDelete === false) {
      const historyText =
        getHistoryText(item);

      if (item.hasStock) {
        alert(
          `Barang "${item.code} - ${item.name}" tidak dapat dihapus.\n\n` +
            `${
              item.deleteReason ||
              "Barang masih memiliki stock."
            }`
        );

        return;
      }

      alert(
        `Barang "${item.code} - ${item.name}" tidak dapat dihapus.\n\n` +
          `${
            item.deleteReason ||
            "Barang sudah memiliki history."
          }` +
          (historyText
            ? `\n\nDigunakan pada:\n${historyText}`
            : "")
      );

      return;
    }

    const namaBarang =
      `${item.code ?? ""} - ${item.name ?? ""}`;

    const ok = confirm(
      `Barang ini belum memiliki history dan stock kosong.\n\n` +
        `${namaBarang}\n\n` +
        `Barang aman untuk dihapus.\n\n` +
        `Apakah Anda yakin ingin menghapus barang ini?`
    );

    if (!ok) {
      return;
    }

    try {
      setDeletingId(id);

      const res = await fetch(
        `/api/master/barang?id=${encodeURIComponent(
          id
        )}`,
        {
          method: "DELETE",
          cache: "no-store",
        }
      );

      let json: any = null;

      try {
        json = await res.json();
      } catch {
        json = null;
      }

      console.log(
        "DELETE MASTER BARANG:",
        {
          status: res.status,
          response: json,
        }
      );

      if (
        !res.ok ||
        !json?.success
      ) {
        if (
          json?.hasHistory ||
          (
            json?.usedIn &&
            Array.isArray(json.usedIn) &&
            json.usedIn.length > 0
          )
        ) {
          const usageDetail =
            Array.isArray(json.usedIn)
              ? json.usedIn
                  .map((usage: any) => {
                    const label =
                      usage?.label ??
                      "Data lain";

                    const count =
                      Number(
                        usage?.count ?? 0
                      );

                    return `- ${label}: ${count}`;
                  })
                  .join("\n")
              : "";

          alert(
            `${json.message || "Barang tidak dapat dihapus."}` +
              (usageDetail
                ? `\n\nDigunakan pada:\n${usageDetail}`
                : "")
          );

          return;
        }

        if (json?.hasStock) {
          alert(
            json.message ||
              "Barang masih memiliki stock."
          );

          return;
        }

        alert(
          json?.message ||
            "Barang tidak dapat dihapus."
        );

        return;
      }

      alert(
        json.message ||
          "Master barang berhasil dihapus."
      );

      setSelected((old) =>
        old.filter(
          (selectedId) =>
            Number(selectedId) !==
            Number(id)
        )
      );

      await reload();
    } catch (error) {
      console.error(
        "DELETE MASTER BARANG ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menghapus barang. Silakan coba lagi."
      );
    } finally {
      setDeletingId(null);
    }
  }

  /*
   * =========================================================
   * RENDER
   * =========================================================
   */

  return (
    <div>
      {/* =====================================================
          TOOLBAR
      ===================================================== */}

      <div
        className="
          flex
          flex-col
          gap-3
          px-5
          py-4
          md:flex-row
          md:items-center
          md:justify-between
        "
      >
        <div className="text-sm text-gray-500">
          Total Barang{" "}
          <span className="font-semibold text-[#281D30]">
            {data.length}
          </span>
        </div>

        <button
          type="button"
          onClick={cetakBarcode}
          disabled={selected.length === 0}
          className="
            inline-flex
            items-center
            justify-center
            gap-2
            rounded-xl
            border
            border-[var(--erp-tone-ddd9e1)]
            bg-card
            px-4
            py-2.5
            text-sm
            font-semibold
            text-[var(--erp-legacy-7a4e73)]
            shadow-sm
            transition
            hover:border-[var(--erp-tone-7a4e73)]
            hover:bg-[var(--erp-panel-tone-f7f6f7)]
            disabled:cursor-not-allowed
            disabled:opacity-40
          "
        >
          <Printer size={16} />

          Cetak Barcode

          {selected.length > 0 && (
            <span
              className="
                rounded-full
                bg-[var(--erp-panel-tone-efedf0)]
                px-2
                py-0.5
                text-xs
                text-[var(--erp-legacy-7a4e73)]
              "
            >
              {selected.length}
            </span>
          )}
        </button>
      </div>

      {/* =====================================================
          INFO STATUS
      ===================================================== */}

      <div
        className="
          grid
          grid-cols-1
          gap-3
          border-y
          border-[var(--erp-tone-e9e7ea)]
          bg-[#FBFBFB]
          px-5
          py-4
          md:grid-cols-3
        "
      >
        {/* AMAN */}

        <div
          className="
            flex
            items-start
            gap-3
            rounded-xl
            border
            border-emerald-100
            bg-emerald-50
            p-3
          "
        >
          <div
            className="
              flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center
              rounded-lg
              bg-emerald-100
              text-emerald-700
            "
          >
            <ShieldCheck size={18} />
          </div>

          <div>
            <div className="text-sm font-semibold text-emerald-800">
              Aman Dihapus
            </div>

            <div className="mt-0.5 text-xs text-emerald-700">
              Belum memiliki history dan stock
              kosong.
            </div>
          </div>
        </div>

        {/* HISTORY */}

        <div
          className="
            flex
            items-start
            gap-3
            rounded-xl
            border
            border-red-100
            bg-red-50
            p-3
          "
        >
          <div
            className="
              flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center
              rounded-lg
              bg-red-100
              text-red-700
            "
          >
            <History size={18} />
          </div>

          <div>
            <div className="text-sm font-semibold text-red-800">
              Sudah Ada History
            </div>

            <div className="mt-0.5 text-xs text-red-700">
              Tidak dapat dihapus karena sudah
              digunakan.
            </div>
          </div>
        </div>

        {/* STATUS AKTIF */}

        <div
          className="
            flex
            items-start
            gap-3
            rounded-xl
            border
            border-blue-100
            bg-blue-50
            p-3
          "
        >
          <div
            className="
              flex
              h-9
              w-9
              shrink-0
              items-center
              justify-center
              rounded-lg
              bg-blue-100
              text-blue-700
            "
          >
            <Power size={18} />
          </div>

          <div>
            <div className="text-sm font-semibold text-blue-800">
              Status Barang
            </div>

            <div className="mt-0.5 text-xs text-blue-700">
              Barang nonaktif tetap tersimpan dan
              dapat diaktifkan kembali.
            </div>
          </div>
        </div>
      </div>

      {/* =====================================================
          TABLE
      ===================================================== */}

      <div className="overflow-x-auto">
        <table className="min-w-[1600px] w-full text-sm">
          <thead className="bg-[var(--erp-panel-tone-f7f6f7)]">
            <tr className="border-b border-[var(--erp-tone-e9e7ea)]">

              {/* CHECKBOX */}

              <th className="px-5 py-4 text-center font-semibold text-[#473B50]">
                <input
                  type="checkbox"
                  checked={
                    data.length > 0 &&
                    selected.length ===
                      data.length
                  }
                  onChange={toggleAll}
                  className="h-4 w-4 accent-[var(--erp-legacy-7a4e73)]"
                />
              </th>

              {/* KODE */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Kode
              </th>

              {/* BARCODE */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Barcode
              </th>

              {/* NAMA */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Nama
              </th>

              {/* STATUS AKTIF */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Status
              </th>

              {/* STATUS DELETE */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Status Data
              </th>

              {/* KATEGORI */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Kategori
              </th>

              {/* SATUAN TRANSAKSI */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Satuan Transaksi
              </th>

              {/* SATUAN DASAR */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Satuan Dasar
              </th>

              {/* KONVERSI */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Konversi
              </th>

              {/* SUMBER */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Sumber
              </th>

              {/* OUTLET */}

              <th className="px-5 py-4 text-left font-semibold text-[#473B50]">
                Outlet
              </th>

              {/* STOCK */}

              <th className="px-5 py-4 text-right font-semibold text-[#473B50]">
                Stock
              </th>

              {/* HARGA BELI */}

              <th className="px-5 py-4 text-right font-semibold text-[#473B50]">
                Harga Beli
              </th>

              {/* AKSI */}

              <th className="px-5 py-4 text-center font-semibold text-[#473B50]">
                Aksi
              </th>
            </tr>
          </thead>

          <tbody>
            {data.length === 0 && (
              <tr>
                <td
                  colSpan={16}
                  className="
                    px-5
                    py-14
                    text-center
                    text-gray-400
                  "
                >
                  Tidak ada data barang
                </td>
              </tr>
            )}

            {data.map((item) => {
              const itemId =
                Number(item.id);

              const isOutlet =
                item.source === "OUTLET";

              const isDeleting =
                deletingId === itemId;

              const isActivating =
                activatingId === itemId;

              /*
               * =================================================
               * STATUS AKTIF
               * =================================================
               */

              const isActive =
                item.active !== false;

              /*
               * =================================================
               * DELETE STATUS
               * =================================================
               */

              const canDelete =
                item.canDelete === true;

              const hasHistory =
                item.hasHistory === true;

              const hasStock =
                item.hasStock === true;

              const conversionRate =
                Number(
                  item.conversionRate ?? 1
                ) || 1;

              const baseUnit =
                item.baseUnit ||
                item.unit ||
                "-";

              return (
                <tr
                  key={item.id}
                  className={`
                    border-b
                    border-[var(--erp-tone-f0eef1)]
                    transition

                    ${
                      isActive
                        ? "hover:bg-[#FBFBFB]"
                        : "bg-slate-50 hover:bg-slate-100"
                    }

                    ${
                      selected.includes(
                        itemId
                      )
                        ? "bg-[var(--erp-panel-tone-f4f2f5)]"
                        : ""
                    }

                    ${
                      isDeleting ||
                      isActivating
                        ? "opacity-60"
                        : ""
                    }
                  `}
                >
                  {/* CHECKBOX */}

                  <td className="px-5 py-4 text-center">
                    <input
                      type="checkbox"
                      checked={selected.includes(
                        itemId
                      )}
                      onChange={() =>
                        toggle(itemId)
                      }
                      disabled={
                        isDeleting ||
                        isActivating
                      }
                      className="h-4 w-4 accent-[var(--erp-legacy-7a4e73)]"
                    />
                  </td>

                  {/* KODE */}

                  <td className="px-5 py-4 font-medium text-[#281D30]">
                    {item.code}
                  </td>

                  {/* BARCODE */}

                  <td className="px-5 py-4 text-gray-500">
                    {item.barcode || "-"}
                  </td>

                  {/* NAMA */}

                  <td className="px-5 py-4">
                    <div
                      className={`font-semibold ${
                        isActive
                          ? "text-[#281D30]"
                          : "text-slate-500"
                      }`}
                    >
                      {item.name}
                    </div>

                    {!isActive && (
                      <div className="mt-1 text-[11px] font-medium text-slate-400">
                        Barang tidak aktif
                      </div>
                    )}
                  </td>

                  {/* =================================================
                      STATUS AKTIF
                  ================================================= */}

                  <td className="px-5 py-4">
                    {isActive ? (
                      <span
                        className="
                          inline-flex
                          items-center
                          gap-1.5
                          rounded-full
                          border
                          border-emerald-200
                          bg-emerald-50
                          px-3
                          py-1.5
                          text-xs
                          font-bold
                          text-emerald-700
                        "
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        AKTIF
                      </span>
                    ) : (
                      <span
                        className="
                          inline-flex
                          items-center
                          gap-1.5
                          rounded-full
                          border
                          border-slate-200
                          bg-slate-100
                          px-3
                          py-1.5
                          text-xs
                          font-bold
                          text-slate-500
                        "
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                        NONAKTIF
                      </span>
                    )}
                  </td>

                  {/* =================================================
                      STATUS DATA
                  ================================================= */}

                  <td className="px-5 py-4">
                    {canDelete ? (
                      <div className="flex flex-col gap-1">
                        <span
                          className="
                            inline-flex
                            w-fit
                            items-center
                            gap-1.5
                            rounded-full
                            bg-emerald-100
                            px-2.5
                            py-1
                            text-xs
                            font-bold
                            text-emerald-700
                          "
                        >
                          <ShieldCheck size={13} />

                          AMAN DIHAPUS
                        </span>

                        <span className="text-[11px] text-emerald-600">
                          Belum ada history
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <span
                          className="
                            inline-flex
                            w-fit
                            items-center
                            gap-1.5
                            rounded-full
                            bg-red-100
                            px-2.5
                            py-1
                            text-xs
                            font-bold
                            text-red-700
                          "
                        >
                          <ShieldAlert size={13} />

                          SUDAH ADA HISTORY
                        </span>

                        <span className="max-w-[220px] text-[11px] leading-4 text-red-600">
                          {hasStock
                            ? "Stock masih tersedia"
                            : hasHistory
                            ? "Sudah digunakan"
                            : "Tidak dapat dihapus"}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* KATEGORI */}

                  <td className="px-5 py-4 text-gray-600">
                    {typeof item.category ===
                    "object"
                      ? item.category?.name
                      : item.category || "-"}
                  </td>

                  {/* SATUAN TRANSAKSI */}

                  <td className="px-5 py-4 text-gray-600">
                    {item.unit || "-"}
                  </td>

                  {/* SATUAN DASAR */}

                  <td className="px-5 py-4">
                    <span className="font-semibold text-[#473B50]">
                      {baseUnit}
                    </span>
                  </td>

                  {/* KONVERSI */}

                  <td className="px-5 py-4 text-gray-600">
                    1{" "}
                    {item.unit ||
                      "Satuan"}{" "}
                    ={" "}
                    <span className="font-semibold text-[#281D30]">
                      {conversionRate.toLocaleString(
                        "id-ID"
                      )}
                    </span>{" "}
                    {baseUnit}
                  </td>

                  {/* SUMBER */}

                  <td className="px-5 py-4">
                    {isOutlet ? (
                      <span
                        className="
                          inline-flex
                          items-center
                          gap-1.5
                          rounded-full
                          bg-[#FFF4E5]
                          px-2.5
                          py-1
                          text-xs
                          font-semibold
                          text-[#A86400]
                        "
                      >
                        <Store size={13} />

                        Outlet
                      </span>
                    ) : (
                      <span
                        className="
                          inline-flex
                          items-center
                          gap-1.5
                          rounded-full
                          bg-[var(--erp-panel-tone-efedf0)]
                          px-2.5
                          py-1
                          text-xs
                          font-semibold
                          text-[var(--erp-legacy-7a4e73)]
                        "
                      >
                        <Warehouse size={13} />

                        Pusat
                      </span>
                    )}
                  </td>

                  {/* OUTLET */}

                  <td className="px-5 py-4 text-gray-600">
                    {item.outlet?.name ||
                      "-"}
                  </td>

                  {/* STOCK */}

                  <td className="px-5 py-4 text-right">
                    <span
                      className={`
                        inline-flex
                        min-w-[60px]
                        justify-center
                        rounded-lg
                        px-2.5
                        py-1
                        font-semibold

                        ${
                          isActive
                            ? "bg-[var(--erp-panel-tone-efedf0)] text-[#473B50]"
                            : "bg-slate-100 text-slate-400"
                        }
                      `}
                    >
                      {item.stock ?? 0}{" "}
                      {item.unit || ""}
                    </span>
                  </td>

                  {/* HARGA BELI */}

                  <td className="px-5 py-4 text-right text-gray-600">
                    Rp{" "}
                    {Number(
                      item.purchasePrice ??
                        0
                    ).toLocaleString(
                      "id-ID"
                    )}
                  </td>

                  {/* =================================================
                      AKSI
                  ================================================= */}

                  <td className="px-5 py-4">
                    <div
                      className="
                        flex
                        items-center
                        justify-center
                        gap-2
                      "
                    >
                      {/* BARCODE */}

                      <button
                        type="button"
                        title="Cetak Barcode"
                        onClick={() =>
                          cetakBarcodeSatu(
                            itemId
                          )
                        }
                        disabled={
                          isDeleting ||
                          isActivating
                        }
                        className="
                          inline-flex
                          h-9
                          w-9
                          items-center
                          justify-center
                          rounded-lg
                          border
                          border-[var(--erp-tone-ddd9e1)]
                          bg-card
                          text-[var(--erp-legacy-7a4e73)]
                          transition
                          hover:border-[var(--erp-tone-7a4e73)]
                          hover:bg-[var(--erp-panel-tone-efedf0)]
                          disabled:cursor-not-allowed
                          disabled:opacity-40
                        "
                      >
                        <Barcode
                          size={17}
                        />
                      </button>

                      {/* EDIT - MODAL TANPA PINDAH HALAMAN */}
                      <button
                        type="button"
                        title="Edit Barang"
                        onClick={() => bukaEditBarang(itemId)}
                        disabled={isDeleting || isActivating}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--erp-tone-ddd9e1)] bg-card text-[var(--erp-legacy-7a4e73)] shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--erp-tone-7a4e73)] hover:bg-[var(--erp-panel-tone-efedf0)] hover:shadow-md disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Pencil size={16} />
                      </button>

                      {/* =================================================
                          AKTIFKAN / NONAKTIFKAN
                      ================================================= */}

                      {isActive ? (
                        <button
                          type="button"
                          title="Nonaktifkan Barang"
                          onClick={() =>
                            nonaktifkanBarang(
                              itemId
                            )
                          }
                          disabled={
                            isDeleting ||
                            isActivating
                          }
                          className="
                            inline-flex
                            h-9
                            w-9
                            items-center
                            justify-center
                            rounded-lg
                            border
                            border-amber-200
                            bg-amber-50
                            text-amber-600
                            transition
                            hover:border-amber-300
                            hover:bg-amber-100
                            disabled:cursor-not-allowed
                            disabled:opacity-40
                          "
                        >
                          {isActivating ? (
                            <Loader2
                              size={16}
                              className="animate-spin"
                            />
                          ) : (
                            <Power size={16} />
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Aktifkan Barang"
                          onClick={() =>
                            aktifkanBarang(
                              itemId
                            )
                          }
                          disabled={
                            isDeleting ||
                            isActivating
                          }
                          className="
                            inline-flex
                            h-9
                            w-9
                            items-center
                            justify-center
                            rounded-lg
                            border
                            border-emerald-200
                            bg-emerald-50
                            text-emerald-600
                            transition
                            hover:border-emerald-300
                            hover:bg-emerald-100
                            disabled:cursor-not-allowed
                            disabled:opacity-40
                          "
                        >
                          {isActivating ? (
                            <Loader2
                              size={16}
                              className="animate-spin"
                            />
                          ) : (
                            <RotateCcw
                              size={16}
                            />
                          )}
                        </button>
                      )}

                      {/* =================================================
                          DELETE
                      ================================================= */}

                      <button
                        type="button"
                        title={
                          isDeleting
                            ? "Menghapus..."
                            : canDelete
                            ? "Aman dihapus"
                            : item.deleteReason ||
                              "Barang sudah memiliki history"
                        }
                        onClick={() =>
                          hapus(itemId)
                        }
                        disabled={
                          isDeleting ||
                          isActivating
                        }
                        className={`
                          inline-flex
                          h-9
                          w-9
                          items-center
                          justify-center
                          rounded-lg
                          border
                          transition

                          ${
                            canDelete
                              ? "border-emerald-200 bg-emerald-50 text-emerald-600 hover:border-emerald-300 hover:bg-emerald-100"
                              : "border-red-100 bg-red-50 text-red-400 hover:border-red-200 hover:bg-red-100"
                          }

                          disabled:cursor-not-allowed
                          disabled:opacity-50
                        `}
                      >
                        {isDeleting ? (
                          <Loader2
                            size={16}
                            className="animate-spin"
                          />
                        ) : canDelete ? (
                          <Trash2
                            size={16}
                          />
                        ) : (
                          <ShieldAlert
                            size={16}
                          />
                        )}
                      </button>
                    </div>

                    {/* =================================================
                        KETERANGAN AKSI
                    ================================================= */}

                    <div className="mt-2 text-center">
                      {isActivating ? (
                        <span className="text-[10px] font-semibold text-[var(--erp-legacy-7a4e73)]">
                          Memproses...
                        </span>
                      ) : isActive ? (
                        <span className="text-[10px] font-semibold text-amber-600">
                          Nonaktifkan
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-emerald-600">
                          Aktifkan kembali
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editingId !== null && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget && !editSaving) { setEditingId(null); setEditForm(null); } }}>
          <section className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/70 bg-card shadow-[0_30px_100px_rgba(15,23,42,0.35)]">
            <header className="relative overflow-hidden bg-gradient-to-br from-[var(--erp-tone-1f1726)] via-[var(--erp-tone-31243b)] to-[var(--erp-tone-503b61)] px-6 py-5 text-white sm:px-8">
              <div className="absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-2xl border border-white/20 bg-white/10 p-3"><Package size={22} /></div>
                  <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-100">Master Data · Pusat</p><h2 className="mt-1 text-xl font-bold sm:text-2xl">Edit Barang</h2><p className="mt-1 text-sm text-emerald-50/80">Perbarui informasi barang tanpa meninggalkan halaman.</p></div>
                </div>
                <button type="button" onClick={() => { if (!editSaving) { setEditingId(null); setEditForm(null); } }} className="rounded-xl border border-white/20 bg-white/10 p-2 text-white transition hover:bg-white/20" aria-label="Tutup"><X size={19} /></button>
              </div>
            </header>
            <div className="overflow-y-auto p-5 sm:p-8">
              {editLoading || !editForm ? (
                <div className="flex min-h-64 flex-col items-center justify-center gap-3 text-slate-500"><Loader2 className="animate-spin text-emerald-700" size={30} /><p className="text-sm font-medium">Memuat detail barang...</p></div>
              ) : (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Kode Barang</span><input value={editForm.code} disabled className="w-full rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-500" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Barcode</span><input value={editForm.barcode} onChange={e => updateEdit("barcode", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" placeholder="Barcode barang" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Nama Barang</span><input value={editForm.name} onChange={e => updateEdit("name", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" placeholder="Nama barang" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Kategori</span><input value={editForm.category} onChange={e => updateEdit("category", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none transition focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" placeholder="Kategori barang" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Satuan Transaksi</span><input value={editForm.unit} onChange={e => updateEdit("unit", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" placeholder="Contoh: Dus" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Satuan Dasar</span><input value={editForm.baseUnit} onChange={e => updateEdit("baseUnit", e.target.value)} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" placeholder="Contoh: PCS" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Konversi</span><input type="number" min="0.01" step="0.01" value={editForm.conversionRate} onChange={e => updateEdit("conversionRate", Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Minimum Stock</span><input type="number" min="0" step="0.01" value={editForm.minimumStock} onChange={e => updateEdit("minimumStock", Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Harga Beli Manual / Dasar</span><input type="number" min="0" value={editForm.purchasePrice} onChange={e => updateEdit("purchasePrice", Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /><span className="block text-[11px] text-slate-400">Harga otomatis dari penerimaan terbaru tetap ditentukan oleh API Master Barang.</span></label>
                    <label className="space-y-1.5"><span className="text-xs font-bold uppercase tracking-wide text-slate-500">Harga Jual</span><input type="number" min="0" value={editForm.sellingPrice} onChange={e => updateEdit("sellingPrice", Number(e.target.value))} className="w-full rounded-xl border border-slate-200 bg-card px-4 py-3 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-600/10" /></label>
                  </div>
                  <label className="flex items-center gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-sm font-medium text-emerald-900"><input type="checkbox" checked={editForm.hasExpired} onChange={e => updateEdit("hasExpired", e.target.checked)} className="h-4 w-4 accent-emerald-700" />Barang memiliki tanggal expired</label>
                </div>
              )}
            </div>
            <footer className="flex flex-col-reverse gap-3 border-t border-slate-100 bg-slate-50/80 px-5 py-4 sm:flex-row sm:justify-end sm:px-8">
              <button type="button" disabled={editSaving} onClick={() => { setEditingId(null); setEditForm(null); }} className="rounded-xl border border-slate-200 bg-card px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50">Batal</button>
              <button type="button" disabled={editLoading || editSaving || !editForm} onClick={simpanEditBarang} className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[var(--erp-tone-31243b)] to-[var(--erp-tone-503b61)] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50">{editSaving ? <Loader2 size={17} className="animate-spin" /> : <Save size={17} />}{editSaving ? "Menyimpan..." : "Simpan Perubahan"}</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
}