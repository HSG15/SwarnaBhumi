"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";
import type { BusinessVertical, SessionUser } from "@/lib/types/domain";

interface LeadEnquiryFormProps {
  vertical: BusinessVertical;
  user: SessionUser | null;
  goldShopId?: string;
  jewelleryProductId?: string;
  propertyId?: string;
  partnerId?: string;
  districtId?: string;
  cityId?: string;
  subjectTitle: string;
}

export function LeadEnquiryForm(props: LeadEnquiryFormProps) {
  const [customerName, setCustomerName] = useState(props.user?.fullName ?? "");
  const [customerEmail, setCustomerEmail] = useState(props.user?.email ?? "");
  const [customerPhone, setCustomerPhone] = useState(props.user?.phone ?? "");
  const [leadSource, setLeadSource] = useState<string>(
    props.vertical === "swarna" ? "showroom_appointment" : "site_visit"
  );
  const [preferredVisitDate, setPreferredVisitDate] = useState("");
  const [budgetMaxInr, setBudgetMaxInr] = useState("");
  const [requirements, setRequirements] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{
    id: string;
    leadCode: string;
    assignmentReason: string;
  } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vertical: props.vertical,
          customerName,
          customerEmail,
          customerPhone,
          goldShopId: props.goldShopId ?? null,
          jewelleryProductId: props.jewelleryProductId ?? null,
          propertyId: props.propertyId ?? null,
          partnerId: props.partnerId ?? null,
          districtId: props.districtId ?? null,
          cityId: props.cityId ?? null,
          leadSource,
          priority:
            leadSource === "booking_interest" || leadSource === "reservation_request"
              ? "high"
              : "medium",
          customerRequirements: requirements || `Enquiry regarding ${props.subjectTitle}`,
          budgetMaxInr: budgetMaxInr ? Number(budgetMaxInr) : null,
          preferredVisitDate: preferredVisitDate || null,
          appointmentType:
            leadSource === "reservation_request" ? "product_reservation" : "showroom_visit",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Unable to submit enquiry.");
      }
      setSuccess(data.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit enquiry.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <Card className="border-bhumi-200 bg-bhumi-50/70">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-bhumi-900">
            <CheckCircle2 className="h-5 w-5 text-bhumi-600" />
            Enquiry Submitted ({success.leadCode})
          </CardTitle>
          <CardDescription className="text-bhumi-700">
            {success.assignmentReason}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-bhumi-900">
          <p className="leading-relaxed">
            Your request for <strong>{props.subjectTitle}</strong> has been logged in the
            SwarnaBhumi Central CRM.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" asChild variant={props.vertical === "swarna" ? "swarna" : "default"}>
              <Link href="/dashboard/customer">
                Track in Customer Dashboard
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setSuccess(null)}>
              Submit Another Request
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="sticky top-24 border-ivory-300 shadow-[0_12px_32px_-20px_rgba(22,54,40,0.18)]">
      <CardHeader className="border-b border-ivory-300/70 bg-ivory-100/60">
        <span className="eyebrow-label">
          {props.vertical === "swarna" ? "Showroom Concierge" : "Property Advisory"}
        </span>
        <CardTitle className="text-2xl mt-1">
          {props.vertical === "swarna"
            ? "Connect, Reserve or Book Showroom Visit"
            : "Request Callback, Site Visit or Booking Interest"}
        </CardTitle>
        <CardDescription>
          Creates a verified brokerage lead routed to your area representative.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="leadSource">Request Type</Label>
            <Select
              id="leadSource"
              value={leadSource}
              onChange={(e) => setLeadSource(e.target.value)}
              className="mt-1.5"
            >
              {props.vertical === "swarna" ? (
                <>
                  <option value="showroom_appointment">Schedule Showroom Appointment</option>
                  <option value="reservation_request">Request Product Reservation</option>
                  <option value="website_enquiry">Product &amp; Making Charge Enquiry</option>
                </>
              ) : (
                <>
                  <option value="site_visit">Schedule Guided Site Visit</option>
                  <option value="callback_request">Request Representative Callback</option>
                  <option value="website_enquiry">Request Property Documents &amp; Info</option>
                  <option value="booking_interest">Submit Booking / Negotiation Interest</option>
                </>
              )}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="customerName">Full Name</Label>
              <Input
                id="customerName"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Your full name"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="customerPhone">Phone Number</Label>
              <Input
                id="customerPhone"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91-9XXXXXXXXX"
                className="mt-1.5"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="customerEmail">Email Address</Label>
              <Input
                id="customerEmail"
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="budgetMaxInr">Target Budget (INR)</Label>
              <Input
                id="budgetMaxInr"
                type="number"
                value={budgetMaxInr}
                onChange={(e) => setBudgetMaxInr(e.target.value)}
                placeholder={props.vertical === "swarna" ? "e.g. 300000" : "e.g. 2800000"}
                className="mt-1.5"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="preferredVisitDate">Preferred Visit / Appointment Date &amp; Time</Label>
            <Input
              id="preferredVisitDate"
              type="datetime-local"
              value={preferredVisitDate}
              onChange={(e) => setPreferredVisitDate(e.target.value)}
              className="mt-1.5"
            />
          </div>

          <div>
            <Label htmlFor="requirements">Questions / Requirements</Label>
            <Textarea
              id="requirements"
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
              placeholder={
                props.vertical === "swarna"
                  ? "Ask about final making charge discount, HUID verification, or custom weight..."
                  : "Ask about ROR Patta review, road width, negotiation room, or visit timing..."
              }
              className="mt-1.5"
            />
          </div>

          {error && (
            <p className="rounded-[4px] border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting}
            variant={props.vertical === "swarna" ? "swarna" : "default"}
            className="w-full"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Request
          </Button>
          {!props.user && (
            <p className="text-xs text-muted-foreground text-center">
              <Link href="/login" className="underline text-bhumi-700 font-medium">
                Sign in
              </Link>{" "}
              before submitting to track this lead directly in your Customer Dashboard.
            </p>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
