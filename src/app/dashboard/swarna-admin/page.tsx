"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Archive,
  CheckCircle2,
  Coins,
  FolderPlus,
  ImagePlus,
  Loader2,
  Mail,
  Pencil,
  Plus,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { ALL_LEAD_STATUSES } from "@/lib/types/domain";

type SwarnaTab = "products" | "categories" | "rates" | "enquiries" | "emails";

export default function SwarnaAdminDashboardPage() {
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<SwarnaTab>("products");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<{
    analytics: Record<string, number>;
    leadFunnel: Array<{ status: string; count: number }>;
    products: Array<Record<string, unknown>>;
    categories: Array<Record<string, unknown>>;
    shops: Array<Record<string, unknown>>;
    schemes: Array<Record<string, unknown>>;
    leads: Array<Record<string, unknown>>;
    appointments: Array<Record<string, unknown>>;
    currentRates: Array<Record<string, unknown>>;
    emailLogs: Array<Record<string, unknown>>;
  } | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Product editor state (create or edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [prodName, setProdName] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodShopId, setProdShopId] = useState("");
  const [prodPurity, setProdPurity] = useState<"22K" | "24K" | "18K">("22K");
  const [prodGrossWt, setProdGrossWt] = useState("25.0");
  const [prodNetWt, setProdNetWt] = useState("24.5");
  const [prodMcType, setProdMcType] = useState<"percentage" | "per_gram" | "flat">("percentage");
  const [prodMcVal, setProdMcVal] = useState("8.5");
  const [prodWastage, setProdWastage] = useState("1.0");
  const [prodHuid, setProdHuid] = useState("");
  const [prodStock, setProdStock] = useState<"in_stock" | "made_to_order" | "out_of_stock">(
    "in_stock"
  );
  const [prodStatus, setProdStatus] = useState<"draft" | "published" | "archived">("published");
  const [prodDesc, setProdDesc] = useState("");
  const [prodImages, setProdImages] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);

  // Filter catalogue table
  const [prodFilterStatus, setProdFilterStatus] = useState("all");
  const [prodSearch, setProdSearch] = useState("");

  // Category & Scheme forms
  const [catName, setCatName] = useState("");
  const [catDesc, setCatDesc] = useState("");
  const [schemeTitle, setSchemeTitle] = useState("");
  const [schemeShopId, setSchemeShopId] = useState("");
  const [schemeMonths, setSchemeMonths] = useState("11");
  const [schemeMinAmt, setSchemeMinAmt] = useState("5000");
  const [schemeBonus, setSchemeBonus] = useState("");
  const [schemeTerms, setSchemeTerms] = useState("");

  // Gold rates
  const [rate24, setRate24] = useState("7840");
  const [rate22, setRate22] = useState("7190");
  const [rate18, setRate18] = useState("5880");
  const [rateSource, setRateSource] = useState("SwarnaBhumi Swarna Desk");

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/swarna/overview");
      const json = await res.json();
      if (res.status === 401 || res.status === 403 || !res.ok || !json.ok) {
        setAuthError(
          json.error || "Swarna-Admin access required. Please sign in with Swarna-Admin credentials."
        );
        return;
      }
      setAuthError(null);
      const data = json.data;
      setOverview(data);
      if (data.categories?.[0] && !prodCategoryId) setProdCategoryId(String(data.categories[0].id));
      if (data.shops?.[0] && !prodShopId) setProdShopId(String(data.shops[0].id));
      if (data.shops?.[0] && !schemeShopId) setSchemeShopId(String(data.shops[0].id));
      for (const r of data.currentRates ?? []) {
        if (r.purity === "24K") setRate24(String(r.rate_per_gram_inr));
        if (r.purity === "22K") setRate22(String(r.rate_per_gram_inr));
        if (r.purity === "18K") setRate18(String(r.rate_per_gram_inr));
      }
    } catch {
      setErrMsg("Unable to load Swarna-Admin workspace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetProductForm() {
    setEditingId(null);
    setProdName("");
    setProdPurity("22K");
    setProdGrossWt("25.0");
    setProdNetWt("24.5");
    setProdMcType("percentage");
    setProdMcVal("8.5");
    setProdWastage("1.0");
    setProdHuid("");
    setProdStock("in_stock");
    setProdStatus("published");
    setProdDesc("");
    setProdImages([]);
  }

  function startEditProduct(p: Record<string, unknown>) {
    setEditingId(String(p.id));
    setProdName(String(p.name ?? ""));
    setProdCategoryId(String(p.category_id ?? ""));
    setProdShopId(String(p.shop_id ?? ""));
    setProdPurity((p.purity as "22K" | "24K" | "18K") || "22K");
    setProdGrossWt(String(p.gross_weight_g ?? "10"));
    setProdNetWt(String(p.net_gold_weight_g ?? "10"));
    setProdMcType((p.making_charge_type as "percentage" | "per_gram" | "flat") || "percentage");
    setProdMcVal(String(p.making_charge_value ?? "8"));
    setProdWastage(String(p.wastage_pct ?? "0"));
    setProdHuid(String(p.huid_code ?? ""));
    setProdStock((p.stock_status as "in_stock" | "made_to_order" | "out_of_stock") || "in_stock");
    setProdStatus((p.listing_status as "draft" | "published" | "archived") || "draft");
    setProdDesc(String(p.description ?? ""));
    setProdImages(Array.isArray(p.image_urls) ? (p.image_urls as string[]) : []);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setErrMsg(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("bucket", "listing-media");
      fd.append("vertical", "swarna");
      const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Image upload failed.");
      }
      setProdImages((prev) => [data.data.publicUrl || data.data.storagePath, ...prev]);
      setMsg("Jewellery image uploaded to Storage.");
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingImg(false);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErrMsg(null);
    try {
      const payload = {
        shopId: prodShopId || undefined,
        categoryId: prodCategoryId,
        name: prodName,
        description: prodDesc || undefined,
        purity: prodPurity,
        grossWeightG: Number(prodGrossWt),
        netGoldWeightG: Number(prodNetWt),
        makingChargeType: prodMcType,
        makingChargeValue: Number(prodMcVal),
        wastagePct: Number(prodWastage),
        huidCode: prodHuid || undefined,
        stockStatus: prodStock,
        listingStatus: prodStatus,
        imageUrls: prodImages,
      };
      const url = editingId
        ? `/api/admin/swarna/products/${editingId}`
        : "/api/admin/swarna/products";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Unable to save jewellery product.");
      setMsg(
        editingId
          ? `Updated "${prodName}" (${prodStatus}).`
          : `Created "${prodName}" (${prodStatus}).`
      );
      resetProductForm();
      await loadOverview();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function quickPatchProduct(id: string, patch: Record<string, unknown>, label: string) {
    setErrMsg(null);
    const res = await fetch(`/api/admin/swarna/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setMsg(label);
      await loadOverview();
    } else {
      setErrMsg(data.error || "Update failed.");
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/swarna/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: catName, description: catDesc || undefined }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setCatName("");
      setCatDesc("");
      setMsg("Swarna category created.");
      await loadOverview();
    } else {
      setErrMsg(data.error || "Failed to add category.");
    }
  }

  async function handleCreateScheme(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/swarna/schemes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        shopId: schemeShopId || undefined,
        title: schemeTitle,
        durationMonths: Number(schemeMonths),
        minMonthlyInr: Number(schemeMinAmt),
        bonusBenefit: schemeBonus,
        termsSummary: schemeTerms,
        isActive: true,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setSchemeTitle("");
      setSchemeBonus("");
      setSchemeTerms("");
      setMsg("Monthly gold scheme created.");
      await loadOverview();
    } else {
      setErrMsg(data.error || "Failed to create scheme.");
    }
  }

  async function handleUpdateRates(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/gold-rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sourceName: rateSource,
        rates: [
          { purity: "24K", ratePerGramInr: Number(rate24) },
          { purity: "22K", ratePerGramInr: Number(rate22) },
          { purity: "18K", ratePerGramInr: Number(rate18) },
        ],
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setMsg("Swarna gold benchmark rates published across customer catalogue.");
      await loadOverview();
    } else {
      setErrMsg(data.error || "Failed to update gold rates.");
    }
  }

  async function handleLeadStatusChange(leadId: string, nextStatus: string) {
    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setMsg(`Swarna enquiry status updated to ${nextStatus}.`);
      await loadOverview();
    }
  }

  if (authError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
        <h1 className="font-editorial text-3xl font-semibold text-bhumi-900">
          Swarna-Admin Workspace
        </h1>
        <p className="text-sm text-muted-foreground">{authError}</p>
        <Button variant="swarna" asChild>
          <Link href="/login">Sign In as Swarna-Admin</Link>
        </Button>
      </div>
    );
  }

  const a = overview?.analytics ?? {};
  const visibleProducts = (overview?.products ?? []).filter((p) => {
    if (prodFilterStatus !== "all" && String(p.listing_status) !== prodFilterStatus) return false;
    if (prodSearch.trim()) {
      const q = prodSearch.trim().toLowerCase();
      return `${String(p.name)} ${String(p.shop_name)} ${String(p.category_name)}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  return (
    <DashboardShell
      eyebrow="01 / Swarna Operations"
      title="Swarna-Admin Console"
      subtitle="Manage jewellery products, categories, reference gold rates, savings schemes, and Swarna enquiries."
      badgeText="SWARNA_ADMIN"
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/swarna">View Public Swarna Catalogue</Link>
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2 pb-2 border-b border-ivory-300">
        {(
          [
            ["products", "Jewellery Products"],
            ["categories", "Categories & Schemes"],
            ["rates", "Gold Rates Desk"],
            ["enquiries", "Enquiries & Analytics"],
            ["emails", "Email Logs"],
          ] as Array<[SwarnaTab, string]>
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "swarna" : "outline"}
            onClick={() => setTab(key)}
          >
            {label}
          </Button>
        ))}
      </div>

      {msg && (
        <div className="rounded-[4px] border border-bhumi-200 bg-bhumi-50 p-3.5 text-sm text-bhumi-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {errMsg && (
        <div className="rounded-[4px] border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {errMsg}
        </div>
      )}

      {/* Analytics KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
        {[
          { label: "Published", val: a.publishedProducts ?? 0 },
          { label: "Drafts", val: a.draftProducts ?? 0 },
          { label: "Archived", val: a.archivedProducts ?? 0 },
          { label: "Out of Stock", val: a.outOfStockProducts ?? 0 },
          { label: "Active Schemes", val: a.activeSchemes ?? 0 },
          { label: "Swarna Leads", val: a.totalLeads ?? 0 },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4">
              <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                {kpi.label}
              </div>
              <div className="font-serif text-2xl font-semibold text-bhumi-900 mt-1">
                {kpi.val}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {tab === "products" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                {editingId ? <Pencil className="h-4 w-4 text-swarna-700" /> : <Plus className="h-4 w-4 text-swarna-700" />}
                {editingId ? "Edit Jewellery Product" : "Add Jewellery Product"}
              </CardTitle>
              <CardDescription>
                Published products appear immediately in the customer Swarna catalogue.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProduct} className="space-y-3 text-sm">
                <div>
                  <Label>Product Name</Label>
                  <Input
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Puri Rath 22K Bridal Necklace"
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label>Category</Label>
                    <Select
                      value={prodCategoryId}
                      onChange={(e) => setProdCategoryId(e.target.value)}
                      className="mt-1"
                    >
                      {(overview?.categories ?? []).map((c) => (
                        <option key={String(c.id)} value={String(c.id)}>
                          {String(c.name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Showroom</Label>
                    <Select
                      value={prodShopId}
                      onChange={(e) => setProdShopId(e.target.value)}
                      className="mt-1"
                    >
                      <option value="">SwarnaBhumi Official Desk</option>
                      {(overview?.shops ?? []).map((s) => (
                        <option key={String(s.id)} value={String(s.id)}>
                          {String(s.name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label>Purity</Label>
                    <Select
                      value={prodPurity}
                      onChange={(e) => setProdPurity(e.target.value as "22K" | "24K" | "18K")}
                      className="mt-1"
                    >
                      <option value="22K">22K</option>
                      <option value="24K">24K</option>
                      <option value="18K">18K</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Gross (g)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={prodGrossWt}
                      onChange={(e) => setProdGrossWt(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Net Gold (g)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      required
                      value={prodNetWt}
                      onChange={(e) => setProdNetWt(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label>Making Type</Label>
                    <Select
                      value={prodMcType}
                      onChange={(e) =>
                        setProdMcType(e.target.value as "percentage" | "per_gram" | "flat")
                      }
                      className="mt-1"
                    >
                      <option value="percentage">% of Gold</option>
                      <option value="per_gram">₹ / gram</option>
                      <option value="flat">Flat ₹</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Making Val</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={prodMcVal}
                      onChange={(e) => setProdMcVal(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Wastage %</Label>
                    <Input
                      type="number"
                      step="0.1"
                      value={prodWastage}
                      onChange={(e) => setProdWastage(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label>HUID Code</Label>
                    <Input
                      value={prodHuid}
                      onChange={(e) => setProdHuid(e.target.value)}
                      placeholder="Optional"
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Availability</Label>
                    <Select
                      value={prodStock}
                      onChange={(e) =>
                        setProdStock(e.target.value as "in_stock" | "made_to_order" | "out_of_stock")
                      }
                      className="mt-1"
                    >
                      <option value="in_stock">In Stock</option>
                      <option value="made_to_order">Made to Order</option>
                      <option value="out_of_stock">Out of Stock</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Status</Label>
                    <Select
                      value={prodStatus}
                      onChange={(e) =>
                        setProdStatus(e.target.value as "draft" | "published" | "archived")
                      }
                      className="mt-1"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="archived">Archived</option>
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea
                    rows={2}
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="Craftsmanship, hallmark details, finish..."
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 space-y-2">
                  <Label className="flex items-center gap-1.5">
                    <ImagePlus className="h-3.5 w-3.5 text-swarna-700" />
                    Product Image (JPEG/PNG/WEBP ≤ 5 MB)
                  </Label>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploadingImg}
                  />
                  {prodImages.length > 0 && (
                    <div className="flex gap-2 flex-wrap pt-1">
                      {prodImages.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt="Product preview"
                          className="h-14 w-14 rounded-[4px] object-cover border border-ivory-300"
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button type="submit" variant="swarna" disabled={saving} className="flex-1">
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingId ? "Save Changes" : "Create Product"}
                  </Button>
                  {editingId && (
                    <Button type="button" variant="outline" onClick={resetProductForm}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="text-2xl">
                Jewellery Catalogue Inventory ({visibleProducts.length})
              </CardTitle>
              <div className="flex flex-wrap gap-2 pt-2">
                <Input
                  value={prodSearch}
                  onChange={(e) => setProdSearch(e.target.value)}
                  placeholder="Search product or shop..."
                  className="max-w-xs"
                />
                <Select
                  value={prodFilterStatus}
                  onChange={(e) => setProdFilterStatus(e.target.value)}
                  className="w-40"
                >
                  <option value="all">All Statuses</option>
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                  <option value="archived">Archived</option>
                </Select>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {loading && <p className="text-muted-foreground">Loading products...</p>}
              {!loading && visibleProducts.length === 0 && (
                <p className="text-muted-foreground py-4">No jewellery products match filters.</p>
              )}
              {visibleProducts.map((p) => {
                const imgs = Array.isArray(p.image_urls) ? (p.image_urls as string[]) : [];
                return (
                  <div
                    key={String(p.id)}
                    className="rounded-[4px] border border-ivory-300 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={imgs[0] || "/images/swarna-necklace.svg"}
                        alt={String(p.name)}
                        className="h-14 w-14 rounded-[4px] object-cover border border-ivory-300 bg-swarna-50"
                      />
                      <div>
                        <div className="font-semibold text-sm text-bhumi-900 flex flex-wrap items-center gap-1.5">
                          {String(p.name)}
                          <Badge variant={p.listing_status === "published" ? "success" : "outline"}>
                            {String(p.listing_status)}
                          </Badge>
                          <Badge variant="outline">{String(p.stock_status).replaceAll("_", " ")}</Badge>
                        </div>
                        <div className="text-muted-foreground mt-0.5">
                          {String(p.purity)} &middot; {String(p.net_gold_weight_g)}g net &middot;{" "}
                          {String(p.shop_name)} ({String(p.category_name)})
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => startEditProduct(p)}>
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      {p.listing_status !== "published" ? (
                        <Button
                          size="sm"
                          variant="swarna"
                          onClick={() =>
                            quickPatchProduct(
                              String(p.id),
                              { listingStatus: "published", isActive: true },
                              `Published "${String(p.name)}" to customer Swarna catalogue.`
                            )
                          }
                        >
                          Publish
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            quickPatchProduct(
                              String(p.id),
                              { listingStatus: "draft" },
                              `Moved "${String(p.name)}" to draft.`
                            )
                          }
                        >
                          Set Draft
                        </Button>
                      )}
                      {p.listing_status !== "archived" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            quickPatchProduct(
                              String(p.id),
                              { listingStatus: "archived", isActive: false },
                              `Archived "${String(p.name)}".`
                            )
                          }
                        >
                          <Archive className="h-3 w-3" />
                          Archive
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "categories" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <FolderPlus className="h-5 w-5 text-swarna-700" />
                Jewellery Categories ({overview?.categories.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateCategory} className="space-y-2.5">
                <Input
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Category Name (e.g. Temple Sets)"
                />
                <Input
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Optional description"
                />
                <Button type="submit" size="sm" variant="swarna">
                  Create Category
                </Button>
              </form>
              <div className="space-y-2 text-xs">
                {(overview?.categories ?? []).map((c) => (
                  <div
                    key={String(c.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex items-center justify-between"
                  >
                    <div>
                      <strong>{String(c.name)}</strong>{" "}
                      <span className="text-muted-foreground">({String(c.slug)})</span>
                    </div>
                    <Badge variant={c.is_active !== false ? "success" : "outline"}>
                      {c.is_active !== false ? "Active" : "Hidden"}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Sparkles className="h-5 w-5 text-swarna-700" />
                Gold Savings Schemes ({overview?.schemes.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleCreateScheme} className="space-y-2.5">
                <Input
                  required
                  value={schemeTitle}
                  onChange={(e) => setSchemeTitle(e.target.value)}
                  placeholder="Scheme Title (e.g. Swarna Dhan 11+1)"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    required
                    value={schemeMonths}
                    onChange={(e) => setSchemeMonths(e.target.value)}
                    placeholder="Duration Months"
                  />
                  <Input
                    type="number"
                    required
                    value={schemeMinAmt}
                    onChange={(e) => setSchemeMinAmt(e.target.value)}
                    placeholder="Min Monthly ₹"
                  />
                </div>
                <Input
                  required
                  value={schemeBonus}
                  onChange={(e) => setSchemeBonus(e.target.value)}
                  placeholder="Maturity Benefit"
                />
                <Input
                  required
                  value={schemeTerms}
                  onChange={(e) => setSchemeTerms(e.target.value)}
                  placeholder="Terms summary"
                />
                <Button type="submit" size="sm" variant="swarna">
                  Add Gold Scheme
                </Button>
              </form>
              <div className="space-y-2 text-xs">
                {(overview?.schemes ?? []).map((sc) => (
                  <div
                    key={String(sc.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex justify-between items-center"
                  >
                    <div>
                      <strong>{String(sc.title)}</strong> &middot; {String(sc.shop_name)} (
                      {String(sc.duration_months)} mo)
                    </div>
                    <Badge variant={sc.is_active ? "success" : "outline"}>
                      {sc.is_active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "rates" && (
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <Coins className="h-5 w-5 text-swarna-700" />
              Publish Odisha Gold Reference Rates
            </CardTitle>
            <CardDescription>
              Updates 24K, 22K, and 18K benchmark estimates immediately across the customer Swarna
              catalogue.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateRates} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>24K (₹/g)</Label>
                  <Input
                    type="number"
                    required
                    value={rate24}
                    onChange={(e) => setRate24(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>22K (₹/g)</Label>
                  <Input
                    type="number"
                    required
                    value={rate22}
                    onChange={(e) => setRate22(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>18K (₹/g)</Label>
                  <Input
                    type="number"
                    required
                    value={rate18}
                    onChange={(e) => setRate18(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
              <div>
                <Label>Source Label</Label>
                <Input
                  required
                  value={rateSource}
                  onChange={(e) => setRateSource(e.target.value)}
                  className="mt-1"
                />
              </div>
              <Button type="submit" variant="swarna">
                Publish Gold Rates
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "enquiries" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Swarna Lead Funnel Analytics</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {!overview || overview.leadFunnel.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-[4px] border border-dashed border-ivory-300 bg-ivory-50 text-xs text-muted-foreground">
                  No Swarna enquiries recorded yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.leadFunnel}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E1D1" />
                    <XAxis dataKey="status" tick={{ fontSize: 10, fill: "#5F6660" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5F6660" }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#C29338" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">
                Swarna Customer Enquiries ({overview?.leads.length ?? 0})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {(overview?.leads ?? []).map((l) => (
                <div
                  key={String(l.id)}
                  className="rounded-[4px] border border-ivory-300 p-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-sm text-bhumi-900">
                      {String(l.lead_code)} &middot; {String(l.customer_name)}
                    </div>
                    <div className="text-muted-foreground">
                      {String(l.customer_email)} &middot; {String(l.customer_phone)} &middot;{" "}
                      {String(l.product_name || l.shop_name || "General Swarna Enquiry")}
                    </div>
                  </div>
                  <Select
                    value={String(l.status)}
                    onChange={(e) => handleLeadStatusChange(String(l.id), e.target.value)}
                    className="w-48"
                  >
                    {ALL_LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </Select>
                </div>
              ))}
              {(overview?.leads ?? []).length === 0 && (
                <p className="text-muted-foreground">No Swarna enquiries yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "emails" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <Mail className="h-5 w-5 text-swarna-700" />
              Swarna Transactional Email Delivery Logs
            </CardTitle>
            <CardDescription>
              Logged Brevo Free SMTP dispatches &amp; graceful failure audit records.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(overview?.emailLogs ?? []).map((log) => (
              <div
                key={String(log.id)}
                className="rounded-[4px] border border-ivory-300 p-3 flex flex-wrap justify-between gap-2"
              >
                <div>
                  <div className="font-semibold text-bhumi-900">
                    {String(log.template_key)} &rarr; {String(log.recipient_email)}
                  </div>
                  <div className="text-muted-foreground">{String(log.subject)}</div>
                  {Boolean(log.error_message) && (
                    <div className="text-red-700 mt-0.5">{String(log.error_message)}</div>
                  )}
                </div>
                <Badge
                  variant={
                    log.status === "sent"
                      ? "success"
                      : log.status === "failed"
                      ? "danger"
                      : "outline"
                  }
                >
                  {String(log.status)}
                </Badge>
              </div>
            ))}
            {(overview?.emailLogs ?? []).length === 0 && (
              <p className="text-muted-foreground">No Swarna email logs recorded yet.</p>
            )}
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
}
