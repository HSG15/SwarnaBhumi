"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  FileUp,
  IndianRupee,
  PlusCircle,
  ShieldCheck,
  Store,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatInr } from "@/lib/services/gold-calculator";

export default function PartnerDashboardPage() {
  const [unauth, setUnauth] = useState(false);
  const [partner, setPartner] = useState<Record<string, unknown> | null>(null);
  const [documents, setDocuments] = useState<Array<Record<string, unknown>>>([]);
  const [shops, setShops] = useState<Array<Record<string, unknown>>>([]);
  const [products, setProducts] = useState<Array<Record<string, unknown>>>([]);
  const [properties, setProperties] = useState<Array<Record<string, unknown>>>([]);
  const [leads, setLeads] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [commissions, setCommissions] = useState<Array<Record<string, unknown>>>([]);
  const [cities, setCities] = useState<
    Array<{ id: string; district_id: string; state_id?: string; name: string }>
  >([]);
  const [districts, setDistricts] = useState<Array<{ id: string; state_id: string; name: string }>>(
    []
  );
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [docType, setDocType] = useState("gst_certificate");
  const [docNumber, setDocNumber] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);

  const [shopName, setShopName] = useState("");
  const [shopCityId, setShopCityId] = useState("");
  const [shopAddress, setShopAddress] = useState("");
  const [shopPhone, setShopPhone] = useState("");
  const [shopBis, setShopBis] = useState("");
  const [shopMc, setShopMc] = useState("8.0");

  const [prodShopId, setProdShopId] = useState("");
  const [prodCatId, setProdCatId] = useState("");
  const [prodName, setProdName] = useState("");
  const [prodPurity, setProdPurity] = useState("22K");
  const [prodWeight, setProdWeight] = useState("15");
  const [prodMcVal, setProdMcVal] = useState("8.5");
  const [prodHuid, setProdHuid] = useState("");

  const [propTitle, setPropTitle] = useState("");
  const [propType, setPropType] = useState("residential_plot");
  const [propDistrictId, setPropDistrictId] = useState("");
  const [propCityId, setPropCityId] = useState("");
  const [propAddress, setPropAddress] = useState("");
  const [propPrice, setPropPrice] = useState("");
  const [propArea, setPropArea] = useState("");
  const [propDesc, setPropDesc] = useState("");
  const [propReraApp, setPropReraApp] = useState(false);
  const [propReraNo, setPropReraNo] = useState("");
  const [propReraValid, setPropReraValid] = useState("");

  async function loadAll() {
    const [meRes, geoRes, swRes] = await Promise.all([
      fetch("/api/partners/me"),
      fetch("/api/geography"),
      fetch("/api/swarna/products"),
    ]);
    if (meRes.status === 401) {
      setUnauth(true);
      return;
    }
    const [meJson, geoJson, swJson] = await Promise.all([
      meRes.json(),
      geoRes.json(),
      swRes.json(),
    ]);
    if (meJson.ok) {
      setPartner(meJson.data.partner);
      setDocuments(meJson.data.documents ?? []);
      setShops(meJson.data.shops ?? []);
      setProducts(meJson.data.products ?? []);
      setProperties(meJson.data.properties ?? []);
      if (meJson.data.shops?.[0] && !prodShopId) setProdShopId(meJson.data.shops[0].id);
    }
    if (geoJson.ok) {
      setDistricts(geoJson.data.districts ?? []);
      setCities(geoJson.data.cities ?? []);
    }
    if (swJson.ok) {
      setCategories(swJson.data.categories ?? []);
      if (swJson.data.categories?.[0] && !prodCatId) setProdCatId(swJson.data.categories[0].id);
    }

    const [leadRes, bookRes, comRes] = await Promise.all([
      fetch("/api/leads").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/bookings").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/commissions").then((r) => (r.ok ? r.json() : null)),
    ]);
    if (leadRes?.ok) setLeads(leadRes.data.leads ?? []);
    if (bookRes?.ok) setBookings(bookRes.data.bookingRequests ?? []);
    if (comRes?.ok) setCommissions(comRes.data.records ?? []);
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDocUpload(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      let filePath = "/api/storage/demo-placeholder.pdf";
      let fileName = `${docType}.pdf`;
      let mimeType = "application/pdf";
      let fileSizeBytes = 1024;

      if (docFile) {
        const fd = new FormData();
        fd.append("file", docFile);
        fd.append("bucket", "partner-documents");
        const upRes = await fetch("/api/storage/upload", { method: "POST", body: fd });
        const upData = await upRes.json();
        if (!upRes.ok || !upData.ok) throw new Error(upData.error || "File upload failed.");
        filePath = upData.data.storagePath;
        fileName = upData.data.safeFileName;
        mimeType = docFile.type || "application/pdf";
        fileSizeBytes = upData.data.sizeBytes;
      }

      const regRes = await fetch("/api/partners/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentType: docType,
          documentNumber: docNumber || null,
          filePath,
          fileName,
          mimeType,
          fileSizeBytes,
        }),
      });
      const regData = await regRes.json();
      if (!regRes.ok || !regData.ok) throw new Error(regData.error || "Document submission failed.");
      setStatusMsg("Compliance document recorded for admin verification.");
      setDocNumber("");
      setDocFile(null);
      await loadAll();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    }
  }

  async function handleCreateShop(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const city = cities.find((c) => c.id === shopCityId);
    const res = await fetch("/api/partners/listings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "gold_shop",
        data: {
          name: shopName,
          cityId: shopCityId,
          districtId: city?.district_id ?? null,
          address: shopAddress,
          phone: shopPhone,
          bisLicenseNo: shopBis || null,
          baseMakingChargePct: Number(shopMc),
        },
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Failed to create gold shop.");
      return;
    }
    setStatusMsg("Gold shop created (pending admin publish review).");
    setShopName("");
    await loadAll();
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const res = await fetch("/api/partners/listings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "jewellery_product",
        data: {
          shopId: prodShopId,
          categoryId: prodCatId,
          name: prodName,
          purity: prodPurity,
          grossWeightG: Number(prodWeight),
          netGoldWeightG: Number(prodWeight),
          makingChargeType: "percentage",
          makingChargeValue: Number(prodMcVal),
          huidCode: prodHuid || null,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Failed to add product.");
      return;
    }
    setStatusMsg("Jewellery product submitted for verification.");
    setProdName("");
    await loadAll();
  }

  async function handleCreateProperty(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const dist = districts.find((d) => d.id === propDistrictId);
    const res = await fetch("/api/partners/listings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "property",
        data: {
          title: propTitle,
          propertyType: propType,
          description: propDesc,
          stateId: dist?.state_id ?? "10000000-0000-4000-8000-000000000001",
          districtId: propDistrictId,
          cityId: propCityId,
          addressLine: propAddress,
          totalPriceInr: Number(propPrice),
          areaSqft: Number(propArea),
          reraApplicable: propReraApp,
          reraNumber: propReraNo || null,
          reraValidUntil: propReraValid || null,
        },
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Failed to submit property.");
      return;
    }
    setStatusMsg("Property listing submitted for compliance & RERA review.");
    setPropTitle("");
    await loadAll();
  }

  async function handleBookingAction(id: string, action: string, extra?: Record<string, unknown>) {
    setErrorMsg(null);
    const res = await fetch(`/api/bookings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...extra }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setErrorMsg(data.error || "Booking action failed.");
      return;
    }
    setStatusMsg(`Booking updated (${action}).`);
    await loadAll();
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-semibold">Partner Hub</h1>
        <Button asChild>
          <Link href="/login">Sign In as Partner</Link>
        </Button>
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <Store className="mx-auto h-10 w-10 text-swarna-700" />
        <h1 className="font-editorial text-3xl font-semibold">No Partner Profile Found</h1>
        <p className="text-sm text-muted-foreground">
          Apply to join SwarnaBhumi as a verified jeweller, builder, or property partner.
        </p>
        <Button asChild>
          <Link href="/partner/apply">Apply as Partner</Link>
        </Button>
      </div>
    );
  }

  const isApproved = partner.approval_status === "approved";

  return (
    <DashboardShell
      eyebrow={`${String(partner.partner_type).replaceAll("_", " ")} · ${String(partner.vertical).toUpperCase()}`}
      title={String(partner.business_name)}
      subtitle="Manage compliance documents, inventory listings, customer enquiries, bookings, and commission statements."
      actions={
        <div className="flex gap-2">
          <Badge variant={isApproved ? "success" : "warning"}>
            Approval: {String(partner.approval_status)}
          </Badge>
          <Badge variant="outline">
            Badge: {String(partner.verification_badge).replaceAll("_", " ")}
          </Badge>
        </div>
      }
      quickLinks={[
        { href: "/dashboard/partner", label: "Partner Hub", active: true },
        { href: "/swarna", label: "Swarna Public View" },
        { href: "/bhumi", label: "Bhumi Public View" },
      ]}
    >
      {!isApproved && (
        <div className="flex items-start gap-2.5 rounded-[4px] border border-swarna-200 bg-swarna-50 p-4 text-sm text-bhumi-900">
          <AlertCircle className="h-5 w-5 shrink-0 text-swarna-700" />
          <div>
            <strong>Pending Approval:</strong> Your partner application is currently{" "}
            <strong>{String(partner.approval_status)}</strong>. Upload compliance documents below;
            unapproved partners cannot publish public listings.
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-[4px] border border-bhumi-200 bg-bhumi-50 p-3.5 text-sm text-bhumi-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-bhumi-600" />
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[4px] border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {errorMsg}
        </div>
      )}

      {/* Compliance Document Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <FileUp className="h-5 w-5 text-swarna-700" />
            Verification &amp; Compliance Documents
          </CardTitle>
          <CardDescription>
            Accepted: PDF, JPG, PNG, WEBP up to 5 MB (validated server-side).
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleDocUpload} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Document Type</Label>
                <Select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="mt-1.5"
                >
                  <option value="gst_certificate">GST Certificate</option>
                  <option value="pan_card">PAN Card</option>
                  <option value="bis_license">BIS Jeweller License</option>
                  <option value="rera_registration">ORERA Registration</option>
                  <option value="identity_proof">Authorized Signatory ID</option>
                </Select>
              </div>
              <div>
                <Label>Document / License No.</Label>
                <Input
                  value={docNumber}
                  onChange={(e) => setDocNumber(e.target.value)}
                  placeholder="Optional reference no."
                  className="mt-1.5"
                />
              </div>
            </div>
            <div>
              <Label>Upload Document File (PDF / Image)</Label>
              <Input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                className="mt-1.5"
              />
            </div>
            <Button type="submit" size="sm">
              Submit Document for Review
            </Button>
          </form>

          <div className="space-y-2 text-sm">
            <div className="eyebrow-label text-bhumi-700">
              Submitted Documents ({documents.length})
            </div>
            {documents.map((d) => (
              <div
                key={String(d.id)}
                className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 text-xs flex justify-between"
              >
                <div>
                  <strong className="uppercase">{String(d.document_type)}</strong> &mdash;{" "}
                  {String(d.file_name)}
                </div>
                <Badge variant={d.review_status === "approved" ? "success" : "outline"}>
                  {String(d.review_status)}
                </Badge>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Listings Management */}
      {isApproved && (
        <div className="grid gap-6 lg:grid-cols-2">
          {partner.vertical !== "bhumi" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <PlusCircle className="h-5 w-5 text-swarna-700" />
                  Swarna Shops &amp; Jewellery Inventory
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <form onSubmit={handleCreateShop} className="space-y-2.5 border-b border-ivory-300 pb-5">
                  <div className="font-semibold text-sm text-bhumi-900">
                    Register New Gold Showroom
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      required
                      value={shopName}
                      onChange={(e) => setShopName(e.target.value)}
                      placeholder="Showroom Name"
                    />
                    <Select
                      required
                      value={shopCityId}
                      onChange={(e) => setShopCityId(e.target.value)}
                    >
                      <option value="">City</option>
                      {cities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      required
                      value={shopPhone}
                      onChange={(e) => setShopPhone(e.target.value)}
                      placeholder="Phone"
                    />
                    <Input
                      value={shopBis}
                      onChange={(e) => setShopBis(e.target.value)}
                      placeholder="BIS License"
                    />
                    <Input
                      type="number"
                      step="0.1"
                      value={shopMc}
                      onChange={(e) => setShopMc(e.target.value)}
                      placeholder="Base MC %"
                    />
                  </div>
                  <Input
                    required
                    value={shopAddress}
                    onChange={(e) => setShopAddress(e.target.value)}
                    placeholder="Showroom Address"
                  />
                  <Button type="submit" size="sm" variant="swarna">
                    Add Showroom
                  </Button>
                </form>

                <form onSubmit={handleCreateProduct} className="space-y-2.5">
                  <div className="font-semibold text-sm text-bhumi-900">
                    Add Jewellery Product
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      required
                      value={prodShopId}
                      onChange={(e) => setProdShopId(e.target.value)}
                    >
                      <option value="">Select Showroom</option>
                      {shops.map((s) => (
                        <option key={String(s.id)} value={String(s.id)}>
                          {String(s.name)}
                        </option>
                      ))}
                    </Select>
                    <Select
                      required
                      value={prodCatId}
                      onChange={(e) => setProdCatId(e.target.value)}
                    >
                      <option value="">Category</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Input
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Product Name (e.g. 22K Bridal Choker)"
                  />
                  <div className="grid grid-cols-4 gap-2">
                    <Select value={prodPurity} onChange={(e) => setProdPurity(e.target.value)}>
                      <option value="22K">22K</option>
                      <option value="24K">24K</option>
                      <option value="18K">18K</option>
                    </Select>
                    <Input
                      type="number"
                      step="0.1"
                      value={prodWeight}
                      onChange={(e) => setProdWeight(e.target.value)}
                      placeholder="Weight g"
                    />
                    <Input
                      type="number"
                      step="0.1"
                      value={prodMcVal}
                      onChange={(e) => setProdMcVal(e.target.value)}
                      placeholder="MC %"
                    />
                    <Input
                      value={prodHuid}
                      onChange={(e) => setProdHuid(e.target.value)}
                      placeholder="HUID"
                    />
                  </div>
                  <Button type="submit" size="sm">
                    Add Product
                  </Button>
                </form>

                <div className="space-y-1.5 text-xs pt-3 border-t border-ivory-300">
                  <div className="eyebrow-label text-bhumi-700">
                    Your Products ({products.length})
                  </div>
                  {products.map((pr) => (
                    <div
                      key={String(pr.id)}
                      className="flex justify-between border border-ivory-300 rounded-[4px] p-2.5"
                    >
                      <span>
                        {String(pr.name)} ({String(pr.purity)})
                      </span>
                      <Badge variant={pr.is_published ? "success" : "warning"}>
                        {pr.is_published ? "Published" : String(pr.verification_status)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {partner.vertical !== "swarna" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-2xl">
                  <ShieldCheck className="h-5 w-5 text-bhumi-600" />
                  Bhumi Property Listings
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <form onSubmit={handleCreateProperty} className="space-y-2.5">
                  <Input
                    required
                    value={propTitle}
                    onChange={(e) => setPropTitle(e.target.value)}
                    placeholder="Property Title (e.g. East Facing Plot in Angul)"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <Select value={propType} onChange={(e) => setPropType(e.target.value)}>
                      <option value="residential_plot">Residential Plot</option>
                      <option value="commercial_plot">Commercial Plot</option>
                      <option value="independent_house">Independent House</option>
                      <option value="apartment">Apartment</option>
                      <option value="villa">Villa</option>
                      <option value="agricultural_land">Agricultural Land</option>
                    </Select>
                    <Select
                      required
                      value={propDistrictId}
                      onChange={(e) => {
                        setPropDistrictId(e.target.value);
                        setPropCityId("");
                      }}
                    >
                      <option value="">District</option>
                      {districts.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </Select>
                    <Select
                      required
                      value={propCityId}
                      onChange={(e) => setPropCityId(e.target.value)}
                    >
                      <option value="">City</option>
                      {cities
                        .filter((c) => !propDistrictId || c.district_id === propDistrictId)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      required
                      type="number"
                      value={propPrice}
                      onChange={(e) => setPropPrice(e.target.value)}
                      placeholder="Price (INR)"
                    />
                    <Input
                      required
                      type="number"
                      value={propArea}
                      onChange={(e) => setPropArea(e.target.value)}
                      placeholder="Area (sq.ft)"
                    />
                    <Input
                      required
                      value={propAddress}
                      onChange={(e) => setPropAddress(e.target.value)}
                      placeholder="Address Line"
                    />
                  </div>
                  <Textarea
                    required
                    value={propDesc}
                    onChange={(e) => setPropDesc(e.target.value)}
                    placeholder="Road width, dimensions, utilities, landmarks..."
                  />
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={propReraApp}
                        onChange={(e) => setPropReraApp(e.target.checked)}
                      />
                      ORERA Applicable
                    </label>
                    {propReraApp && (
                      <>
                        <Input
                          value={propReraNo}
                          onChange={(e) => setPropReraNo(e.target.value)}
                          placeholder="RERA No."
                          className="w-36 h-8 text-xs"
                        />
                        <Input
                          type="date"
                          value={propReraValid}
                          onChange={(e) => setPropReraValid(e.target.value)}
                          className="w-36 h-8 text-xs"
                        />
                      </>
                    )}
                  </div>
                  <Button type="submit" size="sm">
                    Submit Property for Review
                  </Button>
                </form>

                <div className="space-y-1.5 text-xs pt-3 border-t border-ivory-300">
                  <div className="eyebrow-label text-bhumi-700">
                    Your Properties ({properties.length})
                  </div>
                  {properties.map((pr) => (
                    <div
                      key={String(pr.id)}
                      className="flex justify-between border border-ivory-300 rounded-[4px] p-2.5"
                    >
                      <span className="truncate max-w-[260px]">
                        {String(pr.title)} ({formatInr(Number(pr.total_price_inr))})
                      </span>
                      <Badge variant={pr.listing_status === "published" ? "success" : "warning"}>
                        {String(pr.listing_status)}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Partner Leads, Bookings & Commissions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Assigned Enquiries &amp; Bookings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {bookings.length === 0 ? (
              <p className="text-muted-foreground text-xs">No booking requests yet.</p>
            ) : (
              bookings.map((b) => (
                <div
                  key={String(b.id)}
                  className="rounded-[4px] border border-ivory-300 bg-ivory-50/50 p-3.5 space-y-2.5"
                >
                  <div className="flex justify-between items-center">
                    <strong className="text-bhumi-900">
                      {String(b.request_code)}{" "}
                      {b.booking_code ? `(${String(b.booking_code)})` : ""}
                    </strong>
                    <Badge variant="outline">{String(b.workflow_stage || b.status)}</Badge>
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Customer: {String(b.customer_name)} &middot; Amount:{" "}
                    {formatInr(Number(b.agreed_amount_inr || b.quoted_amount_inr))}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!b.booking_id && b.status === "submitted" && (
                      <>
                        <Button
                          size="sm"
                          variant="swarna"
                          onClick={() => handleBookingAction(String(b.id), "partner_confirm")}
                        >
                          Confirm Booking
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleBookingAction(String(b.id), "partner_reject", {
                              notes: "Unable to honor requested terms",
                            })
                          }
                        >
                          Decline
                        </Button>
                      </>
                    )}
                    {Boolean(b.booking_id) && b.transaction_status !== "completed" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleBookingAction(String(b.booking_id), "record_mock_payment", {
                              paymentMode: "demo_mock_payment",
                              notes: "Showroom/seller confirmation payment log (demo)",
                            })
                          }
                        >
                          Log Demo Payment
                        </Button>
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() =>
                            handleBookingAction(String(b.booking_id), "complete_transaction", {
                              sellerInvoiceNo: `INV-${String(b.booking_code)}`,
                            })
                          }
                        >
                          Complete Sale
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))
            )}

            <div className="border-t border-ivory-300 pt-3 space-y-2">
              <div className="eyebrow-label text-bhumi-700">
                Customer Enquiries ({leads.length})
              </div>
              {leads.slice(0, 5).map((l) => (
                <div
                  key={String(l.id)}
                  className="rounded-[4px] border border-ivory-300 p-2.5 text-xs flex justify-between"
                >
                  <span>
                    <strong>{String(l.lead_code)}</strong> &middot; {String(l.customer_name)}
                  </span>
                  <Badge variant="outline">{String(l.status)}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <IndianRupee className="h-5 w-5 text-swarna-700" />
              Commission Statements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {commissions.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Commissions appear automatically when bookings confirm and transactions complete.
              </p>
            ) : (
              commissions.map((c) => (
                <div
                  key={String(c.id)}
                  className="rounded-[4px] border border-ivory-300 bg-ivory-50/50 p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex justify-between font-semibold text-bhumi-900">
                    <span>
                      {String(c.commission_code)} ({String(c.booking_code)})
                    </span>
                    <Badge variant={c.status === "settled" ? "success" : "warning"}>
                      {String(c.status)}
                    </Badge>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Gross: {formatInr(Number(c.gross_transaction_inr))}</span>
                    <span>Payable: {formatInr(Number(c.payable_amount_inr))}</span>
                    <span>Settled: {formatInr(Number(c.received_amount_inr))}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
