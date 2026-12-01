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
  Building2,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { formatInr } from "@/lib/services/gold-calculator";
import { ALL_LEAD_STATUSES, type PropertyType } from "@/lib/types/domain";

type BhumiTab = "properties" | "locations" | "enquiries" | "emails";

export default function BhumiAdminDashboardPage() {
  const [authError, setAuthError] = useState<string | null>(null);
  const [tab, setTab] = useState<BhumiTab>("properties");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<{
    analytics: Record<string, number>;
    leadFunnel: Array<{ status: string; count: number }>;
    properties: Array<Record<string, unknown>>;
    partners: Array<Record<string, unknown>>;
    geography: {
      states: Array<Record<string, unknown>>;
      districts: Array<Record<string, unknown>>;
      cities: Array<Record<string, unknown>>;
      localities: Array<Record<string, unknown>>;
    };
    leads: Array<Record<string, unknown>>;
    siteVisits: Array<Record<string, unknown>>;
    emailLogs: Array<Record<string, unknown>>;
  } | null>(null);

  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Property Editor state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [propTitle, setPropTitle] = useState("");
  const [propType, setPropType] = useState<PropertyType>("residential_plot");
  const [propStateId, setPropStateId] = useState("");
  const [propDistrictId, setPropDistrictId] = useState("");
  const [propCityId, setPropCityId] = useState("");
  const [propLocalityId, setPropLocalityId] = useState("");
  const [propPartnerId, setPropPartnerId] = useState("");
  const [propAddress, setPropAddress] = useState("");
  const [propPrice, setPropPrice] = useState("2500000");
  const [propArea, setPropArea] = useState("2400");
  const [propDimensions, setPropDimensions] = useState("40 ft x 60 ft");
  const [propFacing, setPropFacing] = useState("East");
  const [propRoad, setPropRoad] = useState("30 ft Blacktop Road");
  const [propWater, setPropWater] = useState(true);
  const [propElec, setPropElec] = useState(true);
  const [propAvailability, setPropAvailability] = useState<
    "available" | "under_negotiation" | "booked" | "sold" | "inactive"
  >("available");
  const [propStatus, setPropStatus] = useState<"draft" | "published" | "archived">("published");
  const [propDocStatus, setPropDocStatus] = useState<
    "not_submitted" | "documents_received" | "under_review" | "reviewed_with_notes" | "legally_verified"
  >("documents_received");
  const [propReraApplicable, setPropReraApplicable] = useState(false);
  const [propReraNo, setPropReraNo] = useState("");
  const [propReraExemption, setPropReraExemption] = useState("");
  const [propDesc, setPropDesc] = useState("");
  const [propAmenities, setPropAmenities] = useState("Gated Boundary, Street Lighting");
  const [propImages, setPropImages] = useState<string[]>([]);
  const [uploadingImg, setUploadingImg] = useState(false);

  const [propFilterStatus, setPropFilterStatus] = useState("all");
  const [propSearch, setPropSearch] = useState("");

  // Location creation
  const [newLocCityId, setNewLocCityId] = useState("");
  const [newLocName, setNewLocName] = useState("");
  const [newLocPin, setNewLocPin] = useState("");

  async function loadOverview() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/bhumi/overview");
      const json = await res.json();
      if (res.status === 401 || res.status === 403 || !res.ok || !json.ok) {
        setAuthError(
          json.error || "Bhumi-Admin access required. Please sign in with Bhumi-Admin credentials."
        );
        return;
      }
      setAuthError(null);
      const data = json.data;
      setOverview(data);
      if (data.geography?.states?.[0] && !propStateId) setPropStateId(String(data.geography.states[0].id));
      if (data.geography?.districts?.[0] && !propDistrictId)
        setPropDistrictId(String(data.geography.districts[0].id));
      if (data.geography?.cities?.[0]) {
        if (!propCityId) setPropCityId(String(data.geography.cities[0].id));
        if (!newLocCityId) setNewLocCityId(String(data.geography.cities[0].id));
      }
      if (data.partners?.[0] && !propPartnerId) setPropPartnerId(String(data.partners[0].id));
    } catch {
      setErrMsg("Unable to load Bhumi-Admin workspace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function resetPropForm() {
    setEditingId(null);
    setPropTitle("");
    setPropType("residential_plot");
    setPropAddress("");
    setPropPrice("2500000");
    setPropArea("2400");
    setPropAvailability("available");
    setPropStatus("published");
    setPropReraApplicable(false);
    setPropReraNo("");
    setPropReraExemption("");
    setPropDesc("");
    setPropImages([]);
  }

  function startEditProperty(p: Record<string, unknown>) {
    setEditingId(String(p.id));
    setPropTitle(String(p.title ?? ""));
    setPropType((p.property_type as PropertyType) || "residential_plot");
    setPropStateId(String(p.state_id ?? ""));
    setPropDistrictId(String(p.district_id ?? ""));
    setPropCityId(String(p.city_id ?? ""));
    setPropLocalityId(String(p.locality_id ?? ""));
    setPropPartnerId(String(p.partner_id ?? ""));
    setPropAddress(String(p.address_line ?? ""));
    setPropPrice(String(p.total_price_inr ?? "2500000"));
    setPropArea(String(p.area_sqft ?? "2400"));
    setPropDimensions(String(p.dimensions ?? ""));
    setPropFacing(String(p.facing ?? ""));
    setPropRoad(String(p.road_access ?? ""));
    setPropWater(Boolean(p.water_available));
    setPropElec(Boolean(p.electricity_available));
    setPropAvailability(
      (p.availability_status as "available" | "under_negotiation" | "booked" | "sold" | "inactive") ||
        "available"
    );
    setPropStatus((p.listing_status as "draft" | "published" | "archived") || "draft");
    setPropDocStatus(
      (p.document_review_status as
        | "not_submitted"
        | "documents_received"
        | "under_review"
        | "reviewed_with_notes"
        | "legally_verified") || "documents_received"
    );
    setPropReraApplicable(Boolean(p.rera_applicable));
    setPropReraNo(String(p.rera_number ?? ""));
    setPropReraExemption(String(p.rera_exemption_note ?? ""));
    setPropDesc(String(p.description ?? ""));
    setPropAmenities(
      Array.isArray(p.amenities) ? (p.amenities as string[]).join(", ") : ""
    );
    setPropImages(Array.isArray(p.image_urls) ? (p.image_urls as string[]) : []);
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
      fd.append("vertical", "bhumi");
      const res = await fetch("/api/storage/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Image upload failed.");
      setPropImages((prev) => [data.data.publicUrl || data.data.storagePath, ...prev]);
      setMsg("Property image uploaded to Storage.");
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploadingImg(false);
    }
  }

  async function handleSaveProperty(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    setErrMsg(null);
    try {
      const payload = {
        partnerId: propPartnerId || undefined,
        title: propTitle,
        propertyType: propType,
        description: propDesc,
        stateId: propStateId,
        districtId: propDistrictId,
        cityId: propCityId,
        localityId: propLocalityId || null,
        addressLine: propAddress,
        totalPriceInr: Number(propPrice),
        areaSqft: Number(propArea),
        dimensions: propDimensions || undefined,
        facing: propFacing || undefined,
        roadAccess: propRoad || undefined,
        waterAvailable: propWater,
        electricityAvailable: propElec,
        availabilityStatus: propAvailability,
        listingStatus: propStatus,
        documentReviewStatus: propDocStatus,
        reraApplicable: propReraApplicable,
        reraNumber: propReraNo || undefined,
        reraExemptionNote: propReraExemption || undefined,
        imageUrls: propImages,
        amenities: propAmenities
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      };

      const url = editingId
        ? `/api/admin/bhumi/properties/${editingId}`
        : "/api/admin/bhumi/properties";
      const res = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Unable to save property.");
      setMsg(
        editingId
          ? `Updated property "${propTitle}" (${propStatus}).`
          : `Created property "${propTitle}" (${propStatus}).`
      );
      resetPropForm();
      await loadOverview();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  async function quickPatchProperty(id: string, patch: Record<string, unknown>, label: string) {
    setErrMsg(null);
    const res = await fetch(`/api/admin/bhumi/properties/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setMsg(label);
      await loadOverview();
    } else {
      setErrMsg(data.error || "Property update failed.");
    }
  }

  async function handleAddLocality(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/geography", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "locality",
        cityId: newLocCityId,
        name: newLocName,
        pincode: newLocPin || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      setNewLocName("");
      setNewLocPin("");
      setMsg("Locality added to Bhumi geography.");
      await loadOverview();
    } else {
      setErrMsg(data.error || "Failed to add locality.");
    }
  }

  async function toggleCityOperational(cityId: string, current: boolean) {
    const res = await fetch("/api/admin/geography", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cityId, isOperational: !current }),
    });
    if (res.ok) {
      setMsg("City operational status updated.");
      await loadOverview();
    }
  }

  async function handleLeadStatusChange(leadId: string, nextStatus: string) {
    const res = await fetch(`/api/leads/${leadId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      setMsg(`Bhumi enquiry status updated to ${nextStatus}.`);
      await loadOverview();
    }
  }

  if (authError) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
        <h1 className="font-editorial text-3xl font-semibold text-bhumi-900">
          Bhumi-Admin Workspace
        </h1>
        <p className="text-sm text-muted-foreground">{authError}</p>
        <Button asChild>
          <Link href="/login">Sign In as Bhumi-Admin</Link>
        </Button>
      </div>
    );
  }

  const a = overview?.analytics ?? {};
  const visibleProperties = (overview?.properties ?? []).filter((p) => {
    if (propFilterStatus !== "all" && String(p.listing_status) !== propFilterStatus) return false;
    if (propSearch.trim()) {
      const q = propSearch.trim().toLowerCase();
      return `${String(p.title)} ${String(p.city_name)} ${String(p.property_type)}`
        .toLowerCase()
        .includes(q);
    }
    return true;
  });

  const filteredCities = (overview?.geography.cities ?? []).filter(
    (c) => !propDistrictId || String(c.district_id) === propDistrictId
  );
  const filteredLocalities = (overview?.geography.localities ?? []).filter(
    (l) => !propCityId || String(l.city_id) === propCityId
  );

  return (
    <DashboardShell
      eyebrow="02 / Bhumi Operations"
      title="Bhumi-Admin Console"
      subtitle="Manage properties, categories, pricing, media, Odisha locations, and real estate enquiries."
      badgeText="BHUMI_ADMIN"
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/bhumi">View Public Bhumi Catalogue</Link>
        </Button>
      }
    >
      <div className="flex flex-wrap gap-2 pb-2 border-b border-ivory-300">
        {(
          [
            ["properties", "Properties Catalogue"],
            ["locations", "Locations & Cities"],
            ["enquiries", "Enquiries & Analytics"],
            ["emails", "Email Logs"],
          ] as Array<[BhumiTab, string]>
        ).map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={tab === key ? "default" : "outline"}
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
          { label: "Published", val: a.publishedProperties ?? 0 },
          { label: "Drafts", val: a.draftProperties ?? 0 },
          { label: "Archived", val: a.archivedProperties ?? 0 },
          { label: "Booked / Sold", val: a.bookedOrSoldProperties ?? 0 },
          { label: "Bhumi Leads", val: a.totalLeads ?? 0 },
          { label: "Site Visits", val: a.scheduledVisits ?? 0 },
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

      {tab === "properties" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                {editingId ? <Pencil className="h-4 w-4 text-bhumi-600" /> : <Plus className="h-4 w-4 text-bhumi-600" />}
                {editingId ? "Edit Property Listing" : "Add Property Listing"}
              </CardTitle>
              <CardDescription>
                Published active properties automatically appear in the customer Bhumi catalogue.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveProperty} className="space-y-3 text-sm">
                <div>
                  <Label>Property Title</Label>
                  <Input
                    required
                    value={propTitle}
                    onChange={(e) => setPropTitle(e.target.value)}
                    placeholder="e.g. Amalapada East-Facing Plot — 2400 sq.ft"
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Category / Type</Label>
                    <Select
                      value={propType}
                      onChange={(e) => setPropType(e.target.value as PropertyType)}
                      className="mt-1"
                    >
                      <option value="residential_plot">Residential Plot</option>
                      <option value="commercial_plot">Commercial Plot</option>
                      <option value="agricultural_land">Agricultural Land</option>
                      <option value="independent_house">Independent House</option>
                      <option value="apartment">Apartment</option>
                      <option value="villa">Villa</option>
                      <option value="commercial_property">Commercial Property</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Seller / Partner</Label>
                    <Select
                      value={propPartnerId}
                      onChange={(e) => setPropPartnerId(e.target.value)}
                      className="mt-1"
                    >
                      <option value="">SwarnaBhumi Official Desk</option>
                      {(overview?.partners ?? []).map((pt) => (
                        <option key={String(pt.id)} value={String(pt.id)}>
                          {String(pt.business_name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label>District</Label>
                    <Select
                      value={propDistrictId}
                      onChange={(e) => {
                        setPropDistrictId(e.target.value);
                        setPropCityId("");
                        setPropLocalityId("");
                      }}
                      className="mt-1"
                    >
                      {(overview?.geography.districts ?? []).map((d) => (
                        <option key={String(d.id)} value={String(d.id)}>
                          {String(d.name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>City / Town</Label>
                    <Select
                      value={propCityId}
                      onChange={(e) => {
                        setPropCityId(e.target.value);
                        setPropLocalityId("");
                      }}
                      className="mt-1"
                    >
                      {filteredCities.map((c) => (
                        <option key={String(c.id)} value={String(c.id)}>
                          {String(c.name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Locality</Label>
                    <Select
                      value={propLocalityId}
                      onChange={(e) => setPropLocalityId(e.target.value)}
                      className="mt-1"
                    >
                      <option value="">Optional</option>
                      {filteredLocalities.map((l) => (
                        <option key={String(l.id)} value={String(l.id)}>
                          {String(l.name)}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
                <div>
                  <Label>Address Line</Label>
                  <Input
                    required
                    value={propAddress}
                    onChange={(e) => setPropAddress(e.target.value)}
                    placeholder="Plot / Lane / Landmark"
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Total Asking Price (₹)</Label>
                    <Input
                      type="number"
                      required
                      value={propPrice}
                      onChange={(e) => setPropPrice(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                  <div>
                    <Label>Area (sq.ft)</Label>
                    <Input
                      type="number"
                      required
                      value={propArea}
                      onChange={(e) => setPropArea(e.target.value)}
                      className="mt-1"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label>Availability</Label>
                    <Select
                      value={propAvailability}
                      onChange={(e) =>
                        setPropAvailability(
                          e.target.value as
                            | "available"
                            | "under_negotiation"
                            | "booked"
                            | "sold"
                            | "inactive"
                        )
                      }
                      className="mt-1"
                    >
                      <option value="available">Available</option>
                      <option value="under_negotiation">Negotiating</option>
                      <option value="booked">Booked</option>
                      <option value="sold">Sold</option>
                      <option value="inactive">Inactive</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Doc Status</Label>
                    <Select
                      value={propDocStatus}
                      onChange={(e) =>
                        setPropDocStatus(
                          e.target.value as
                            | "not_submitted"
                            | "documents_received"
                            | "under_review"
                            | "reviewed_with_notes"
                            | "legally_verified"
                        )
                      }
                      className="mt-1"
                    >
                      <option value="documents_received">Docs Received</option>
                      <option value="under_review">Under Review</option>
                      <option value="reviewed_with_notes">Reviewed w/ Notes</option>
                      <option value="legally_verified">Legally Verified</option>
                    </Select>
                  </div>
                  <div>
                    <Label>Listing Status</Label>
                    <Select
                      value={propStatus}
                      onChange={(e) =>
                        setPropStatus(e.target.value as "draft" | "published" | "archived")
                      }
                      className="mt-1"
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                      <option value="archived">Archived</option>
                    </Select>
                  </div>
                </div>
                <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={propReraApplicable}
                      onChange={(e) => setPropReraApplicable(e.target.checked)}
                    />
                    ORERA Registration Applicable
                  </label>
                  {propReraApplicable ? (
                    <Input
                      required
                      value={propReraNo}
                      onChange={(e) => setPropReraNo(e.target.value)}
                      placeholder="ORERA Registration No (e.g. RP/19/2026/00123)"
                    />
                  ) : (
                    <Input
                      value={propReraExemption}
                      onChange={(e) => setPropReraExemption(e.target.value)}
                      placeholder="Exemption reason (e.g. Single plot below ORERA threshold)"
                    />
                  )}
                </div>
                <div>
                  <Label>Description</Label>
                  <Textarea
                    rows={2}
                    required
                    value={propDesc}
                    onChange={(e) => setPropDesc(e.target.value)}
                    placeholder="Road width, Gharabari conversion, proximity details..."
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Amenities (comma-separated)</Label>
                  <Input
                    value={propAmenities}
                    onChange={(e) => setPropAmenities(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 space-y-2">
                  <Label className="flex items-center gap-1.5">
                    <ImagePlus className="h-3.5 w-3.5 text-bhumi-600" />
                    Property Image (JPEG/PNG/WEBP ≤ 5 MB)
                  </Label>
                  <Input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploadingImg}
                  />
                  {propImages.length > 0 && (
                    <div className="flex gap-2 flex-wrap pt-1">
                      {propImages.map((src, i) => (
                        <img
                          key={i}
                          src={src}
                          alt="Property preview"
                          className="h-14 w-20 rounded-[4px] object-cover border border-ivory-300"
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saving} className="flex-1">
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {editingId ? "Save Changes" : "Create Property"}
                  </Button>
                  {editingId && (
                    <Button type="button" variant="outline" onClick={resetPropForm}>
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Building2 className="h-5 w-5 text-bhumi-600" />
                Bhumi Property Inventory ({visibleProperties.length})
              </CardTitle>
              <div className="flex flex-wrap gap-2 pt-2">
                <Input
                  value={propSearch}
                  onChange={(e) => setPropSearch(e.target.value)}
                  placeholder="Search title, city, type..."
                  className="max-w-xs"
                />
                <Select
                  value={propFilterStatus}
                  onChange={(e) => setPropFilterStatus(e.target.value)}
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
              {loading && <p className="text-muted-foreground">Loading properties...</p>}
              {!loading && visibleProperties.length === 0 && (
                <p className="text-muted-foreground py-4">No Bhumi properties match filters.</p>
              )}
              {visibleProperties.map((p) => {
                const imgs = Array.isArray(p.image_urls) ? (p.image_urls as string[]) : [];
                return (
                  <div
                    key={String(p.id)}
                    className="rounded-[4px] border border-ivory-300 p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={imgs[0] || "/images/bhumi-plot.svg"}
                        alt={String(p.title)}
                        className="h-14 w-20 rounded-[4px] object-cover border border-ivory-300 bg-bhumi-50"
                      />
                      <div>
                        <div className="font-semibold text-sm text-bhumi-900 flex flex-wrap items-center gap-1.5">
                          {String(p.title)}
                          <Badge variant={p.listing_status === "published" ? "success" : "outline"}>
                            {String(p.listing_status)}
                          </Badge>
                          <Badge variant="outline">
                            {String(p.availability_status).replaceAll("_", " ")}
                          </Badge>
                        </div>
                        <div className="text-muted-foreground mt-0.5">
                          {formatInr(Number(p.total_price_inr))} &middot;{" "}
                          {Number(p.area_sqft).toLocaleString("en-IN")} sq.ft &middot;{" "}
                          {String(p.city_name)}, {String(p.district_name)}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => startEditProperty(p)}>
                        <Pencil className="h-3 w-3" />
                        Edit
                      </Button>
                      {p.listing_status !== "published" ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            quickPatchProperty(
                              String(p.id),
                              { listingStatus: "published", availabilityStatus: "available", isActive: true },
                              `Published "${String(p.title)}" to customer Bhumi catalogue.`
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
                            quickPatchProperty(
                              String(p.id),
                              { listingStatus: "draft" },
                              `Moved "${String(p.title)}" to draft.`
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
                            quickPatchProperty(
                              String(p.id),
                              {
                                listingStatus: "archived",
                                availabilityStatus: "inactive",
                                isActive: false,
                              },
                              `Archived "${String(p.title)}".`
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

      {tab === "locations" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <MapPin className="h-5 w-5 text-bhumi-600" />
                Odisha Cities Operational Status
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {(overview?.geography.cities ?? []).map((c) => (
                <div
                  key={String(c.id)}
                  className="rounded-[4px] border border-ivory-300 p-2.5 flex items-center justify-between"
                >
                  <span>
                    <strong>{String(c.name)}</strong> ({String(c.district_name)})
                  </span>
                  <Button
                    size="sm"
                    variant={c.is_operational ? "default" : "outline"}
                    onClick={() => toggleCityOperational(String(c.id), Boolean(c.is_operational))}
                  >
                    {c.is_operational ? "Operational" : "Upcoming"}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Localities &amp; Micro-Markets</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <form onSubmit={handleAddLocality} className="grid grid-cols-3 gap-2">
                <Select value={newLocCityId} onChange={(e) => setNewLocCityId(e.target.value)}>
                  {(overview?.geography.cities ?? []).map((c) => (
                    <option key={String(c.id)} value={String(c.id)}>
                      {String(c.name)}
                    </option>
                  ))}
                </Select>
                <Input
                  required
                  value={newLocName}
                  onChange={(e) => setNewLocName(e.target.value)}
                  placeholder="Locality Name"
                />
                <Input
                  value={newLocPin}
                  onChange={(e) => setNewLocPin(e.target.value)}
                  placeholder="Pincode"
                />
                <Button type="submit" size="sm" className="col-span-3">
                  Add Locality
                </Button>
              </form>
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {(overview?.geography.localities ?? []).map((l) => (
                  <div
                    key={String(l.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex justify-between"
                  >
                    <span>
                      <strong>{String(l.name)}</strong> ({String(l.city_name)})
                    </span>
                    <span className="text-muted-foreground">{String(l.pincode || "—")}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "enquiries" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Bhumi Property Enquiry Funnel</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              {!overview || overview.leadFunnel.length === 0 ? (
                <div className="flex h-full items-center justify-center rounded-[4px] border border-dashed border-ivory-300 bg-ivory-50 text-xs text-muted-foreground">
                  No Bhumi property enquiries recorded yet.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview.leadFunnel}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E1D1" />
                    <XAxis dataKey="status" tick={{ fontSize: 10, fill: "#5F6660" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5F6660" }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#1B4432" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">
                Bhumi Property Enquiries ({overview?.leads.length ?? 0})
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
                      {String(l.property_title || "General Bhumi Enquiry")}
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
                <p className="text-muted-foreground">No Bhumi enquiries yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "emails" && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <Mail className="h-5 w-5 text-bhumi-600" />
              Bhumi Transactional Email Delivery Logs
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
              <p className="text-muted-foreground">No Bhumi email logs recorded yet.</p>
            )}
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
}
