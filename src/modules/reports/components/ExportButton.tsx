"use client";

import { useState } from "react";
import { Button } from "@radix-ui/themes";
import { Download, Loader2 } from "lucide-react";
import { exportTicketsCsvAction } from "../actions";
import type { ReportTimeRange } from "../types";

interface ExportButtonProps {
  timeRange: ReportTimeRange;
}

export function ExportButton({ timeRange }: ExportButtonProps) {
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await exportTicketsCsvAction(timeRange);
      if (res.success && res.data) {
        // Create Blob and trigger browser download
        const blob = new Blob([res.data], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        const dateStamp = new Date().toISOString().slice(0, 10);
        link.setAttribute("href", url);
        link.setAttribute("download", `laporan-tiket-tongtji-${timeRange}-${dateStamp}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      } else {
        alert(res.message || "Gagal mengunduh file laporan.");
      }
    } catch {
      alert("Terjadi kesalahan saat memproses ekspor laporan.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <Button
      size="2"
      variant="soft"
      color="jade"
      disabled={isExporting}
      onClick={handleExport}
      className="cursor-pointer font-medium shadow-2xs"
    >
      {isExporting ? (
        <Loader2 size={15} className="animate-spin mr-1.5" />
      ) : (
        <Download size={15} className="mr-1.5" />
      )}
      {isExporting ? "Menyiapkan CSV..." : "Export Laporan CSV"}
    </Button>
  );
}

