import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { hasAnyPermission } from "@/lib/access";
import { PERMISSIONS } from "@/modules/rbac/constants";
import { ticketService } from "@/modules/tickets/services/ticket.service";
import { generateTicketPdfBuffer } from "@/modules/tickets/services/ticket-pdf.service";
import { workOrderService } from "@/modules/work-orders/services/work-order.service";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allowed = await hasAnyPermission(session.userId, [
    PERMISSIONS.TICKETS_READ,
    PERMISSIONS.TICKETS_MANAGE,
    PERMISSIONS.CONVERSATIONS_READ,
  ]);
  if (!allowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Invalid ticket ID" }, { status: 400 });
  }

  const ticket = await ticketService.getById(id);
  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  let workOrder = null;
  try {
    workOrder = await workOrderService.getWorkOrderByTicketId(ticket.id);
  } catch {
    workOrder = null;
  }

  try {
    const pdfBuffer = await generateTicketPdfBuffer({ ticket, workOrder });
    const safeNumber = ticket.ticketNumber.replace(/[^a-zA-Z0-9_-]/g, "_");
    const isInline = req.nextUrl.searchParams.get("inline") === "1";
    const disposition = isInline
      ? `inline; filename="Ticket-${safeNumber}.pdf"`
      : `attachment; filename="Ticket-${safeNumber}.pdf"`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": disposition,
        "Content-Length": String(pdfBuffer.byteLength),
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[Ticket PDF Export Error]", error);
    return NextResponse.json(
      { error: "Failed to generate ticket PDF" },
      { status: 500 }
    );
  }
}
