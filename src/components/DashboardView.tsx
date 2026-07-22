import React, { useState, useMemo } from "react";
import { Customer, StockItem } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { Users, FileClock, ClipboardList, Globe2, Coins, ReceiptIndianRupee, TrendingUp, AlertTriangle, ShieldCheck, CheckCircle2, ChevronRight, PackageCheck, BatteryCharging } from "lucide-react";

interface DashboardViewProps {
  onNavigate: (module: string) => void;
  onSelectCustomer: (customer: Customer) => void;
}

export default function DashboardView({ onNavigate, onSelectCustomer }: DashboardViewProps) {
  const { data: customers, loading: loadingCust } = useSharedCollection<Customer>("customers");
  const { data: stockList, loading: loadingStock } = useSharedCollection<StockItem>("stock");

  const loading = loadingCust || loadingStock;

  // Compute metrics as requested in notebook Page 1
  const totalCustomers = customers.length;
  const nsePending = customers.filter(c => c.nseStatus === "Pending").length;
  const inspectionPending = customers.filter(c => c.inspectionStatus === "Pending").length;
  const nationalPortalPending = customers.filter(c => c.nationalPortalStatus === "Pending").length;
  const subsidyPending = customers.filter(c => c.subsidyStatus === "Subsidy pending").length;
  const paymentPending = customers.filter(c => c.pendingAmount > 0).length;
  
  // Total Sales (Sum of Contract Totals)
  const totalSalesCount = customers.length;
  const totalSalesAmount = customers.reduce((sum, c) => sum + (c.totalAmount || 0), 0);

  // Pending Sale Amount (Total Outstanding)
  const pendingSaleAmount = customers.reduce((sum, c) => sum + (c.pendingAmount || 0), 0);

  // Incomplete Customer Count: defined as any customer who has at least one pending pipeline or outstanding payment
  const incompleteCustomers = customers.filter(c => 
    c.nseStatus === "Pending" ||
    c.inspectionStatus === "Pending" ||
    c.nationalPortalStatus === "Pending" ||
    c.subsidyStatus === "Subsidy pending" ||
    c.pendingAmount > 0
  ).length;

  const getPercentage = (count: number) => {
    if (totalCustomers === 0) return 0;
    return Math.round((count / totalCustomers) * 100);
  };

  // Stock inventory status
  const availableDcr = stockList.filter(s => s.panelType === "DCR" && s.status === "Available").length;
  const availableNonDcr = stockList.filter(s => s.panelType === "NON-DCR" && s.status === "Available").length;
  const totalStockAvailable = availableDcr + availableNonDcr;

  // Recent client list
  const recentCustomers = [...customers]
    .sort((a, b) => (b.customerNo || "").localeCompare(a.customerNo || ""))
    .slice(0, 5);

  const metrics = [
    {
      id: "total_customers",
      label: "Total Customer",
      value: totalCustomers,
      description: "Registered installation clients",
      color: "from-sky-500 to-blue-600",
      bgLight: "bg-sky-500/10 text-sky-600 border-sky-500/10",
      icon: Users,
      module: "customers"
    },
    {
      id: "nse_pending",
      label: "NSE Pending",
      value: nsePending,
      description: `${getPercentage(nsePending)}% of total clients pending`,
      color: "from-amber-500 to-orange-600",
      bgLight: "bg-amber-500/10 text-amber-600 border-amber-500/10",
      icon: FileClock,
      module: "nse"
    },
    {
      id: "inspection_pending",
      label: "Inspection Pending",
      value: inspectionPending,
      description: `${getPercentage(inspectionPending)}% awaiting officer review`,
      color: "from-orange-500 to-red-600",
      bgLight: "bg-orange-500/10 text-orange-600 border-orange-500/10",
      icon: ClipboardList,
      module: "inspection"
    },
    {
      id: "national_portal_pending",
      label: "National Portal Pending",
      value: nationalPortalPending,
      description: "Documents and inverter pending",
      color: "from-purple-500 to-indigo-600",
      bgLight: "bg-purple-500/10 text-purple-600 border-purple-500/10",
      icon: Globe2,
      module: "customers" // Documents/portal are in customers view
    },
    {
      id: "subsidy_pending",
      label: "Subsidy Pending",
      value: subsidyPending,
      description: "Awaiting government disbursements",
      color: "from-indigo-500 to-violet-600",
      bgLight: "bg-indigo-500/10 text-indigo-600 border-indigo-500/10",
      icon: Coins,
      module: "subsidy"
    },
    {
      id: "payment_pending",
      label: "Payment Pending Count",
      value: paymentPending,
      description: "Clients with outstanding balances",
      color: "from-rose-500 to-pink-600",
      bgLight: "bg-rose-500/10 text-rose-600 border-rose-500/10",
      icon: ReceiptIndianRupee,
      module: "banking"
    },
    {
      id: "total_sales",
      label: "Total Sales Amount",
      value: `₹${totalSalesAmount.toLocaleString()}`,
      description: `Across ${totalSalesCount} installations`,
      color: "from-emerald-500 to-teal-600",
      bgLight: "bg-emerald-500/10 text-emerald-600 border-emerald-500/10",
      icon: TrendingUp,
      module: "banking"
    },
    {
      id: "pending_sale_amount",
      label: "Pending Sale Amount",
      value: `₹${pendingSaleAmount.toLocaleString()}`,
      description: "Outstanding company receivables",
      color: "from-red-500 to-rose-600",
      bgLight: "bg-red-500/10 text-red-600 border-red-500/10",
      icon: AlertTriangle,
      module: "banking"
    },
    {
      id: "incomplete_customer",
      label: "Incomplete Customer",
      value: incompleteCustomers,
      description: "Clients with active workflows/outstanding",
      color: "from-slate-700 to-slate-900",
      bgLight: "bg-slate-700/10 text-slate-700 border-slate-700/10",
      icon: BatteryCharging,
      module: "customers"
    }
  ];

  return (
    <div className="space-y-6">
      {/* Upper Alerts block */}
      {totalStockAvailable < 10 && (
        <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-500/10 text-amber-500 rounded-xl">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Low Stock Notification</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Total warehouse available stock is low ({totalStockAvailable} panels remaining: {availableDcr} DCR, {availableNonDcr} NON-DCR).
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate("stock")}
            className="text-xs text-amber-600 font-bold hover:underline cursor-pointer"
          >
            Manage Stock
          </button>
        </div>
      )}

      {/* Dynamic Bento Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {metrics.map(metric => {
          const Icon = metric.icon;
          return (
            <div
              key={metric.id}
              onClick={() => onNavigate(metric.module)}
              className="bg-gradient-to-br from-white to-slate-50/50 border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] rounded-2xl p-5 shadow-sm hover:shadow-md transition cursor-pointer relative overflow-hidden group"
            >
              <div className="flex justify-between items-start">
                <div className="space-y-1">
                  <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-400 block">
                    {metric.label}
                  </span>
                  <h3 className="text-2xl font-display font-extrabold text-slate-900 tracking-tight">
                    {metric.value}
                  </h3>
                  <p className="text-xs text-slate-400 font-medium">
                    {metric.description}
                  </p>
                </div>

                <div className={`p-3 rounded-xl border ${metric.bgLight} transition group-hover:scale-105 duration-300`}>
                  <Icon className="h-5 w-5" />
                </div>
              </div>

              {/* Arrow link on hover */}
              <div className="absolute bottom-3 right-3 opacity-0 group-hover:opacity-100 transition duration-300">
                <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-amber-500" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Two Columns Dashboard Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Recent Activity List */}
        <div className="bg-gradient-to-br from-white to-slate-50/50 border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] rounded-2xl p-5 shadow-sm space-y-4 lg:col-span-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <PackageCheck className="h-4 w-4 text-amber-500" />
              Recent Installations Registered
            </h3>
            <p className="text-xs text-slate-400 mt-1">Directly view or print detailed reports of the newly joined clients</p>
          </div>

          {loading ? (
            <div className="text-xs text-slate-400 text-center py-6">Loading recent logs...</div>
          ) : recentCustomers.length === 0 ? (
            <div className="text-xs text-slate-400 italic py-6 text-center">No active client logs. Add a customer first.</div>
          ) : (
            <div className="divide-y divide-slate-50">
              {recentCustomers.map(cust => (
                <div
                  key={cust.id}
                  onClick={() => onSelectCustomer(cust)}
                  className="py-3 flex items-center justify-between hover:bg-slate-50/40 px-2 rounded-lg transition cursor-pointer group"
                >
                  <div className="flex items-center gap-3">
                    <div className="bg-slate-100 text-slate-800 text-[10px] font-mono font-bold px-2 py-1 rounded-md">
                      {cust.customerNo}
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-slate-900 group-hover:text-amber-500 transition">{cust.name}</h4>
                      <p className="text-[10px] text-slate-400 mt-0.5">{cust.village || "N/A"}, {cust.district || ""}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[10px] font-mono font-bold bg-amber-50 text-amber-700 border border-amber-100 px-2.5 py-0.5 rounded">
                      {cust.systemSize}
                    </span>
                    <span className="text-xs font-bold text-slate-800">
                      ₹{cust.totalAmount ? cust.totalAmount.toLocaleString() : "0"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Stock Levels Summary */}
        <div className="bg-gradient-to-br from-white to-slate-50/50 border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] rounded-2xl p-5 shadow-sm space-y-4 lg:col-span-1">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Inventory Status Overview</h3>
            <p className="text-xs text-slate-400 mt-1">Available serial numbers remaining in the warehouse</p>
          </div>

          <div className="space-y-4">
            {/* DCR Level */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-medium">
                <span className="text-slate-600">DCR Panels</span>
                <span className={`font-bold ${availableDcr < 5 ? "text-rose-600" : "text-emerald-600"}`}>
                  {availableDcr} Panels
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${availableDcr < 5 ? "bg-rose-500" : "bg-emerald-500"}`}
                  style={{ width: `${Math.min(100, (availableDcr / 20) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">Target safe stock: 5 units</p>
            </div>

            {/* NON-DCR Level */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs font-medium">
                <span className="text-slate-600">NON-DCR Panels</span>
                <span className={`font-bold ${availableNonDcr < 5 ? "text-rose-600" : "text-emerald-600"}`}>
                  {availableNonDcr} Panels
                </span>
              </div>
              <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${availableNonDcr < 5 ? "bg-rose-500" : "bg-emerald-500"}`}
                  style={{ width: `${Math.min(100, (availableNonDcr / 20) * 100)}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-400">Target safe stock: 5 units</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
