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
    Array<{
      id: string;
      sender_name: string;
      message_text: string;
      is_staff_reply: boolean;
      created_at: string;
    }>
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
      <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
        <LifeBuoy className="mx-auto h-10 w-10 text-swarna-700" />
        <h1 className="font-editorial text-3xl font-semibold text-bhumi-900">
          SwarnaBhumi Support Desk
        </h1>
        <p className="text-sm text-muted-foreground">
          Sign in to raise support tickets and communicate with our brokerage support team.
        </p>
        <Button asChild>
          <Link href="/login">Sign In</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-ivory-50/40 min-h-[calc(100vh-5rem)]">
      <section className="border-b border-ivory-300 bg-ivory-100">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-1.5">
          <span className="eyebrow-label">Concierge Support</span>
          <h1 className="font-editorial text-4xl font-semibold text-bhumi-900">
            Customer Support &amp; Help Desk
          </h1>
          <p className="text-sm text-muted-foreground">
            Raise tickets for enquiry follow-ups, verification clarifications, or booking
            assistance.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 grid gap-7 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-2xl">
              <MessageSquarePlus className="h-5 w-5 text-swarna-700" />
              New Support Ticket
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateTicket} className="space-y-3.5">
              <div>
                <Label>Subject</Label>
                <Input
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Summary of your question"
                  className="mt-1.5"
                />
              </div>
              <div>
                <Label>Category</Label>
                <Select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5"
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
                  className="mt-1.5"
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
            <CardTitle className="text-2xl">Your Tickets &amp; Conversation</CardTitle>
            <CardDescription>Select a ticket to view replies.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`rounded-[4px] border px-3.5 py-2 text-left text-xs transition-colors ${
                    selectedId === t.id
                      ? "border-bhumi-700 bg-ivory-100"
                      : "border-ivory-300 hover:bg-ivory-50"
                  }`}
                >
                  <div className="font-semibold text-bhumi-900">
                    {t.ticket_code}: {t.subject}
                  </div>
                  <Badge variant="outline" className="mt-1">
                    {t.status}
                  </Badge>
                </button>
              ))}
              {tickets.length === 0 && (
                <p className="text-sm text-muted-foreground">No support tickets raised yet.</p>
              )}
            </div>

            {selectedId && (
              <div className="border-t border-ivory-300 pt-4 space-y-3">
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-[4px] p-3.5 text-sm border ${
                        m.is_staff_reply
                          ? "bg-bhumi-50 border-bhumi-200"
                          : "bg-ivory-50 border-ivory-300"
                      }`}
                    >
                      <div className="text-xs font-semibold text-bhumi-900">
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
