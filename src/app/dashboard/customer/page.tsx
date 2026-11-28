"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Heart,
  MapPin,
  Receipt,
  UserCheck,
} from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Textarea } from "@/components/ui/input";
import { formatInr } from "@/lib/services/gold-calculator";

interface LeadSummary {
  id: string;
  lead_code: string;
  vertical: "swarna" | "bhumi";
  status: string;
  lead_source: string;
  product_name: string | null;
  shop_name: string | null;
  property_title: string | null;
  partner_name: string | null;
  assigned_rep_name: string | null;
  assigned_rep_phone: string | null;
  city_name: string | null;
  customer_requirements: string | null;
  last_activity_at: string;
}

export default function CustomerDashboardPage() {
  const [unauth, setUnauth] = useState(false);
  const [leads, setLeads] = useState<LeadSummary[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadDetail, setLeadDetail] = useState<{
    activities: Array<{ id: string; summary: string; created_at: string }>;
    siteVisits: Array<{ id: string; scheduled_at: string; status: string; property_title: string }>;
    showroomAppointments: Array<{
      id: string;
      scheduled_at: string;
      status: string;
      shop_name: string;
      appointment_type: string;
    }>;
  } | null>(null);

  const [bookings, setBookings] = useState<Array<Record<string, unknown>>>([]);
  const [favourites, setFavourites] = useState<{
    products: Array<Record<string, unknown>>;
    properties: Array<Record<string, unknown>>;
  }>({ products: [], properties: [] });
  const [recent, setRecent] = useState<Array<Record<string, unknown>>>([]);
  const [notifications, setNotifications] = useState<Array<Record<string, unknown>>>([]);
  const [profile, setProfile] = useState<{
    full_name: string;
    email: string;
    phone: string | null;
    preferred_city_name: string | null;
  } | null>(null);
  const [addresses, setAddresses] = useState<Array<Record<string, unknown>>>([]);

  const [bookingLeadId, setBookingLeadId] = useState<string | null>(null);
  const [bookingAmount, setBookingAmount] = useState("");
  const [bookingTerms, setBookingTerms] = useState("");
  const [bookingMsg, setBookingMsg] = useState<string | null>(null);

  const [phoneInput, setPhoneInput] = useState("");
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrLine, setAddrLine] = useState("");
  const [addrPincode, setAddrPincode] = useState("");
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  async function loadAll() {
    const [leadsRes, bookingsRes, favRes, recentRes, notifRes, profRes] = await Promise.all([
      fetch("/api/leads?scope=customer"),
      fetch("/api/bookings"),
      fetch("/api/favourites"),
      fetch("/api/recently-viewed"),
      fetch("/api/notifications"),
      fetch("/api/profile"),
    ]);

    if (leadsRes.status === 401) {
      setUnauth(true);
      return;
    }

    const [lJson, bJson, fJson, rJson, nJson, pJson] = await Promise.all([
      leadsRes.json(),
      bookingsRes.json(),
      favRes.json(),
      recentRes.json(),
      notifRes.json(),
      profRes.json(),
    ]);

    if (lJson.ok) {
      const list = lJson.data.leads ?? [];
      setLeads(list);
      if (list[0] && !selectedLeadId) setSelectedLeadId(list[0].id);
    }
    if (bJson.ok) setBookings(bJson.data.bookingRequests ?? []);
    if (fJson.ok) setFavourites(fJson.data);
    if (rJson.ok) setRecent(rJson.data.items ?? []);
    if (nJson.ok) setNotifications(nJson.data.notifications ?? []);
    if (pJson.ok && pJson.data.profile) {
      setProfile(pJson.data.profile);
      setPhoneInput(pJson.data.profile.phone || "");
      setAddresses(pJson.data.addresses ?? []);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedLeadId) return;
    fetch(`/api/leads/${selectedLeadId}`)
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) {
          setLeadDetail({
            activities: res.data.activities ?? [],
            siteVisits: res.data.siteVisits ?? [],
            showroomAppointments: res.data.showroomAppointments ?? [],
          });
        }
      });
  }, [selectedLeadId]);

  async function handleSubmitBookingRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!bookingLeadId) return;
    setBookingMsg(null);
    const res = await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        leadId: bookingLeadId,
        quotedAmountInr: Number(bookingAmount),
        requestedTerms: bookingTerms,
      }),
    });
    const data = await res.json();
    if (data.ok) {
      setBookingMsg(`Booking Request ${data.data.requestCode} submitted!`);
      setBookingLeadId(null);
      setBookingAmount("");
      setBookingTerms("");
      await loadAll();
    } else {
      setBookingMsg(data.error || "Failed to submit booking request.");
    }
  }

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: phoneInput || null,
        address: addrLine.trim()
          ? { label: addrLabel, addressLine: addrLine, pincode: addrPincode || null }
          : undefined,
      }),
    });
    if (res.ok) {
      setAddrLine("");
      setAddrPincode("");
      setProfileMsg("Profile updated.");
      await loadAll();
    }
  }

  async function markNotificationsRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    await loadAll();
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-semibold text-bhumi-900">Customer Dashboard</h1>
        <p className="text-sm text-muted-foreground">
          Sign in to track your Swarna &amp; Bhumi enquiries, visits, bookings, and favourites.
        </p>
        <Button asChild>
          <Link href="/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <DashboardShell
      eyebrow="Client Workspace"
      title="Customer Portal"
      subtitle={`Welcome, ${profile?.full_name || "Customer"} — Track enquiries, scheduled visits, bookings, and saved items.`}
      badgeText="Verified Access"
      actions={
        <>
          <Button variant="swarna" size="sm" asChild>
            <Link href="/swarna">Browse Gold</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link href="/bhumi">Browse Properties</Link>
          </Button>
        </>
      }
      quickLinks={[
        { href: "/dashboard/customer", label: "My Enquiries", active: true },
        { href: "/compare", label: "Compare Workspace" },
        { href: "/support", label: "Support Desk" },
      ]}
    >
      {/* Enquiries & Customer-Safe Milestone Tracker */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <ClipboardList className="h-5 w-5 text-swarna-700" />
              My Enquiries &amp; Leads ({leads.length})
            </CardTitle>
            <CardDescription>
              Select an enquiry to view verified timeline updates and request booking.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {leads.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4">
                You have not submitted any enquiries yet. Explore Swarna or Bhumi listings to get
                started.
              </p>
            ) : (
              leads.map((l) => (
                <div
                  key={l.id}
                  onClick={() => setSelectedLeadId(l.id)}
                  className={`cursor-pointer rounded-[4px] border p-4 text-sm transition-colors ${
                    selectedLeadId === l.id
                      ? "border-bhumi-700 bg-ivory-100"
                      : "border-ivory-300 hover:bg-ivory-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-bhumi-900">{l.lead_code}</span>
                    <Badge variant={l.vertical === "swarna" ? "default" : "bhumi"}>
                      {l.status.replaceAll("_", " ")}
                    </Badge>
                  </div>
                  <div className="mt-1.5 font-serif text-lg font-semibold text-bhumi-900">
                    {l.product_name ||
                      l.property_title ||
                      l.shop_name ||
                      "General Brokerage Enquiry"}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground flex flex-wrap justify-between gap-2">
                    <span>
                      Partner: {l.partner_name || "Assigned"} &middot; {l.city_name || "Odisha"}
                    </span>
                    <span>Rep: {l.assigned_rep_name || "Pending assignment"}</span>
                  </div>
                  {!["BOOKING_CONFIRMED", "TRANSACTION_COMPLETED", "CANCELLED"].includes(
                    l.status
                  ) && (
                    <div className="mt-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setBookingLeadId(l.id);
                        }}
                      >
                        Request Booking
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <CalendarClock className="h-5 w-5 text-bhumi-600" />
              Enquiry Progress &amp; Visits
            </CardTitle>
            <CardDescription>
              Customer-visible milestones (internal brokerage notes remain private).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            {leadDetail ? (
              <>
                {(leadDetail.siteVisits.length > 0 ||
                  leadDetail.showroomAppointments.length > 0) && (
                  <div className="space-y-2">
                    <div className="eyebrow-label text-bhumi-700">Visits &amp; Appointments</div>
                    {leadDetail.siteVisits.map((v) => (
                      <div
                        key={v.id}
                        className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 text-xs flex justify-between"
                      >
                        <span>
                          Site Visit: <strong>{v.property_title}</strong> (
                          {new Date(v.scheduled_at).toLocaleString("en-IN")})
                        </span>
                        <Badge variant="outline">{v.status}</Badge>
                      </div>
                    ))}
                    {leadDetail.showroomAppointments.map((a) => (
                      <div
                        key={a.id}
                        className="rounded-[4px] border border-ivory-300 bg-ivory-50 p-3 text-xs flex justify-between"
                      >
                        <span>
                          {a.appointment_type.replaceAll("_", " ")}: <strong>{a.shop_name}</strong>{" "}
                          ({new Date(a.scheduled_at).toLocaleString("en-IN")})
                        </span>
                        <Badge variant="outline">{a.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <div className="eyebrow-label text-bhumi-700">Timeline Updates</div>
                  {leadDetail.activities.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-start gap-2 text-xs border-l-2 border-swarna-500 pl-3 py-1"
                    >
                      <div>
                        <div className="font-medium text-bhumi-900">{act.summary}</div>
                        <div className="text-muted-foreground">
                          {new Date(act.created_at).toLocaleString("en-IN")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">Select a lead to view progress.</p>
            )}

            {bookingLeadId && (
              <form
                onSubmit={handleSubmitBookingRequest}
                className="rounded-[4px] border border-bhumi-200 bg-bhumi-50/70 p-4 space-y-3"
              >
                <div className="font-serif text-lg font-semibold text-bhumi-900">
                  Submit Booking Request
                </div>
                <div>
                  <Label>Agreed / Quoted Amount (INR)</Label>
                  <Input
                    type="number"
                    required
                    value={bookingAmount}
                    onChange={(e) => setBookingAmount(e.target.value)}
                    placeholder="e.g. 2600000"
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label>Requested Terms &amp; Notes</Label>
                  <Textarea
                    required
                    value={bookingTerms}
                    onChange={(e) => setBookingTerms(e.target.value)}
                    placeholder="Specify negotiated rate, advance schedule, or delivery timeline..."
                    className="mt-1"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" size="sm">
                    Submit Booking Request
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setBookingLeadId(null)}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
            {bookingMsg && (
              <p className="text-xs font-medium text-bhumi-700 flex items-center gap-1">
                <CheckCircle2 className="h-4 w-4" />
                {bookingMsg}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bookings & Transactions */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-2xl">
            <Receipt className="h-5 w-5 text-swarna-700" />
            Bookings &amp; Transaction Tracking
          </CardTitle>
          <CardDescription>
            MVP Note: No online money is collected or held by SwarnaBhumi. Seller invoices and
            offline/demo payment confirmations are logged by authorized parties.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {bookings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No booking requests submitted yet.</p>
          ) : (
            bookings.map((b) => (
              <div
                key={String(b.id)}
                className="rounded-[4px] border border-ivory-300 bg-ivory-50/50 p-4 text-sm flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-semibold text-bhumi-900">
                    {String(b.request_code)}{" "}
                    {b.booking_code ? `→ Booking ${String(b.booking_code)}` : ""}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {String(b.product_name || b.property_title || "Listing")} &middot;{" "}
                    {String(b.partner_name)} &middot; Quoted{" "}
                    {formatInr(Number(b.agreed_amount_inr || b.quoted_amount_inr))}
                  </div>
                  {Boolean(b.seller_invoice_no || b.agreement_ref || b.registration_ref) && (
                    <div className="text-xs text-bhumi-700 mt-1">
                      Refs: {b.seller_invoice_no ? `Invoice ${String(b.seller_invoice_no)} ` : ""}
                      {b.agreement_ref ? `Agreement ${String(b.agreement_ref)} ` : ""}
                      {b.registration_ref ? `Reg ${String(b.registration_ref)}` : ""}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={b.vertical === "swarna" ? "default" : "bhumi"}>
                    {String(b.workflow_stage || b.status).replaceAll("_", " ")}
                  </Badge>
                  {Boolean(b.transaction_status) && (
                    <Badge variant="outline">TX: {String(b.transaction_status)}</Badge>
                  )}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Favourites, Notifications & Profile */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <Heart className="h-4 w-4 text-red-500" />
              Saved Favourites &amp; Recent
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <div className="font-semibold text-muted-foreground mb-1">Saved Swarna</div>
              {favourites.products.length === 0 ? (
                <span className="text-muted-foreground">None saved</span>
              ) : (
                favourites.products.map((p) => (
                  <Link
                    key={String(p.favourite_id)}
                    href={`/swarna/${p.slug}`}
                    className="block py-1 hover:underline font-medium text-bhumi-900"
                  >
                    {String(p.name)} ({String(p.purity)})
                  </Link>
                ))
              )}
            </div>
            <div>
              <div className="font-semibold text-muted-foreground mb-1">Saved Bhumi</div>
              {favourites.properties.length === 0 ? (
                <span className="text-muted-foreground">None saved</span>
              ) : (
                favourites.properties.map((p) => (
                  <Link
                    key={String(p.favourite_id)}
                    href={`/bhumi/${p.slug}`}
                    className="block py-1 hover:underline font-medium text-bhumi-900"
                  >
                    {String(p.title)} ({formatInr(Number(p.total_price_inr))})
                  </Link>
                ))
              )}
            </div>
            {recent.length > 0 && (
              <div className="border-t border-ivory-300 pt-2">
                <div className="font-semibold text-muted-foreground mb-1">Recently Viewed</div>
                {recent.slice(0, 4).map((r, idx) => (
                  <Link
                    key={idx}
                    href={
                      r.item_type === "jewellery_product"
                        ? `/swarna/${r.slug}`
                        : `/bhumi/${r.slug}`
                    }
                    className="block py-0.5 text-muted-foreground hover:text-bhumi-900 truncate"
                  >
                    {String(r.title)}
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-xl">
              <Bell className="h-4 w-4 text-swarna-700" />
              Notifications
            </CardTitle>
            {notifications.some((n) => !n.is_read) && (
              <Button size="sm" variant="ghost" onClick={markNotificationsRead}>
                Mark read
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-2 text-xs max-h-64 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="text-muted-foreground">No notifications yet.</p>
            ) : (
              notifications.map((n) => (
                <div
                  key={String(n.id)}
                  className={`rounded-[4px] border border-ivory-300 p-3 ${
                    n.is_read ? "opacity-75" : "bg-swarna-50/60"
                  }`}
                >
                  <div className="font-semibold text-bhumi-900">{String(n.title)}</div>
                  <div className="text-muted-foreground mt-0.5">{String(n.body)}</div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <UserCheck className="h-4 w-4 text-bhumi-600" />
              Profile &amp; Addresses
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <form onSubmit={handleSaveAddress} className="space-y-2.5">
              <div>
                <Label>Phone</Label>
                <Input
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  className="mt-1 h-8 text-xs"
                />
              </div>
              <div>
                <Label>Add Address ({addrLabel})</Label>
                <div className="flex gap-1.5 mt-1">
                  <Input
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Home/Office"
                    className="w-24 h-8 text-xs"
                  />
                  <Input
                    value={addrPincode}
                    onChange={(e) => setAddrPincode(e.target.value)}
                    placeholder="759100"
                    className="w-24 h-8 text-xs"
                  />
                </div>
                <Input
                  value={addrLine}
                  onChange={(e) => setAddrLine(e.target.value)}
                  placeholder="Street, Locality, Odisha"
                  className="mt-1.5 h-8 text-xs"
                />
              </div>
              <Button type="submit" size="sm" variant="outline" className="w-full">
                Save Profile &amp; Address
              </Button>
              {profileMsg && <p className="text-bhumi-700 font-medium">{profileMsg}</p>}
            </form>
            {addresses.map((a) => (
              <div key={String(a.id)} className="flex items-start gap-1.5 text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  <strong>{String(a.label)}:</strong> {String(a.address_line)}{" "}
                  {a.pincode ? `- ${String(a.pincode)}` : ""}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
