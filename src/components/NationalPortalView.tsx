import React, { useState, useMemo } from "react";
import { updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer, CustomerDocument } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { Globe, Search, Filter, CheckCircle2, Clock, UploadCloud, FileText, Camera, Plus, Edit3, Check } from "lucide-react";
import DocumentUploadView from "./DocumentUploadView";

export default function NationalPortalView() {
  const { data: rawCustomers, loading } = useSharedCollection<Customer>("customers");
  
  // Local sorting
  const customers = useMemo(() => {
    return [...rawCustomers].sort((a, b) => {
      const aVal = a.customerNo || "";
      const bVal = b.customerNo || "";
      return aVal.localeCompare(bVal);
    });
  }, [rawCustomers]);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | "Pending" | "Completed">("Pending");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);



  // Filter customers
  const filteredCustomers = customers.filter(c => {
    const matchSearch = 
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.customerNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mobile.includes(searchTerm);
    const matchStatus = statusFilter === "All" || c.nationalPortalStatus === statusFilter;
    return matchSearch && matchStatus;
  });

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  const handleTogglePortalStatus = async (customerId: string, currentStatus: "Pending" | "Completed") => {
    const nextStatus = currentStatus === "Pending" ? "Completed" : "Pending";
    const cust = customers.find(c => c.id === customerId);
    const customerName = cust ? cust.name : "Unknown Customer";
    try {
      await updateDoc(doc(db, "customers", customerId), {
        nationalPortalStatus: nextStatus,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  // If a customer is chosen for document upload, render DocumentUploadView directly inside this tab!
  if (selectedCustomer) {
    // Find the latest state of this customer from our list so we pass reactive data
    const activeCust = customers.find(c => c.id === selectedCustomer.id) || selectedCustomer;
    return (
      <DocumentUploadView 
        customer={activeCust} 
        onBack={() => setSelectedCustomer(null)} 
      />
    );
  }

  

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
            <Globe className="h-5 w-5 text-amber-500" />
            National Portal Module
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Track National Portal approvals, upload Site Photos & DCR certificates, and register client Inverters
          </p>
        </div>

        {/* Tab Selection & Filter */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            {(["All", "Pending", "Completed"] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`text-xs px-3.5 py-1.5 font-semibold rounded-lg transition-all cursor-pointer ${
                  statusFilter === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Search & Statistics Bar */}
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between bg-slate-50 p-4 rounded-xl border border-slate-100">
        <div className="relative w-full sm:max-w-xs">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="h-3.5 w-3.5" />
          </div>
          <input
            type="text"
            placeholder="Search by client name, ID..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-lg pl-9 pr-4 py-2 bg-white focus:border-amber-500 outline-none transition"
          />
        </div>

        <div className="flex gap-4 text-xs font-mono text-slate-500">
          <div>Pending Portal: <span className="font-bold text-amber-600">{customers.filter(c => c.nationalPortalStatus === "Pending").length}</span></div>
          <div>Completed Portal: <span className="font-bold text-emerald-600">{customers.filter(c => c.nationalPortalStatus === "Completed").length}</span></div>
        </div>
      </div>

      {/* Customer List table for Portal uploads */}
      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs font-medium">
          Loading National Portal pipeline...
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="text-center py-16 text-slate-400 text-xs font-medium">
          No clients found in the {statusFilter.toLowerCase()} portal approval state.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                <th className="py-3 px-4 font-semibold">Client Name</th>
                <th className="py-3 px-4 font-semibold">Customer No</th>
                <th className="py-3 px-4 font-semibold">Inverter Serial</th>
                <th className="py-3 px-4 font-semibold text-center">Docs Status</th>
                <th className="py-3 px-4 font-semibold">Portal State</th>
                <th className="py-3 px-4 text-center font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {paginatedCustomers.map(cust => (
                <tr key={cust.id} className="hover:bg-indigo-50/30 transition">
                  {/* Name */}
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{cust.name}</td>
                  
                  {/* Customer No */}
                  <td className="py-3.5 px-4 font-mono text-amber-600 font-semibold">{cust.customerNo}</td>
                  
                  {/* Inverter Number */}
                  <td className="py-3.5 px-4 font-mono">
                    {cust.inverterSerialNo ? (
                      <span className="text-slate-800 font-semibold bg-slate-100 px-2 py-0.5 rounded">
                        {cust.inverterSerialNo}
                      </span>
                    ) : (
                      <span className="text-rose-500 italic font-medium">No Inverter Added</span>
                    )}
                  </td>

                  {/* Document stats */}
                  <td className="py-3.5 px-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                        <Camera className="h-3 w-3 text-slate-400" />
                        Photos
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                        <FileText className="h-3 w-3 text-slate-400" />
                        DCR PDF
                      </span>
                    </div>
                  </td>

                  {/* State */}
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      {cust.nationalPortalStatus === "Completed" ? (
                        <>
                          <span className="h-2 w-2 rounded-full bg-emerald-500" />
                          <span className="text-emerald-700 font-semibold">Approved</span>
                        </>
                      ) : (
                        <>
                          <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                          <span className="text-amber-700 font-semibold">Pending Approval</span>
                        </>
                      )}
                    </div>
                  </td>

                  {/* Document manager & State toggle action buttons */}
                  <td className="py-3.5 px-4 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => setSelectedCustomer(cust)}
                        className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold rounded-lg shadow-sm transition inline-flex items-center gap-1 cursor-pointer"
                        title="Upload Documents (Site Photos, DCR) & Add Inverter No"
                      >
                        <UploadCloud className="h-3.5 w-3.5" />
                        Upload & Inverter No
                      </button>

                      <button
                        onClick={() => handleTogglePortalStatus(cust.id!, cust.nationalPortalStatus)}
                        className={`px-2 py-1.5 text-[11px] font-bold rounded-lg border transition cursor-pointer ${
                          cust.nationalPortalStatus === "Completed"
                            ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                        }`}
                      >
                        {cust.nationalPortalStatus === "Completed" ? (
                          "Revert"
                        ) : (
                          <span className="flex items-center gap-1">
                            <Check className="h-3 w-3 text-emerald-700" />
                            Approve
                          </span>
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

        </div>
      )}
    </div>
  );
}
