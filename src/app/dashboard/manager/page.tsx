"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRightLeft, MapPinned } from "lucide-react";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";

export default function ManagerDashboardPage() {
  const [unauth, setUnauth] = useState(false);
  const [leads, setLeads] = useState<Array<Record<string, unknown>>>([]);
  const [reps, setReps] = useState<Array<Record<string, unknown>>>([]);
  const [assignLeadId, setAssignLeadId] = useState("");
  const [targetRepId, setTargetRepId] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAll() {
    const [leadRes, repRes] = await Promise.all([
      fetch("/api/leads"),
      fetch("/api/admin/sales-team"),
    ]);
    if (leadRes.status === 401 || repRes.status === 403 || repRes.status === 401) {
      setUnauth(true);
      return;
    }
    const [lJson, rJson] = await Promise.all([leadRes.json(), repRes.json()]);
    if (lJson.ok) {
      setLeads(lJson.data.leads ?? []);
      if (lJson.data.leads?.[0] && !assignLeadId) setAssignLeadId(lJson.data.leads[0].id);
    }
    if (rJson.ok) {
      setReps(rJson.data.reps ?? []);
      if (rJson.data.reps?.[0] && !targetRepId) setTargetRepId(rJson.data.reps[0].id);
    }
  }

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!assignLeadId || !targetRepId) return;
    const res = await fetch(`/api/leads/${assignLeadId}/assign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repId: targetRepId, mode: "reassignment", reason }),
    });
    const data = await res.json();
    if (data.ok) {
      setReason("");
      setMsg("Lead reassigned and logged to assignment history.");
      await loadAll();
    } else {
      setMsg(data.error || "Reassignment failed.");
    }
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <MapPinned className="mx-auto h-10 w-10 text-bhumi-600" />
        <h1 className="font-editorial text-3xl font-semibold">Area / City Manager Portal</h1>
        <Button asChild>
          <Link href="/login">Sign In as Area Manager</Link>
        </Button>
      </div>
    );
  }

  return (
    <DashboardShell
      eyebrow="Regional Supervision"
      title="Area & City Operations"
      subtitle="Monitor assigned territory leads, representative workloads, and rebalance assignments."
      badgeText="Territory Manager"
    >
      {msg && (
        <div className="rounded-[4px] border border-swarna-200 bg-swarna-50 px-4 py-3 text-sm font-medium text-bhumi-900">
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <ArrowRightLeft className="h-5 w-5 text-swarna-700" />
              Reassign Territory Lead
            </CardTitle>
            <CardDescription>
              Every reassignment records previous owner, new owner, and reason.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleReassign} className="space-y-3">
              <Select value={assignLeadId} onChange={(e) => setAssignLeadId(e.target.value)}>
                {leads.map((l) => (
                  <option key={String(l.id)} value={String(l.id)}>
                    {String(l.lead_code)} — {String(l.customer_name)} (
                    {String(l.city_name || "Odisha")})
                  </option>
                ))}
              </Select>
              <Select value={targetRepId} onChange={(e) => setTargetRepId(e.target.value)}>
                {reps.map((r) => (
                  <option key={String(r.id)} value={String(r.id)}>
                    {String(r.full_name)} ({String(r.active_leads)}/{String(r.max_active_leads)}){" "}
                    [{String(r.availability_status)}]
                  </option>
                ))}
              </Select>
              <Input
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for reassignment (mandatory)"
              />
              <Button type="submit" className="w-full">
                Confirm Reassignment
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-2xl">Territory Sales Representatives</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {reps.map((r) => (
              <div
                key={String(r.id)}
                className="rounded-[4px] border border-ivory-300 bg-ivory-50/50 p-3.5 flex justify-between items-center"
              >
                <div>
                  <div className="font-semibold text-bhumi-900">{String(r.full_name)}</div>
                  <div className="text-xs text-muted-foreground">
                    {String(r.employee_code)} &middot; Vertical: {String(r.supported_vertical)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline">
                    Load: {String(r.active_leads)} / {String(r.max_active_leads)}
                  </Badge>
                  <Badge variant={r.availability_status === "available" ? "success" : "warning"}>
                    {String(r.availability_status)}
                  </Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Territory Leads ({leads.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ivory-300 text-left text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                <th className="p-3">Code</th>
                <th className="p-3">Customer</th>
                <th className="p-3">Vertical</th>
                <th className="p-3">City</th>
                <th className="p-3">Assigned Rep</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-300/70">
              {leads.map((l) => (
                <tr key={String(l.id)}>
                  <td className="p-3 font-medium text-bhumi-900">{String(l.lead_code)}</td>
                  <td className="p-3">{String(l.customer_name)}</td>
                  <td className="p-3 uppercase text-xs">{String(l.vertical)}</td>
                  <td className="p-3">{String(l.city_name || "—")}</td>
                  <td className="p-3">{String(l.assigned_rep_name || "Unassigned")}</td>
                  <td className="p-3">
                    <Badge variant="outline">{String(l.status)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </DashboardShell>
  );
}
