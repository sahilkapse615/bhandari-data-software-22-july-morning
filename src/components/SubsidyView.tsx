import React, { useState, useMemo } from "react";
import { updateDoc, doc, serverTimestamp } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { Coins, Filter, HelpCircle, ToggleLeft } from "lucide-react";

export default function SubsidyView() {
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
  const [statusFilter, setStatusFilter] = useState<"All" | "Redeem" | "Subsidy pending" | "Disbursed">("Subsidy pending");
  const [typeFilter, setTypeFilter] = useState<"All" | "Residential" | "Commercial">("All");



  const handleStatusChange = async (customerId: string, value: "Redeem" | "Subsidy pending" | "Disbursed") => {
    const cust = customers.find(c => c.id === customerId);
    const customerName = cust ? cust.name : "Unknown Customer";
    try {
      await updateDoc(doc(db, "customers", customerId), {
        subsidyStatus: value,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customerId}`);
    }
  };

  const filteredCustomers = customers.filter(c => {
    const matchStatus = statusFilter === "All" || c.subsidyStatus === statusFilter;
    const matchType = typeFilter === "All" || c.customerType === typeFilter;
    return matchStatus && matchType;
  });

  const getStatusStyle = (status: "Redeem" | "Subsidy pending" | "Disbursed") => {
    switch (status) {
      case "Disbursed":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "Redeem":
        return "bg-sky-50 text-sky-700 border-sky-200";
      case "Subsidy pending":
      default:
        return "bg-amber-50 text-amber-700 border-amber-200";
    }
  };

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
            <Coins className="h-5 w-5 text-amber-500 animate-bounce" />
            Government Subsidy Module
          </h2>
          <p className="text-xs text-slate-500 mt-1">Track and manage government solar subsidies through redeem, pending, and disbursement stages</p>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            {(["All", "Redeem", "Subsidy pending", "Disbursed"] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setStatusFilter(tab)}
                className={`text-[11px] px-3 py-1.5 font-semibold rounded-lg transition-all cursor-pointer ${
                  statusFilter === tab
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <select
            value={typeFilter}
            onChange={e => setTypeFilter(e.target.value as any)}
            className="text-xs border border-slate-200 rounded-xl px-2 py-1.5 bg-white text-slate-600 focus:border-amber-500 outline-none cursor-pointer"
          >
            <option value="All">All Sectors</option>
            <option value="Residential">Residential</option>
            <option value="Commercial">Commercial</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-slate-400 text-xs">
          Loading subsidy pipelines...
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="text-center py-16 text-slate-400 text-xs font-medium">
          No records found with "{statusFilter}" subsidy status.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                <th className="py-3 px-4 font-semibold">Client Name</th>
                <th className="py-3 px-4 font-semibold">Customer ID</th>
                <th className="py-3 px-4 font-semibold">Load Size</th>
                <th className="py-3 px-4 font-semibold">Classification</th>
                <th className="py-3 px-4 font-semibold">Subsidy Stage Dropdown</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {filteredCustomers.map(cust => (
                <tr key={cust.id} className="hover:bg-indigo-50/30 transition">
                  <td className="py-3.5 px-4 font-semibold text-slate-900">{cust.name}</td>
                  <td className="py-3.5 px-4 font-mono text-amber-600 font-medium">{cust.customerNo}</td>
                  <td className="py-3.5 px-4 font-semibold text-slate-800">{cust.systemSize}</td>
                  <td className="py-3.5 px-4">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      cust.customerType === "Residential" ? "bg-sky-50 text-sky-700" : "bg-purple-50 text-purple-700"
                    }`}>
                      {cust.customerType}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      value={cust.subsidyStatus}
                      onChange={e => handleStatusChange(cust.id!, e.target.value as any)}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg border focus:outline-none cursor-pointer ${getStatusStyle(cust.subsidyStatus)}`}
                    >
                      <option value="Subsidy pending">Subsidy pending</option>
                      <option value="Redeem">Redeem</option>
                      <option value="Disbursed">Disbursed</option>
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
