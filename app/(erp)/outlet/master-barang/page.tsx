"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  Plus,
  Upload,
  Search,
  RefreshCw,
  Package,
  X,
  ChevronDown,
  Check,
  Boxes,
  Building2,
  CircleDollarSign,
  Database,
  Link2,
  Power,
  AlertCircle,
  Sparkles,
  Droplets,
} from "lucide-react";

type Outlet = {
  id: number;
  code: string;
  name: string;
};

type Barang = {
  id: number;
  code: string;
  barcode: string | null;
  name: string;
  category: string | null;
  brand: string | null;
  unit: string;
  baseUnit: string | null;
  conversionRate: number;
  minimumStock: number;
  purchasePrice?: number | null;
  active?: boolean;
  source?: "CENTRAL" | "OUTLET";
};

type OutletStock = {
  id?: number;
  stock?: number | null;
  minimumStock?: number | null;
  averageCost?: number | null;
};

type OutletBarang = {
  id: number;
  outletBarangId?: number | null;
  barangId?: number | null;
  harga: number | null;
  aktif: boolean;
  outlet?: Outlet | null;
  barang: Barang;
  outletStock?: OutletStock | null;
  hargaTerakhir?: number | null;
  hargaDefault?: number | null;
  hargaSource?:
    | "OUTLET_PURCHASE_TERAKHIR"
    | "OUTLET_MASTER"
    | "CENTRAL_PURCHASE_PRICE"
    | "NONE";
  hargaTerakhirTanggal?: string | null;
  hargaTerakhirPurchase?: string | null;
  hargaTerakhirPurchaseId?: number | null;
};

type User = {
  role: string;
  outletId: number | null;
};

type FormState = {
  outletId: string;
  barangIds: string[];
  harga: string;
};

type AirROFormState = {
  outletId: string;
  barangId: number | null;
  barangName: string;
  currentStock: number;
  unit: string;
  qty: string;
};

function formatNumber(value: number | null | undefined) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) {
    return "0";
  }

  return number.toLocaleString("id-ID", {
    maximumFractionDigits: 4,
  });
}

function formatCurrency(value: number | null | undefined) {
  const number = Number(value ?? 0);

  if (!Number.isFinite(number)) {
    return "Rp 0";
  }

  return `Rp ${number.toLocaleString("id-ID")}`;
}

function normalizeBarang(raw: any): Barang | null {
  if (!raw?.id) {
    return null;
  }

  const id = Number(raw.id);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  if (raw.source && raw.source !== "CENTRAL") {
    return null;
  }

  return {
    id,
    code: String(raw.code ?? ""),
    barcode:
      raw.barcode == null
        ? null
        : String(raw.barcode),
    name: String(raw.name ?? ""),
    category:
      raw.category == null
        ? null
        : String(raw.category),
    brand:
      raw.brand == null
        ? null
        : String(raw.brand),
    unit: String(raw.unit ?? ""),
    baseUnit:
      raw.baseUnit == null
        ? null
        : String(raw.baseUnit),
    conversionRate:
      Number(raw.conversionRate) > 0
        ? Number(raw.conversionRate)
        : 1,
    minimumStock:
      Number(raw.minimumStock) || 0,
    purchasePrice:
      raw.purchasePrice == null
        ? null
        : Number(raw.purchasePrice),
    active: raw.active === false ? false : true,
    source: "CENTRAL",
  };
}

function normalizeOutlet(raw: any): Outlet | null {
  if (!raw?.id) {
    return null;
  }

  const id = Number(raw.id);

  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }

  return {
    id,
    code: String(raw.code ?? ""),
    name: String(raw.name ?? ""),
  };
}

function normalizeOutletBarang(
  row: any
): OutletBarang | null {
  if (!row) {
    return null;
  }

  const rawBarang = row?.barang ?? row;

  const barang = normalizeBarang(rawBarang);

  if (!barang) {
    return null;
  }

  const outlet = normalizeOutlet(row?.outlet);

  const outletBarangId =
    row?.outletBarangId != null
      ? Number(row.outletBarangId)
      : row?.outletBarang?.id != null
        ? Number(row.outletBarang.id)
        : outlet
          ? Number(row.id)
          : null;

  return {
    id:
      Number(row?.id) > 0
        ? Number(row.id)
        : barang.id,

    outletBarangId:
      Number.isInteger(outletBarangId) &&
      Number(outletBarangId) > 0
        ? Number(outletBarangId)
        : null,

    barangId: barang.id,

    harga:
      row?.harga == null
        ? null
        : Number(row.harga),

    aktif:
      row?.aktif === false
        ? false
        : true,

    outlet,

    barang,

    outletStock:
      row?.outletStock ?? null,

    hargaTerakhir:
      row?.hargaTerakhir == null
        ? null
        : Number(row.hargaTerakhir),

    hargaDefault:
      row?.hargaDefault == null
        ? null
        : Number(row.hargaDefault),

    hargaSource:
      row?.hargaSource || "NONE",

    hargaTerakhirTanggal:
      row?.hargaTerakhirTanggal ?? null,

    hargaTerakhirPurchase:
      row?.hargaTerakhirPurchase ?? null,

    hargaTerakhirPurchaseId:
      row?.hargaTerakhirPurchaseId == null
        ? null
        : Number(row.hargaTerakhirPurchaseId),
  };
}

function isAirRO(barang: Barang | null | undefined) {
  if (!barang) {
    return false;
  }

  return (
    String(barang.name ?? "")
      .trim()
      .toLowerCase() === "air ro"
  );
}

