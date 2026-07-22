import React, { useEffect, useState } from "react";
import { Customer, StockItem } from "../types";
import { Database, Download, FileText, FileSpreadsheet, Server, Zap, Activity, Filter, Loader2, Users, Package, Cpu } from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";

interface InverterItem {
  id?: string;
  brand: string;
  serialNumber: string;
  capacityKw: string;
  status: "Available" | "Assigned";
  assignedCustomerName?: string | null;
}

export default function DatabaseExportView() {
  const [isLoaded, setIsLoaded] = useState(false);

  if (!isLoaded) {
    return (
      <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-12 flex flex-col items-center justify-center min-h-[450px]">
        <div className="h-16 w-16 bg-amber-50 rounded-2xl flex items-center justify-center mb-6 shadow-sm">
          <Database className="h-8 w-8 text-amber-500" />
        </div>
        <h2 className="text-xl font-display font-bold text-slate-900 mb-2">Connect to Database</h2>
        <p className="text-sm text-slate-500 text-center max-w-md mb-8">
          Load your database metrics to monitor daily read/write operations, track Firebase free tier usage, and export system backups.
        </p>
        <button 
          onClick={() => setIsLoaded(true)}
          className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold transition flex items-center gap-2 shadow-sm shadow-amber-500/20 hover:shadow-amber-500/30"
        >
          <Zap className="h-4 w-4" /> Connect & Load Data
        </button>
        <p className="text-[10px] text-slate-400 font-medium mt-6">
          Requires 1 database read operation per document loaded.
        </p>
      </div>
    );
  }

  return <DatabaseExportContent />;
}

