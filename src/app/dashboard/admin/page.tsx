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
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { formatInr } from "@/lib/services/gold-calculator";

type AdminTab =
  | "crm"
  | "approvals"
  | "rates"
  | "commissions"
  | "geography"
  | "governance";

export default function AdminDashboardPage() {
  const [unauth, setUnauth] = useState(false);
  const [tab, setTab] = useState<AdminTab>("crm");
  const [overview, setOverview] = useState<{
    summary: Record<string, string>;
    commissionTotals: Record<string, string>;
    repPerformance: Array<Record<string, unknown>>;
    partnerPerformance: Array<Record<string, unknown>>;
    pendingListings: {
      products: Array<Record<string, unknown>>;
      shops: Array<Record<string, unknown>>;
      properties: Array<Record<string, unknown>>;
    };
    statusFunnel: Array<{ status: string; count: number }>;
  } | null>(null);
  const [leads, setLeads] = useState<Array<Record<string, unknown>>>([]);
  const [reps, setReps] = useState<Array<Record<string, unknown>>>([]);
  const [rules, setRules] = useState<Array<Record<string, unknown>>>([]);
  const [commRules, setCommRules] = useState<Array<Record<string, unknown>>>([]);
  const [commRecords, setCommRecords] = useState<Array<Record<string, unknown>>>([]);
  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [geo, setGeo] = useState<{
    states: Array<Record<string, unknown>>;
    districts: Array<Record<string, unknown>>;
    cities: Array<Record<string, unknown>>;
  }>({ states: [], districts: [], cities: [] });
  const [users, setUsers] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [tickets, setTickets] = useState<Array<Record<string, unknown>>>([]);

  const [msg, setMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [assignLeadId, setAssignLeadId] = useState("");
  const [assignRepId, setAssignRepId] = useState("");
  const [assignReason, setAssignReason] = useState("");

  const [rate24, setRate24] = useState("7840");
  const [rate22, setRate22] = useState("7190");
  const [rate18, setRate18] = useState("5880");
  const [rateSource, setRateSource] = useState("SwarnaBhumi Odisha Reference Desk");

  const [newCityName, setNewCityName] = useState("");
  const [newCityDist, setNewCityDist] = useState("");
  const [newCityOp, setNewCityOp] = useState(true);

  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleVert, setNewRuleVert] = useState("both");
  const [newRuleMode, setNewRuleMode] = useState("auto_balanced");

  const [newComName, setNewComName] = useState("");
  const [newComVert, setNewComVert] = useState("bhumi");
  const [newComType, setNewComType] = useState("percentage");
  const [newComPct, setNewComPct] = useState("2.0");
  const [newComFixed, setNewComFixed] = useState("0");

  async function loadAll() {
    const ovRes = await fetch("/api/admin/overview");
    if (ovRes.status === 401 || ovRes.status === 403) {
      setUnauth(true);
      return;
    }
    const [
      ovJson,
      lJson,
      repJson,
      arJson,
      comJson,
      bkJson,
      geoJson,
      uJson,
      logJson,
      tktJson,
      rtJson,
    ] = await Promise.all([
      ovRes.json(),
      fetch("/api/leads").then((r) => r.json()),
      fetch("/api/admin/sales-team").then((r) => r.json()),
      fetch("/api/admin/assignment-rules").then((r) => r.json()),
      fetch("/api/admin/commissions").then((r) => r.json()),
      fetch("/api/bookings").then((r) => r.json()),
      fetch("/api/admin/geography").then((r) => r.json()),
      fetch("/api/admin/users").then((r) => r.json()),
      fetch("/api/admin/audit-logs").then((r) => r.json()),
      fetch("/api/support").then((r) => r.json()),
      fetch("/api/swarna/rates").then((r) => r.json()),
    ]);

    if (ovJson.ok) setOverview(ovJson.data);
    if (lJson.ok) {
      setLeads(lJson.data.leads ?? []);
      if (lJson.data.leads?.[0] && !assignLeadId) setAssignLeadId(lJson.data.leads[0].id);
    }
    if (repJson.ok) {
      setReps(repJson.data.reps ?? []);
      if (repJson.data.reps?.[0] && !assignRepId) setAssignRepId(repJson.data.reps[0].id);
    }
    if (arJson.ok) setRules(arJson.data.rules ?? []);
    if (comJson.ok) {
      setCommRules(comJson.data.rules ?? []);
      setCommRecords(comJson.data.records ?? []);
    }
    if (bkJson.ok) setBookings(bkJson.data.bookingRequests ?? []);
    if (geoJson.ok) {
      setGeo(geoJson.data);
      if (geoJson.data.districts?.[0] && !newCityDist) setNewCityDist(geoJson.data.districts[0].id);
    }
    if (uJson.ok) setUsers(uJson.data.users ?? []);
    if (logJson.ok) setAuditLogs(logJson.data.logs ?? []);
    if (tktJson.ok) setTickets(tktJson.data.tickets ?? []);
    if (rtJson.ok) {
      const cr = rtJson.data.currentRates ?? [];
      for (const r of cr) {
        if (r.purity === "24K") setRate24(String(r.rate_per_gram_inr));
        if (r.purity === "22K") setRate22(String(r.rate_per_gram_inr));
        if (r.purity === "18K") setRate18(String(r.rate_per_gram_inr));
      }
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePartnerReview(partnerId: string, decision: "approved" | "rejected") {
    setErrMsg(null);
    setMsg(null);
    const res = await fetch(`/api/admin/partners/${partnerId}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        notes:
          decision === "approved"
            ? "Compliance records verified by admin desk."
            : "Missing or incomplete regulatory documents.",
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) setErrMsg(data.error || "Partner review failed.");
    else {
      setMsg(`Partner ${decision}.`);
      await loadAll();
    }
  }

  async function handleListingReview(
    type: "gold_shop" | "jewellery_product" | "property",
    id: string,
    decision: "approved" | "rejected"
  ) {
    setErrMsg(null);
    setMsg(null);
    const res = await fetch(`/api/admin/listings/${type}/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        documentReviewStatus: decision === "approved" ? "reviewed_with_notes" : "under_review",
        notes: decision === "approved" ? "Approved for public discovery." : "Rejected during review.",
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) setErrMsg(data.error || "Listing review blocked.");
    else {
      setMsg(`Listing (${type}) ${decision}.`);
      await loadAll();
    }
  }

  async function handleAssignLead(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
    const res = await fetch(`/api/leads/${assignLeadId}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        repId: assignRepId || null,
        mode: "override",
        reason: assignReason,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) setErrMsg(data.error || "Assignment failed.");
    else {
      setAssignReason("");
      setMsg("Lead assigned & audited.");
      await loadAll();
    }
  }

  async function handleUpdateGoldRates(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg(null);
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
    if (data.ok) {
      setMsg("Gold reference rates updated & timestamped.");
      await loadAll();
    } else setErrMsg(data.error || "Rate update failed.");
  }

  async function handleSettleCommission(recordId: string) {
    const ref = `UTR-DEV-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const res = await fetch("/api/admin/commissions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commissionRecordId: recordId, settlementReference: ref }),
    });
    const data = await res.json();
    if (data.ok) {
      setMsg(`Commission settled (${data.data.settlementCode}).`);
      await loadAll();
    } else setErrMsg(data.error || "Settlement failed.");
  }

  async function handleCreateCommissionRule(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/commissions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ruleName: newComName,
        revenueStream:
          newComVert === "swarna" ? "swarna_transaction_referral" : "bhumi_transaction_brokerage",
        vertical: newComVert,
        calculationType: newComType,
        ratePct: Number(newComPct),
        fixedAmountInr: Number(newComFixed),
        priority: 25,
      }),
    });
    if (res.ok) {
      setNewComName("");
      setMsg("Commission rule created.");
      await loadAll();
    }
  }

  async function handleAddCity(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/geography", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "city",
        districtId: newCityDist,
        name: newCityName,
        isOperational: newCityOp,
      }),
    });
    if (res.ok) {
      setNewCityName("");
      setMsg("City added to Odisha geography hierarchy.");
      await loadAll();
    }
  }

  async function toggleCityOperational(cityId: string, current: boolean) {
    await fetch("/api/admin/geography", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cityId, isOperational: !current }),
    });
    await loadAll();
  }

  async function handleAddAssignmentRule(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/assignment-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ruleName: newRuleName,
        vertical: newRuleVert,
        mode: newRuleMode,
        priority: 50,
      }),
    });
    if (res.ok) {
      setNewRuleName("");
      setMsg("Lead assignment rule added.");
      await loadAll();
    }
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
        <h1 className="font-editorial text-3xl font-semibold">Platform Admin Console</h1>
        <p className="text-sm text-muted-foreground">Administrator role required.</p>
        <Button asChild>
          <Link href="/login">Sign In as Admin</Link>
        </Button>
      </div>
    );
  }

  const s = overview?.summary ?? {};

  return (
    <DashboardShell
      eyebrow="Executive Control Plane"
      title="SwarnaBhumi Admin Console"
      subtitle="Central CRM, Partner & Compliance Approvals, Gold Rates, Revenue & Governance."
      badgeText="Administrator"
    >
      {/* Clean Enterprise Tab Strip */}
      <div className="border-b border-ivory-300 flex flex-wrap gap-2 pb-4">
        {[
          { id: "crm", label: "CRM & Leads" },
          { id: "approvals", label: "Approvals & RERA" },
          { id: "rates", label: "Gold Rates" },
          { id: "commissions", label: "Bookings & Revenue" },
          { id: "geography", label: "Geography & Team" },
          { id: "governance", label: "Users, Support & Audit" },
        ].map((t) => (
          <Button
            key={t.id}
            size="sm"
            variant={tab === t.id ? "default" : "outline"}
            onClick={() => setTab(t.id as AdminTab)}
          >
            {t.label}
          </Button>
        ))}
      </div>
      {/* Executive KPI Strip */}
      <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Total Leads", val: s.total_leads ?? "0" },
          { label: "Unassigned Leads", val: s.unassigned_leads ?? "0" },
          { label: "Visits Scheduled", val: s.visits_scheduled ?? "0" },
          { label: "Bookings", val: s.confirmed_bookings ?? "0" },
          { label: "Completed", val: s.completed_transactions ?? "0" },
          {
            label: "Expected Comm.",
            val: formatInr(Number(overview?.commissionTotals?.expected_total ?? 0)),
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-4">
            <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              {kpi.label}
            </div>
            <div className="font-serif text-2xl font-semibold text-bhumi-900 mt-1">{kpi.val}</div>
          </Card>
        ))}
      </div>

      {msg && (
        <div className="rounded-[4px] border border-bhumi-200 bg-bhumi-50 p-3.5 text-sm text-bhumi-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-bhumi-600" />
          {msg}
        </div>
      )}
      {errMsg && (
        <div className="rounded-[4px] border border-red-200 bg-red-50 p-3.5 text-sm text-red-800">
          {errMsg}
        </div>
      )}

      {tab === "crm" && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-2xl">CRM Pipeline Funnel</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                {!overview ? (
                  <div className="flex h-full items-center justify-center rounded-[4px] border border-dashed border-ivory-300 bg-ivory-50 text-xs text-muted-foreground">
                    Loading CRM pipeline metrics...
                  </div>
                ) : overview.statusFunnel.length === 0 ? (
                  <div className="flex h-full items-center justify-center rounded-[4px] border border-dashed border-ivory-300 bg-ivory-50 text-xs text-muted-foreground">
                    No CRM leads recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={overview.statusFunnel}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8E1D1" />
                      <XAxis dataKey="status" tick={{ fontSize: 10, fill: "#5F6660" }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#5F6660" }} />
                      <Tooltip />
                      <Bar
                        dataKey="count"
                        fill="#1B4432"
                        radius={[3, 3, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5">
              <CardHeader>
                <CardTitle className="text-2xl">Manual Lead Assignment / Override</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAssignLead} className="space-y-3">
                  <div>
                    <Label>Select Lead</Label>
                    <Select
                      value={assignLeadId}
                      onChange={(e) => setAssignLeadId(e.target.value)}
                      className="mt-1.5"
                    >
                      {leads.map((l) => (
                        <option key={String(l.id)} value={String(l.id)}>
                          {String(l.lead_code)} ({String(l.vertical)}) —{" "}
                          {String(l.assigned_rep_name || "UNASSIGNED")}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Assign Sales Representative</Label>
                    <Select
                      value={assignRepId}
                      onChange={(e) => setAssignRepId(e.target.value)}
                      className="mt-1.5"
                    >
                      <option value="">Keep Unassigned</option>
                      {reps.map((r) => (
                        <option key={String(r.id)} value={String(r.id)}>
                          {String(r.full_name)} ({String(r.active_leads)}/
                          {String(r.max_active_leads)})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label>Assignment / Override Reason</Label>
                    <Input
                      required
                      value={assignReason}
                      onChange={(e) => setAssignReason(e.target.value)}
                      placeholder="Mandatory audit reason"
                      className="mt-1.5"
                    />
                  </div>
                  <Button type="submit" className="w-full">
                    Assign Lead
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">All Central CRM Leads ({leads.length})</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-ivory-300 text-left text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                    <th className="p-3">Code</th>
                    <th className="p-3">Customer</th>
                    <th className="p-3">Vertical</th>
                    <th className="p-3">City</th>
                    <th className="p-3">Rep</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-300/70">
                  {leads.map((l) => (
                    <tr key={String(l.id)}>
                      <td className="p-3 font-semibold text-bhumi-900">{String(l.lead_code)}</td>
                      <td className="p-3">{String(l.customer_name)}</td>
                      <td className="p-3 uppercase">{String(l.vertical)}</td>
                      <td className="p-3">{String(l.city_name || "—")}</td>
                      <td className="p-3">{String(l.assigned_rep_name || "UNASSIGNED")}</td>
                      <td className="p-3">
                        <Badge variant="outline">{String(l.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "approvals" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <ShieldCheck className="h-5 w-5 text-swarna-700" />
                Partner Onboarding &amp; Compliance Approvals
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(overview?.partnerPerformance ?? []).map((pp) => (
                <div
                  key={String(pp.id)}
                  className="rounded-[4px] border border-ivory-300 bg-ivory-50/50 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="font-semibold text-bhumi-900 flex items-center gap-2">
                      {String(pp.business_name)}{" "}
                      <Badge variant="outline">{String(pp.partner_type)}</Badge>
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      Status: <strong>{String(pp.approval_status)}</strong> &middot; Badge:{" "}
                      {String(pp.verification_badge)} &middot;{" "}
                      {pp.rera_registration_no
                        ? `RERA: ${String(pp.rera_registration_no)}`
                        : pp.bis_registration_no
                        ? `BIS: ${String(pp.bis_registration_no)}`
                        : "No BIS/RERA entered"}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => handlePartnerReview(String(pp.id), "approved")}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handlePartnerReview(String(pp.id), "rejected")}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Listing Verification (RERA &amp; BIS Gate)</CardTitle>
              <CardDescription>
                RERA-applicable Bhumi properties cannot be published without valid RERA or statutory
                exemption notes.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5 text-sm">
              <div>
                <div className="eyebrow-label text-bhumi-700 mb-2">Bhumi Properties</div>
                <div className="space-y-2">
                  {(overview?.pendingListings.properties ?? []).map((pr) => (
                    <div
                      key={String(pr.id)}
                      className="rounded-[4px] border border-ivory-300 p-3.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-bhumi-900">{String(pr.title)}</div>
                        <div className="text-xs text-muted-foreground">
                          {String(pr.partner_name)} &middot; Status:{" "}
                          <strong>{String(pr.listing_status)}</strong> &middot; Docs:{" "}
                          {String(pr.document_review_status)}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleListingReview("property", String(pr.id), "approved")}
                        >
                          Publish / Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleListingReview("property", String(pr.id), "rejected")}
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="eyebrow-label text-swarna-700 mb-2">
                  Swarna Showrooms &amp; Jewellery
                </div>
                <div className="space-y-2">
                  {(overview?.pendingListings.products ?? []).map((jp) => (
                    <div
                      key={String(jp.id)}
                      className="rounded-[4px] border border-ivory-300 p-3.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-semibold text-bhumi-900">
                          {String(jp.name)} ({String(jp.purity)})
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {String(jp.shop_name)} &middot; Status:{" "}
                          <strong>{String(jp.verification_status)}</strong>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="swarna"
                          onClick={() =>
                            handleListingReview("jewellery_product", String(jp.id), "approved")
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleListingReview("jewellery_product", String(jp.id), "rejected")
                          }
                        >
                          Reject
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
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
              Publish Odisha Gold Market Reference Rates
            </CardTitle>
            <CardDescription>
              Zero-cost admin-managed rate desk. Updates all product estimates immediately with
              source &amp; timestamp.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUpdateGoldRates} className="space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label>24K (₹/g)</Label>
                  <Input
                    type="number"
                    required
                    value={rate24}
                    onChange={(e) => setRate24(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>22K (₹/g)</Label>
                  <Input
                    type="number"
                    required
                    value={rate22}
                    onChange={(e) => setRate22(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
                <div>
                  <Label>18K (₹/g)</Label>
                  <Input
                    type="number"
                    required
                    value={rate18}
                    onChange={(e) => setRate18(e.target.value)}
                    className="mt-1.5"
                  />
                </div>
              </div>
              <div>
                <Label>Rate Source Label</Label>
                <Input
                  required
                  value={rateSource}
                  onChange={(e) => setRateSource(e.target.value)}
                  className="mt-1.5"
                />
              </div>
              <Button type="submit" variant="swarna">
                Publish Updated Rates
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {tab === "commissions" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle className="text-2xl">Create Commission Rule</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCommissionRule} className="space-y-3">
                <Input
                  required
                  value={newComName}
                  onChange={(e) => setNewComName(e.target.value)}
                  placeholder="Rule Name (e.g. Bhubaneswar Plot Brokerage)"
                />
                <div className="grid grid-cols-2 gap-2">
                  <Select value={newComVert} onChange={(e) => setNewComVert(e.target.value)}>
                    <option value="bhumi">Bhumi</option>
                    <option value="swarna">Swarna</option>
                  </Select>
                  <Select value={newComType} onChange={(e) => setNewComType(e.target.value)}>
                    <option value="percentage">Percentage</option>
                    <option value="fixed">Fixed</option>
                    <option value="hybrid">Hybrid</option>
                  </Select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    type="number"
                    step="0.05"
                    value={newComPct}
                    onChange={(e) => setNewComPct(e.target.value)}
                    placeholder="Rate %"
                  />
                  <Input
                    type="number"
                    value={newComFixed}
                    onChange={(e) => setNewComFixed(e.target.value)}
                    placeholder="Fixed ₹"
                  />
                </div>
                <Button type="submit" size="sm">
                  Save Commission Rule
                </Button>
              </form>

              <div className="mt-4 pt-4 border-t border-ivory-300 space-y-1.5 text-xs">
                <div className="eyebrow-label text-bhumi-700">
                  Configured Rules ({commRules.length})
                </div>
                {commRules.map((cr) => (
                  <div
                    key={String(cr.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex justify-between"
                  >
                    <span>{String(cr.rule_name)}</span>
                    <span className="font-medium">
                      {String(cr.rate_pct)}% + {formatInr(Number(cr.fixed_amount_inr))}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <FileSpreadsheet className="h-5 w-5 text-swarna-700" />
                Commission Ledger &amp; Settlements ({commRecords.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {commRecords.map((rec) => (
                <div
                  key={String(rec.id)}
                  className="rounded-[4px] border border-ivory-300 bg-ivory-50/50 p-3.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-sm text-bhumi-900">
                      {String(rec.commission_code)} &middot; {String(rec.partner_name)}
                    </div>
                    <div className="text-muted-foreground">
                      Booking {String(rec.booking_code)} &middot; Payable{" "}
                      {formatInr(Number(rec.payable_amount_inr))} &middot; Received{" "}
                      {formatInr(Number(rec.received_amount_inr))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={rec.status === "settled" ? "success" : "warning"}>
                      {String(rec.status)}
                    </Badge>
                    {rec.status === "payable" && (
                      <Button
                        size="sm"
                        variant="swarna"
                        onClick={() => handleSettleCommission(String(rec.id))}
                      >
                        Record Settlement
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {commRecords.length === 0 && (
                <p className="text-muted-foreground">
                  Complete a booking transaction to generate commission records.
                </p>
              )}

              <div className="pt-3 border-t border-ivory-300 space-y-2">
                <div className="eyebrow-label text-bhumi-700">
                  Recent Bookings ({bookings.length})
                </div>
                {bookings.slice(0, 5).map((b) => (
                  <div
                    key={String(b.id)}
                    className="flex justify-between border border-ivory-300 rounded-[4px] p-2.5"
                  >
                    <span>
                      {String(b.request_code)} ({String(b.customer_name)})
                    </span>
                    <span>{String(b.workflow_stage || b.status)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "geography" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <MapPin className="h-5 w-5 text-bhumi-600" />
                Odisha Cities &amp; Expansion Control
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleAddCity} className="grid grid-cols-3 gap-2">
                <Select value={newCityDist} onChange={(e) => setNewCityDist(e.target.value)}>
                  {geo.districts.map((d) => (
                    <option key={String(d.id)} value={String(d.id)}>
                      {String(d.name)}
                    </option>
                  ))}
                </Select>
                <Input
                  required
                  value={newCityName}
                  onChange={(e) => setNewCityName(e.target.value)}
                  placeholder="City / Town Name"
                />
                <Button type="submit" size="sm">
                  Add City
                </Button>
                <label className="col-span-3 flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={newCityOp}
                    onChange={(e) => setNewCityOp(e.target.checked)}
                  />
                  Mark immediately operational
                </label>
              </form>
              <div className="space-y-2 text-xs">
                {geo.cities.map((c) => (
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
                      onClick={() =>
                        toggleCityOperational(String(c.id), Boolean(c.is_operational))
                      }
                    >
                      {c.is_operational ? "Operational" : "Upcoming"}
                    </Button>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Lead Assignment Rules &amp; Sales Team</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <form onSubmit={handleAddAssignmentRule} className="grid grid-cols-3 gap-2">
                <Input
                  required
                  value={newRuleName}
                  onChange={(e) => setNewRuleName(e.target.value)}
                  placeholder="Rule Name"
                />
                <Select value={newRuleVert} onChange={(e) => setNewRuleVert(e.target.value)}>
                  <option value="both">Both</option>
                  <option value="swarna">Swarna</option>
                  <option value="bhumi">Bhumi</option>
                </Select>
                <Select value={newRuleMode} onChange={(e) => setNewRuleMode(e.target.value)}>
                  <option value="auto_balanced">Auto Balanced</option>
                  <option value="territory_first">Territory First</option>
                  <option value="manual_queue">Manual Queue</option>
                </Select>
                <Button type="submit" size="sm" className="col-span-3">
                  Add Assignment Rule
                </Button>
              </form>
              <div className="space-y-1.5">
                {rules.map((rl) => (
                  <div
                    key={String(rl.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex justify-between"
                  >
                    <span>
                      <strong>{String(rl.rule_name)}</strong> ({String(rl.mode)})
                    </span>
                    <Badge variant={rl.is_active ? "success" : "outline"}>
                      {rl.is_active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "governance" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Users className="h-5 w-5 text-swarna-700" />
                Platform Users ({users.length}) &amp; Support Tickets ({tickets.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {users.map((u) => (
                  <div
                    key={String(u.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex justify-between"
                  >
                    <div>
                      <strong>{String(u.full_name)}</strong> ({String(u.email)})
                    </div>
                    <Badge variant="outline">
                      {Array.isArray(u.roles) ? u.roles.join(", ") : "customer"}
                    </Badge>
                  </div>
                ))}
              </div>
              <div className="border-t border-ivory-300 pt-3 space-y-1.5">
                <div className="eyebrow-label text-bhumi-700">Recent Support Tickets</div>
                {tickets.map((t) => (
                  <div
                    key={String(t.id)}
                    className="rounded-[4px] border border-ivory-300 p-2.5 flex justify-between"
                  >
                    <span>
                      {String(t.ticket_code)}: {String(t.subject)}
                    </span>
                    <Badge variant="outline">{String(t.status)}</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-2xl">Security Audit Logs (Latest 100)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs max-h-96 overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={String(log.id)} className="rounded-[4px] border border-ivory-300 p-3">
                  <div className="flex justify-between font-semibold text-bhumi-900">
                    <span>{String(log.action)}</span>
                    <span className="text-muted-foreground">
                      {new Date(String(log.created_at)).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="text-muted-foreground mt-0.5">
                    Actor: {String(log.actor_name || "System")} &middot; Entity:{" "}
                    {String(log.entity_type)} ({String(log.entity_id).slice(0, 8)}...)
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </DashboardShell>
  );
}
