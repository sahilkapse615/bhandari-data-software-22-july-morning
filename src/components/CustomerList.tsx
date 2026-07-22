import React, { useState, useMemo } from "react";
import { collection, getDocs, doc, deleteDoc, updateDoc, query, where } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { Customer, SalesPerson } from "../types";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { Search, Filter, Plus, FileText, Edit3, Circle, CheckCircle, Clock, Smartphone, MessageSquare, Trash2 } from "lucide-react";

interface CustomerListProps {
  onAddCustomer: () => void;
  onEditCustomer: (customer: Customer) => void;
  onViewDetails: (customer: Customer) => void;
  salesPersons: SalesPerson[];
}

export default function CustomerList({ onAddCustomer, onEditCustomer, onViewDetails, salesPersons }: CustomerListProps) {
  const { data: rawCustomers, loading } = useSharedCollection<Customer>("customers");
  
  // Filtering States
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | "Residential" | "Commercial">("All");
  const [panelFilter, setPanelFilter] = useState<"All" | "DCR" | "NON-DCR">("All");
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Local sorting to replace orderBy("customerNo", "desc")
  const customers = useMemo(() => {
    return [...rawCustomers].sort((a, b) => {
      const aVal = a.customerNo || "";
      const bVal = b.customerNo || "";
      return bVal.localeCompare(aVal);
    });
  }, [rawCustomers]);

  const handleDeleteCustomer = async () => {
    if (!customerToDelete || !customerToDelete.id) return;

    const cust = customerToDelete;
    setDeletingId(cust.id);
    try {
      // 1. Release assigned panel stock
      const stockQ = query(collection(db, "stock"), where("assignedCustomerId", "==", cust.id));
      const stockSnap = await getDocs(stockQ);
      for (const stockDoc of stockSnap.docs) {
        await updateDoc(doc(db, "stock", stockDoc.id), {
          status: "Available",
          assignedCustomerId: null,
          assignedCustomerName: null
        });
      }

      // 2. Release assigned inverter stock
      const inverterQ = query(collection(db, "inverters"), where("assignedCustomerId", "==", cust.id));
      const inverterSnap = await getDocs(inverterQ);
      for (const invDoc of inverterSnap.docs) {
        await updateDoc(doc(db, "inverters", invDoc.id), {
          status: "Available",
          assignedCustomerId: null,
          assignedCustomerName: null
        });
      }

      // 3. Delete subcollection "documents"
      const docsPath = `customers/${cust.id}/documents`;
      const docsSnap = await getDocs(collection(db, docsPath));
      for (const docSnap of docsSnap.docs) {
        await deleteDoc(doc(db, docsPath, docSnap.id));
      }

      // 4. Delete the main customer doc
      await deleteDoc(doc(db, "customers", cust.id));

      setCustomerToDelete(null);
      alert(`Client "${cust.name}" has been successfully deleted. Inventory assets have been returned to stock.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `customers/${cust.id}`);
    }
  };



  // Filtered list
  const filteredCustomers = customers.filter(customer => {
    const matchSearch = 
      customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      customer.mobile.includes(searchTerm) ||
      customer.customerNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (customer.village || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (customer.district || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (customer.aadharNo || "").includes(searchTerm) ||
      (customer.panNo || "").toLowerCase().includes(searchTerm.toLowerCase());

    const matchType = typeFilter === "All" || customer.customerType === typeFilter;
    const matchPanel = panelFilter === "All" || customer.panelType === panelFilter;

    return matchSearch && matchType && matchPanel;
  });

  const getStatusBadge = (status: "Pending" | "Completed" | "Redeem" | "Subsidy pending" | "Disbursed" | "Done") => {
    switch (status) {
      case "Completed":
      case "Done":
      case "Disbursed":
        return "bg-emerald-50 text-emerald-700 border-emerald-100";
      case "Pending":
      case "Subsidy pending":
        return "bg-amber-50 text-amber-700 border-amber-100";
      case "Redeem":
        return "bg-sky-50 text-sky-700 border-sky-100";
      default:
        return "bg-slate-50 text-slate-700 border-slate-100";
    }
  };

  const getSalesPersonName = (spId: string) => {
    const sp = salesPersons.find(s => s.id === spId);
    return sp ? sp.name : "Unlinked";
  };

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  return (
    <div className="space-y-4">
      {/* Search and Filters Bar */}
      <div className="bg-gradient-to-br from-white to-sky-50/20 p-4 rounded-xl border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="h-4 w-4" />
          </div>
          <input
            type="text"
            placeholder="Search by name, phone, serial, village, district..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-xl pl-9 pr-4 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Type Filter */}
          <div className="flex items-center gap-1">
            <Filter className="h-3 w-3 text-slate-400" />
            <select
              value={typeFilter}
              onChange={e => setTypeFilter(e.target.value as any)}
              className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-600 focus:border-amber-500 outline-none cursor-pointer"
            >
              <option value="All">All Types</option>
              <option value="Residential">Residential</option>
              <option value="Commercial">Commercial</option>
            </select>
          </div>

          {/* Panel Category Filter */}
          <select
            value={panelFilter}
            onChange={e => setPanelFilter(e.target.value as any)}
            className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white text-slate-600 focus:border-amber-500 outline-none cursor-pointer"
          >
            <option value="All">All Panels</option>
            <option value="DCR">DCR Only</option>
            <option value="NON-DCR">NON-DCR Only</option>
          </select>

          {/* Add Customer Button */}
          <button
            onClick={onAddCustomer}
            className="ml-auto bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs px-4 py-2.5 rounded-xl shadow transition flex items-center gap-2 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </button>
        </div>
      </div>

      {/* Customer Data Table */}
      <div className="bg-gradient-to-br from-white to-sky-50/20 rounded-xl border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm overflow-hidden">
        {loading ? (
          <div className="text-center py-12 text-slate-500 text-xs">
            <Clock className="h-8 w-8 text-amber-500 animate-spin mx-auto mb-2" />
            Loading customer installation records...
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-xs font-medium">
            No matching customer records found in the database.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                  <th className="py-3.5 px-4 font-semibold">ID & Name</th>
                  <th className="py-3.5 px-4 font-semibold">Contact & Area</th>
                  <th className="py-3.5 px-4 font-semibold">System & Panel</th>
                  <th className="py-3.5 px-4 font-semibold text-center">NSE Status</th>
                  <th className="py-3.5 px-4 text-center font-semibold">Inspection</th>
                  <th className="py-3.5 px-4 text-center font-semibold">Portal</th>
                  <th className="py-3.5 px-4 text-center font-semibold">Subsidy</th>
                  <th className="py-3.5 px-4 text-right font-semibold">Outstanding</th>
                  <th className="py-3.5 px-4 text-center font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 text-xs text-slate-700">
                {paginatedCustomers.map(cust => (
                  <tr key={cust.id} className="hover:bg-indigo-50/30 transition">
                    {/* Customer No & Name */}
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900">{cust.name}</div>
                      <div className="text-[10px] font-mono text-amber-600 mt-0.5">{cust.customerNo}</div>
                    </td>

                    {/* Contact & Location */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1 text-slate-500">
                        <Smartphone className="h-3 w-3 shrink-0" />
                        <span>{cust.mobile}</span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[150px]">
                        {cust.village ? `${cust.village}, ` : ""}{cust.district || ""}
                      </div>
                    </td>

                    {/* System Size & Panel details */}
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-800">{cust.systemSize}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {cust.panelType} • {cust.panelBrand}
                      </div>
                    </td>

                    {/* NSE Status Badge */}
                    <td className="py-3.5 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold border ${getStatusBadge(cust.nseStatus)}`}>
                        {cust.nseStatus}
                      </span>
                    </td>

                    {/* Inspection Status Badge */}
                    <td className="py-3.5 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold border ${getStatusBadge(cust.inspectionStatus)}`}>
                        {cust.inspectionStatus}
                      </span>
                    </td>

                    {/* National Portal Status Badge */}
                    <td className="py-3.5 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold border ${getStatusBadge(cust.nationalPortalStatus)}`}>
                        {cust.nationalPortalStatus}
                      </span>
                    </td>

                    {/* Subsidy Status Badge */}
                    <td className="py-3.5 px-4 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-semibold border ${getStatusBadge(cust.subsidyStatus)}`}>
                        {cust.subsidyStatus}
                      </span>
                    </td>

                    {/* Outstanding Balance */}
                    <td className="py-3.5 px-4 text-right font-semibold text-slate-800">
                      ₹{cust.pendingAmount ? cust.pendingAmount.toLocaleString() : "0"}
                    </td>

                    {/* Actions Column */}
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => onViewDetails(cust)}
                          className="p-1 hover:bg-slate-100 text-slate-500 hover:text-slate-900 rounded transition cursor-pointer"
                          title="Open Detail Card / Printing"
                          disabled={deletingId === cust.id}
                        >
                          <FileText className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => onEditCustomer(cust)}
                          className="p-1 hover:bg-slate-100 text-amber-600 hover:text-amber-800 rounded transition cursor-pointer"
                          title="Edit Customer Profile"
                          disabled={deletingId === cust.id}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setCustomerToDelete(cust)}
                          className="p-1 hover:bg-rose-50 text-rose-600 hover:text-rose-800 rounded transition cursor-pointer"
                          title="Delete Customer Profile"
                          disabled={deletingId === cust.id}
                        >
                          {deletingId === cust.id ? (
                            <span className="inline-block w-3 h-3 border-2 border-rose-600 border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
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

      {/* Elegant Custom Deletion Confirmation Modal */}
      {customerToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-100 shadow-2xl p-6 space-y-5 animate-scale-up">
            <div className="flex items-start gap-3 text-rose-600">
              <div className="p-2.5 bg-rose-50 rounded-xl shrink-0">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Client Installation?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  You are about to delete <span className="font-bold text-slate-800">"{customerToDelete.name}"</span> ({customerToDelete.customerNo}).
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-100 space-y-2 text-[11px] text-slate-600 leading-relaxed">
              <p className="font-semibold text-rose-700 flex items-center gap-1">
                ⚠️ PERMANENT DELETION WARNING:
              </p>
              <ul className="list-disc pl-4 space-y-1">
                <li>Permanent erasure of complete profile & documentation</li>
                <li>All financial ledgers and ledger links will be deleted</li>
                <li>Assigned panels and inverters will be freed back into available stock</li>
              </ul>
            </div>

            <div className="flex gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => setCustomerToDelete(null)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                No, Keep Client
              </button>
              <button
                type="button"
                onClick={handleDeleteCustomer}
                disabled={deletingId === customerToDelete.id}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 rounded-xl transition cursor-pointer shadow flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {deletingId === customerToDelete.id ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Deleting...
                  </>
                ) : (
                  "Yes, Delete Permanently"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