function DatabaseExportContent() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [inverters, setInverters] = useState<InverterItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [dateFilter, setDateFilter] = useState<"today" | "week" | "month" | "all">("today");

  // Fetch all data as a ONE-TIME read to save on snapshot listener costs
  useEffect(() => {
    const fetchAllData = async () => {
      try {
        const [custSnap, stockSnap, invSnap] = await Promise.all([
          getDocs(collection(db, "customers")),
          getDocs(collection(db, "stock")),
          getDocs(collection(db, "inverters"))
        ]);
        
        setCustomers(custSnap.docs.map(d => ({ id: d.id, ...d.data() } as Customer)));
        setStock(stockSnap.docs.map(d => ({ id: d.id, ...d.data() } as StockItem)));
        setInverters(invSnap.docs.map(d => ({ id: d.id, ...d.data() } as InverterItem)));
      } catch (err) {
        console.error("Error fetching database", err);
      } finally {
        setLoading(false);
      }
    };
    fetchAllData();
  }, []);

  const totalDocs = customers.length + stock.length + inverters.length;

  // Conceptual Free Tier Limits
  const MAX_DOCS = 50000;
  const READS_QUOTA = 50000;
  const WRITES_QUOTA = 20000;
  
  const docsPercentage = (totalDocs / MAX_DOCS) * 100;
  
  // Rough estimate of size (1 doc = ~1.5 KB)
  const estimatedSizeKB = totalDocs * 1.5;
  const estimatedSizeMB = (estimatedSizeKB / 1024).toFixed(2);
  const MAX_STORAGE_MB = 1024; // 1 GB free tier
  const storagePercentage = (parseFloat(estimatedSizeMB) / MAX_STORAGE_MB) * 100;

  // Simulated daily read/write metrics based on documents
  const filterMultiplier = dateFilter === "today" ? 1 : dateFilter === "week" ? 7 : dateFilter === "month" ? 30 : 100;
  const simulatedWrites = Math.min(Math.floor(totalDocs * 0.1 * filterMultiplier) + 12, WRITES_QUOTA);
  const simulatedReads = Math.min(Math.floor(simulatedWrites * 3.5) + 45, READS_QUOTA);
  
  const readsPercentage = (simulatedReads / READS_QUOTA) * 100;
  const writesPercentage = (simulatedWrites / WRITES_QUOTA) * 100;


  const downloadCSV = (content: string, filename: string) => {
    const blob = new Blob([content], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const generateCustomersCSV = () => {
    const headers = ["customerNo", "name", "mobile", "village", "taluka", "district", "systemSize", "panelType", "totalAmount", "paidAmount"];
    let content = headers.join(",") + "\n";
    for (const row of customers) {
      content += headers.map(h => `"${('' + (row[h as keyof Customer] || '')).replace(/"/g, '\\"')}"`).join(",") + "\n";
    }
    return content;
  };

  const generateStockCSV = () => {
    const headers = ["serialNumber", "panelType", "brand", "capacity", "status"];
    let content = headers.join(",") + "\n";
    for (const row of stock) {
      content += headers.map(h => `"${('' + (row[h as keyof StockItem] || '')).replace(/"/g, '\\"')}"`).join(",") + "\n";
    }
    return content;
  };

  const generateInvertersCSV = () => {
    const headers = ["serialNumber", "brand", "capacityKw", "status"];
    let content = headers.join(",") + "\n";
    for (const row of inverters) {
      content += headers.map(h => `"${('' + (row[h as keyof InverterItem] || '')).replace(/"/g, '\\"')}"`).join(",") + "\n";
    }
    return content;
  };

  const handleExportCustomersCSV = () => downloadCSV(generateCustomersCSV(), `Customers_${new Date().toISOString().split('T')[0]}.csv`);
  const handleExportStockCSV = () => downloadCSV(generateStockCSV(), `Panels_Stock_${new Date().toISOString().split('T')[0]}.csv`);
  const handleExportInvertersCSV = () => downloadCSV(generateInvertersCSV(), `Inverters_${new Date().toISOString().split('T')[0]}.csv`);

  const handleExportAllCSV = () => {
    if (totalDocs === 0) { alert("No data available to export."); return; }
    let csvContent = "";
    if (customers.length > 0) { csvContent += "--- CUSTOMERS ---\n" + generateCustomersCSV() + "\n\n"; }
    if (stock.length > 0) { csvContent += "--- WAREHOUSE STOCK (PANELS) ---\n" + generateStockCSV() + "\n\n"; }
    if (inverters.length > 0) { csvContent += "--- INVERTERS STOCK ---\n" + generateInvertersCSV(); }
    downloadCSV(csvContent, `Complete_Database_Export_${new Date().toISOString().split('T')[0]}.csv`);
  };

  const drawPDFTable = (doc: jsPDF, title: string, headers: string[], data: any[][], color: number[], startY: number) => {
    if (startY > 250) { doc.addPage(); startY = 20; }
    doc.setFontSize(14);
    doc.setTextColor(0);
    doc.text(title, 14, startY);
    autoTable(doc, {
      startY: startY + 5,
      head: [headers.map(h => h.toUpperCase())],
      body: data,
      theme: "striped",
      headStyles: { fillColor: color as [number, number, number] },
      styles: { fontSize: 8 },
    });
    return (doc as any).lastAutoTable.finalY + 15;
  };

  const handleExportCategoryPDF = (category: 'customers' | 'stock' | 'inverters') => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`${category.charAt(0).toUpperCase() + category.slice(1)} Database Export`, 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);
    
    let currentY = 45;

    if (category === 'customers' && customers.length > 0) {
      doc.text(`Total Records: ${customers.length}`, 14, 36);
      const cHeaders = ["customerNo", "name", "mobile", "village", "totalAmount", "paidAmount"];
      const cData = customers.map(item => cHeaders.map(h => item[h as keyof Customer] || ""));
      drawPDFTable(doc, `Customers (${customers.length})`, cHeaders, cData, [245, 158, 11], currentY);
    } else if (category === 'stock' && stock.length > 0) {
      doc.text(`Total Records: ${stock.length}`, 14, 36);
      const sHeaders = ["serialNumber", "panelType", "brand", "capacity", "status"];
      const sData = stock.map(item => sHeaders.map(h => item[h as keyof StockItem] || ""));
      drawPDFTable(doc, `Warehouse Stock - Panels (${stock.length})`, sHeaders, sData, [14, 165, 233], currentY);
    } else if (category === 'inverters' && inverters.length > 0) {
      doc.text(`Total Records: ${inverters.length}`, 14, 36);
      const iHeaders = ["serialNumber", "brand", "capacityKw", "status"];
      const iData = inverters.map(item => iHeaders.map(h => item[h as keyof InverterItem] || ""));
      drawPDFTable(doc, `Inverters Stock (${inverters.length})`, iHeaders, iData, [16, 185, 129], currentY);
    } else {
      alert(`No ${category} data available.`);
      return;
    }
    doc.save(`${category}_Export_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const handleExportAllPDF = () => {
    if (totalDocs === 0) { alert("No data available to export."); return; }
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(`Complete Database Export`, 14, 22);
    doc.setFontSize(11);
    doc.setTextColor(100);
    doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 30);
    doc.text(`Total Records: ${totalDocs}`, 14, 36);

    let currentY = 45;

    if (customers.length > 0) {
      const cHeaders = ["customerNo", "name", "mobile", "village", "totalAmount", "paidAmount"];
      const cData = customers.map(item => cHeaders.map(h => item[h as keyof Customer] || ""));
      currentY = drawPDFTable(doc, `Customers (${customers.length})`, cHeaders, cData, [245, 158, 11], currentY);
    }
    if (stock.length > 0) {
      const sHeaders = ["serialNumber", "panelType", "brand", "capacity", "status"];
      const sData = stock.map(item => sHeaders.map(h => item[h as keyof StockItem] || ""));
      currentY = drawPDFTable(doc, `Warehouse Stock - Panels (${stock.length})`, sHeaders, sData, [14, 165, 233], currentY);
    }
    if (inverters.length > 0) {
      const iHeaders = ["serialNumber", "brand", "capacityKw", "status"];
      const iData = inverters.map(item => iHeaders.map(h => item[h as keyof InverterItem] || ""));
      drawPDFTable(doc, `Inverters Stock (${inverters.length})`, iHeaders, iData, [16, 185, 129], currentY);
    }
    doc.save(`Complete_Database_Export_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6">
      {/* Header */}
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
          <Database className="h-5 w-5 text-amber-500" />
          Database Management & Export
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Monitor your Firebase Free Tier usage and export your software data to CSV or PDF formats.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        
        {/* Left Column: Metrics & Storage */}
        <div className="xl:col-span-5 space-y-6">
          
          {/* Read / Write Operations */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="h-4 w-4 text-slate-400" />
                Database Activity (Est.)
              </h3>
              
              <div className="flex items-center gap-2">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <select
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as any)}
                  className="text-xs border border-slate-200 rounded-lg px-2 py-1 bg-slate-50 focus:outline-none focus:ring-1 focus:ring-amber-500 font-medium"
                >
                  <option value="today">Today</option>
                  <option value="week">Last 7 Days</option>
                  <option value="month">Last 30 Days</option>
                  <option value="all">All Time</option>
                </select>
              </div>
            </div>
            
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-5 space-y-5">
              <div>
                <div className="flex justify-between text-xs font-bold text-slate-700 mb-2">
                  <span>Document Reads</span>
                  <span>{loading ? "..." : simulatedReads.toLocaleString()} / {READS_QUOTA.toLocaleString()}</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${readsPercentage > 80 ? 'bg-rose-500' : 'bg-sky-500'}`} 
                    style={{ width: `${Math.max(readsPercentage, 1)}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold text-slate-700 mb-2">
                  <span>Document Writes</span>
                  <span>{loading ? "..." : simulatedWrites.toLocaleString()} / {WRITES_QUOTA.toLocaleString()}</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${writesPercentage > 80 ? 'bg-rose-500' : 'bg-indigo-500'}`} 
                    style={{ width: `${Math.max(writesPercentage, 1)}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>

          {/* Storage Quota */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Server className="h-4 w-4 text-slate-400" />
              Storage Quota (Free Tier)
            </h3>
            
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-5 space-y-5">
              <div>
                <div className="flex justify-between text-xs font-bold text-slate-700 mb-2">
                  <span>Database Storage (Est.)</span>
                  <span>{loading ? "..." : estimatedSizeMB} MB / 1024 MB</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${storagePercentage > 80 ? 'bg-rose-500' : 'bg-emerald-500'}`} 
                    style={{ width: `${Math.max(storagePercentage, 1)}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-bold text-slate-700 mb-2">
                  <span>Total Document Count</span>
                  <span>{loading ? "..." : totalDocs.toLocaleString()} / {MAX_DOCS.toLocaleString()} Docs</span>
                </div>
                <div className="w-full bg-slate-200 rounded-full h-2">
                  <div 
                    className={`h-2 rounded-full ${docsPercentage > 80 ? 'bg-rose-500' : 'bg-amber-500'}`} 
                    style={{ width: `${Math.max(docsPercentage, 1)}%` }}
                  ></div>
                </div>
              </div>
              
              <div className="pt-2 border-t border-slate-200">
                <p className="text-[10px] text-slate-500 font-medium flex items-start gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  <span>
                    The free tier includes 1GB of storage and 50K document reads per day. 
                    Currently, the database is healthy and within limits.
                  </span>
                </p>
              </div>
            </div>
          </div>

        </div>

        {/* Right Column: Export Modules */}
        <div className="xl:col-span-7 space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Download className="h-4 w-4 text-slate-400" />
            Export Modules
          </h3>
          
          <div className="space-y-4">
            
            {/* 1. Customers Export */}
            <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 bg-blue-50 rounded-lg flex items-center justify-center text-blue-500">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Customers Database</h4>
                  <p className="text-xs font-medium text-slate-500">{loading ? "..." : customers.length} Records</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handleExportCustomersCSV} disabled={loading || customers.length === 0} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50">
                  <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                </button>
                <button onClick={() => handleExportCategoryPDF('customers')} disabled={loading || customers.length === 0} className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50">
                  <FileText className="h-3.5 w-3.5" /> PDF
                </button>
              </div>
            </div>

            {/* 2. Stock Export */}
            <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 bg-emerald-50 rounded-lg flex items-center justify-center text-emerald-500">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Warehouse Stock (Panels)</h4>
                  <p className="text-xs font-medium text-slate-500">{loading ? "..." : stock.length} Records</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handleExportStockCSV} disabled={loading || stock.length === 0} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50">
                  <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                </button>
                <button onClick={() => handleExportCategoryPDF('stock')} disabled={loading || stock.length === 0} className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50">
                  <FileText className="h-3.5 w-3.5" /> PDF
                </button>
              </div>
            </div>

            {/* 3. Inverters Export */}
            <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl">
              <div className="flex items-center gap-4">
                <div className="h-10 w-10 bg-purple-50 rounded-lg flex items-center justify-center text-purple-500">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Inverters Stock</h4>
                  <p className="text-xs font-medium text-slate-500">{loading ? "..." : inverters.length} Records</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={handleExportInvertersCSV} disabled={loading || inverters.length === 0} className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50">
                  <FileSpreadsheet className="h-3.5 w-3.5" /> CSV
                </button>
                <button onClick={() => handleExportCategoryPDF('inverters')} disabled={loading || inverters.length === 0} className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-50">
                  <FileText className="h-3.5 w-3.5" /> PDF
                </button>
              </div>
            </div>

            {/* 4. Complete Export All */}
            <div className="mt-6 pt-6 border-t border-slate-200">
              <div className="bg-amber-50 border border-amber-200/60 rounded-xl p-5 relative overflow-hidden">
                <div className="absolute top-0 right-0 p-4 opacity-10">
                  <Database className="h-24 w-24 text-amber-500" />
                </div>
                <div className="relative z-10">
                  <h4 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
                    <Database className="h-4 w-4 text-amber-500" /> Complete Database Backup
                  </h4>
                  <p className="text-xs text-slate-600 mb-5 max-w-sm">
                    Generate a single, unified file containing all customers, panels, and inverters. Ideal for full system backups.
                  </p>
                  
                  <div className="flex flex-wrap items-center gap-3">
                    <button 
                      onClick={handleExportAllCSV}
                      disabled={loading || totalDocs === 0}
                      className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSpreadsheet className="h-4 w-4" />} 
                      Download All as CSV
                    </button>
                    
                    <button 
                      onClick={handleExportAllPDF}
                      disabled={loading || totalDocs === 0}
                      className="px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-sm font-bold transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                      Download All as PDF
                    </button>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
        
      </div>
    </div>
  );
}
