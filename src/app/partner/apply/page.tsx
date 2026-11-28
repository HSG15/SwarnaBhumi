"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Building2, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

export default function PartnerApplyPage() {
  const router = useRouter();
  const [unauth, setUnauth] = useState(false);
  const [existingPartner, setExistingPartner] = useState(false);
  const [districts, setDistricts] = useState<Array<{ id: string; state_id: string; name: string }>>(
    []
  );
  const [cities, setCities] = useState<Array<{ id: string; district_id: string; name: string }>>(
    []
  );

  const [businessName, setBusinessName] = useState("");
  const [partnerType, setPartnerType] = useState("gold_shop");
  const [vertical, setVertical] = useState("swarna");
  const [districtId, setDistrictId] = useState("");
  const [cityId, setCityId] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [bisRegistrationNo, setBisRegistrationNo] = useState("");
  const [reraRegistrationNo, setReraRegistrationNo] = useState("");
  const [reraValidUntil, setReraValidUntil] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/geography")
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) {
          setDistricts(res.data.districts ?? []);
          setCities(res.data.cities ?? []);
        }
      });

    fetch("/api/partners/me").then((r) => {
      if (r.status === 401) setUnauth(true);
      else
        r.json().then((data) => {
          if (data.ok && data.data.partner) setExistingPartner(true);
        });
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const selectedDist = districts.find((d) => d.id === districtId);
      const res = await fetch("/api/partners/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          partnerType,
          vertical,
          stateId: selectedDist?.state_id ?? null,
          districtId: districtId || null,
          cityId: cityId || null,
          address,
          phone,
          gstNumber: gstNumber || null,
          panNumber: panNumber || null,
          bisRegistrationNo: bisRegistrationNo || null,
          reraRegistrationNo: reraRegistrationNo || null,
          reraValidUntil: reraValidUntil || null,
          description: description || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Partner application failed.");
      }
      router.push("/dashboard/partner");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit partner application.");
    } finally {
      setSubmitting(false);
    }
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <Building2 className="mx-auto h-10 w-10 text-swarna-700" />
        <h1 className="font-editorial text-3xl font-semibold text-bhumi-900">
          Partner With SwarnaBhumi
        </h1>
        <p className="text-sm text-muted-foreground">
          Create or sign in to your user account first, then submit your jewellery showroom,
          builder, or property partner verification details.
        </p>
        <div className="flex justify-center gap-3">
          <Button asChild>
            <Link href="/login">Sign In</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/register">Create Account</Link>
          </Button>
        </div>
      </div>
    );
  }

  if (existingPartner) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <ShieldCheck className="mx-auto h-10 w-10 text-bhumi-600" />
        <h1 className="font-editorial text-3xl font-semibold text-bhumi-900">
          Partner Profile Already Active
        </h1>
        <p className="text-sm text-muted-foreground">
          Your business already has a partner application or active profile.
        </p>
        <Button asChild>
          <Link href="/dashboard/partner">Open Partner Hub</Link>
        </Button>
      </div>
    );
  }

  const filteredCities = districtId ? cities.filter((c) => c.district_id === districtId) : cities;

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-ivory-100/70 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="space-y-2">
          <span className="eyebrow-label">Odisha Partner Network</span>
          <h1 className="font-editorial text-4xl font-semibold text-bhumi-900">
            Partner Onboarding Application
          </h1>
          <p className="text-sm text-muted-foreground">
            Submit your showroom, builder, or property verification credentials. Unapproved
            partners cannot publish public listings.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">Business &amp; Compliance Credentials</CardTitle>
            <CardDescription>
              All submitted BIS, ORERA, PAN, and GST records are reviewed by our compliance team.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Business / Legal Name</Label>
                  <Input
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Utkal Jewels or Mahanadi Estates"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>Partner Category</Label>
                  <Select
                    value={partnerType}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPartnerType(val);
                      setVertical(val === "gold_shop" ? "swarna" : "bhumi");
                    }}
                    className="mt-1.5"
                  >
                    <option value="gold_shop">Gold Shop / Jeweller</option>
                    <option value="builder">Builder / Developer</option>
                    <option value="property_owner">Property Owner</option>
                    <option value="real_estate_agent">Real Estate Agent</option>
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <Label>Vertical</Label>
                  <Select
                    value={vertical}
                    onChange={(e) => setVertical(e.target.value)}
                    className="mt-1.5"
                  >
                    <option value="swarna">Swarna (Gold)</option>
                    <option value="bhumi">Bhumi (Real Estate)</option>
                    <option value="both">Both</option>
                  </Select>
                </div>
                <div>
                  <Label>District</Label>
                  <Select
                    value={districtId}
                    onChange={(e) => {
                      setDistrictId(e.target.value);
                      setCityId("");
                    }}
                    className="mt-1.5"
                  >
                    <option value="">Select district</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <Label>City / Town</Label>
                  <Select
                    value={cityId}
                    onChange={(e) => setCityId(e.target.value)}
                    className="mt-1.5"
                  >
                    <option value="">Select city</option>
                    {filteredCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>Contact Phone</Label>
                  <Input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91-9437XXXXXX"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>Business Address</Label>
                  <Input
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Showroom / Office address"
                    className="mt-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>PAN Number</Label>
                  <Input
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value)}
                    placeholder="ABCDE1234F"
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>GSTIN (Optional for individual owners)</Label>
                  <Input
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    placeholder="21ABCDE1234F1Z5"
                    className="mt-1.5"
                  />
                </div>
              </div>

              {vertical !== "bhumi" && (
                <div>
                  <Label>BIS Jeweller Registration / Hallmark License No.</Label>
                  <Input
                    value={bisRegistrationNo}
                    onChange={(e) => setBisRegistrationNo(e.target.value)}
                    placeholder="BIS-OD-..."
                    className="mt-1.5"
                  />
                </div>
              )}

              {vertical !== "swarna" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>ORERA Registration No. (Mandatory for Agents/Projects)</Label>
                    <Input
                      value={reraRegistrationNo}
                      onChange={(e) => setReraRegistrationNo(e.target.value)}
                      placeholder="ORERA/AGT/..."
                      className="mt-1.5"
                    />
                  </div>
                  <div>
                    <Label>RERA Validity Date</Label>
                    <Input
                      type="date"
                      value={reraValidUntil}
                      onChange={(e) => setReraValidUntil(e.target.value)}
                      className="mt-1.5"
                    />
                  </div>
                </div>
              )}

              <div>
                <Label>Business Description</Label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Tell customers about your showroom, projects, and service coverage..."
                  className="mt-1.5"
                />
              </div>

              {error && (
                <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </p>
              )}

              <Button type="submit" disabled={submitting} className="w-full">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Onboarding Application
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
