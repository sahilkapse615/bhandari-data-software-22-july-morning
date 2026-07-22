import React, { useState, useEffect, useMemo } from "react";
import { addDoc, updateDoc, deleteDoc, doc, serverTimestamp, collection } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer, SalesPerson } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { Users, Lock, Unlock, Trash2, Plus, TrendingUp, Calendar, Zap, AlertTriangle } from "lucide-react";

export default function SalesPersonView() {
  const { data: salesPersonsList, loading: salesPersonsLoading } = useSharedCollection<SalesPerson>("salesPersons");
  const { data: customersList, loading: customersLoading } = useSharedCollection<Customer>("customers");
  
  const loading = salesPersonsLoading || customersLoading;

  const salesPersons = useMemo(() => salesPersonsList || [], [salesPersonsList]);
  const customers = useMemo(() => customersList || [], [customersList]);

  // New Rep Field
  const [newRepName, setNewRepName] = useState("");
  const [addingRep, setAddingRep] = useState(false);

  // Selected salesperson to see detailed customer list
  const [selectedRepId, setSelectedRepId] = useState("");

  // Custom Confirmation Modal State
  const [repToDelete, setRepToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    // If there are reps, and the current selectedRepId is empty or not in the list, set it to the first active/available one
    if (salesPersons.length > 0) {
      const exists = salesPersons.some(sp => sp.id === selectedRepId);
      if (!exists) {
        setSelectedRepId(salesPersons[0].id || "");
      }
    } else {
      setSelectedRepId("");
    }
  }, [salesPersons, selectedRepId]);

  const handleAddRep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepName.trim()) return;

    setAddingRep(true);
    try {
      await addDoc(collection(db, "salesPersons"), {
        name: newRepName.trim(),
        status: "active",
        createdAt: serverTimestamp()
      });
      setNewRepName("");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, "salesPersons");
    } finally {
      setAddingRep(false);
    }
  };

  const handleToggleLock = async (repId: string, currentStatus: "active" | "locked") => {
    const nextStatus = currentStatus === "active" ? "locked" : "active";
    try {
      await updateDoc(doc(db, "salesPersons", repId), {
        status: nextStatus
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salesPersons/${repId}`);
    }
  };

  const handleDeleteClick = (repId: string, repName: string) => {
    setRepToDelete({ id: repId, name: repName });
  };

  const handleDeleteConfirm = async () => {
    if (!repToDelete) return;
    const toDeleteId = repToDelete.id;
    
    // Close the modal and clear state instantly for high responsiveness
    setRepToDelete(null);

    try {
      await deleteDoc(doc(db, "salesPersons", toDeleteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salesPersons/${toDeleteId}`);
    }
  };

  // Helper stats compiler for each rep
  const getRepStats = (repId: string) => {
    const repCusts = customers.filter(c => c.salesPersonId === repId);
    const residentialCount = repCusts.filter(c => c.customerType === "Residential").length;
    const commercialCount = repCusts.filter(c => c.customerType === "Commercial").length;
    
    // Parse capacity kW
    let totalKw = 0;
    repCusts.forEach(c => {
      const parsed = parseFloat(c.systemSize);
      if (!isNaN(parsed)) {
        totalKw += parsed;
      }
    });

    return {
      total: repCusts.length,
      residential: residentialCount,
      commercial: commercialCount,
      totalKw
    };
  };

  const selectedRepName = salesPersons.find(r => r.id === selectedRepId)?.name || "Representative";

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 animate-none">
      {/* Left side: Sales Rep List with their Stats */}
      <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6 xl:col-span-2">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
              <Users className="h-5 w-5 text-amber-500 animate-pulse" />
              Sales Representative Statistics
            </h2>
            <p className="text-xs text-slate-500 mt-1">Track conversions, residential vs commercial projects, and aggregate kW load brought by reps</p>
          </div>

          <form onSubmit={handleAddRep} className="flex gap-2 w-full md:w-auto">
            <input
              type="text"
              placeholder="Name of Sales Rep"
              value={newRepName}
              onChange={e => setNewRepName(e.target.value)}
              className="text-xs border border-slate-200 rounded-xl px-3 py-2 focus:border-amber-500 outline-none transition w-full md:w-48"
              required
            />
            <button
              type="submit"
              disabled={addingRep}
              className="bg-amber-500 hover:bg-amber-600 active:bg-amber-700 text-slate-950 font-semibold text-xs px-3.5 py-2 rounded-xl shadow transition shrink-0 flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Add Rep
            </button>
          </form>
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 text-center py-10">Compiling agent pipelines...</div>
        ) : salesPersons.length === 0 ? (
          <div className="text-xs text-slate-400 text-center py-12 italic">No representatives registered. Add one above.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-indigo-50/50 text-indigo-900/60 text-[10px] uppercase font-mono tracking-wider border-b border-indigo-100/50">
                  <th className="py-2.5 px-4 font-semibold">Rep Name</th>
                  <th className="py-2.5 px-4 text-center font-semibold">Residential</th>
                  <th className="py-2.5 px-4 text-center font-semibold">Commercial</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Total Load (kW)</th>
                  <th className="py-2.5 px-4 text-center font-semibold">Conversions</th>
                  <th className="py-2.5 px-4 text-center font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                {salesPersons.map(rep => {
                  const stats = getRepStats(rep.id!);
                  return (
                    <tr
                      key={rep.id}
                      onClick={() => setSelectedRepId(rep.id || "")}
                      className={`cursor-pointer transition hover:bg-amber-50/20 ${
                        selectedRepId === rep.id ? "bg-amber-50/30 font-semibold" : ""
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${rep.status === "locked" ? "bg-rose-500" : "bg-emerald-500"}`} />
                          <span className={rep.status === "locked" ? "line-through text-slate-400" : "text-slate-900"}>
                            {rep.name}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center font-medium text-slate-500">{stats.residential}</td>
                      <td className="py-3.5 px-4 text-center font-medium text-slate-500">{stats.commercial}</td>
                      <td className="py-3.5 px-4 text-right text-slate-800 font-bold flex items-center justify-end gap-1">
                        <Zap className="h-3 w-3 text-amber-500 shrink-0" />
                        {stats.totalKw.toFixed(1)} kW
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                          {stats.total} Deals
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-center" onClick={e => e.stopPropagation()}>
                        <div className="inline-flex gap-1.5">
                          <button
                            onClick={() => handleToggleLock(rep.id!, rep.status)}
                            className="p-1 hover:bg-slate-100 rounded text-slate-500 hover:text-slate-900 transition cursor-pointer"
                            title={rep.status === "locked" ? "Unlock Representative" : "Lock Representative"}
                          >
                            {rep.status === "locked" ? (
                              <Unlock className="h-4.5 w-4.5 text-emerald-600" />
                            ) : (
                              <Lock className="h-4.5 w-4.5 text-slate-400 hover:text-rose-600" />
                            )}
                          </button>
                          <button
                            onClick={() => handleDeleteClick(rep.id!, rep.name)}
                            className="p-1 hover:bg-slate-100 rounded text-slate-400 hover:text-rose-600 transition cursor-pointer"
                            title="Delete Rep"
                          >
                            <Trash2 className="h-4.5 w-4.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Right side: Associated Customers detail */}
      <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-4 xl:col-span-1">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-amber-500" />
            Brought by {selectedRepName}
          </h3>
          <p className="text-xs text-slate-400 mt-1">Detailed list of clients registered by this agent</p>
        </div>

        {customers.filter(c => c.salesPersonId === selectedRepId).length === 0 ? (
          <div className="text-xs text-slate-400 italic py-8 text-center">No customers brought by this rep yet.</div>
        ) : (
          <div className="space-y-3.5 max-h-[480px] overflow-y-auto pr-1">
            {customers
              .filter(c => c.salesPersonId === selectedRepId)
              .map(cust => (
                <div key={cust.id} className="p-3 border border-slate-100 rounded-xl bg-slate-50/40 hover:bg-slate-50 transition shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">{cust.name}</h4>
                      <div className="text-[10px] text-slate-400 mt-0.5">{cust.customerNo} • {cust.customerType}</div>
                    </div>
                    <span className="bg-amber-50 text-amber-700 text-[10px] font-bold px-2 py-0.5 rounded border border-amber-100">
                      {cust.systemSize}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-2">
                    Location: {cust.village ? `${cust.village}, ` : ""}{cust.district || ""}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Custom Delete Confirmation Modal */}
      {repToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-slate-150 p-6 max-w-sm w-full shadow-2xl space-y-4 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-rose-50 text-rose-600 rounded-xl">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Sales Representative</h3>
                <p className="text-[10px] text-slate-400 font-medium">This action is permanent</p>
              </div>
            </div>
            
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to delete sales representative <span className="font-bold text-slate-800">"{repToDelete.name}"</span>? Any customers previously managed by them will remain in the database but have their sales representative unlinked.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRepToDelete(null)}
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
    </div>
  );
}
