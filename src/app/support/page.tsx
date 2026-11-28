"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LifeBuoy, MessageSquarePlus, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, Select, Textarea } from "@/components/ui/input";

interface Ticket {
  id: string;
  ticket_code: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  created_at: string;
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<
    Array<{ id: string; sender_name: string; message_text: string; is_staff_reply: boolean; created_at: string }>
  >([]);
  const [unauth, setUnauth] = useState(false);

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("general");
  const [message, setMessage] = useState("");
  const [replyText, setReplyText] = useState("");

  async function loadTickets() {
    const res = await fetch("/api/support");
    if (res.status === 401) {
      setUnauth(true);
      return;
    }
    const data = await res.json();
    if (data.ok) {
      const list = data.data.tickets ?? [];
      setTickets(list);
      if (list[0] && !selectedId) {
        setSelectedId(list[0].id);
      }
    }
  }

  useEffect(() => {
    void loadTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    fetch(`/api/support/${selectedId}/messages`)
      .then((r) => r.json())
      .then((res) => {
        if (res.ok) setMessages(res.data.messages ?? []);
      });
  }, [selectedId]);

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject, category, message }),
    });
    const data = await res.json();
    if (data.ok) {
      setSubject("");
      setMessage("");
      setSelectedId(data.data.id);
      await loadTickets();
    }
  }

  async function handleReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    const res = await fetch(`/api/support/${selectedId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: replyText }),
    });
    if (res.ok) {
      setReplyText("");
      const msgRes = await fetch(`/api/support/${selectedId}/messages`).then((r) => r.json());
      if (msgRes.ok) setMessages(msgRes.data.messages ?? []);
    }
  }

  if (unauth) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <LifeBuoy className="mx-auto h-10 w-10 text-swarna-600" />
        <h1 className="text-2xl font-bold">SwarnaBhumi Support Desk</h1>
        <p className="text-sm text-muted-foreground">
          Please sign in to raise support tickets and communicate with our brokerage support team.
        </p>
        <Button asChild>
          <Link href="/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Customer Support &amp; Help Desk</h1>
        <p className="text-sm text-muted-foreground">
          Raise tickets for enquiry follow-ups, verification clarifications, or booking help.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <MessageSquarePlus className="h-5 w-5 text-swarna-600" />
              New Support Ticket
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateTicket} className="space-y-3">
              <div>
                <Label>Subject</Label>
                <Input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Summary of your question"
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Category</Label>
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1"
                >
                  <option value="general">General Enquiry</option>
                  <option value="swarna_verification">Swarna BIS / Pricing Query</option>
                  <option value="bhumi_documents">Bhumi RERA / Document Query</option>
                  <option value="visit_booking">Visit or Booking Assistance</option>
                </Select>
              </div>
              <div>
                <Label>Message</Label>
                <Textarea
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Describe your request..."
                  className="mt-1"
                />
              </div>
              <Button type="submit" className="w-full">
                Submit Ticket
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Your Tickets &amp; Conversation</CardTitle>
            <CardDescription>Select a ticket to view replies.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`rounded-lg border px-3 py-2 text-left text-xs ${
                    selectedId === t.id ? "border-primary bg-accent" : "hover:bg-muted"
                  }`}
                >
                  <div className="font-semibold">{t.ticket_code}: {t.subject}</div>
                  <Badge variant="outline" className="mt-1 text-[10px]">
                    {t.status}
                  </Badge>
                </button>
              ))}
              {tickets.length === 0 && (
                <p className="text-sm text-muted-foreground">No support tickets raised yet.</p>
              )}
            </div>

            {selectedId && (
              <div className="border-t pt-4 space-y-3">
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg p-3 text-sm ${
                        m.is_staff_reply
                          ? "bg-bhumi-50 border border-bhumi-200"
                          : "bg-muted/50 border"
                      }`}
                    >
                      <div className="text-xs font-semibold">
                        {m.sender_name} {m.is_staff_reply ? "(SwarnaBhumi Staff)" : ""}
                      </div>
                      <p className="mt-1">{m.message_text}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleReply} className="flex gap-2">
                  <Input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Write a reply..."
                  />
                  <Button type="submit" size="sm">
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