export default function OutletMasterBarangPage() {
  const [data, setData] = useState<OutletBarang[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [user, setUser] = useState<User | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [outletId, setOutletId] = useState("");

  const [showForm, setShowForm] = useState(false);

  const [centralBarang, setCentralBarang] =
    useState<Barang[]>([]);
  const [loadingCentral, setLoadingCentral] =
    useState(false);
  const [centralSearch, setCentralSearch] =
    useState("");

  const [form, setForm] = useState<FormState>({
    outletId: "",
    barangIds: [],
    harga: "",
  });

  const [showAirROForm, setShowAirROForm] =
    useState(false);

  const [airROForm, setAirROForm] =
    useState<AirROFormState>({
      outletId: "",
      barangId: null,
      barangName: "Air RO",
      currentStock: 0,
      unit: "ml",
      qty: "",
    });

  const [savingAirRO, setSavingAirRO] =
    useState(false);

  useEffect(() => {
    void loadUser();
    void loadOutlets();
  }, []);

  useEffect(() => {
    if (user) {
      void loadData();
    }
  }, [search, outletId, user]);

  useEffect(() => {
    if (showForm) {
      void loadCentralBarang();
    }
  }, [showForm]);

  async function loadUser() {
    try {
      const res = await fetch("/api/me", {
        cache: "no-store",
      });

      const json = await res.json();

      if (!res.ok || !json?.user) {
        return;
      }

      const currentUser: User = {
        role: String(json.user.role ?? ""),
        outletId:
          json.user.outletId == null
            ? null
            : Number(json.user.outletId),
      };

      setUser(currentUser);

      if (
        currentUser.role === "OUTLET_ADMIN" &&
        currentUser.outletId
      ) {
        const id = String(currentUser.outletId);

        setOutletId(id);

        setForm((prev) => ({
          ...prev,
          outletId: id,
        }));
      }
    } catch (error) {
      console.error(
        "Gagal mengambil user:",
        error
      );
    }
  }

  async function loadOutlets() {
    try {
      const res = await fetch("/api/outlet", {
        cache: "no-store",
      });

      const json = await res.json();

      if (res.ok && json.success) {
        setOutlets(
          Array.isArray(json.data)
            ? json.data
                .map((item: any) =>
                  normalizeOutlet(item)
                )
                .filter(
                  (
                    item: Outlet | null
                  ): item is Outlet =>
                    Boolean(item)
                )
            : []
        );
      }
    } catch (error) {
      console.error(
        "Gagal mengambil outlet:",
        error
      );
    }
  }

  async function loadData() {
    if (!user) {
      return;
    }

    setLoading(true);

    try {
      const params = new URLSearchParams();

      if (search.trim()) {
        params.set(
          "search",
          search.trim()
        );
      }

      const effectiveOutletId =
        user.role === "OUTLET_ADMIN"
          ? user.outletId
          : outletId
            ? Number(outletId)
            : null;

      if (effectiveOutletId) {
        params.set(
          "outletId",
          String(effectiveOutletId)
        );
      }

      const query = params.toString();

      const res = await fetch(
        `/api/outlet/master-barang${
          query ? `?${query}` : ""
        }`,
        {
          cache: "no-store",
        }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        setData([]);
        return;
      }

      const rows = Array.isArray(json.data)
        ? json.data
        : [];

      const normalized: OutletBarang[] = [];

      for (const row of rows) {
        const hasOutletMaster =
          effectiveOutletId != null
            ? Number(row?.outletBarangId) > 0 ||
              row?.terdaftarDiOutlet === true
            : (Array.isArray(
                  row?.outletMappings
                ) &&
                  row.outletMappings.length >
                    0) ||
              Number(row?.outletBarangId) > 0 ||
              row?.terdaftarDiOutlet === true;

        if (!hasOutletMaster) {
          continue;
        }

        const item =
          normalizeOutletBarang(row);

        if (!item) {
          continue;
        }

        if (
          !item.outlet &&
          effectiveOutletId != null
        ) {
          const selectedOutlet =
            outlets.find(
              (outlet) =>
                Number(outlet.id) ===
                Number(effectiveOutletId)
            ) ?? null;

          if (selectedOutlet) {
            item.outlet =
              selectedOutlet;
          }
        }

        if (
          user.role === "OUTLET_ADMIN" &&
          user.outletId != null &&
          effectiveOutletId != null &&
          Number(effectiveOutletId) !==
            Number(user.outletId)
        ) {
          continue;
        }

        normalized.push(item);
      }

      const unique = new Map<
        string,
        OutletBarang
      >();

      for (const item of normalized) {
        const key =
          effectiveOutletId != null
            ? `${item.barang.id}-${effectiveOutletId}`
            : `${item.barang.id}-mapped`;

        if (!unique.has(key)) {
          unique.set(key, item);
        }
      }

      setData(
        Array.from(unique.values())
      );
    } catch (error) {
      console.error(
        "Gagal mengambil master barang:",
        error
      );

      setData([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadCentralBarang(
    searchValue = "",
    selectedOutletOverride?: string
  ) {
    setLoadingCentral(true);

    try {
      const params = new URLSearchParams();

      params.set(
        "mode",
        "central"
      );

      const cleanSearch =
        searchValue.trim();

      if (cleanSearch) {
        params.set(
          "search",
          cleanSearch
        );
      }

      const selectedOutlet =
        user?.role === "OUTLET_ADMIN"
          ? user.outletId
          : selectedOutletOverride ||
            form.outletId ||
            outletId;

      if (selectedOutlet) {
        params.set(
          "outletId",
          String(selectedOutlet)
        );
      }

      const query = params.toString();

      const res = await fetch(
        `/api/outlet/master-barang${
          query ? `?${query}` : ""
        }`,
        {
          cache: "no-store",
        }
      );

      const json = await res.json();

      if (!res.ok || !json.success) {
        setCentralBarang([]);
        return;
      }

      const rows = Array.isArray(json.data)
        ? json.data
        : [];

      const unique = new Map<
        number,
        Barang
      >();

      for (const row of rows) {
        const barang = normalizeBarang(
          row?.barang ?? row
        );

        if (!barang) {
          continue;
        }

        if (barang.active === false) {
          continue;
        }

        unique.set(
          barang.id,
          barang
        );
      }

      setCentralBarang(
        Array.from(unique.values())
      );
    } catch (error) {
      console.error(
        "Gagal mengambil Master Barang Central:",
        error
      );

      setCentralBarang([]);
    } finally {
      setLoadingCentral(false);
    }
  }

  function formatTanggalHarga(
    value?: string | null
  ) {
    if (!value) {
      return "";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    return date.toLocaleDateString(
      "id-ID",
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }
    );
  }

  function getDisplayPrice(
    item: OutletBarang
  ) {
    const hargaTerakhir = Number(
      item.hargaTerakhir
    );

    if (
      Number.isFinite(hargaTerakhir) &&
      hargaTerakhir > 0
    ) {
      return hargaTerakhir;
    }

    const hargaMaster = Number(
      item.harga
    );

    if (
      Number.isFinite(hargaMaster) &&
      hargaMaster > 0
    ) {
      return hargaMaster;
    }

    const hargaCentral = Number(
      item.barang.purchasePrice
    );

    if (
      Number.isFinite(hargaCentral) &&
      hargaCentral > 0
    ) {
      return hargaCentral;
    }

    return 0;
  }

  function getPriceSource(
    item: OutletBarang
  ) {
    const hargaTerakhir = Number(
      item.hargaTerakhir
    );

    if (
      Number.isFinite(hargaTerakhir) &&
      hargaTerakhir > 0
    ) {
      return "Harga terakhir pembelian";
    }

    const hargaMaster = Number(
      item.harga
    );

    if (
      Number.isFinite(hargaMaster) &&
      hargaMaster > 0
    ) {
      return "Harga master outlet";
    }

    const hargaCentral = Number(
      item.barang.purchasePrice
    );

    if (
      Number.isFinite(hargaCentral) &&
      hargaCentral > 0
    ) {
      return "Harga purchase central";
    }

    return "Belum ada harga";
  }

  function resetForm() {
    const selectedOutlet =
      user?.role === "OUTLET_ADMIN" &&
      user.outletId
        ? String(user.outletId)
        : outletId || "";

    setForm({
      outletId: selectedOutlet,
      barangIds: [],
      harga: "",
    });

    setCentralSearch("");
  }

  function openAddForm() {
    resetForm();
    setShowForm(true);
  }

  function toggleCentralBarang(
    barangId: number
  ) {
    const id = String(barangId);

    setForm((prev) => {
      const exists =
        prev.barangIds.includes(id);

      return {
        ...prev,
        barangIds: exists
          ? prev.barangIds.filter(
              (selectedId) =>
                selectedId !== id
            )
          : [
              ...prev.barangIds,
              id,
            ],
      };
    });
  }

  function selectAllFilteredCentral() {
    const visibleIds =
      filteredCentralBarang.map(
        (item) => String(item.id)
      );

    setForm((prev) => ({
      ...prev,
      barangIds: Array.from(
        new Set([
          ...prev.barangIds,
          ...visibleIds,
        ])
      ),
    }));
  }

  function clearSelectedCentral() {
    setForm((prev) => ({
      ...prev,
      barangIds: [],
    }));
  }

  function getSelectedCentralBarang() {
    if (
      form.barangIds.length === 0
    ) {
      return [];
    }

    const selectedIds = new Set(
      form.barangIds.map(String)
    );

    return centralBarang.filter(
      (item) =>
        selectedIds.has(
          String(item.id)
        )
    );
  }

  function openAirROForm(
    item: OutletBarang
  ) {
    if (!isAirRO(item.barang)) {
      return;
    }

    const effectiveOutletId =
      user?.role === "OUTLET_ADMIN"
        ? user.outletId
        : item.outlet?.id ??
          (outletId
            ? Number(outletId)
            : null);

    if (!effectiveOutletId) {
      alert(
        "Outlet tidak ditemukan. Pilih outlet terlebih dahulu."
      );
      return;
    }

    const currentStock = Number(
      item.outletStock?.stock ?? 0
    );

    setAirROForm({
      outletId: String(
        effectiveOutletId
      ),
      barangId: Number(
        item.barang.id
      ),
      barangName:
        item.barang.name,
      currentStock:
        Number.isFinite(
          currentStock
        )
          ? currentStock
          : 0,
      unit:
        item.barang.baseUnit ||
        item.barang.unit ||
        "ml",
      qty: "",
    });

    setShowAirROForm(true);
  }

  function closeAirROForm() {
    if (savingAirRO) {
      return;
    }

    setShowAirROForm(false);

    setAirROForm({
      outletId: "",
      barangId: null,
      barangName: "Air RO",
      currentStock: 0,
      unit: "ml",
      qty: "",
    });
  }

  async function handleAirROSubmit(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    if (savingAirRO) {
      return;
    }

    const selectedOutlet =
      user?.role === "OUTLET_ADMIN"
        ? user.outletId
        : Number(airROForm.outletId);

    if (!selectedOutlet) {
      alert(
        "Outlet tidak ditemukan."
      );
      return;
    }

    if (
      !airROForm.barangId ||
      !Number.isInteger(
        Number(airROForm.barangId)
      ) ||
      Number(airROForm.barangId) <= 0
    ) {
      alert(
        "Barang Air RO tidak valid."
      );
      return;
    }

    const qty = Number(
      airROForm.qty
    );

    if (
      !Number.isFinite(qty) ||
      qty <= 0
    ) {
      alert(
        "Jumlah stock Air RO harus lebih dari 0."
      );
      return;
    }

    const confirmed =
      window.confirm(
        `Tambah stock Air RO?\n\n` +
          `Stock saat ini: ${formatNumber(
            airROForm.currentStock
          )} ${airROForm.unit}\n` +
          `Penambahan: ${formatNumber(
            qty
          )} ${airROForm.unit}\n` +
          `Stock setelah input: ${formatNumber(
            airROForm.currentStock + qty
          )} ${airROForm.unit}`
      );

    if (!confirmed) {
      return;
    }

    setSavingAirRO(true);

    try {
      const payload = {
        action:
          "MANUAL_STOCK_AIR_RO",
        outletId: String(
          selectedOutlet
        ),
        barangId:
          Number(
            airROForm.barangId
          ),
        qty,
      };

      const res = await fetch(
        "/api/outlet/master-barang",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify(
            payload
          ),
        }
      );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        alert(
          json.message ||
            "Gagal menambahkan stock Air RO."
        );
        return;
      }

      alert(
        json.message ||
          `Stock Air RO berhasil ditambahkan ${formatNumber(
            qty
          )} ${airROForm.unit}.`
      );

      closeAirROForm();

      await loadData();
    } catch (error) {
      console.error(
        "MANUAL STOCK AIR RO ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat menambahkan stock Air RO."
      );
    } finally {
      setSavingAirRO(false);
    }
  }

  async function handleSubmit(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    const selectedOutlet =
      user?.role === "OUTLET_ADMIN"
        ? user.outletId
        : Number(form.outletId);

    if (!selectedOutlet) {
      alert(
        "Pilih outlet terlebih dahulu."
      );
      return;
    }

    const barangIds = Array.from(
      new Set(
        form.barangIds
          .map(Number)
          .filter(
            (id) =>
              Number.isInteger(id) &&
              id > 0
          )
      )
    );

    if (barangIds.length === 0) {
      alert(
        "Pilih minimal satu Master Barang Central."
      );
      return;
    }

    const harga =
      form.harga.trim() === ""
        ? 0
        : Number(form.harga);

    if (
      !Number.isFinite(harga) ||
      harga < 0
    ) {
      alert("Harga tidak valid.");
      return;
    }

    const selectedBarang =
      getSelectedCentralBarang();

    const selectedMap = new Map(
      selectedBarang.map(
        (item) => [
          Number(item.id),
          item,
        ]
      )
    );

    const validBarang =
      barangIds
        .map((id) =>
          selectedMap.get(id)
        )
        .filter(
          (
            item
          ): item is Barang =>
            Boolean(item)
        );

    if (
      validBarang.length !==
      barangIds.length
    ) {
      alert(
        "Sebagian Master Barang Central tidak ditemukan. Silakan pilih ulang."
      );
      return;
    }

    setSaving(true);

    try {
      /**
       * MULTI CONNECT
       *
       * Semua barang terpilih dikirim
       * satu per satu ke endpoint existing.
       *
       * Tidak membuat Barang baru.
       * Semua tetap menggunakan Barang Central.
       */
      const results: Array<{
        barang: Barang;
        success: boolean;
        message: string;
      }> = [];

      for (const item of validBarang) {
        try {
          const payload = {
            outletId: String(
              selectedOutlet
            ),
            barangId: item.id,
            harga,
            aktif: true,
          };

          const res = await fetch(
            "/api/outlet/master-barang",
            {
              method: "POST",
              headers: {
                "Content-Type":
                  "application/json",
              },
              body: JSON.stringify(
                payload
              ),
            }
          );

          const json =
            await res.json();

          if (
            !res.ok ||
            !json.success
          ) {
            results.push({
              barang: item,
              success: false,
              message:
                json.message ||
                "Gagal menghubungkan.",
            });

            continue;
          }

          results.push({
            barang: item,
            success: true,
            message:
              json.message ||
              "Berhasil dihubungkan.",
          });
        } catch (error) {
          console.error(
            `Gagal menghubungkan barang ${item.id}:`,
            error
          );

          results.push({
            barang: item,
            success: false,
            message:
              "Terjadi kesalahan saat menyimpan.",
          });
        }
      }

      const berhasil =
        results.filter(
          (item) => item.success
        );

      const gagal =
        results.filter(
          (item) => !item.success
        );

      if (
        berhasil.length === 0
      ) {
        alert(
          `Tidak ada barang yang berhasil dihubungkan.\n\n` +
            gagal
              .map(
                (item) =>
                  `• ${item.barang.name}: ${item.message}`
              )
              .join("\n")
        );

        return;
      }

      let message =
        `${berhasil.length} barang berhasil dihubungkan ke outlet.`;

      if (gagal.length > 0) {
        message +=
          `\n${gagal.length} barang gagal dihubungkan.\n\n` +
          gagal
            .map(
              (item) =>
                `• ${item.barang.name}: ${item.message}`
            )
            .join("\n");
      }

      alert(message);

      setShowForm(false);
      resetForm();

      await loadData();
    } catch (error) {
      console.error(
        "Gagal menyimpan master barang outlet:",
        error
      );

      alert(
        "Terjadi kesalahan saat menghubungkan Master Barang Central."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleImport(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file =
      e.target.files?.[0];

    if (!file) {
      return;
    }

    const selectedOutlet =
      user?.role === "OUTLET_ADMIN"
        ? user.outletId
        : form.outletId ||
          outletId;

    if (!selectedOutlet) {
      alert(
        "Pilih outlet terlebih dahulu."
      );

      e.target.value = "";
      return;
    }

    const confirmed =
      window.confirm(
        "Import Excel akan mengganti seluruh Master Barang Outlet untuk outlet yang dipilih.\n\n" +
          "Barang yang ADA di Excel akan menjadi Master Barang Outlet yang baru.\n" +
          "Barang yang TIDAK ADA di Excel akan dihapus dari Master Barang Outlet.\n\n" +
          "Data Barang Central dan stock outlet tidak akan dihapus/reset.\n\n" +
          "Lanjutkan?"
      );

    if (!confirmed) {
      e.target.value = "";
      return;
    }

    try {
      setLoading(true);

      const formData =
        new FormData();

      formData.append(
        "file",
        file
      );

      formData.append(
        "outletId",
        String(selectedOutlet)
      );

      const res =
        await fetch(
          "/api/outlet/master-barang/import",
          {
            method: "POST",
            body: formData,
          }
        );

      const json =
        await res.json();

      if (
        !res.ok ||
        !json.success
      ) {
        alert(
          json.message ||
            "Import barang outlet gagal.\n\nMaster Barang Outlet tidak diubah."
        );

        return;
      }

      const summary =
        json.summary || {};

      const total =
        Number(summary.total) || 0;

      const berhasil =
        Number(summary.berhasil) || 0;

      const dilewati =
        Number(summary.dilewati) || 0;

      const gagal =
        Number(summary.gagal) || 0;

      let message =
        "Import Master Barang Outlet berhasil.\n\n" +
        `Total data Excel: ${total}\n` +
        `Master Barang Outlet baru: ${berhasil}\n`;

      if (dilewati > 0) {
        message +=
          `Dilewati: ${dilewati}\n`;
      }

      if (gagal > 0) {
        message +=
          `Gagal: ${gagal}\n`;
      }

      message +=
        "\nMaster Barang Outlet sekarang mengikuti isi Excel.\n" +
        "Barang yang tidak ada di Excel sudah dihapus dari Master Barang Outlet.";

      alert(
        json.message ||
          message
      );

      await loadData();
    } catch (error) {
      console.error(
        "IMPORT BARANG OUTLET ERROR:",
        error
      );

      alert(
        "Terjadi kesalahan saat import Excel.\n\nMaster Barang Outlet tidak diubah jika proses API gagal."
      );
    } finally {
      setLoading(false);
      e.target.value = "";
    }
  }

  const filteredCentralBarang =
    useMemo(() => {
      const keyword =
        centralSearch
          .trim()
          .toLowerCase();

      if (!keyword) {
        return centralBarang;
      }

      return centralBarang.filter(
        (item) =>
          [
            item.code,
            item.barcode || "",
            item.name,
            item.category || "",
            item.brand || "",
          ].some((value) =>
            value
              .toLowerCase()
              .includes(keyword)
          )
      );
    }, [
      centralBarang,
      centralSearch,
    ]);

  const selectedCentralBarang =
    getSelectedCentralBarang();

  const stats = useMemo(() => {
    const total = data.length;

    const active =
      data.filter(
        (item) => item.aktif
      ).length;

    const inactive =
      data.filter(
        (item) => !item.aktif
      ).length;

    const baseUnitReady =
      data.filter(
        (item) =>
          Boolean(
            item.barang.baseUnit
          ) &&
          Number(
            item.barang
              .conversionRate
          ) > 0
      ).length;

    return {
      total,
      active,
      inactive,
      baseUnitReady,
    };
  }, [data]);

  return (
    <div className="min-h-screen bg-[var(--erp-panel-tone-f7f6f8)]">
      <div className="h-1.5 bg-gradient-to-r from-[var(--erp-tone-3a2e43)] via-[var(--erp-tone-765671)] to-[#A8C7B8]" />

      <div className="p-5 md:p-7 lg:p-8">
        <div className="mb-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="mb-3 flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--erp-tone-3a2e43)] text-white shadow-sm">
                  <Boxes size={18} />
                </div>

                <span className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--erp-arb-765671)]">
                  Outlet Catalog
                </span>
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-[var(--erp-arb-2c2433)]">
                Master Barang Outlet
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">
                Kelola barang yang
                tersedia di outlet
                dengan sumber Master
                Barang Central. Import
                Excel akan mengganti
                seluruh isi Master Barang
                Outlet sesuai isi Excel.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="group flex cursor-pointer items-center gap-2 rounded-xl border border-[#C9D9D1] bg-card px-4 py-2.5 text-sm font-semibold text-[var(--erp-arb-3a2e43)] shadow-sm transition hover:border-[var(--erp-tone-765671)] hover:bg-[#F4F8F5]">
                <Upload
                  size={17}
                  className="transition-transform group-hover:-translate-y-0.5"
                />

                {loading
                  ? "Mengimport..."
                  : "Import Excel"}

                <input
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  disabled={loading}
                  onChange={
                    handleImport
                  }
                />
              </label>

              <button
                type="button"
                onClick={
                  openAddForm
                }
                className="flex items-center gap-2 rounded-xl bg-[var(--erp-tone-3a2e43)] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--erp-tone-2c2334)] hover:shadow-md active:scale-[0.98]"
              >
                <Plus size={17} />
                Hubungkan Barang Central
              </button>
            </div>
          </div>
        </div>

        <div className="mb-6 overflow-hidden rounded-2xl border border-[var(--erp-tone-dfdbe3)] bg-card shadow-sm">
          <div className="flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-arb-3a2e43)]">
                <Database size={19} />
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-[var(--erp-arb-3a2e43)]">
                    Arsitektur Master Barang
                  </h2>

                  <span className="rounded-full bg-[var(--erp-panel-tone-eeecf0)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--erp-arb-765671)]">
                    Central Source
                  </span>
                </div>

                <p className="mt-1 text-xs leading-5 text-gray-500">
                  Data kode, nama,
                  satuan, satuan dasar,
                  dan konversi berasal
                  dari Master Barang
                  Central. Outlet hanya
                  menggunakan mapping
                  barang Central yang
                  dipilih untuk outlet.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-[var(--erp-panel-tone-f9f8f9)] px-4 py-3 text-xs text-gray-600">
              <Link2
                size={15}
                className="text-[var(--erp-arb-765671)]"
              />

              <span>
                <b className="text-[var(--erp-arb-3a2e43)]">
                  Barang Central
                </b>{" "}
                → Mapping Outlet
              </span>
            </div>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            icon={<Boxes size={19} />}
            label="Total Barang"
            value={stats.total}
            description="Barang Central yang tampil"
          />

          <StatCard
            icon={<Power size={19} />}
            label="Aktif"
            value={stats.active}
            description="Aktif pada outlet"
            tone="green"
          />

          <StatCard
            icon={<AlertCircle size={19} />}
            label="Nonaktif"
            value={stats.inactive}
            description="Mapping yang dinonaktifkan"
            tone="orange"
          />

          <StatCard
            icon={<Sparkles size={19} />}
            label="Base Unit Ready"
            value={stats.baseUnitReady}
            description="Siap untuk conversion"
            tone="blue"
          />
        </div>

        <div className="mb-5 rounded-2xl border border-gray-200 bg-card p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--erp-panel-tone-f3f1f4)] text-[var(--erp-arb-765671)]">
              <Search size={14} />
            </div>

            <span className="text-xs font-bold uppercase tracking-[0.12em] text-gray-500">
              Filter & Pencarian
            </span>
          </div>

          <div className="flex flex-col gap-3 lg:flex-row">
            {user?.role !==
              "OUTLET_ADMIN" && (
              <div className="relative min-w-[250px]">
                <Building2
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />

                <select
                  value={outletId}
                  onChange={(e) => {
                    const value =
                      e.target.value;

                    setOutletId(
                      value
                    );

                    setForm(
                      (prev) => ({
                        ...prev,
                        outletId:
                          value,
                        barangIds:
                          [],
                      })
                    );
                  }}
                  className="w-full appearance-none rounded-xl border border-gray-300 bg-card py-2.5 pl-10 pr-10 text-sm font-medium text-gray-700 outline-none transition focus:border-[var(--erp-tone-765671)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
                >
                  <option value="">
                    Semua Outlet
                  </option>

                  {outlets.map(
                    (outlet) => (
                      <option
                        key={
                          outlet.id
                        }
                        value={
                          outlet.id
                        }
                      >
                        {outlet.code} -{" "}
                        {outlet.name}
                      </option>
                    )
                  )}
                </select>

                <ChevronDown
                  size={16}
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
              </div>
            )}

            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
              />

              <input
                value={search}
                onChange={(e) =>
                  setSearch(
                    e.target.value
                  )
                }
                placeholder="Cari kode, barcode, nama, kategori..."
                className="w-full rounded-xl border border-gray-300 bg-card py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-gray-400 focus:border-[var(--erp-tone-765671)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                void loadData()
              }
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-card px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:border-[var(--erp-tone-765671)] hover:bg-[var(--erp-panel-tone-f9f8f9)] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={
                  loading
                    ? "animate-spin"
                    : ""
                }
              />

              Refresh
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-card shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--erp-arb-3a2e43)]">
                Daftar Barang
              </h2>

              <p className="mt-0.5 text-xs text-gray-400">
                Isi Master Barang Outlet
                mengikuti mapping barang
                Central yang aktif untuk
                outlet.
              </p>
            </div>

            <div className="rounded-full bg-[var(--erp-panel-tone-f4f2f5)] px-3 py-1.5 text-xs font-semibold text-[var(--erp-arb-765671)]">
              {data.length.toLocaleString(
                "id-ID"
              )}{" "}
              item
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1450px] text-sm">
              <thead className="bg-[var(--erp-panel-tone-f7f6f7)]">
                <tr className="border-b border-gray-100">
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    No
                  </th>
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Outlet
                  </th>
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Barang Central
                  </th>
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Barcode
                  </th>
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Kategori
                  </th>
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Purchase Unit
                  </th>
                  <th className="px-4 py-3.5 text-left text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Base Unit
                  </th>
                  <th className="px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Konversi
                  </th>
                  <th className="px-4 py-3.5 text-right text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Minimum
                  </th>
                  <th className="px-4 py-3.5 text-right text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Harga
                  </th>
                  <th className="px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Stock
                  </th>
                  <th className="px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Status
                  </th>
                  <th className="px-4 py-3.5 text-center text-[11px] font-bold uppercase tracking-wide text-gray-500">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={13}
                      className="py-16 text-center"
                    >
                      <RefreshCw
                        size={24}
                        className="mx-auto mb-3 animate-spin text-[var(--erp-arb-765671)]"
                      />

                      <p className="text-sm font-semibold text-gray-500">
                        Memuat data
                        barang...
                      </p>

                      <p className="mt-1 text-xs text-gray-400">
                        Mengambil Master
                        Barang Central
                      </p>
                    </td>
                  </tr>
                ) : data.length ===
                  0 ? (
                  <tr>
                    <td
                      colSpan={13}
                      className="py-16 text-center"
                    >
                      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--erp-panel-tone-f3f2f4)] text-gray-300">
                        <Package
                          size={27}
                        />
                      </div>

                      <p className="font-semibold text-gray-500">
                        Belum ada
                        barang
                      </p>

                      <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-gray-400">
                        Barang Central
                        akan tampil di
                        sini. Gunakan
                        tombol
                        Hubungkan Barang
                        Central atau
                        Import Excel untuk
                        mengatur Master
                        Barang Outlet.
                      </p>
                    </td>
                  </tr>
                ) : (
                  data.map(
                    (
                      item,
                      index
                    ) => {
                      const conversionRate =
                        Number(
                          item.barang
                            .conversionRate
                        ) > 0
                          ? Number(
                              item
                                .barang
                                .conversionRate
                            )
                          : 1;

                      const displayPrice =
                        getDisplayPrice(
                          item
                        );

                      const hasLatestPrice =
                        Number(
                          item.hargaTerakhir
                        ) > 0;

                      const tanggalHarga =
                        formatTanggalHarga(
                          item.hargaTerakhirTanggal
                        );

                      const priceSource =
                        getPriceSource(
                          item
                        );

                      const stock =
                        Number(
                          item
                            .outletStock
                            ?.stock ?? 0
                        );

                      const mappedOutlet =
                        item.outlet ??
                        null;

                      const selectedOutlet =
                        outletId
                          ? outlets.find(
                              (
                                outlet
                              ) =>
                                String(
                                  outlet.id
                                ) ===
                                String(
                                  outletId
                                )
                            ) ??
                            null
                          : null;

                      const displayOutlet =
                        mappedOutlet ??
                        selectedOutlet;

                      const isMapped =
                        Boolean(
                          mappedOutlet
                        );

                      const rowScope =
                        mappedOutlet?.id ??
                        (outletId
                          ? outletId
                          : "central");

                      const airRO =
                        isAirRO(
                          item.barang
                        );

                      const stockUnit =
                        item.barang
                          .baseUnit ||
                        item.barang.unit ||
                        "";

                      return (
                        <tr
                          key={`${item.barang.id}-${rowScope}`}
                          className={`border-b border-gray-50 transition ${
                            airRO
                              ? "bg-[#FBFBFB] hover:bg-[var(--erp-panel-tone-f5f3f6)]"
                              : "hover:bg-[#FBFBFB]"
                          }`}
                        >
                          <td className="px-4 py-4 text-xs font-medium text-gray-400">
                            {String(
                              index + 1
                            ).padStart(
                              2,
                              "0"
                            )}
                          </td>

                          <td className="px-4 py-4">
                            {isMapped &&
                            displayOutlet ? (
                              <>
                                <div className="inline-flex items-center gap-2 rounded-lg bg-[var(--erp-panel-tone-f5f4f6)] px-2.5 py-1.5">
                                  <Building2
                                    size={
                                      13
                                    }
                                    className="text-[var(--erp-arb-765671)]"
                                  />

                                  <span className="font-semibold text-[var(--erp-arb-3a2e43)]">
                                    {
                                      displayOutlet.code
                                    }
                                  </span>
                                </div>

                                <div className="mt-1 text-[11px] text-gray-400">
                                  {
                                    displayOutlet.name
                                  }
                                </div>
                              </>
                            ) : displayOutlet ? (
                              <>
                                <div className="inline-flex items-center gap-2 rounded-lg bg-sky-50 px-2.5 py-1.5">
                                  <Building2
                                    size={
                                      13
                                    }
                                    className="text-sky-600"
                                  />

                                  <span className="font-semibold text-sky-700">
                                    {
                                      displayOutlet.code
                                    }
                                  </span>
                                </div>

                                <div className="mt-1 flex items-center gap-1 text-[10px] text-gray-400">
                                  <Database
                                    size={
                                      10
                                    }
                                  />
                                  Belum ada
                                  mapping
                                </div>
                              </>
                            ) : (
                              <>
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-blue-600">
                                  <Database
                                    size={
                                      11
                                    }
                                  />
                                  Central
                                </span>

                                <div className="mt-1 text-[10px] text-gray-400">
                                  Belum ada
                                  mapping outlet
                                </div>
                              </>
                            )}
                          </td>

                          <td className="px-4 py-4">
                            <div className="flex items-start gap-3">
                              <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                  airRO
                                    ? "bg-[var(--erp-panel-tone-edebef)] text-[var(--erp-legacy-7a4e73)]"
                                    : "bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-arb-3a2e43)]"
                                }`}
                              >
                                {airRO ? (
                                  <Droplets
                                    size={
                                      17
                                    }
                                  />
                                ) : (
                                  <Package
                                    size={
                                      17
                                    }
                                  />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-[var(--erp-arb-322a39)]">
                                    {
                                      item
                                        .barang
                                        .name
                                    }
                                  </span>

                                  {airRO && (
                                    <span className="rounded-full bg-[var(--erp-panel-tone-ebe9ed)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--erp-legacy-7a4e73)]">
                                      Internal
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1 flex items-center gap-2">
                                  <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-600">
                                    {
                                      item
                                        .barang
                                        .code
                                    }
                                  </span>

                                  {item
                                    .barang
                                    .brand && (
                                    <span className="text-[11px] text-gray-400">
                                      {
                                        item
                                          .barang
                                          .brand
                                      }
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-4 font-mono text-xs text-gray-500">
                            {item
                              .barang
                              .barcode ||
                              "-"}
                          </td>

                          <td className="px-4 py-4">
                            {item
                              .barang
                              .category ? (
                              <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-medium text-gray-600">
                                {
                                  item
                                    .barang
                                    .category
                                }
                              </span>
                            ) : (
                              <span className="text-gray-300">
                                —
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4">
                            <div className="font-semibold text-gray-700">
                              {item
                                .barang
                                .unit ||
                                "-"}
                            </div>

                            <div className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">
                              Purchase Unit
                            </div>
                          </td>

                          <td className="px-4 py-4">
                            <div className="font-bold text-[var(--erp-arb-3a2e43)]">
                              {item
                                .barang
                                .baseUnit ||
                                "-"}
                            </div>

                            <div className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">
                              Stock / Base Unit
                            </div>
                          </td>

                          <td className="px-4 py-4 text-center">
                            {item
                              .barang
                              .baseUnit ? (
                              <div className="inline-flex flex-col items-center">
                                <span className="text-sm font-bold text-[var(--erp-arb-3a2e43)]">
                                  {formatNumber(
                                    conversionRate
                                  )}
                                </span>

                                <span className="mt-1 whitespace-nowrap text-[10px] text-gray-400">
                                  1{" "}
                                  {
                                    item
                                      .barang
                                      .unit
                                  }{" "}
                                  ={" "}
                                  {formatNumber(
                                    conversionRate
                                  )}{" "}
                                  {
                                    item
                                      .barang
                                      .baseUnit
                                  }
                                </span>
                              </div>
                            ) : (
                              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-600">
                                Belum
                                diset
                              </span>
                            )}
                          </td>

                          <td className="px-4 py-4 text-right">
                            <div className="font-semibold text-gray-700">
                              {formatNumber(
                                item
                                  .barang
                                  .minimumStock
                              )}
                            </div>

                            <div className="mt-1 text-[10px] text-gray-400">
                              {item
                                .barang
                                .baseUnit ||
                                item
                                  .barang
                                  .unit}
                            </div>
                          </td>

                          <td className="px-4 py-4 text-right">
                            <div
                              className={
                                hasLatestPrice
                                  ? "font-bold text-[var(--erp-arb-3a2e43)]"
                                  : "font-semibold text-gray-600"
                              }
                            >
                              {formatCurrency(
                                displayPrice
                              )}
                            </div>

                            <div
                              className={`mt-1 text-[10px] font-medium ${
                                hasLatestPrice
                                  ? "text-[var(--erp-arb-765671)]"
                                  : "text-gray-400"
                              }`}
                            >
                              {
                                priceSource
                              }
                            </div>

                            {hasLatestPrice &&
                              (tanggalHarga ||
                                item.hargaTerakhirPurchase) && (
                                <div className="mt-0.5 whitespace-nowrap text-[10px] text-gray-400">
                                  {
                                    tanggalHarga
                                  }

                                  {tanggalHarga &&
                                    item.hargaTerakhirPurchase &&
                                    " • "}

                                  {item.hargaTerakhirPurchase ||
                                    ""}
                                </div>
                              )}
                          </td>

                          <td className="px-4 py-4 text-center">
                            <div
                              className={`inline-flex min-w-[110px] flex-col items-center rounded-xl px-3 py-2 ${
                                airRO
                                  ? "border border-[var(--erp-tone-dad4de)] bg-[var(--erp-panel-tone-f5f3f6)]"
                                  : "bg-[var(--erp-panel-tone-f8f7f9)]"
                              }`}
                            >
                              <span
                                className={`text-sm font-bold ${
                                  airRO
                                    ? "text-[var(--erp-arb-3a2e43)]"
                                    : "text-gray-700"
                                }`}
                              >
                                {formatNumber(
                                  stock
                                )}
                              </span>

                              <span className="mt-0.5 text-[10px] font-medium text-gray-400">
                                {stockUnit}
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-4 text-center">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${
                                item.aktif
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-gray-100 text-gray-500"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  item.aktif
                                    ? "bg-emerald-500"
                                    : "bg-gray-400"
                                }`}
                              />

                              {item.aktif
                                ? "Aktif"
                                : "Nonaktif"}
                            </span>
                          </td>

                          <td className="px-4 py-4 text-center">
                            {airRO ? (
                              <button
                                type="button"
                                onClick={() =>
                                  openAirROForm(
                                    item
                                  )
                                }
                                disabled={
                                  !item.aktif ||
                                  !displayOutlet
                                }
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--erp-tone-7a4e73)] px-3 py-2 text-[11px] font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-584666)] hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Plus
                                  size={
                                    14
                                  }
                                />

                                Isi Stock
                              </button>
                            ) : (
                              <span className="text-[10px] text-gray-300">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    }
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--erp-tone-19131d)]/55 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-white/60 bg-card shadow-[0_30px_80px_rgba(25,55,43,0.22)]">
            <div className="relative overflow-hidden border-b border-gray-100 bg-gradient-to-br from-[#F4F8F5] via-white to-[var(--erp-tone-f1eff3)] px-6 py-5">
              <div className="absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[var(--erp-panel-tone-e4e0e7)]/60 blur-2xl" />

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--erp-tone-3a2e43)] text-white shadow-sm">
                    <Link2 size={19} />
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-[var(--erp-arb-2c2433)]">
                        Hubungkan Master Barang
                      </h2>

                      <span className="rounded-full bg-[var(--erp-panel-tone-e9e6eb)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--erp-arb-765671)]">
                        Multi Select
                      </span>
                    </div>

                    <p className="mt-1 max-w-xl text-xs leading-5 text-gray-500">
                      Pilih satu atau
                      beberapa barang dari
                      Master Barang Central
                      untuk dihubungkan
                      sekaligus ke outlet.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setShowForm(false)
                  }
                  className="rounded-xl p-2 text-gray-400 transition hover:bg-white hover:text-gray-700"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <form
              onSubmit={
                handleSubmit
              }
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="min-h-0 flex-1 overflow-y-auto p-6">
                {user?.role !==
                  "OUTLET_ADMIN" && (
                  <div className="mb-5">
                    <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">
                      Outlet
                    </label>

                    <div className="relative">
                      <Building2
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--erp-arb-765671)]"
                      />

                      <select
                        required
                        value={
                          form.outletId
                        }
                        onChange={async (
                          e
                        ) => {
                          const value =
                            e.target
                              .value;

                          setForm(
                            (
                              prev
                            ) => ({
                              ...prev,
                              outletId:
                                value,
                              barangIds:
                                [],
                            })
                          );

                          await loadCentralBarang(
                            centralSearch,
                            value
                          );
                        }}
                        className="w-full appearance-none rounded-xl border border-gray-300 bg-card py-3 pl-11 pr-10 text-sm font-medium outline-none transition focus:border-[var(--erp-tone-765671)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
                      >
                        <option value="">
                          Pilih outlet
                        </option>

                        {outlets.map(
                          (
                            outlet
                          ) => (
                            <option
                              key={
                                outlet.id
                              }
                              value={
                                outlet.id
                              }
                            >
                              {
                                outlet.code
                              }{" "}
                              -{" "}
                              {
                                outlet.name
                              }
                            </option>
                          )
                        )}
                      </select>

                      <ChevronDown
                        size={16}
                        className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="block text-xs font-bold uppercase tracking-wide text-gray-500">
                      Master Barang Central
                    </label>

                    <span className="text-[10px] font-medium text-[var(--erp-arb-765671)]">
                      Multi-select aktif
                    </span>
                  </div>

                  <div className="rounded-2xl border border-[var(--erp-tone-dedae1)] bg-[#FBFBFB] p-3">
                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                      />

                      <input
                        value={
                          centralSearch
                        }
                        onChange={(
                          e
                        ) => {
                          const value =
                            e.target
                              .value;

                          setCentralSearch(
                            value
                          );

                          if (
                            value.length >=
                            2
                          ) {
                            void loadCentralBarang(
                              value
                            );
                          } else if (
                            value.length ===
                            0
                          ) {
                            void loadCentralBarang(
                              ""
                            );
                          }
                        }}
                        placeholder="Cari kode, barcode, nama atau kategori..."
                        className="w-full rounded-xl border border-gray-200 bg-card py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[var(--erp-tone-765671)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
                      />
                    </div>

                    <div className="mt-3 flex flex-col gap-2 rounded-xl border border-[var(--erp-tone-e4e0e7)] bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[var(--erp-panel-tone-eeecf0)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-arb-765671)]">
                          {form.barangIds.length} barang dipilih
                        </span>

                        <span className="text-[10px] text-gray-400">
                          Bisa memilih banyak
                          barang sekaligus
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={
                            selectAllFilteredCentral
                          }
                          disabled={
                            filteredCentralBarang.length ===
                            0
                          }
                          className="rounded-lg px-2.5 py-1.5 text-[10px] font-bold text-[var(--erp-arb-765671)] transition hover:bg-[var(--erp-panel-tone-f2f0f4)] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Pilih Semua
                        </button>

                        <button
                          type="button"
                          onClick={
                            clearSelectedCentral
                          }
                          disabled={
                            form.barangIds.length ===
                            0
                          }
                          className="rounded-lg px-2.5 py-1.5 text-[10px] font-bold text-gray-500 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Hapus Pilihan
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 max-h-72 overflow-y-auto">
                      {loadingCentral ? (
                        <div className="flex flex-col items-center justify-center py-10 text-center">
                          <RefreshCw
                            size={21}
                            className="mb-2 animate-spin text-[var(--erp-arb-765671)]"
                          />

                          <p className="text-xs font-semibold text-gray-500">
                            Memuat Master
                            Barang Central...
                          </p>
                        </div>
                      ) : filteredCentralBarang.length ===
                        0 ? (
                        <div className="rounded-xl border border-dashed border-gray-200 bg-card px-5 py-10 text-center">
                          <Package
                            size={25}
                            className="mx-auto mb-2 text-gray-300"
                          />

                          <p className="text-xs font-semibold text-gray-500">
                            Master Barang
                            tidak
                            ditemukan
                          </p>

                          <p className="mt-1 text-[11px] text-gray-400">
                            Pastikan barang
                            sudah dibuat di
                            Master Barang
                            Central.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {filteredCentralBarang.map(
                            (
                              item
                            ) => {
                              const selected =
                                form.barangIds.includes(
                                  String(item.id)
                                );

                              const rate =
                                Number(
                                  item.conversionRate
                                ) > 0
                                  ? Number(
                                      item.conversionRate
                                    )
                                  : 1;

                              return (
                                <button
                                  key={
                                    item.id
                                  }
                                  type="button"
                                  onClick={() =>
                                    toggleCentralBarang(
                                      item.id
                                    )
                                  }
                                  className={`w-full rounded-xl border p-3 text-left transition ${
                                    selected
                                      ? "border-[var(--erp-tone-765671)] bg-[var(--erp-panel-tone-f2f0f4)] ring-2 ring-[var(--erp-tone-765671)]/10"
                                      : "border-gray-200 bg-card hover:border-[#BFD4C9] hover:bg-[var(--erp-panel-tone-faf9fa)]"
                                  }`}
                                >
                                  <div className="flex items-center gap-3">
                                    <div
                                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                        selected
                                          ? "bg-[var(--erp-tone-3a2e43)] text-white"
                                          : "bg-[var(--erp-panel-tone-f3f1f4)] text-[var(--erp-arb-765671)]"
                                      }`}
                                    >
                                      {selected ? (
                                        <Check
                                          size={
                                            18
                                          }
                                        />
                                      ) : (
                                        <Package
                                          size={
                                            17
                                          }
                                        />
                                      )}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-bold text-[var(--erp-arb-3a2e43)]">
                                          {
                                            item.name
                                          }
                                        </span>

                                        <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-600">
                                          {
                                            item.code
                                          }
                                        </span>

                                        {selected && (
                                          <span className="rounded-full bg-[var(--erp-tone-3a2e43)] px-2 py-0.5 text-[9px] font-bold text-white">
                                            Dipilih
                                          </span>
                                        )}
                                      </div>

                                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-gray-400">
                                        {item.category && (
                                          <span>
                                            {
                                              item.category
                                            }
                                          </span>
                                        )}

                                        {item.category && (
                                          <span>
                                            •
                                          </span>
                                        )}

                                        <span>
                                          Purchase:{" "}
                                          <b className="text-gray-500">
                                            {
                                              item.unit
                                            }
                                          </b>
                                        </span>

                                        <span>
                                          •
                                        </span>

                                        <span>
                                          Base:{" "}
                                          <b className="text-[var(--erp-arb-765671)]">
                                            {item.baseUnit ||
                                              "-"}
                                          </b>
                                        </span>

                                        {item.baseUnit && (
                                          <>
                                            <span>
                                              •
                                            </span>

                                            <span>
                                              1{" "}
                                              {
                                                item.unit
                                              }{" "}
                                              ={" "}
                                              {formatNumber(
                                                rate
                                              )}{" "}
                                              {
                                                item.baseUnit
                                              }
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    </div>

                                    <div
                                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${
                                        selected
                                          ? "border-[var(--erp-tone-3a2e43)] bg-[var(--erp-tone-3a2e43)] text-white"
                                          : "border-gray-300 bg-card text-transparent"
                                      }`}
                                    >
                                      <Check
                                        size={
                                          14
                                        }
                                      />
                                    </div>
                                  </div>
                                </button>
                              );
                            }
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {selectedCentralBarang.length >
                  0 && (
                  <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--erp-tone-d8d3dc)] bg-gradient-to-br from-[#F4F8F5] to-white">
                    <div className="border-b border-[var(--erp-tone-e4e0e7)] px-4 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Check
                            size={15}
                            className="text-[var(--erp-arb-765671)]"
                          />

                          <span className="text-xs font-bold text-[var(--erp-arb-3a2e43)]">
                            {
                              selectedCentralBarang.length
                            }{" "}
                            Barang Central
                            terpilih
                          </span>
                        </div>

                        <span className="rounded-full bg-[var(--erp-panel-tone-eeecf0)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-arb-765671)]">
                          Akan dihubungkan
                          sekaligus
                        </span>
                      </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto p-3">
                      <div className="space-y-2">
                        {selectedCentralBarang.map(
                          (
                            item
                          ) => (
                            <div
                              key={
                                item.id
                              }
                              className="flex items-center gap-3 rounded-xl border border-[var(--erp-tone-e4e0e7)] bg-card px-3 py-2.5"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-arb-3a2e43)]">
                                <Package
                                  size={
                                    16
                                  }
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-xs font-bold text-[var(--erp-arb-3a2e43)]">
                                    {
                                      item.name
                                    }
                                  </span>

                                  <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-gray-600">
                                    {
                                      item.code
                                    }
                                  </span>
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-gray-400">
                                  <span>
                                    Purchase:{" "}
                                    <b className="text-gray-500">
                                      {
                                        item.unit
                                      }
                                    </b>
                                  </span>

                                  <span>
                                    •
                                  </span>

                                  <span>
                                    Base:{" "}
                                    <b className="text-[var(--erp-arb-765671)]">
                                      {item.baseUnit ||
                                        "-"}
                                    </b>
                                  </span>

                                  {item.baseUnit && (
                                    <>
                                      <span>
                                        •
                                      </span>

                                      <span>
                                        1{" "}
                                        {
                                          item.unit
                                        }{" "}
                                        ={" "}
                                        {formatNumber(
                                          item.conversionRate
                                        )}{" "}
                                        {
                                          item.baseUnit
                                        }
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  toggleCentralBarang(
                                    item.id
                                  )
                                }
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-500"
                                title="Hapus dari pilihan"
                              >
                                <X
                                  size={15}
                                />
                              </button>
                            </div>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-5">
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">
                    Harga Master Outlet
                  </label>

                  <div className="relative">
                    <CircleDollarSign
                      size={17}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--erp-arb-765671)]"
                    />

                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={
                        form.harga
                      }
                      onChange={(
                        e
                      ) =>
                        setForm(
                          (
                            prev
                          ) => ({
                            ...prev,
                            harga:
                              e.target
                                .value,
                          })
                        )
                      }
                      className="w-full rounded-xl border border-gray-300 bg-card py-3 pl-10 pr-4 text-sm font-semibold outline-none transition focus:border-[var(--erp-tone-765671)] focus:ring-4 focus:ring-[var(--erp-tone-765671)]/10"
                      placeholder="0"
                    />
                  </div>

                  <p className="mt-2 text-[11px] leading-5 text-gray-400">
                    Harga ini hanya
                    menjadi fallback.
                    Harga terakhir
                    pembelian outlet
                    tetap dapat menjadi
                    harga transaksi
                    Purchase Outlet.
                  </p>
                </div>

                <div className="mt-5 rounded-2xl border border-amber-100 bg-amber-50/60 p-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle
                      size={17}
                      className="mt-0.5 shrink-0 text-amber-600"
                    />

                    <div>
                      <p className="text-xs font-bold text-amber-800">
                        Multi-connect
                        aman
                      </p>

                      <p className="mt-1 text-[11px] leading-5 text-amber-700">
                        Semua barang yang
                        dipilih tetap
                        menggunakan Barang
                        Central yang sama.
                        Sistem tidak membuat
                        Barang baru dan tidak
                        menggandakan master
                        Central.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-3 border-t border-gray-100 bg-[#FBFCFB] px-6 py-4">
                <div className="hidden items-center gap-2 text-[10px] text-gray-400 sm:flex">
                  <Database
                    size={13}
                  />

                  {form.barangIds.length >
                  0
                    ? `${form.barangIds.length} barang siap dihubungkan`
                    : "Pilih barang dari Central"}
                </div>

                <div className="ml-auto flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setShowForm(
                        false
                      )
                    }
                    className="rounded-xl border border-gray-300 bg-card px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                  >
                    Batal
                  </button>

                  <button
                    type="submit"
                    disabled={
                      saving ||
                      form.barangIds
                        .length ===
                        0 ||
                      !form.outletId
                    }
                    className="flex items-center gap-2 rounded-xl bg-[var(--erp-tone-3a2e43)] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[var(--erp-tone-2c2334)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? (
                      <>
                        <RefreshCw
                          size={16}
                          className="animate-spin"
                        />

                        Menghubungkan{" "}
                        {
                          form
                            .barangIds
                            .length
                        }{" "}
                        Barang...
                      </>
                    ) : (
                      <>
                        <Link2
                          size={16}
                        />

                        Hubungkan{" "}
                        {form.barangIds
                          .length >
                        0
                          ? `${form.barangIds.length} Barang`
                          : "Barang"}
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAirROForm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[var(--erp-tone-19131d)]/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/70 bg-card shadow-[0_30px_90px_rgba(25,55,43,0.28)]">
            <div className="relative overflow-hidden border-b border-[var(--erp-tone-e4e0e7)] bg-gradient-to-br from-[var(--erp-tone-f3f1f4)] via-white to-[var(--erp-tone-ebe8ed)] px-6 py-5">
              <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-[var(--erp-panel-tone-dbd6de)]/70 blur-2xl" />

              <div className="relative flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--erp-tone-7a4e73)] text-white shadow-sm">
                    <Droplets size={20} />
                  </div>

                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--erp-arb-765671)]">
                      Internal Production
                    </span>

                    <h2 className="mt-1 text-lg font-bold text-[var(--erp-arb-2c2433)]">
                      Isi Stock Air RO
                    </h2>

                    <p className="mt-1 text-xs leading-5 text-gray-500">
                      Input ini akan
                      <b className="text-[var(--erp-arb-3a2e43)]">
                        {" "}
                        menambah stock
                      </b>
                      , bukan mengganti
                      stock yang sudah ada.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={
                    closeAirROForm
                  }
                  disabled={
                    savingAirRO
                  }
                  className="rounded-xl p-2 text-gray-400 transition hover:bg-white hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <X size={19} />
                </button>
              </div>
            </div>

            <form
              onSubmit={
                handleAirROSubmit
              }
            >
              <div className="space-y-4 p-6">
                <div className="rounded-2xl border border-[var(--erp-tone-dad4de)] bg-[var(--erp-panel-tone-f7f5f8)] p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-gray-400">
                        Barang
                      </p>

                      <div className="mt-1 flex items-center gap-2">
                        <Droplets
                          size={16}
                          className="text-[var(--erp-legacy-7a4e73)]"
                        />

                        <span className="font-bold text-[var(--erp-arb-3a2e43)]">
                          {
                            airROForm.barangName
                          }
                        </span>
                      </div>
                    </div>

                    <span className="rounded-full bg-[var(--erp-panel-tone-e9e6eb)] px-2.5 py-1 text-[10px] font-bold text-[var(--erp-legacy-7a4e73)]">
                      Internal
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">
                      Stock Saat Ini
                    </p>

                    <p className="mt-2 text-xl font-bold text-[var(--erp-arb-3a2e43)]">
                      {formatNumber(
                        airROForm.currentStock
                      )}
                    </p>

                    <p className="mt-0.5 text-[10px] text-gray-400">
                      {
                        airROForm.unit
                      }
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[var(--erp-tone-e4e0e7)] bg-card p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">
                      Setelah Input
                    </p>

                    <p className="mt-2 text-xl font-bold text-[var(--erp-legacy-7a4e73)]">
                      {formatNumber(
                        airROForm.currentStock +
                          (Number(
                            airROForm.qty
                          ) || 0)
                      )}
                    </p>

                    <p className="mt-0.5 text-[10px] text-gray-400">
                      {
                        airROForm.unit
                      }
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wide text-gray-500">
                    Jumlah Penambahan
                  </label>

                  <div className="relative">
                    <input
                      autoFocus
                      type="number"
                      min="0"
                      step="any"
                      value={
                        airROForm.qty
                      }
                      onChange={(e) =>
                        setAirROForm(
                          (prev) => ({
                            ...prev,
                            qty:
                              e.target
                                .value,
                          })
                        )
                      }
                      placeholder="Contoh: 5000"
                      className="w-full rounded-2xl border border-gray-300 bg-card py-4 pl-4 pr-16 text-lg font-bold text-[var(--erp-arb-3a2e43)] outline-none transition focus:border-[var(--erp-tone-7a4e73)] focus:ring-4 focus:ring-[var(--erp-tone-7a4e73)]/10"
                    />

                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      {
                        airROForm.unit
                      }
                    </span>
                  </div>

                  <p className="mt-2 text-[11px] leading-5 text-gray-400">
                    Masukkan jumlah Air RO
                    yang baru diproduksi dan
                    siap digunakan.
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
                  <div className="flex items-start gap-3">
                    <Plus
                      size={17}
                      className="mt-0.5 shrink-0 text-emerald-600"
                    />

                    <div>
                      <p className="text-xs font-bold text-emerald-800">
                        Stock bersifat
                        incremental
                      </p>

                      <p className="mt-1 text-[11px] leading-5 text-emerald-700">
                        Stock saat ini{" "}
                        <b>
                          {formatNumber(
                            airROForm.currentStock
                          )}{" "}
                          {
                            airROForm.unit
                          }
                        </b>{" "}
                        akan ditambah dengan
                        jumlah yang kamu input.
                        Stock lama tidak
                        ditimpa.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-gray-100 bg-[#FBFCFB] px-6 py-4">
                <button
                  type="button"
                  onClick={
                    closeAirROForm
                  }
                  disabled={
                    savingAirRO
                  }
                  className="rounded-xl border border-gray-300 bg-card px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Batal
                </button>

                <button
                  type="submit"
                  disabled={
                    savingAirRO ||
                    !airROForm.qty ||
                    Number(
                      airROForm.qty
                    ) <= 0
                  }
                  className="flex items-center gap-2 rounded-xl bg-[var(--erp-tone-7a4e73)] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--erp-tone-584666)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingAirRO ? (
                    <>
                      <RefreshCw
                        size={16}
                        className="animate-spin"
                      />
                      Menyimpan...
                    </>
                  ) : (
                    <>
                      <Plus
                        size={16}
                      />
                      Tambah Stock
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   STAT CARD
========================================================= */

function StatCard({
  icon,
  label,
  value,
  description,
  tone = "default",
}: {
  icon: ReactNode;
  label: string;
  value: number;
  description: string;
  tone?:
    | "default"
    | "green"
    | "orange"
    | "blue";
}) {
  const toneClass = {
    default: {
      icon: "bg-[var(--erp-panel-tone-f2f0f3)] text-[var(--erp-arb-3a2e43)]",
      value: "text-[var(--erp-arb-3a2e43)]",
    },
    green: {
      icon: "bg-emerald-50 text-emerald-600",
      value: "text-emerald-700",
    },
    orange: {
      icon: "bg-amber-50 text-amber-600",
      value: "text-amber-700",
    },
    blue: {
      icon: "bg-sky-50 text-sky-600",
      value: "text-sky-700",
    },
  }[tone];

  return (
    <div className="group rounded-2xl border border-gray-200 bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-gray-400">
            {label}
          </p>

          <p
            className={`mt-2 text-2xl font-bold tracking-tight ${toneClass.value}`}
          >
            {value.toLocaleString(
              "id-ID"
            )}
          </p>

          <p className="mt-1 text-[11px] text-gray-400">
            {description}
          </p>
        </div>

        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneClass.icon}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   MINI INFO
========================================================= */

function InfoMini({
  label,
  value,
  accent = false,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div>
      <div className="text-[9px] font-bold uppercase tracking-[0.12em] text-gray-400">
        {label}
      </div>

      <div
        className={`mt-1.5 truncate text-xs font-bold ${
          accent
            ? "text-[var(--erp-arb-765671)]"
            : "text-[var(--erp-arb-3a2e43)]"
        }`}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}