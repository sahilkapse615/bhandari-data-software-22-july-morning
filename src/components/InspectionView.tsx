import React, { useState, useMemo } from "react";
import { updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { ClipboardCheck, Sparkles, SlidersHorizontal } from "lucide-react";

export default function InspectionView() {
  const { data: rawCustomers, loading } = useSharedCollection<Customer>("customers");

  // Local sorting
  const customers = useMemo(() => {
    return [...rawCustomers].sort((a, b) => {
      const aVal = a.customerNo || "";
      const bVal = b.customerNo || "";
      return aVal.localeCompare(bVal);
    });
  }, [rawCustomers]);

  // Filters
  const [statusFilter, setStatusFilter] = useState<"All" | "Pending" | "Completed">("Pending");
  const [typeFilter, setTypeFilter] = useState<"All" | "Residential" | "Commercial">("All");



  const handleStatusChange = async (customerId: string, value: "Pending" | "Completed") => {
    const cust = customers.find(c => c.id === customerId);
    const customerName = cust ? cust.name : "Unknown Customer";
    try {
      await updateDoc(doc(db, "customers", customerId), {
        inspectionStatus: value,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  const filteredCustomers = customers.filter(c => {
    const matchStatus = statusFilter === "All" || c.inspectionStatus === statusFilter;
    const matchType = typeFilter === "All" || c.customerType === typeFilter;
    return matchStatus && matchType;
  });

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-amber-500 animate-pulse" />
            Inspection Progress Tracking
          </h2>
          <p className="text-xs text-slate-500 mt-1">Monitor government inspector site evaluations and approval milestones</p>
        </div>

        {/* Filters */}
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
                {tab === "Completed" ? "Done" : tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
            <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as any)}
              className="text-xs bg-transparent text-slate-600 font-medium outline-none cursor-pointer"
            >
              <option value="All">All Sectors</option>
              <option value="Residential">Residential</option>
              <option value="Commercial">Commercial</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">
          Loading inspections schedules...
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="text-center py-16 text-slate-400 text-xs font-medium">
          No inspections matching filters found in system.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                <th className="py-3 px-4 font-semibold">Client Name</th>
                <th className="py-3 px-4 font-semibold">Customer No</th>
                <th className="py-3 px-4 font-semibold">Location</th>
                <th className="py-3 px-4 font-semibold">Load Capacity</th>
                <th className="py-3 px-4 font-semibold">Inspection Dropdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredCustomers.map(cust => (
                <tr key={cust.id} className="hover:bg-indigo-50/30 transition">
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{cust.name}</td>
                  <td className="py-3.5 px-4 font-mono text-amber-600 font-medium">{cust.customerNo}</td>
                  <td className="py-3.5 px-4 text-slate-500">
                    {cust.village ? `${cust.village}, ` : ""}{cust.district || "N/A"}
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800">{cust.systemSize}</td>
                  <td className="py-3.5 px-4">
                    <select
                      value={cust.inspectionStatus}
                      onChange={e => handleStatusChange(cust.id!, e.target.value as any)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg border focus:outline-none cursor-pointer ${
                        cust.inspectionStatus === "Completed"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Completed">Done</option>
                    </select>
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
