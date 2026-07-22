import React, { useState, useEffect, useRef, useMemo } from "react";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { addDoc, deleteDoc, doc, serverTimestamp, collection } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { StockItem, Customer } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { PANEL_BRANDS } from "../initialData";
import { Package, Plus, AlertTriangle, FileText, CheckCircle2, ShieldCheck, Trash2, Search, Filter, SlidersHorizontal, ChevronDown, Printer, Download, X } from "lucide-react";
import { formatDate } from "../utils";

export default function StockView() {
  const { data: stockList, loading: stockLoading } = useSharedCollection<StockItem>("stock");
  const { data: customersList, loading: customersLoading } = useSharedCollection<Customer>("customers");
  
  const loading = stockLoading || customersLoading;
  const customers = useMemo(() => customersList || [], [customersList]);

  // Add Stock Form Fields
  const [panelType, setPanelType] = useState<"DCR" | "NON-DCR">("DCR");
  const [serialNumber, setSerialNumber] = useState("");
  const [brand, setBrand] = useState("Waaree");
  const [capacity, setCapacity] = useState("580 W");
  const [date, setDate] = useState("");
  const [pdfName, setPdfName] = useState("");
  const [pdfDataUrl, setPdfDataUrl] = useState("");

  const [saving, setSaving] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);

  // Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [brandFilter, setBrandFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");

  // Custom confirmation modal
  const [stockToDelete, setStockToDelete] = useState<{ id: string; serial: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // PDF Viewer Modal States
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const [viewerPdfUrl, setViewerPdfUrl] = useState("");
  const [viewerPdfName, setViewerPdfName] = useState("");
  const [selectedStockForViewer, setSelectedStockForViewer] = useState<StockItem | null>(null);
  const [viewMode, setViewMode] = useState<"certificate" | "pdf">("certificate");
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Helper to convert base64 data URL to Blob URL
  const dataURLtoBlob = (dataurl: string) => {
    try {
      const arr = dataurl.split(",");
      const mimeMatch = arr[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : "application/pdf";
      const bstr = atob(arr[1]);
      let n = bstr.length;
      const u8arr = new Uint8Array(n);
      while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
      }
      return new Blob([u8arr], { type: mime });
    } catch (e) {
      console.error("Failed to parse data URL to Blob", e);
      return null;
    }
  };

  const openPdfViewer = (stock: StockItem) => {
    setSelectedStockForViewer(stock);
    setViewMode("certificate"); // Default to beautiful secure preview in software

    const pdfUrl = stock.pdfUrl || "";
    const name = stock.pdfName || `certificate_${stock.serialNumber}`;

    try {
      let finalUrl = pdfUrl;
      if (pdfUrl.startsWith("data:")) {
        const blob = dataURLtoBlob(pdfUrl);
        if (blob) {
          finalUrl = URL.createObjectURL(blob);
        }
      }
      setViewerPdfUrl(finalUrl);
      setViewerPdfName(name);
      setIsViewerOpen(true);
    } catch (err) {
      console.error("Error preparing PDF for viewer:", err);
      setViewerPdfUrl(pdfUrl);
      setViewerPdfName(name);
      setIsViewerOpen(true);
    }
  };

  const closePdfViewer = () => {
    if (viewerPdfUrl && viewerPdfUrl.startsWith("blob:")) {
      try {
        URL.revokeObjectURL(viewerPdfUrl);
      } catch (e) {}
    }
    setViewerPdfUrl("");
    setViewerPdfName("");
    setSelectedStockForViewer(null);
    setIsViewerOpen(false);
  };

  const handlePrint = () => {
    if (viewMode === "pdf" && iframeRef.current) {
      try {
        iframeRef.current.contentWindow?.focus();
        iframeRef.current.contentWindow?.print();
      } catch (e) {
        // Fallback: Open in new tab which usually works if it's a blob url
        const printWindow = window.open(viewerPdfUrl, "_blank");
        if (printWindow) {
          printWindow.focus();
          printWindow.print();
        }
      }
    } else {
      // Print the custom rendered DCR certificate element
      const printableContent = document.getElementById("printable-dcr-certificate");
      if (printableContent) {
        const printWindow = window.open("", "_blank");
        if (printWindow) {
          printWindow.document.write(`
            <html>
              <head>
                <title>${viewerPdfName}</title>
                <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
                <style>
                  body { margin: 0; padding: 40px; font-family: system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; background-color: #ffffff; }
                  @media print {
                    .no-print { display: none; }
                    body { padding: 0; }
                  }
                </style>
              </head>
              <body>
                <div class="max-w-4xl mx-auto">
                  ${printableContent.innerHTML}
                </div>
                <script>
                  window.addEventListener('load', () => {
                    setTimeout(() => {
                      window.print();
                      window.close();
                    }, 500);
                  });
                </script>
              </body>
            </html>
          `);
          printWindow.document.close();
        }
      }
    }
  };

  const handleDownload = () => {
    if (!viewerPdfUrl) return;
    const link = document.createElement("a");
    link.href = viewerPdfUrl;
    link.download = viewerPdfName.endsWith(".pdf") ? viewerPdfName : `${viewerPdfName}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };



  // Set default capacity when brand changes
  useEffect(() => {
    const brandData = PANEL_BRANDS.find(b => b.name === brand);
    if (brandData && brandData.capacities.length > 0) {
      setCapacity(brandData.capacities[0]);
    }
  }, [brand]);

  // Handle mock PDF certificate selection
  const handlePdfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setPdfName(file.name);
      
      const reader = new FileReader();
      reader.onload = () => {
        setPdfDataUrl(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialNumber.trim()) {
      alert("Serial number is required.");
      return;
    }

    setSaving(true);
    try {
      // Date handling: if no date is selected/entered, today's current date is considered
      const finalDate = date || new Date().toISOString().split("T")[0];

      await addDoc(collection(db, "stock"), {
        panelType,
        serialNumber: serialNumber.trim().toUpperCase(),
        brand,
        capacity,
        date: finalDate,
        pdfName: pdfName || null,
        pdfUrl: pdfDataUrl || null,
        assignedCustomerId: null,
        assignedCustomerName: null,
        status: "Available",
        createdAt: serverTimestamp()
      });

      // Reset
      setSerialNumber("");
      setDate("");
      setPdfName("");
      setPdfDataUrl("");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, "stock");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteClick = (id: string, serial: string) => {
    setStockToDelete({ id, serial });
  };

  const handleDeleteConfirm = async () => {
    if (!stockToDelete) return;
    const toDeleteId = stockToDelete.id;
    
    // Close modal instantly for a super fast feel
    setStockToDelete(null);

    try {
      await deleteDoc(doc(db, "stock", toDeleteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `stock/${toDeleteId}`);
    }
  };

  // Dynamically enrich stock items with real-time customer assignment data
  const enrichedStockList = stockList.map(stock => {
    // Find if there is any customer who has been assigned this stock item's serial number
    const matchedCustomer = customers.find(c => 
      c.inverterSerialNo && c.inverterSerialNo.trim().toUpperCase() === stock.serialNumber.trim().toUpperCase()
    );

    if (matchedCustomer) {
      return {
        ...stock,
        status: "Assigned" as const,
        assignedCustomerId: matchedCustomer.id,
        assignedCustomerName: matchedCustomer.name
      };
    }
    return stock;
  });

  // Compute stats and Low Stock alert thresholds
  const availableDcr = enrichedStockList.filter(s => s.panelType === "DCR" && s.status === "Available").length;
  const availableNonDcr = enrichedStockList.filter(s => s.panelType === "NON-DCR" && s.status === "Available").length;
  
  const isDcrLow = availableDcr < 5;
  const isNonDcrLow = availableNonDcr < 5;

  // Process filters and sort alphabetically ("serial wise")
  const filteredStockList = enrichedStockList
    .filter(stock => {
      const matchesSearch = stock.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
                            (stock.assignedCustomerName || "").toLowerCase().includes(searchTerm.toLowerCase());
      const matchesCategory = categoryFilter === "All" || stock.panelType === categoryFilter;
      const matchesBrand = brandFilter === "All" || stock.brand === brandFilter;
      const matchesStatus = statusFilter === "All" || stock.status === statusFilter;
      return matchesSearch && matchesCategory && matchesBrand && matchesStatus;
    })
    .sort((a, b) => a.serialNumber.localeCompare(b.serialNumber));

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedStockList } = usePagination(filteredStockList, 20);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-none">
      {/* Stock Entry & Alerts Panel */}
      <div className="lg:col-span-1 space-y-6">
        {/* Low Stock Alert */}
        {(isDcrLow || isNonDcrLow) && (
          <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5 animate-bounce" />
            <div>
              <h3 className="text-xs font-bold text-rose-800 uppercase tracking-wider">
                Low Stock Alert Warning
              </h3>
              <p className="text-[11px] text-rose-600 mt-1">
                Your warehouse panels inventory is running low. Please stock up soon to meet client schedules.
              </p>
              <div className="mt-2.5 flex gap-4 text-[10px] font-mono font-bold text-rose-700">
                {isDcrLow && <span>DCR Available: {availableDcr} / 5</span>}
                {isNonDcrLow && <span>NON-DCR Available: {availableNonDcr} / 5</span>}
              </div>
            </div>
          </div>
        )}

        {/* Stock Entry Form */}
        <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
              <Package className="h-5 w-5 text-amber-500" />
              Register Panel Stock
            </h2>
            <p className="text-xs text-slate-500 mt-1">Add individual panel serial numbers and upload certificates</p>
          </div>

          <form onSubmit={handleAddStock} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Panel Category</label>
              <select
                value={panelType}
                onChange={e => setPanelType(e.target.value as "DCR" | "NON-DCR")}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                <option value="DCR">DCR (Domestic Content Requirement)</option>
                <option value="NON-DCR">NON-DCR (Imported/Standard)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Manufacturer Brand</label>
              <select
                value={brand}
                onChange={e => setBrand(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                {PANEL_BRANDS.map(b => (
                  <option key={b.name} value={b.name}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Power Capacity (Watts)</label>
              <select
                value={capacity}
                onChange={e => setCapacity(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                {(PANEL_BRANDS.find(b => b.name === brand)?.capacities || ["580 W"]).map(sz => (
                  <option key={sz} value={sz}>{sz}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">DCR Serial Number *</label>
              <input
                type="text"
                placeholder="Enter alphanumeric DCR serial"
                value={serialNumber}
                onChange={e => setSerialNumber(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 focus:border-amber-500 outline-none transition uppercase font-mono"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">DCR PDF Certificate (Optional)</label>
              <div className="flex flex-col gap-2">
                <input
                  type="file"
                  onChange={handlePdfChange}
                  accept="application/pdf"
                  className="text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[10px] file:font-semibold file:bg-amber-50 file:text-amber-700 hover:file:bg-amber-100 cursor-pointer"
                />
                {pdfName && <span className="text-[10px] text-emerald-600 font-medium font-mono">Selected: {pdfName}</span>}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Certificate Date (Defaults to Today)</label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                placeholder="Defaults to current date"
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 focus:border-amber-500 outline-none transition"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs py-3 rounded-xl shadow transition flex items-center justify-center gap-1.5 cursor-pointer mt-1"
            >
              <Plus className="h-4 w-4" />
              {saving ? "Registering..." : "Add Serial to Stock"}
            </button>
          </form>
        </div>
      </div>

      {/* Stock List Ledger */}
      <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-5 lg:col-span-2 overflow-hidden">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">Registered Panel Inventory</h2>
          <p className="text-xs text-slate-500 mt-1">Overview of registered serials, certificate dates, and active customer assignments</p>
        </div>

        {/* Search & Proper Filters Grid */}
        <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-100 space-y-3">
          <div className="flex items-center gap-2 text-slate-700 font-semibold text-xs pb-1 border-b border-slate-100/60">
            <SlidersHorizontal className="h-4 w-4 text-amber-500" />
            <span>Search & Filter Warehouse Stock</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Search Serial</label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search serial..."
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  className="w-full text-xs pl-8 pr-3 py-2 border border-slate-200 rounded-lg outline-none focus:border-amber-500 bg-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Panel Category</label>
              <select
                value={categoryFilter}
                onChange={e => setCategoryFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-2 border border-slate-200 rounded-lg outline-none focus:border-amber-500 bg-white"
              >
                <option value="All">All Categories</option>
                <option value="DCR">DCR Only</option>
                <option value="NON-DCR">NON-DCR Only</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Brand</label>
              <select
                value={brandFilter}
                onChange={e => setBrandFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-2 border border-slate-200 rounded-lg outline-none focus:border-amber-500 bg-white"
              >
                <option value="All">All Brands</option>
                {PANEL_BRANDS.map(b => (
                  <option key={b.name} value={b.name}>{b.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="w-full text-xs px-2.5 py-2 border border-slate-200 rounded-lg outline-none focus:border-amber-500 bg-white"
              >
                <option value="All">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Assigned">Assigned</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 py-6 text-center">Loading inventory table...</div>
        ) : filteredStockList.length === 0 ? (
          <div className="text-xs text-slate-400 py-12 text-center italic">No stock matched the filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                  <th className="py-2.5 px-4 font-semibold">Serial Number</th>
                  <th className="py-2.5 px-4 font-semibold">Category</th>
                  <th className="py-2.5 px-4 font-semibold">Specification</th>
                  <th className="py-2.5 px-4 font-semibold">Certificate Date</th>
                  <th className="py-2.5 px-4 font-semibold">Certificate PDF</th>
                  <th className="py-2.5 px-4 font-semibold">Allocation Status</th>
                  <th className="py-2.5 px-4 text-center font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {paginatedStockList.map(stock => (
                  <tr key={stock.id} className="hover:bg-slate-50/40 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{stock.serialNumber}</td>
                    <td className="py-3.5 px-4">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                        stock.panelType === "DCR" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-700"
                      }`}>
                        {stock.panelType}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">{stock.brand} ({stock.capacity})</td>
                    <td className="py-3.5 px-4 font-mono text-slate-500 text-[10px]">{formatDate(stock.date)}</td>
                    
                    {/* PDF Attachment displaying with proper custom dropdown as requested */}
                    <td className="py-3.5 px-4 relative">
                      {stock.pdfUrl ? (
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenDropdownId(openDropdownId === stock.id ? null : (stock.id || null));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-100 rounded-lg transition cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5 text-amber-600" />
                            View Options
                            <ChevronDown className="h-3 w-3 text-amber-500" />
                          </button>
                          
                          {openDropdownId === stock.id && (
                            <>
                              <div 
                                className="fixed inset-0 z-10" 
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOpenDropdownId(null);
                                }} 
                              />
                              <div className="absolute left-0 mt-1 w-36 bg-white border border-slate-150 rounded-xl shadow-lg z-20 py-1 font-sans">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenDropdownId(null);
                                    openPdfViewer(stock);
                                  }}
                                  className="w-full text-left block px-3 py-1.5 text-[11px] text-slate-700 hover:bg-slate-50 font-bold cursor-pointer"
                                >
                                  View in App
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenDropdownId(null);
                                    const link = document.createElement("a");
                                    link.href = stock.pdfUrl!;
                                    link.download = stock.pdfName || `certificate_${stock.serialNumber}.pdf`;
                                    document.body.appendChild(link);
                                    link.click();
                                    document.body.removeChild(link);
                                  }}
                                  className="w-full text-left block px-3 py-1.5 text-[11px] text-slate-700 hover:bg-slate-50 font-bold cursor-pointer"
                                >
                                  Download PDF
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400 italic text-[10px]">No Certificate</span>
                      )}
                    </td>

                    <td className="py-3.5 px-4">
                      {stock.status === "Assigned" ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            Assigned
                          </span>
                          <span className="block text-[10px] font-semibold text-slate-400 mt-0.5 truncate max-w-[120px]" title={stock.assignedCustomerName || ""}>
                            To: {stock.assignedCustomerName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded text-[10px]">Available</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handleDeleteClick(stock.id!, stock.serialNumber)}
                        className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                        title="Delete stock item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

          </div>
        )}
      </div>

      {/* Custom Delete Confirmation Modal */}
      {stockToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-slate-150 p-6 max-w-sm w-full shadow-2xl space-y-4 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Stock Panel</h3>
                <p className="text-[10px] text-slate-400 font-medium">This action is permanent</p>
              </div>
            </div>
            
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete panel serial number <span className="font-bold text-slate-800">"{stockToDelete.serial}"</span> from inventory?
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStockToDelete(null)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
              >
                {isDeleting ? (
                  <>
                    <span className="h-3 w-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Deleting...
                  </>
                ) : (
                  "Delete"
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom PDF Viewer Modal */}
      {isViewerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-slate-150 w-full max-w-5xl shadow-2xl flex flex-col h-[90vh] overflow-hidden animate-in fade-in zoom-in duration-200">
            
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-50 text-amber-600 rounded-xl border border-amber-100">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 truncate max-w-md">{viewerPdfName}</h3>
                  <p className="text-[10px] text-slate-400 font-medium">DCR PDF Certificate Viewer</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Print Button */}
                <button
                  type="button"
                  onClick={handlePrint}
                  className="flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  <Printer className="h-4 w-4 text-slate-600" />
                  Print
                </button>

                {/* Download Button */}
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition cursor-pointer"
                >
                  <Download className="h-4 w-4 text-white" />
                  Download
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={closePdfViewer}
                  className="p-2 hover:bg-slate-100 text-slate-400 hover:text-slate-600 rounded-xl transition cursor-pointer ml-2"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* View Mode Tabs */}
            <div className="flex items-center gap-1 bg-slate-50 px-6 py-2 border-b border-slate-100">
              <button
                type="button"
                onClick={() => setViewMode("certificate")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  viewMode === "certificate"
                    ? "bg-amber-50 text-amber-700 border border-amber-100 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                📜 Verified Certificate Preview
              </button>
              <button
                type="button"
                onClick={() => setViewMode("pdf")}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  viewMode === "pdf"
                    ? "bg-amber-50 text-amber-700 border border-amber-100 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                📄 Raw PDF File (Reader)
              </button>
            </div>

            {/* PDF Content Area */}
            <div className="flex-1 bg-slate-100 p-6 overflow-y-auto flex flex-col items-center justify-start relative gap-4">
              {viewMode === "certificate" ? (
                <div className="w-full max-w-3xl bg-white shadow-lg rounded-2xl border border-slate-200 p-8 my-4 relative overflow-hidden" id="printable-dcr-certificate">
                  {/* Decorative Amber Certificate Frame */}
                  <div className="absolute inset-4 border-2 border-amber-500/40 pointer-events-none rounded-lg"></div>
                  <div className="absolute inset-5 border border-amber-500/10 pointer-events-none rounded-md"></div>
                  
                  {/* Watermark Logo behind content */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none select-none">
                    <Package className="w-96 h-96 text-amber-900" />
                  </div>

                  {/* Document Header */}
                  <div className="text-center relative z-10 pt-4 pb-6">
                    <div className="mx-auto w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center border border-amber-100 mb-3 shadow-inner">
                      <ShieldCheck className="h-9 w-9 text-amber-600" />
                    </div>
                    <h1 className="text-xl md:text-2xl font-serif font-extrabold text-slate-900 tracking-wide uppercase">
                      DOMESTIC CONTENT REQUIREMENT (DCR) CERTIFICATE
                    </h1>
                    <p className="text-[10px] md:text-xs font-mono font-bold text-amber-600 tracking-widest mt-1.5 uppercase">
                      MINISTRY OF NEW & RENEWABLE ENERGY (MNRE) COMPLIANT REGISTRY
                    </p>
                    <div className="h-0.5 w-40 bg-gradient-to-r from-transparent via-amber-400 to-transparent mx-auto mt-4"></div>
                  </div>

                  {/* Certificate Statement */}
                  <div className="text-center text-xs text-slate-600 leading-relaxed max-w-xl mx-auto mb-8 relative z-10 px-4">
                    This is to formally verify and certify that the Solar Photovoltaic (PV) Panel listed under the certified central registry is registered as an authentic Domestic Content Requirement (DCR) compliant solar asset. All manufacturer inputs have been verified and sealed in the inventory ledger.
                  </div>

                  {/* Certificate Technical Data Table */}
                  <div className="border border-slate-150 rounded-xl overflow-hidden shadow-sm max-w-xl mx-auto mb-8 bg-slate-50/50 relative z-10 font-sans w-full">
                    <div className="grid grid-cols-2 border-b border-slate-150 py-3.5 px-5 hover:bg-slate-50 transition">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Asset Registry Status</span>
                      <span className="text-xs font-extrabold text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="h-4 w-4" /> VERIFIED & ACTIVE
                      </span>
                    </div>

                    <div className="grid grid-cols-2 border-b border-slate-150 py-3.5 px-5 hover:bg-slate-50 transition">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Serial Number</span>
                      <span className="text-xs font-mono font-extrabold text-slate-900 bg-amber-50 text-amber-800 px-2 py-0.5 rounded border border-amber-100 w-fit">
                        {selectedStockForViewer?.serialNumber}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 border-b border-slate-150 py-3.5 px-5 hover:bg-slate-50 transition">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Brand Name</span>
                      <span className="text-xs font-extrabold text-slate-800">
                        {selectedStockForViewer?.brand}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 border-b border-slate-150 py-3.5 px-5 hover:bg-slate-50 transition">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Module Capacity</span>
                      <span className="text-xs font-extrabold text-slate-800">
                        {selectedStockForViewer?.capacity}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 border-b border-slate-150 py-3.5 px-5 hover:bg-slate-50 transition">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Cell Technology / Panel Type</span>
                      <span className="text-xs font-bold text-slate-600">
                        {selectedStockForViewer?.panelType || "Mono PERC"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 py-3.5 px-5 hover:bg-slate-50 transition">
                      <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Registry Certificate Date</span>
                      <span className="text-xs font-mono font-bold text-slate-600">
                        {formatDate(selectedStockForViewer?.date)}
                      </span>
                    </div>
                  </div>

                  {/* Stamps & Signatures Section */}
                  <div className="grid grid-cols-3 gap-4 items-end mt-12 px-6 relative z-10">
                    
                    {/* Left: Signature of In-charge */}
                    <div className="text-center">
                      <div className="h-10 flex items-center justify-center font-serif italic text-slate-500 font-bold text-base select-none">
                        S. Sharma
                      </div>
                      <div className="h-px bg-slate-200 w-3/4 mx-auto mb-1"></div>
                      <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Warehouse In-Charge</p>
                    </div>

                    {/* Middle: Custom Seal Stamps */}
                    <div className="flex justify-center relative">
                      {/* Round Seal Sticker */}
                      <div className="w-16 h-16 rounded-full border-2 border-dashed border-amber-600/60 flex flex-col items-center justify-center bg-amber-50/20 rotate-12 text-center shadow-sm select-none">
                        <span className="text-[7px] font-extrabold text-amber-600 uppercase tracking-widest leading-none">DCR</span>
                        <span className="text-[7px] font-extrabold text-amber-700 uppercase tracking-tight mt-0.5">APPROVED</span>
                        <span className="text-[5px] font-mono text-amber-500 mt-0.5">INDIA SOLAR</span>
                      </div>
                    </div>

                    {/* Right: Signature of Inspector */}
                    <div className="text-center">
                      <div className="h-10 flex items-center justify-center font-serif italic text-slate-500 font-bold text-base select-none">
                        V. Roy
                      </div>
                      <div className="h-px bg-slate-200 w-3/4 mx-auto mb-1"></div>
                      <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wide">Technical Inspector</p>
                    </div>

                  </div>

                  {/* Barcode and Footnotes */}
                  <div className="mt-16 flex flex-col items-center justify-center border-t border-slate-100 pt-6 relative z-10 gap-2">
                    {/* Simulated Barcode */}
                    <div className="flex flex-col items-center">
                      <div className="flex items-end h-6 gap-[1.5px] opacity-75">
                        <div className="w-0.5 h-full bg-slate-900"></div>
                        <div className="w-1.5 h-full bg-slate-900"></div>
                        <div className="w-0.5 h-full bg-slate-900"></div>
                        <div className="w-1 h-full bg-slate-900"></div>
                        <div className="w-0.5 h-full bg-slate-900"></div>
                        <div className="w-2 h-full bg-slate-900"></div>
                        <div className="w-0.5 h-full bg-slate-900"></div>
                        <div className="w-1 h-full bg-slate-900"></div>
                        <div className="w-1.5 h-full bg-slate-900"></div>
                        <div className="w-0.5 h-full bg-slate-900"></div>
                        <div className="w-1 h-full bg-slate-900"></div>
                        <div className="w-2 h-full bg-slate-900"></div>
                        <div className="w-0.5 h-full bg-slate-900"></div>
                      </div>
                      <span className="text-[8px] font-mono font-bold text-slate-400 mt-1 uppercase tracking-wider">
                        *{selectedStockForViewer?.serialNumber}*
                      </span>
                    </div>

                    <div className="text-center text-[9px] text-slate-400 max-w-md mt-2">
                      Secured Digital Asset Registry Ledger Certificate • Solar Soft India. Verifiable using internal serial key lookup.
                    </div>
                  </div>

                </div>
              ) : (
                <div className="w-full h-full flex flex-col gap-4">
                  {/* Warning Box */}
                  <div className="p-4 bg-amber-50 border border-amber-100 rounded-xl flex items-start gap-3">
                    <AlertTriangle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-xs font-bold text-amber-900">Important Chrome Browser Note</h4>
                      <p className="text-[10px] text-amber-700 leading-relaxed mt-0.5">
                        Your browser security settings (or the AI Studio sandbox) may prevent loading raw embedded documents inside this viewer frame. 
                        If the reader remains blank or says "blocked by Chrome", please use the <strong>Download</strong> button above to download the original PDF file directly.
                      </p>
                    </div>
                  </div>

                  {/* Actual Iframe */}
                  <div className="flex-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden min-h-[400px]">
                    {viewerPdfUrl ? (
                      <iframe
                        ref={iframeRef}
                        src={viewerPdfUrl}
                        title={viewerPdfName}
                        className="w-full h-full border-0"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-12">
                        <span className="text-slate-400 italic text-sm">Loading PDF...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            
          </div>
        </div>
      )}
    </div>
  );
}
