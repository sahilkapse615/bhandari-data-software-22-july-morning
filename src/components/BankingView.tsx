import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import React, { useState, useEffect, useMemo } from "react";


import { updateDoc, doc, serverTimestamp } from "firebase/firestore";


import { db, handleFirestoreError, OperationType } from "../firebase";


import { Customer } from "../types";


import { useSharedCollection } from "../hooks/useSharedCollection";


import { 
  Landmark, 
  IndianRupee, 
  Save, 
  Wallet, 
  Receipt, 
  Search, 
  Info,
  CheckCircle2, 
  AlertCircle, 
  TrendingUp,
  Percent,
  Coins,
  ArrowRight,
  BookOpen,
  HelpCircle,
  Check,
  ChevronRight,
  Sparkles,
  ArrowRightLeft,
  X,
  AlertTriangle,
  Plus,
  Trash2
} from "lucide-react";

export default function BankingView() {
  const { data: rawCustomers, loading: customersLoading } = useSharedCollection<Customer>("customers");
  
  const loading = customersLoading;
  
  const customers = useMemo(() => {
    return [...(rawCustomers || [])].sort((a, b) => {
      const aVal = a.name || "";
      const bVal = b.name || "";
      return aVal.localeCompare(bVal);
    });
  }, [rawCustomers]);

  const [selectedCustomerId, setSelectedCustomerId] = useState("");

  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [financeFilter, setFinanceFilter] = useState<"all" | "cash" | "loan">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">("all");

  // Form Fields
  const [billingMode, setBillingMode] = useState<"cash" | "loan">("cash");
  const [totalAmount, setTotalAmount] = useState<number>(0);
  const [downpayment, setDownpayment] = useState<number>(0);
  const [additionalPayment, setAdditionalPayment] = useState<number>(0);
  const [otherPartPayments, setOtherPartPayments] = useState<{ amount: number; label: string }[]>([]);
  
  // Bank fields
  const [bankName, setBankName] = useState("");
  const [loanAmount, setLoanAmount] = useState<number>(0);
  const [firstInstallment, setFirstInstallment] = useState<number>(0);
  const [secondInstallment, setSecondInstallment] = useState<number>(0);
  const [paymentMode, setPaymentMode] = useState<"cash" | "online">("online");

  // Step state for Wizard
  const [activeStep, setActiveStep] = useState<1 | 2 | 3>(1);

  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Auto-dismiss toast
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    // Auto select first customer if none is selected
    if (customers.length > 0 && !selectedCustomerId) {
      setSelectedCustomerId(customers[0].id || "");
    }
  }, [customers, selectedCustomerId]);

  // Update form fields when selected customer changes
  useEffect(() => {
    const cust = customers.find(c => c.id === selectedCustomerId);
    if (cust) {
      setTotalAmount(cust.totalAmount || 0);
      setDownpayment(cust.downpayment || 0);
      setAdditionalPayment(cust.additionalPayment || 0);

      // Load other part payments list
      if (cust.otherPartPayments && cust.otherPartPayments.length > 0) {
        setOtherPartPayments(cust.otherPartPayments);
      } else if (cust.additionalPayment) {
        setOtherPartPayments([{ amount: cust.additionalPayment, label: "Part Payment 1" }]);
      } else {
        setOtherPartPayments([{ amount: 0, label: "Part Payment 1" }]);
      }
      
      // Check if they have an active bank loan
      const hasLoan = cust.bankLoan && (cust.bankLoan.bankName || cust.bankLoan.loanAmount > 0);
      setBillingMode(hasLoan ? "loan" : "cash");
      
      setBankName(cust.bankLoan?.bankName || "");
      setLoanAmount(cust.bankLoan?.loanAmount || 0);
      setFirstInstallment(cust.bankLoan?.firstInstallment || 0);
      setSecondInstallment(cust.bankLoan?.secondInstallment || 0);
      setPaymentMode(cust.bankLoan?.paymentMode || "online");
      // Reset step to 1 when changing customer
      setActiveStep(1);
    }
  }, [selectedCustomerId, customers]);

  // Live Calculations (Reactive)
  const isLoan = billingMode === "loan";
  const fInst = isLoan ? Number(firstInstallment) || 0 : 0;
  const sInst = isLoan ? Number(secondInstallment) || 0 : 0;
  const lAmt = isLoan ? Number(loanAmount) || 0 : 0;
  const dPay = Number(downpayment) || 0;
  const aPay = otherPartPayments.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const tAmt = Number(totalAmount) || 0;

  // Total funds actually received in hand = Downpayment + Additional direct payments + Disbursed bank releases
  const computedPaid = dPay + aPay + fInst + sInst;
  const computedPending = Math.max(0, tAmt - computedPaid);

  // Bank pending release (Approved loan but not yet received by the solar dealer from the bank)
  const bankPendingDisbursement = isLoan ? Math.max(0, lAmt - (fInst + sInst)) : 0;
  // Net direct outstanding from the client (What the customer themselves owes out of pocket)
  const customerDirectOutstanding = Math.max(0, tAmt - lAmt - dPay - aPay);

  // Business metrics across all clients
  const metrics = useMemo(() => {
    const totalSales = customers.reduce((sum, c) => sum + (c.totalAmount || 0), 0);
    const totalCollected = customers.reduce((sum, c) => sum + (c.paidAmount || 0), 0);
    const totalPending = customers.reduce((sum, c) => sum + (c.pendingAmount || 0), 0);
    const collectionPercentage = totalSales > 0 ? Math.round((totalCollected / totalSales) * 100) : 0;
    
    const bankFinancedCount = customers.filter(c => c.bankLoan && (c.bankLoan.loanAmount > 0)).length;
    const selfFinancedCount = customers.length - bankFinancedCount;

    return {
      totalSales,
      totalCollected,
      totalPending,
      collectionPercentage,
      bankFinancedCount,
      selfFinancedCount
    };
  }, [customers]);

  // Filtered customer list for the ledger
  const filteredCustomers = customers.filter(c => {
    const matchesSearch = 
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
      c.customerNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mobile.includes(searchTerm);

    const hasActiveLoan = c.bankLoan && (c.bankLoan.bankName || c.bankLoan.loanAmount > 0);
    const matchesFinance = 
      financeFilter === "all" || 
      (financeFilter === "loan" && hasActiveLoan) ||
      (financeFilter === "cash" && !hasActiveLoan);

    const matchesStatus = 
      statusFilter === "all" ||
      (statusFilter === "paid" && (c.pendingAmount || 0) <= 0) ||
      (statusFilter === "pending" && (c.pendingAmount || 0) > 0);

    return matchesSearch && matchesFinance && matchesStatus;
  });

  const handleOtherPaymentChange = (index: number, field: "amount" | "label", value: any) => {
    const updated = [...otherPartPayments];
    if (field === "amount") {
      updated[index].amount = Math.max(0, Number(value));
    } else {
      updated[index].label = value;
    }
    setOtherPartPayments(updated);
  };

  const handleAddOtherPayment = () => {
    setOtherPartPayments([
      ...otherPartPayments,
      { amount: 0, label: `Part Payment ${otherPartPayments.length + 1}` }
    ]);
  };

  const handleRemoveOtherPayment = (index: number) => {
    const updated = otherPartPayments.filter((_, i) => i !== index);
    setOtherPartPayments(updated);
  };

  const handleSaveFinancials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) return;

    setSaving(true);

    try {
      // Build the bank loan payload
      const finalBankLoan = {
        bankName: isLoan ? bankName.trim() : "",
        loanAmount: isLoan ? Number(lAmt) : 0,
        firstInstallment: isLoan ? Number(fInst) : 0,
        secondInstallment: isLoan ? Number(sInst) : 0,
        paymentMode: paymentMode
      };

      await updateDoc(doc(db, "customers", selectedCustomerId), {
        totalAmount: Number(tAmt),
        downpayment: Number(dPay),
        additionalPayment: Number(aPay),
        otherPartPayments: otherPartPayments.map(item => ({
          amount: Number(item.amount) || 0,
          label: item.label || ""
        })),
        paidAmount: Number(computedPaid),
        pendingAmount: Number(computedPending),
        bankLoan: finalBankLoan,
        updatedAt: serverTimestamp()
      });

      // Log detailed audit log of this change
      const targetCust = customers.find(c => c.id === selectedCustomerId);
      const customerName = targetCust?.name || "Client";
      const partsDetails = otherPartPayments.filter(p => p.amount > 0).map(p => `${p.label || "Part payment"}: ₹${p.amount.toLocaleString()}`).join(", ") || "None";
      const details = `Updated financials. Total: ₹${tAmt.toLocaleString()}, Downpayment: ₹${dPay.toLocaleString()}, Part Payments: [${partsDetails}], Total Paid: ₹${computedPaid.toLocaleString()}, Pending Balance: ₹${computedPending.toLocaleString()}. Billing Mode: ${billingMode === "loan" ? `Bank Loan (${bankName || "Unspecified Bank"}, Loan: ₹${lAmt.toLocaleString()}, 1st Release: ₹${fInst.toLocaleString()}, 2nd Release: ₹${sInst.toLocaleString()})` : "Self-Funded"}`;

      
      setToast({
        type: "success",
        message: "Financial Ledger and Bank Records updated successfully!"
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${selectedCustomerId}`);
      setToast({
        type: "error",
        message: "Failed to save financial updates. Please try again."
      });
    } finally {
      setSaving(false);
    }
  };

  const currentCustomer = customers.find(c => c.id === selectedCustomerId);

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  return (
    <div className="space-y-6">
      {/* Dynamic Notification Toast */}
      {toast && (
        <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl border shadow-xl animate-in fade-in slide-in-from-bottom-4 duration-300 ${
          toast.type === "success" 
            ? "bg-emerald-50 border-emerald-100 text-emerald-900" 
            : "bg-rose-50 border-rose-100 text-rose-900"
        }`}>
          {toast.type === "success" ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
          ) : (
            <AlertCircle className="h-5 w-5 text-rose-600 flex-shrink-0" />
          )}
          <span className="text-xs font-bold font-sans">{toast.message}</span>
          <button onClick={() => setToast(null)} className="text-slate-400 hover:text-slate-600 ml-2">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. High-Level Performance Dashboards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Card 1: Total Sales Booked */}
        <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-sm border border-slate-800 relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-[0.08]">
            <Receipt className="h-20 w-20 text-white" />
          </div>
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400">Total Booked Sales</span>
          <p className="text-2xl font-black mt-1 font-mono tracking-tight text-white">₹{metrics.totalSales.toLocaleString()}</p>
          <div className="flex gap-2 items-center mt-4 text-[10px] text-slate-300">
            <span className="bg-slate-800 px-2 py-0.5 rounded text-white font-bold">{customers.length} Registrations</span>
            <span>in system pipeline</span>
          </div>
        </div>

        {/* Card 2: Received Capital */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-150 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-[0.06] text-emerald-600">
            <TrendingUp className="h-20 w-20" />
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500">Total Money Received</span>
            <p className="text-2xl font-black mt-1 text-emerald-600 font-mono tracking-tight">₹{metrics.totalCollected.toLocaleString()}</p>
          </div>
          <div className="mt-4">
            <div className="flex justify-between items-center text-[10px] text-slate-500 mb-1.5 font-bold">
              <span>Collection Progress</span>
              <span className="font-extrabold text-emerald-600">{metrics.collectionPercentage}%</span>
            </div>
            <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
              <div 
                className="bg-emerald-500 h-2 rounded-full transition-all duration-500" 
                style={{ width: `${metrics.collectionPercentage}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 3: Outstanding Dues */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-150 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-[0.06] text-rose-600">
            <AlertCircle className="h-20 w-20" />
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500">Outstanding Pending</span>
            <p className="text-2xl font-black mt-1 text-rose-600 font-mono tracking-tight">₹{metrics.totalPending.toLocaleString()}</p>
          </div>
          <div className="flex gap-1.5 items-center mt-4 text-[10px] text-slate-500">
            <span className="bg-rose-50 text-rose-700 font-extrabold px-2 py-0.5 rounded border border-rose-100">
              {customers.filter(c => (c.pendingAmount || 0) > 0).length} Overdue Customers
            </span>
          </div>
        </div>

        {/* Card 4: Financed Distribution */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-150 flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-3 top-3 opacity-[0.06] text-amber-600">
            <Landmark className="h-20 w-20" />
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500">Deal Financing Types</span>
            <p className="text-2xl font-black mt-1 text-slate-900 font-mono tracking-tight">
              {metrics.bankFinancedCount} <span className="text-xs text-slate-400 font-normal">Loans</span> / {metrics.selfFinancedCount} <span className="text-xs text-slate-400 font-normal">Cash</span>
            </p>
          </div>
          <div className="mt-4 flex items-center justify-between text-[10px] text-slate-500 font-semibold">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 block"></span> 
              {Math.round((metrics.bankFinancedCount / (customers.length || 1)) * 100)}% Financed through Bank
            </span>
          </div>
        </div>
      </div>

      {/* Simplified Bilingual Guide Section */}
      <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-4 md:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex gap-3">
          <div className="p-3 bg-amber-100 rounded-xl text-amber-800 flex-shrink-0">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider">How Banking & Loan ledger works? • लोन और पेमेंट बहीखाता कैसे काम करता है?</h4>
            <p className="text-[11px] text-amber-800 leading-relaxed mt-1">
              For a deal, Total Cost is cleared in two ways: <strong>1) Customer payments</strong> (Downpayment + Extra Parts) and <strong>2) Bank Loan</strong> (First & Second installments). 
              Our system tracks exactly what portion is collected and what is pending from whom.
            </p>
          </div>
        </div>
        <div className="text-[10px] bg-white border border-amber-200 text-amber-900 rounded-xl px-3 py-1.5 font-bold font-mono">
          Total Received = Downpayment + Extra Client Cash + Received Bank Releases
        </div>
      </div>

      {/* 2. Main Financial Center */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: Simplified Step-by-Step Calculator (Grid Span: 5) */}
        <div className="bg-white rounded-2xl border border-slate-150 shadow-sm p-5 md:p-6 space-y-6 lg:col-span-5 flex flex-col">
          
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                <Coins className="h-5 w-5 text-amber-500" />
                Ledger Configurator
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 font-medium">Update prices, records and loan milestones easily</p>
            </div>
            
            {/* Active Mode indicator */}
            <span className={`text-[9px] font-extrabold px-2.5 py-1 rounded-full border ${
              isLoan ? "bg-amber-50 border-amber-200 text-amber-700" : "bg-sky-50 border-sky-200 text-sky-700"
            }`}>
              {isLoan ? "🏦 BANK LOAN DEAL" : "💰 SELF-FINANCED DEAL"}
            </span>
          </div>

          {customers.length === 0 ? (
            <div className="text-xs text-slate-400 py-12 text-center italic bg-slate-50 rounded-xl border border-dashed">
              No clients found in the system database. Please register a customer first.
            </div>
          ) : (
            <div className="space-y-5">
              {/* Client Selector - Styled prominently */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-150/80">
                <label className="block text-[10px] font-extrabold text-slate-500 uppercase tracking-widest mb-1.5">Select Solar Client • ग्राहक चुनें</label>
                <select
                  value={selectedCustomerId}
                  onChange={e => setSelectedCustomerId(e.target.value)}
                  className="w-full text-xs font-bold text-slate-800 border border-slate-200 rounded-lg px-3 py-2 bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition cursor-pointer shadow-sm"
                >
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.name} ({c.customerNo})</option>
                  ))}
                </select>
                {currentCustomer && (
                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400 font-semibold font-mono">
                    <span>📱 {currentCustomer.mobile}</span>
                    <span>⚡ System Size: {currentCustomer.systemSize || "Not set"}</span>
                    <span>🏢 Type: {currentCustomer.customerType}</span>
                  </div>
                )}
              </div>

              {/* Step Navigation Tabs */}
              <div className="flex border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => setActiveStep(1)}
                  className={`flex-1 pb-2.5 text-center text-xs font-black transition border-b-2 cursor-pointer ${
                    activeStep === 1 
                      ? "border-amber-500 text-amber-700" 
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  1. Deal Cost
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStep(2)}
                  className={`flex-1 pb-2.5 text-center text-xs font-black transition border-b-2 cursor-pointer ${
                    activeStep === 2 
                      ? "border-amber-500 text-amber-700" 
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  2. Downpayments
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStep(3)}
                  className={`flex-1 pb-2.5 text-center text-xs font-black transition border-b-2 cursor-pointer ${
                    activeStep === 3 
                      ? "border-amber-500 text-amber-700" 
                      : "border-transparent text-slate-400 hover:text-slate-600"
                  }`}
                >
                  3. Bank Release {isLoan ? "📝" : "🚫"}
                </button>
              </div>

              <form onSubmit={handleSaveFinancials} className="space-y-4">
                
                {/* STEP 1: Deal value & Category */}
                {activeStep === 1 && (
                  <div className="space-y-4 py-1 animate-in fade-in duration-200">
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <Receipt className="h-4 w-4 text-slate-400" />
                        Deal Capital Structure • डील का मूल्य
                      </h3>
                      <p className="text-[10px] text-slate-400 mt-0.5">Define total final system installation contract value</p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Total Contract Deal Amount • कुल एग्रीमेंट राशि (₹)</label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-extrabold">₹</span>
                        <input
                          type="number"
                          onWheel={(e) => (e.target as HTMLInputElement).blur()}
                          onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                          placeholder="0"
                          value={totalAmount || ""}
                          onChange={e => setTotalAmount(Math.max(0, Number(e.target.value)))}
                          className="w-full text-xs border border-slate-200 rounded-xl pl-8 pr-3.5 py-2.5 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition font-extrabold text-slate-900 bg-slate-50/20"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400 block mt-1">Provide total agreed price including GST if applicable.</span>
                    </div>

                    {/* Finance Switcher Tab */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1.5">Payment Method • पेमेंट का प्रकार</label>
                      <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl border border-slate-150">
                        <button
                          type="button"
                          onClick={() => {
                            setBillingMode("cash");
                            setBankName("");
                            setLoanAmount(0);
                            setFirstInstallment(0);
                            setSecondInstallment(0);
                          }}
                          className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                            billingMode === "cash"
                              ? "bg-white text-slate-900 shadow-sm border border-slate-200/50"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Self-Finance (Cash/Online)
                        </button>
                        <button
                          type="button"
                          onClick={() => setBillingMode("loan")}
                          className={`py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                            billingMode === "loan"
                              ? "bg-white text-slate-900 shadow-sm border border-slate-200/50"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          Bank Loan (Financing)
                        </button>
                      </div>
                    </div>

                    {/* Next step button */}
                    <button
                      type="button"
                      onClick={() => setActiveStep(2)}
                      className="w-full mt-4 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      Continue to Downpayment
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* STEP 2: Downpayment & Advance Payments */}
                {activeStep === 2 && (
                  <div className="space-y-4 py-1 animate-in fade-in duration-200">
                    <div>
                      <h3 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                        <Wallet className="h-4 w-4 text-slate-400" />
                        Client Out-of-pocket Payments • ग्राहक का भुगतान
                      </h3>
                      <p className="text-[10px] text-slate-400 mt-0.5">Add advance cash, check or UPI collections received from client</p>
                    </div>

                    <div className="grid grid-cols-1 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Advance Downpayment (₹) • अग्रिम डाउनपेमेंट</label>
                        <div className="relative">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">₹</span>
                          <input
                            type="number"
                            onWheel={(e) => (e.target as HTMLInputElement).blur()}
                            onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                            placeholder="0"
                            value={downpayment || ""}
                            onChange={e => setDownpayment(Math.max(0, Number(e.target.value)))}
                            className="w-full text-xs border border-slate-200 rounded-xl pl-6 pr-2 py-2.5 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition font-semibold"
                          />
                        </div>
                        <span className="text-[9px] text-slate-400 block mt-1">Booking/Initial token amount.</span>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                          <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider">Other Part Payments • अन्य भुगतान सूची</label>
                          <button
                            type="button"
                            onClick={handleAddOtherPayment}
                            className="bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px] px-2.5 py-1.5 rounded-lg transition flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Other Payment
                          </button>
                        </div>

                        {otherPartPayments.length === 0 ? (
                          <div className="text-center py-4 bg-slate-50 border border-slate-150 rounded-xl text-xs text-slate-400 italic">
                            No other part payments added. Click "Add Other Payment" above.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                            {otherPartPayments.map((payment, index) => (
                              <div key={index} className="flex gap-2 items-center bg-slate-50/50 p-2 rounded-xl border border-slate-150 animate-in fade-in slide-in-from-top-2 duration-150">
                                <div className="flex-1">
                                  <input
                                    type="text"
                                    placeholder={`Part Payment ${index + 1}`}
                                    value={payment.label || ""}
                                    onChange={e => handleOtherPaymentChange(index, "label", e.target.value)}
                                    className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 focus:border-amber-500 outline-none transition bg-white"
                                  />
                                </div>
                                <div className="relative w-36">
                                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">₹</span>
                                  <input
                                    type="number"
                                    onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                    onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                                    placeholder="0"
                                    value={payment.amount || ""}
                                    onChange={e => handleOtherPaymentChange(index, "amount", e.target.value)}
                                    className="w-full text-xs border border-slate-200 rounded-lg pl-6 pr-2 py-1.5 focus:border-amber-500 outline-none transition font-semibold text-slate-900 bg-white"
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveOtherPayment(index)}
                                  className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                  title="Delete Payment"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        <span className="text-[9px] text-slate-400 block">
                          Enter multiple partial payments received outside the bank loan, with custom labels/stages.
                        </span>
                      </div>
                    </div>

                    <div className="bg-slate-50 border border-slate-150 p-3 rounded-xl space-y-1 text-[11px] text-slate-600">
                      <div className="flex justify-between font-medium">
                        <span>Direct client share paid:</span>
                        <span className="font-bold text-slate-900">₹{(dPay + aPay).toLocaleString()}</span>
                      </div>
                      {isLoan && (
                        <div className="flex justify-between text-slate-400 text-[10px]">
                          <span>Client target non-loan portion:</span>
                          <span>₹{Math.max(0, tAmt - lAmt).toLocaleString()}</span>
                        </div>
                      )}
                    </div>

                    {/* Step buttons */}
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(1)}
                        className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2 rounded-xl transition cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isLoan) {
                            setActiveStep(3);
                          } else {
                            // Directly save or toggle helper
                            setActiveStep(1);
                          }
                        }}
                        className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs py-2 rounded-xl transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        {isLoan ? "Continue to Bank release" : "Check calculations"}
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {/* STEP 3: Bank loan & disbursement (Only enabled for loan) */}
                {activeStep === 3 && (
                  <div className="space-y-4 py-1 animate-in fade-in duration-200">
                    {!isLoan ? (
                      <div className="text-center py-6 bg-slate-50 border border-slate-150 rounded-xl space-y-2">
                        <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
                        <h4 className="text-xs font-black text-slate-800 uppercase tracking-wide">Loan Parameters Disabled</h4>
                        <p className="text-[10px] text-slate-500 max-w-xs mx-auto px-4">
                          This solar deal is configured as <strong>Self-Financed</strong>. If the client has a bank loan, please enable the <strong>Bank Loan</strong> option in Step 1.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveStep(1)}
                          className="mt-2 text-[10px] font-bold text-amber-600 hover:underline"
                        >
                          Switch to Bank Loan Category
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4 bg-amber-50/10 p-3.5 rounded-xl border border-amber-500/20">
                        <div>
                          <h3 className="text-xs font-extrabold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                            <Landmark className="h-4 w-4 text-amber-600 animate-pulse" />
                            Financing & Bank Release • बैंक लोन जानकारी
                          </h3>
                          <p className="text-[10px] text-amber-700 mt-0.5">Fill loan amount and the cash releases actually cleared by bank</p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Bank Name</label>
                            <input
                              type="text"
                              placeholder="e.g. SBI, HDFC Bank, IDFC"
                              value={bankName}
                              onChange={e => setBankName(e.target.value)}
                              className="w-full text-xs border border-slate-200 rounded-lg px-2.5 py-2 focus:border-amber-500 outline-none font-semibold text-slate-800"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">Total Loan Sanctioned (₹)</label>
                            <div className="relative">
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 font-bold">₹</span>
                              <input
                                type="number"
                                onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                                placeholder="0"
                                value={loanAmount || ""}
                                onChange={e => setLoanAmount(Math.max(0, Number(e.target.value)))}
                                className="w-full text-xs border border-slate-200 rounded-lg pl-6 pr-2 py-2 focus:border-amber-500 outline-none font-extrabold text-slate-900"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Split Installments releases */}
                        <div className="border-t border-slate-200/50 pt-3">
                          <label className="block text-[11px] font-bold text-amber-950 mb-1.5">Disbursed Installments received by dealer • मिली हुई किश्तें</label>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">1st Installment Recd (₹)</label>
                              <div className="relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-bold">₹</span>
                                <input
                                  type="number"
                                  onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                  onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                                  placeholder="0"
                                  value={firstInstallment || ""}
                                  onChange={e => setFirstInstallment(Math.max(0, Number(e.target.value)))}
                                  className="w-full text-[11px] border border-slate-200 rounded-lg pl-5 pr-2 py-1.5 focus:border-amber-500 outline-none font-bold text-emerald-600"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-1">2nd Installment Recd (₹)</label>
                              <div className="relative">
                                <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-bold">₹</span>
                                <input
                                  type="number"
                                  onWheel={(e) => (e.target as HTMLInputElement).blur()}
                                  onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault(); }}
                                  placeholder="0"
                                  value={secondInstallment || ""}
                                  onChange={e => setSecondInstallment(Math.max(0, Number(e.target.value)))}
                                  className="w-full text-[11px] border border-slate-200 rounded-lg pl-5 pr-2 py-1.5 focus:border-amber-500 outline-none font-bold text-emerald-600"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 mb-1">Bank Payment Mode</label>
                          <select
                            value={paymentMode}
                            onChange={e => setPaymentMode(e.target.value as any)}
                            className="w-full text-[11px] border border-slate-200 rounded-lg px-2 py-1.5 bg-white focus:border-amber-500 outline-none font-semibold cursor-pointer text-slate-700"
                          >
                            <option value="online">Online / RTGS / NEFT Transfer</option>
                            <option value="cash">Bank Draft / Cheque</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {/* Step buttons */}
                    <div className="flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveStep(2)}
                        className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2 rounded-xl transition cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveStep(1)}
                        className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs py-2 rounded-xl transition cursor-pointer"
                      >
                        Check Summary
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. Dynamic Visual Audit Area (Always active, acts as live preview sheet) */}
                <div className="border border-slate-150 rounded-2xl p-4 bg-slate-50/50 space-y-3.5 relative">
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] uppercase font-extrabold text-slate-500 tracking-wider flex items-center gap-1.5">
                      <Info className="h-4 w-4 text-slate-400" />
                      Live Calculations Summary
                    </p>
                    <span className="text-[9px] font-extrabold font-mono text-slate-400">Live Sheet</span>
                  </div>

                  {/* Horizontal visual progress composition */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10px] text-slate-500 font-bold">
                      <span>Received Portion vs Total Deal</span>
                      <span>{tAmt > 0 ? Math.round((computedPaid / tAmt) * 100) : 0}% Paid</span>
                    </div>
                    
                    {/* Compact multi-colored horizontal bar stack */}
                    <div className="w-full h-3 bg-slate-200 rounded-full flex overflow-hidden shadow-inner">
                      {/* Downpayment portion */}
                      {dPay > 0 && tAmt > 0 && (
                        <div 
                          className="bg-emerald-500 h-full border-r border-white/20 transition-all" 
                          title={`Downpayment: ₹${dPay}`}
                          style={{ width: `${(dPay / tAmt) * 100}%` }}
                        />
                      )}
                      {/* Part payments portion */}
                      {aPay > 0 && tAmt > 0 && (
                        <div 
                          className="bg-emerald-400 h-full border-r border-white/20 transition-all" 
                          title={`Part Payments: ₹${aPay}`}
                          style={{ width: `${(aPay / tAmt) * 100}%` }}
                        />
                      )}
                      {/* Bank releases portion */}
                      {(fInst + sInst) > 0 && tAmt > 0 && (
                        <div 
                          className="bg-amber-500 h-full border-r border-white/20 transition-all" 
                          title={`Bank Releases Received: ₹${fInst + sInst}`}
                          style={{ width: `${((fInst + sInst) / tAmt) * 100}%` }}
                        />
                      )}
                      {/* Empty remaining portion */}
                      {computedPending > 0 && tAmt > 0 && (
                        <div 
                          className="bg-slate-200 h-full transition-all flex-1" 
                          title={`Pending Balance: ₹${computedPending}`}
                        />
                      )}
                    </div>

                    {/* Explanatory legend for the color bar */}
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px] text-slate-400 font-bold uppercase mt-1">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-emerald-500 block"></span> Downpayment</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-emerald-400 block"></span> Part Cash</span>
                      {isLoan && <span className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-amber-500 block"></span> Bank Recd</span>}
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded bg-slate-200 block"></span> Pending</span>
                    </div>
                  </div>

                  <hr className="border-slate-150" />

                  {/* Math Breakdown table */}
                  <div className="text-xs space-y-2 text-slate-600 font-mono font-semibold">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Contract Total Price:</span>
                      <span className="font-extrabold text-slate-900">₹{tAmt.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-slate-500 text-[11px]">
                      <span>Downpayment Recd:</span>
                      <span>+ ₹{dPay.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between text-slate-500 text-[11px]">
                      <span>Extra Cash Recd:</span>
                      <span>+ ₹{aPay.toLocaleString()}</span>
                    </div>
                    
                    {isLoan && (
                      <div className="bg-amber-50/40 p-2 rounded-lg border border-amber-200/40 space-y-1 my-1.5">
                        <div className="flex justify-between text-slate-500 text-[10px]">
                          <span>Approved Bank Loan:</span>
                          <span className="font-bold text-amber-900">₹{lAmt.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 text-[10px] pl-2">
                          <span>• 1st Installment Recd:</span>
                          <span>+ ₹{fInst.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-emerald-700 text-[10px] pl-2">
                          <span>• 2nd Installment Recd:</span>
                          <span>+ ₹{sInst.toLocaleString()}</span>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-between font-extrabold text-xs text-emerald-700 pt-1 border-t border-slate-200/50">
                      <span>Total Cash Received:</span>
                      <span className="font-sans font-black">₹{computedPaid.toLocaleString()}</span>
                    </div>

                    <div className="flex justify-between font-black text-xs text-rose-600 pt-1 border-t border-slate-200/50 mt-1">
                      <span>Net Dues (Pending):</span>
                      <span className="font-sans font-black bg-rose-50 px-2 py-0.5 rounded border border-rose-100">₹{computedPending.toLocaleString()}</span>
                    </div>
                  </div>

                  {/* Dynamic outstanding target alerts */}
                  {computedPending > 0 && (
                    <div className="text-[10px] bg-slate-900 text-white rounded-xl p-3 border border-slate-800 space-y-1.5 animate-in slide-in-from-top-2 duration-200">
                      <span className="font-black block text-amber-400 uppercase tracking-widest text-[9px]">Outstanding Breakdown • बकाया विवरण:</span>
                      {isLoan && bankPendingDisbursement > 0 && (
                        <div className="flex justify-between font-mono font-medium">
                          <span className="text-slate-300">Pending from Bank release:</span>
                          <span className="font-extrabold text-amber-300">₹{bankPendingDisbursement.toLocaleString()}</span>
                        </div>
                      )}
                      {customerDirectOutstanding > 0 ? (
                        <div className="flex justify-between font-mono font-medium">
                          <span className="text-slate-300">Client Out-of-pocket remaining:</span>
                          <span className="font-extrabold text-rose-300">₹{customerDirectOutstanding.toLocaleString()}</span>
                        </div>
                      ) : (
                        isLoan && (
                          <div className="text-[9px] text-emerald-400 font-bold flex items-center gap-1">
                            <CheckCircle2 className="h-3 w-3 text-emerald-400 flex-shrink-0" />
                            Customer cleared their out-of-pocket share! Remaining is bank only.
                          </div>
                        )
                      )}
                    </div>
                  )}

                  {/* Fully paid state */}
                  {computedPending === 0 && tAmt > 0 && (
                    <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3 flex items-center gap-2 text-emerald-850 animate-in zoom-in duration-200">
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 flex-shrink-0" />
                      <div className="text-[11px]">
                        <p className="font-black uppercase tracking-wide">✓ Payment completed!</p>
                        <p className="text-[10px] text-emerald-700 mt-0.5">This client ledger is fully reconciled with zero remaining dues.</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Save button with clear actions */}
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full bg-slate-900 hover:bg-slate-850 text-white font-extrabold text-xs py-3.5 rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer mt-3 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <span className="animate-spin inline-block w-4.5 h-4.5 border-2 border-white border-t-transparent rounded-full mr-2"></span>
                      Saving Financial Ledger...
                    </>
                  ) : (
                    <>
                      <Save className="h-4.5 w-4.5 text-amber-400" />
                      SAVE FINANCIAL DATA & UPDATE LEDGER
                    </>
                  )}
                </button>
              </form>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Ledger & Receivables Book (Grid Span: 7) */}
        <div className="bg-white rounded-2xl border border-slate-150 shadow-sm p-5 md:p-6 space-y-5 lg:col-span-7 overflow-hidden flex flex-col">
          
          {/* Header & Search */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 uppercase tracking-wide">
                <IndianRupee className="h-5 w-5 text-emerald-500 animate-bounce" />
                Financial Tracking Ledger
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 font-medium">Search customers, track collection progress, and audit records</p>
            </div>
            
            {/* Search Input bar */}
            <div className="relative md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search Client Name / No..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full text-xs pl-8.5 pr-4 py-2 border border-slate-200 rounded-xl bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition font-bold"
              />
            </div>
          </div>

          {/* Quick Filter segmentation */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-2.5 rounded-xl border border-slate-150">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest pl-1">Finance Type:</span>
              <div className="flex gap-1">
                {(["all", "cash", "loan"] as const).map(f => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFinanceFilter(f)}
                    className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg transition-all capitalize border cursor-pointer ${
                      financeFilter === f
                        ? "bg-white text-slate-900 shadow-sm border-slate-200"
                        : "bg-transparent text-slate-500 hover:text-slate-800 border-transparent"
                    }`}
                  >
                    {f === "all" ? "All" : f === "cash" ? "Cash" : "Bank Loan"}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-extrabold text-slate-500 uppercase tracking-widest">Status:</span>
              <div className="flex gap-1">
                {(["all", "paid", "pending"] as const).map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStatusFilter(s)}
                    className={`px-2.5 py-1 text-[10px] font-extrabold rounded-lg transition-all capitalize border cursor-pointer ${
                      statusFilter === s
                        ? "bg-white text-slate-900 shadow-sm border-slate-200"
                        : "bg-transparent text-slate-500 hover:text-slate-800 border-transparent"
                    }`}
                  >
                    {s === "all" ? "All" : s === "paid" ? "Fully Paid" : "Has Dues"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table list */}
          {loading ? (
            <div className="text-xs text-slate-400 py-16 text-center">
              <div className="animate-spin inline-block w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full mb-3"></div>
              <p className="font-bold">Syncing ledger records securely from Firebase...</p>
            </div>
          ) : filteredCustomers.length === 0 ? (
            <div className="text-xs text-slate-400 py-16 text-center italic bg-slate-50/50 rounded-2xl border border-dashed border-slate-150">
              No matching client financial transactions found.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-150 rounded-xl shadow-sm">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 text-[10px] uppercase font-mono tracking-wider border-b border-slate-150">
                    <th className="py-3 px-4 font-extrabold">Client / Contract ID</th>
                    <th className="py-3 px-4 font-extrabold text-right">Contract Price</th>
                    <th className="py-3 px-4 font-extrabold text-center">Billing Mode</th>
                    <th className="py-3 px-4 font-extrabold text-right text-emerald-800">Collected</th>
                    <th className="py-3 px-4 font-extrabold text-right text-rose-700">Dues (Pending)</th>
                    <th className="py-3 px-2 text-center">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700 bg-white">
                  {paginatedCustomers.map(c => {
                    const isClientLoan = c.bankLoan && (c.bankLoan.bankName || c.bankLoan.loanAmount > 0);
                    const isFullyPaid = (c.pendingAmount || 0) <= 0;
                    
                    return (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCustomerId(c.id || "")}
                        className={`cursor-pointer transition hover:bg-slate-50/60 ${
                          selectedCustomerId === c.id ? "bg-amber-50/40 hover:bg-amber-50/50 font-semibold" : ""
                        }`}
                      >
                        {/* Name & ID */}
                        <td className="py-3.5 px-4">
                          <p className="font-black text-slate-900 leading-tight">{c.name}</p>
                          <div className="flex gap-1.5 items-center mt-1">
                            <span className="text-[9px] font-mono font-bold bg-slate-100 text-slate-500 px-1 py-0.5 rounded">{c.customerNo}</span>
                            <span className="text-[9px] text-slate-400 font-bold font-mono">{c.mobile}</span>
                          </div>
                        </td>
                        
                        {/* Contract price */}
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-800">
                          ₹{(c.totalAmount || 0).toLocaleString()}
                        </td>

                        {/* Billing category badge */}
                        <td className="py-3.5 px-4 text-center">
                          {isClientLoan ? (
                            <span className="inline-flex flex-col items-center">
                              <span className="px-2 py-0.5 rounded text-[8px] font-black bg-amber-50 text-amber-700 border border-amber-200">
                                BANK LOAN
                              </span>
                              <span className="text-[9px] text-slate-400 font-bold truncate max-w-[100px] mt-0.5 uppercase">{c.bankLoan.bankName || "Pending approval"}</span>
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[8px] font-black bg-sky-50 text-sky-700 border border-sky-200 uppercase">
                              Self-Finance
                            </span>
                          )}
                        </td>

                        {/* Received amount with progress percentage */}
                        <td className="py-3.5 px-4 text-right font-mono font-black text-emerald-600">
                          ₹{(c.paidAmount || 0).toLocaleString()}
                          {c.totalAmount > 0 && (
                            <span className="block text-[8px] font-sans font-bold text-slate-400 mt-0.5">
                              {Math.round(((c.paidAmount || 0) / c.totalAmount) * 100)}% Recd
                            </span>
                          )}
                        </td>

                        {/* Pending outstanding with label if wait on bank */}
                        <td className="py-3.5 px-4 text-right">
                          {isFullyPaid ? (
                            <span className="inline-flex items-center gap-1 text-[9px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                              ✓ Completed
                            </span>
                          ) : (
                            <span className="inline-block text-right">
                              <span className="font-mono font-black text-rose-600 block">₹{(c.pendingAmount || 0).toLocaleString()}</span>
                              {isClientLoan && (c.bankLoan.loanAmount > (c.bankLoan.firstInstallment || 0) + (c.bankLoan.secondInstallment || 0)) && (
                                <span className="block text-[8px] font-sans font-extrabold text-amber-600">
                                  Bank release pending
                                </span>
                              )}
                            </span>
                          )}
                        </td>

                        {/* Action trigger arrow */}
                        <td className="py-3.5 px-2 text-center">
                          <button
                            type="button"
                            className={`p-1 rounded-lg transition cursor-pointer ${
                              selectedCustomerId === c.id 
                                ? "bg-amber-500 text-slate-900" 
                                : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                            }`}
                          >
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

            </div>
          )}
        </div>

      </div>
    </div>
  );
}
