import React, { useState, useMemo } from "react";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { addDoc, deleteDoc, doc, updateDoc, serverTimestamp, collection } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { Activity, Plus, Trash2, CheckCircle2, UserCheck, Search, ShieldCheck, Link2, Unlink } from "lucide-react";
import { INVERTER_BRANDS, INVERTER_CAPACITIES } from "../initialData";

interface InverterItem {
  id?: string;
  brand: string;
  serialNumber: string;
  capacityKw: string;
  status: "Available" | "Assigned";
  assignedCustomerId?: string | null;
  assignedCustomerName?: string | null;
  createdAt?: any;
}

export default function InverterView() {
  const { data: invertersList, loading: invertersLoading } = useSharedCollection<InverterItem>("inverters");
  const { data: customersList, loading: customersLoading } = useSharedCollection<Customer>("customers");
  
  const loading = invertersLoading || customersLoading;

  // Local sorting
  const inverters = useMemo(() => {
    return [...(invertersList || [])].sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeB - timeA;
    });
  }, [invertersList]);

  const customers = useMemo(() => {
    return [...(customersList || [])].sort((a, b) => {
      const aVal = a.name || "";
      const bVal = b.name || "";
      return aVal.localeCompare(bVal);
    });
  }, [customersList]);

  // Form Fields
  const [brand, setBrand] = useState("Polycab");
  const [serialNumber, setSerialNumber] = useState("");
  const [capacityKw, setCapacityKw] = useState("3 kW");
  const [saving, setSaving] = useState(false);

  // Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [brandFilter, setBrandFilter] = useState("All");

  // Selection for allocation
  const [allocatingInverterId, setAllocatingInverterId] = useState<string | null>(null);
  const [targetCustomerId, setTargetCustomerId] = useState("");



  const handleAddInverter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialNumber.trim()) {
      alert("Please enter a valid inverter serial number.");
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, "inverters"), {
        brand,
        serialNumber: serialNumber.trim().toUpperCase(),
        capacityKw,
        status: "Available",
        assignedCustomerId: null,
        assignedCustomerName: null,
        createdAt: serverTimestamp()
      });
      setSerialNumber("");
      alert(`${brand} Inverter registered successfully in database inventory!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, "inverters");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteInverter = async (id: string, serial: string) => {
    if (!window.confirm(`Are you sure you want to delete inverter serial ${serial} from inventory?`)) return;
    try {
      await deleteDoc(doc(db, "inverters", id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `inverters/${id}`);
    }
  };

  // Assign Inverter to Customer
  const handleAssignInverter = async (inverter: InverterItem) => {
    if (!targetCustomerId) {
      alert("Please select a customer to allocate this inverter.");
      return;
    }

    const customer = customers.find(c => c.id === targetCustomerId);
    if (!customer) return;

    try {
      // 1. Update inverter document
      await updateDoc(doc(db, "inverters", inverter.id!), {
        status: "Assigned",
        assignedCustomerId: customer.id,
        assignedCustomerName: customer.name
      });

      // 2. Update customer document
      await updateDoc(doc(db, "customers", customer.id!), {
        inverterBrand: inverter.brand,
        inverterSerialNo: inverter.serialNumber,
        inverterCapacity: inverter.capacityKw,
        updatedAt: serverTimestamp()
      });

      alert(`Inverter serial ${inverter.serialNumber} successfully allocated to ${customer.name}!`);
      setAllocatingInverterId(null);
      setTargetCustomerId("");
    } catch (err) {
      alert("Allocation failed: " + err);
    }
  };

  // Unassign Inverter from Customer
  const handleUnassignInverter = async (inverter: InverterItem) => {
    if (!inverter.assignedCustomerId) return;
    if (!window.confirm(`Are you sure you want to deallocate inverter serial ${inverter.serialNumber} from customer?`)) return;

    try {
      // 1. Update customer document first (remove serial number)
      await updateDoc(doc(db, "customers", inverter.assignedCustomerId), {
        inverterSerialNo: "",
        updatedAt: serverTimestamp()
      });

      // 2. Update inverter document to make it available
      await updateDoc(doc(db, "inverters", inverter.id!), {
        status: "Available",
        assignedCustomerId: null,
        assignedCustomerName: null
      });

      alert(`Inverter serial ${inverter.serialNumber} is now available in warehouse inventory.`);
    } catch (err) {
      alert("Deallocation failed: " + err);
    }
  };

  // Filter list
  const filteredInverters = inverters.filter(inv => {
    const matchSearch = inv.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) || 
                        (inv.assignedCustomerName || "").toLowerCase().includes(searchTerm.toLowerCase());
    const matchBrand = brandFilter === "All" || inv.brand === brandFilter;
    return matchSearch && matchBrand;
  });

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedInverters } = usePagination(filteredInverters, 20);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Registration Section */}
      <div className="lg:col-span-1 space-y-6">
        <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-5 w-5 text-amber-500" />
              Inverter Inventory Form
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Add individual inverters (Polycab, etc.) with power capacity and serial numbers
            </p>
          </div>

          <form onSubmit={handleAddInverter} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Inverter Brand</label>
              <select
                value={brand}
                onChange={e => setBrand(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition cursor-pointer"
              >
                {INVERTER_BRANDS.map(br => (
                  <option key={br} value={br}>{br}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Inverter Capacity (kW)</label>
              <select
                value={capacityKw}
                onChange={e => setCapacityKw(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition cursor-pointer"
              >
                {INVERTER_CAPACITIES.map(cap => (
                  <option key={cap} value={cap}>{cap}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Inverter Serial Number *</label>
              <input
                type="text"
                placeholder="Enter serial number (e.g., Polycab serial)"
                value={serialNumber}
                onChange={e => setSerialNumber(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 focus:border-amber-500 outline-none transition uppercase font-mono"
                required
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs py-3 rounded-xl shadow transition flex items-center justify-center gap-1.5 cursor-pointer mt-1"
            >
              <Plus className="h-4 w-4" />
              {saving ? "Registering..." : "Add Inverter Serial"}
            </button>
          </form>
        </div>
      </div>

      {/* Ledger Section */}
      <div className="lg:col-span-2 bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900">Inverter Inventory Ledger</h2>
            <p className="text-xs text-slate-500 mt-1">Overview of registered inverters and customer association pipelines</p>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={brandFilter}
              onChange={e => setBrandFilter(e.target.value)}
              className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white text-slate-600 focus:border-amber-500 outline-none cursor-pointer font-medium"
            >
              <option value="All">All Brands</option>
              {INVERTER_BRANDS.map(br => (
                <option key={br} value={br}>{br}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Search bar */}
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            <Search className="h-3.5 w-3.5" />
          </div>
          <input
            type="text"
            placeholder="Search by serial or allocated customer name..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full text-xs border border-slate-200 rounded-lg pl-9 pr-4 py-2 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
          />
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 text-center py-8">Loading inventory...</div>
        ) : filteredInverters.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-12 italic">No matching inverters found in warehouse stock.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                  <th className="py-2.5 px-4 font-semibold">Brand</th>
                  <th className="py-2.5 px-4 font-semibold">Serial Number</th>
                  <th className="py-2.5 px-4 font-semibold">Capacity</th>
                  <th className="py-2.5 px-4 font-semibold">Allocation Status</th>
                  <th className="py-2.5 px-4 text-center font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {paginatedInverters.map(inv => (
                  <tr key={inv.id} className="hover:bg-slate-50/40 transition">
                    <td className="py-3 px-4 font-bold text-slate-950">{inv.brand}</td>
                    <td className="py-3 px-4 font-mono font-bold text-amber-600">{inv.serialNumber}</td>
                    <td className="py-3 px-4 text-slate-600 font-semibold">{inv.capacityKw}</td>
                    <td className="py-3 px-4">
                      {inv.status === "Assigned" ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            Allocated
                          </span>
                          <span className="block text-[10px] font-semibold text-slate-400 mt-0.5 truncate max-w-[150px]">
                            To: {inv.assignedCustomerName}
                          </span>
                        </div>
                      ) : (
                        <span className="text-amber-600 font-bold bg-amber-50 px-2 py-0.5 rounded-full text-[10px]">
                          Available
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-2">
                        {inv.status === "Available" ? (
                          allocatingInverterId === inv.id ? (
                            <div className="flex items-center gap-1.5 bg-slate-50 p-1.5 rounded-lg border border-slate-200">
                              <select
                                value={targetCustomerId}
                                onChange={e => setTargetCustomerId(e.target.value)}
                                className="text-[11px] border border-slate-200 rounded bg-white px-1.5 py-1 outline-none text-slate-700"
                              >
                                <option value="">Select Client</option>
                                {customers.filter(c => !c.inverterSerialNo).map(c => (
                                  <option key={c.id} value={c.id}>{c.name} ({c.customerNo})</option>
                                ))}
                              </select>
                              <button
                                onClick={() => handleAssignInverter(inv)}
                                className="bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-[10px] px-2 py-1 rounded transition"
                              >
                                Go
                              </button>
                              <button
                                onClick={() => setAllocatingInverterId(null)}
                                className="bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-[10px] px-2 py-1 rounded transition"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setAllocatingInverterId(inv.id!);
                                setTargetCustomerId("");
                              }}
                              className="text-[11px] font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded transition flex items-center gap-1 cursor-pointer"
                            >
                              <Link2 className="h-3.5 w-3.5" />
                              Allocate Client
                            </button>
                          )
                        ) : (
                          <button
                            onClick={() => handleUnassignInverter(inv)}
                            className="text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded transition flex items-center gap-1 cursor-pointer"
                          >
                            <Unlink className="h-3.5 w-3.5" />
                            Deallocate
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteInverter(inv.id!, inv.serialNumber)}
                          className="p-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded transition cursor-pointer"
                          title="Delete inverter"
                        >
                          <Trash2 className="h-4 w-4" />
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
    </div>
  );
}
