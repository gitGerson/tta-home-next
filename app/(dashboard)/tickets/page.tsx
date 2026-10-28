import { Metadata } from "next";
import { TicketsWorkspace } from "@/modules/tickets/components/TicketsWorkspace";

export const metadata: Metadata = {
  title: "Tickets | Tong Tji CRM",
  description: "Customer complaint tracking, tickets, and escalation management",
};

export default function TicketsPage() {
  return <TicketsWorkspace />;
}

