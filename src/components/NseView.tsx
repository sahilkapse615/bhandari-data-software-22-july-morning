import React, { useState, useMemo } from "react";
import { updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { Check, Clock, Filter, SlidersHorizontal, ArrowUpDown } from "lucide-react";

export default function NseView() {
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
  const [statusTab, setStatusTab] = useState<"All" | "Pending" | "Completed">("Pending");
  const [typeFilter, setTypeFilter] = useState<"All" | "Residential" | "Commercial">("All");



  // Handle instant status toggle
  const handleToggleStatus = async (customerId: string, currentStatus: "Pending" | "Completed") => {
    const nextStatus = currentStatus === "Pending" ? "Completed" : "Pending";
    const cust = customers.find(c => c.id === customerId);
    const customerName = cust ? cust.name : "Unknown Customer";
    try {
      await updateDoc(doc(db, "customers", customerId), {
        nseStatus: nextStatus,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  // Filtered list
  const filteredCustomers = customers.filter(c => {
    const matchStatus = statusTab === "All" || c.nseStatus === statusTab;
    const matchType = typeFilter === "All" || c.customerType === typeFilter;
    return matchStatus && matchType;
  });

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900">NSE Status Management (Net Metering)</h2>
          <p className="text-xs text-slate-500 mt-1">Manage and update net metering approval pipelines for all solar connections</p>
        </div>

        {/* Tab & Filter Selection */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            {(["All", "Pending", "Completed"] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setStatusTab(tab)}
                className={`text-xs px-3.5 py-1.5 font-semibold rounded-lg transition-all cursor-pointer ${
                  statusTab === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab}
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
        <div className="text-center py-12 text-slate-400 text-xs font-medium">
          Loading client NSE status lists...
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="text-center py-16 text-slate-400 text-xs font-medium">
          No clients found in the {statusTab.toLowerCase()} net metering state.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                <th className="py-3 px-4 font-semibold">Client Name</th>
                <th className="py-3 px-4 font-semibold">Customer ID</th>
                <th className="py-3 px-4 font-semibold">Installation Type</th>
                <th className="py-3 px-4 font-semibold">System Load</th>
                <th className="py-3 px-4 font-semibold">Current State</th>
                <th className="py-3 px-4 font-semibold text-center">Toggle Approval</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredCustomers.map(cust => (
                <tr key={cust.id} className="hover:bg-indigo-50/30 transition">
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{cust.name}</td>
                  <td className="py-3.5 px-4 font-mono text-amber-600 font-medium">{cust.customerNo}</td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      cust.customerType === "Residential" ? "bg-sky-50 text-sky-700" : "bg-purple-50 text-purple-700"
                    }`}>
                      {cust.customerType}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800">{cust.systemSize}</td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-1.5">
                      {cust.nseStatus === "Completed" ? (
                        <>
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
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
                  <td className="py-3.5 px-4 text-center">
                    <button
                      onClick={() => handleToggleStatus(cust.id!, cust.nseStatus)}
                      className={`px-3 py-1.5 text-[11px] font-bold rounded-lg border transition inline-flex items-center gap-1.5 cursor-pointer ${
                        cust.nseStatus === "Completed"
                          ? "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                          : "bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-600"
                      }`}
                    >
                      {cust.nseStatus === "Completed" ? (
                        <>Revert to Pending</>
                      ) : (
                        <>
                          <Check className="h-3 w-3 text-slate-950" />
                          Mark Approved
                        </>
                      )}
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
  );
}
