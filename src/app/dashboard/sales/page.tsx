"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CalendarCheck2, CheckCircle2, PhoneCall, Users } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import { ALL_LEAD_STATUSES } from "@/lib/types/domain";

interface RepLead {
  id: string;
  lead_code: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  vertical: "swarna" | "bhumi";
  status: string;
  priority: string;
  product_name: string | null;
  property_title: string | null;
  shop_name: string | null;
  city_name: string | null;
  next_follow_up_at: string | null;
  customer_requirements: string | null;
}

export default function SalesDashboardPage() {
  const [unauth, setUnauth] = useState(false);
  const [leads, setLeads] = useState<RepLead[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    lead: RepLead;
    notes: Array<{
      id: string;
      author_name: string;
      note_text: string;
      call_outcome: string | null;
      created_at: string;
    }>;
    siteVisits: Array<{ id: string; scheduled_at: string; status: string; property_title: string }>;
    showroomAppointments: Array<{
      id: string;
      scheduled_at: string;
      status: string;
      shop_name: string;
    }>;
    activities: Array<{ id: string; summary: string; created_at: string }>;
  } | null>(null);

  const [statusFilter, setStatusFilter] = useState("");
  const [nextStatus, setNextStatus] = useState("");
  const [callOutcome, setCallOutcome] = useState("connected");
  const [noteText, setNoteText] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [feedbackText, setFeedbackText] = useState("");
  const [interestLevel, setInterestLevel] = useState("interested");
  const [bookingAmount, setBookingAmount] = useState("");
  const [bookingTerms, setBookingTerms] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadLeads() {
    const res = await fetch("/api/leads");
    if (res.status === 401 || res.status === 403) {
      setUnauth(true);
      return;
    }
    const data = await res.json();
    if (data.ok) {
      const list = data.data.leads ?? [];
      setLeads(list);
      if (list[0] && !selectedId) setSelectedId(list[0].id);
    }
  }

  async function loadDetail(id: string) {
    const res = await fetch(`/api/leads/${id}`);
    const data = await res.json();
    if (data.ok) {
      setDetail(data.data);
      setNextStatus(data.data.lead.status);
    }
  }

  useEffect(() => {
    void loadLeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId]);

  async function handleLeadUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setMsg(null);
    const res = await fetch(`/api/leads/${selectedId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: nextStatus || undefined,
        callOutcome: callOutcome || undefined,
        noteText: noteText.trim() || undefined,
        nextFollowUpAt: followUpDate ? new Date(followUpDate).toISOString() : undefined,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setNoteText("");
      setFollowUpDate("");
      setMsg("CRM lead updated & activity logged.");
      await loadLeads();
      await loadDetail(selectedId);
    }
  }

  async function handleScheduleVisit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !visitDate) return;
    const visitType = detail.lead.vertical === "bhumi" ? "site_visit" : "showroom_appointment";
    const res = await fetch(`/api/leads/${detail.lead.id}/visits`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitType,
        action: "schedule",
        scheduledAt: new Date(visitDate).toISOString(),
      }),
    });
    if (res.ok) {
      setVisitDate("");
      setMsg("Visit scheduled.");
      await loadLeads();
      await loadDetail(detail.lead.id);
    }
  }

  async function handleCompleteVisit(
    visitType: "site_visit" | "showroom_appointment",
    visitId: string
  ) {
    if (!detail) return;
    const res = await fetch(`/api/leads/${detail.lead.id}/visits`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        visitType,
        visitId,
        action: "complete",
        interestLevel,
        customerFeedback: feedbackText || "Visit completed with customer.",
      }),
    });
    if (res.ok) {
      setFeedbackText("");
      setMsg("Visit marked completed with feedback.");
      await loadLeads();
      await loadDetail(detail.lead.id);
    }
  }

  async function handleSubmitBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: detail.lead.id,
        quotedAmountInr: Number(bookingAmount),
        requestedTerms: bookingTerms,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setBookingAmount("");
      setBookingTerms("");
      setMsg(`Booking request ${data.data.requestCode} submitted.`);
      await loadLeads();
      await loadDetail(detail.lead.id);
    }
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <Users className="mx-auto h-10 w-10 text-swarna-700" />
        <h1 className="font-editorial text-3xl font-semibold">Sales Representative CRM</h1>
        <p className="text-sm text-muted-foreground">
          Please sign in with an authorized sales representative account.
        </p>
        <Button asChild>
          <Link href="/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  const visibleLeads = statusFilter ? leads.filter((l) => l.status === statusFilter) : leads;
  const overdueFollowUps = leads.filter(
    (l) => l.next_follow_up_at && new Date(l.next_follow_up_at) < new Date()
  ).length;

  return (
    <DashboardShell
      eyebrow="Field Brokerage CRM"
      title="Sales Representative CRM"
      subtitle="Manage assigned leads, log calls & follow-ups, coordinate showroom/site visits, and initiate bookings."
      badgeText="Territory Scoped"
      actions={
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="w-56"
        >
          <option value="">All Statuses ({leads.length})</option>
          {ALL_LEAD_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </Select>
      }
    >
      {/* KPI Strip */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-6">
        {[
          { label: "Assigned Leads", val: leads.length },
          { label: "New", val: leads.filter((l) => l.status === "NEW").length },
          { label: "Overdue Follow-ups", val: overdueFollowUps },
          { label: "Visits Scheduled", val: leads.filter((l) => l.status === "VISIT_SCHEDULED").length },
          { label: "Negotiation", val: leads.filter((l) => l.status === "NEGOTIATION").length },
          { label: "Completed", val: leads.filter((l) => l.status === "TRANSACTION_COMPLETED").length },
        ].map((k) => (
          <Card key={k.label} className="p-4 bg-card">
            <div className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              {k.label}
            </div>
            <div className="font-serif text-3xl font-semibold text-bhumi-900 mt-1">{k.val}</div>
          </Card>
        ))}
      </div>

      {msg && (
        <div className="rounded-[4px] border border-bhumi-200 bg-bhumi-50 p-3.5 text-sm text-bhumi-900 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-bhumi-600" />
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-2xl">My Lead Queue</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[680px] overflow-y-auto">
            {visibleLeads.map((l) => (
              <div
                key={l.id}
                onClick={() => setSelectedId(l.id)}
                className={`cursor-pointer rounded-[4px] border p-3.5 text-sm transition-colors ${
                  selectedId === l.id
                    ? "border-bhumi-700 bg-ivory-100"
                    : "border-ivory-300 hover:bg-ivory-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-bhumi-900">{l.lead_code}</span>
                  <Badge variant={l.vertical === "swarna" ? "default" : "bhumi"}>
                    {l.status}
                  </Badge>
                </div>
                <div className="font-medium text-bhumi-900 mt-1">{l.customer_name}</div>
                <div className="text-xs text-muted-foreground">
                  {l.customer_phone} &middot; {l.city_name || "Odisha"}
                </div>
                <div className="text-xs mt-1 truncate text-foreground/80">
                  {l.product_name || l.property_title || l.shop_name}
                </div>
              </div>
            ))}
            {visibleLeads.length === 0 && (
              <p className="text-sm text-muted-foreground">No leads in this filter.</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <PhoneCall className="h-5 w-5 text-swarna-700" />
              {detail ? `${detail.lead.lead_code} — ${detail.lead.customer_name}` : "Lead Workspace"}
            </CardTitle>
            {detail && (
              <CardDescription>
                {detail.lead.customer_phone} &middot; {detail.lead.customer_email} &middot;{" "}
                {detail.lead.customer_requirements}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-6">
            {detail ? (
              <>
                <form onSubmit={handleLeadUpdate} className="space-y-3 border-b border-ivory-300 pb-5">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <Label>Stage / Status</Label>
                      <Select
                        value={nextStatus}
                        onChange={(e) => setNextStatus(e.target.value)}
                        className="mt-1.5 h-9 text-xs"
                      >
                        {ALL_LEAD_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label>Call Outcome</Label>
                      <Select
                        value={callOutcome}
                        onChange={(e) => setCallOutcome(e.target.value)}
                        className="mt-1.5 h-9 text-xs"
                      >
                        <option value="connected">Connected</option>
                        <option value="no_answer">No Answer</option>
                        <option value="callback_requested">Callback Requested</option>
                        <option value="qualified">Qualified</option>
                        <option value="declined">Declined</option>
                      </Select>
                    </div>
                    <div>
                      <Label>Next Follow-Up</Label>
                      <Input
                        type="datetime-local"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                        className="mt-1.5 h-9 text-xs"
                      />
                    </div>
                  </div>
                  <Textarea
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Record private internal sales / negotiation note (hidden from customer)..."
                  />
                  <Button type="submit" size="sm">
                    Save Call Outcome &amp; Stage
                  </Button>
                </form>

                {/* Visit Coordination */}
                <div className="space-y-3 border-b border-ivory-300 pb-5">
                  <div className="font-semibold text-sm flex items-center gap-1.5 text-bhumi-900">
                    <CalendarCheck2 className="h-4 w-4 text-bhumi-600" />
                    Visits &amp; Appointments
                  </div>
                  <form onSubmit={handleScheduleVisit} className="flex flex-wrap gap-2">
                    <Input
                      type="datetime-local"
                      required
                      value={visitDate}
                      onChange={(e) => setVisitDate(e.target.value)}
                      className="w-60 h-9 text-xs"
                    />
                    <Button type="submit" size="sm" variant="outline">
                      Schedule {detail.lead.vertical === "bhumi" ? "Site Visit" : "Showroom Visit"}
                    </Button>
                  </form>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <Select
                      value={interestLevel}
                      onChange={(e) => setInterestLevel(e.target.value)}
                      className="h-9 text-xs"
                    >
                      <option value="ready_to_book">Ready to Book</option>
                      <option value="interested">Interested</option>
                      <option value="needs_time">Needs Time</option>
                      <option value="price_mismatch">Price Mismatch</option>
                      <option value="not_suitable">Not Suitable</option>
                    </Select>
                    <Input
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Visit completion feedback..."
                      className="h-9 text-xs"
                    />
                  </div>

                  {[...detail.siteVisits, ...detail.showroomAppointments].map((v) => {
                    const isSite = "property_title" in v;
                    return (
                      <div
                        key={v.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-ivory-300 p-2.5 text-xs"
                      >
                        <span>
                          {new Date(v.scheduled_at).toLocaleString("en-IN")} &middot;{" "}
                          <Badge variant="outline">{v.status}</Badge>
                        </span>
                        {v.status !== "completed" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="default"
                            onClick={() =>
                              handleCompleteVisit(
                                isSite ? "site_visit" : "showroom_appointment",
                                v.id
                              )
                            }
                          >
                            Mark Completed
                          </Button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Submit Booking */}
                <form onSubmit={handleSubmitBooking} className="space-y-2.5 border-b border-ivory-300 pb-5">
                  <div className="font-semibold text-sm text-bhumi-900">
                    Initiate Booking Request
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <Input
                      required
                      type="number"
                      value={bookingAmount}
                      onChange={(e) => setBookingAmount(e.target.value)}
                      placeholder="Agreed Amount ₹"
                      className="h-9 text-xs"
                    />
                    <Input
                      required
                      value={bookingTerms}
                      onChange={(e) => setBookingTerms(e.target.value)}
                      placeholder="Negotiated terms & invoice/docs note"
                      className="sm:col-span-2 h-9 text-xs"
                    />
                  </div>
                  <Button type="submit" size="sm" variant="swarna">
                    Submit Booking Request
                  </Button>
                </form>

                {/* Private Internal Notes */}
                <div className="space-y-2 text-xs">
                  <div className="eyebrow-label text-bhumi-700">
                    Internal Notes &amp; Call History ({detail.notes.length})
                  </div>
                  {detail.notes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-[4px] border border-swarna-200 bg-swarna-50/75 p-3"
                    >
                      <div className="font-semibold text-bhumi-900">
                        {n.author_name} {n.call_outcome ? `[${n.call_outcome}]` : ""}
                      </div>
                      <p className="mt-1">{n.note_text}</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Select a lead to manage.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
