import React, { useState, useEffect, useMemo } from "react";
import { Toaster } from "react-hot-toast";
import { collection, getDocs, addDoc, serverTimestamp } from "firebase/firestore";
import { db, ensureFirebaseAuth } from "./firebase";
import { AppUser, Customer, SalesPerson, StockItem } from "./types";
import { SEED_SALES_PERSONS } from "./initialData";
import { useSharedCollection } from "./hooks/useSharedCollection";

// Components
import LoginView from "./components/LoginView";
import DashboardView from "./components/DashboardView";
import CustomerForm from "./components/CustomerForm";
import CustomerList from "./components/CustomerList";
import NseView from "./components/NseView";
import InspectionView from "./components/InspectionView";
import SubsidyView from "./components/SubsidyView";
import DocumentUploadView from "./components/DocumentUploadView";
import BankingView from "./components/BankingView";
import SalesPersonView from "./components/SalesPersonView";
import StockView from "./components/StockView";
import SettingsView from "./components/SettingsView";
import CustomerDetailView from "./components/CustomerDetailView";
import NationalPortalView from "./components/NationalPortalView";
import PaymentReminderView from "./components/PaymentReminderView";
import InverterView from "./components/InverterView";
import DocumentVaultView from "./components/DocumentVaultView";
import DatabaseExportView from "./components/DatabaseExportView";

// Icons
import {
  Sun,
  LayoutDashboard,
  Users,
  CheckSquare,
  ClipboardList,
  Globe,
  Coins,
  Landmark,
  ShieldAlert,
  UserCheck2,
  Warehouse,
  Database,
  LogOut,
  Plus,
  HelpCircle,
  MessageSquare,
  Zap,
  FolderOpen,
  Settings
} from "lucide-react";

export default function App() {
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null);
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [salesPersons, setSalesPersons] = useState<SalesPerson[]>([]);
  
  // Interactive Flow States
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [customerToEdit, setCustomerToEdit] = useState<Customer | null>(null);
  const [customerForDetail, setCustomerForDetail] = useState<Customer | null>(null);
  const [customerForDocs, setCustomerForDocs] = useState<Customer | null>(null);

  // 8-Second Low Stock alert states
  const [showLowStockPopup, setShowLowStockPopup] = useState(false);
  const [lowStockCounts, setLowStockCounts] = useState({ dcr: 0, nonDcr: 0 });

  // 1. Session restore & Anonymous Auth
  useEffect(() => {
    const restoreSession = async () => {
      await ensureFirebaseAuth();
      const savedUser = localStorage.getItem("solar_erp_user");
      if (savedUser) {
        try {
          const parsedUser = JSON.parse(savedUser);
          if (parsedUser.username === 'sumit' && parsedUser.role !== 'Owner') {
            parsedUser.role = 'Owner';
            localStorage.setItem("solar_erp_user", JSON.stringify(parsedUser));
          }
          setCurrentUser(parsedUser);
        } catch (e) {
          localStorage.removeItem("solar_erp_user");
        }
      }
    };
    restoreSession();
  }, []);

  // 2. Seeding Sales Persons if empty, and fetching sales persons
  useEffect(() => {
    if (!currentUser) return;

    const seedAndFetchReps = async () => {
      try {
        const spRef = collection(db, "salesPersons");
        const snapshot = await getDocs(spRef);
        
        if (snapshot.empty) {
          console.log("Seeding initial sales persons requested in notebook Page 6...");
          for (const rep of SEED_SALES_PERSONS) {
            await addDoc(spRef, {
              ...rep,
              createdAt: serverTimestamp()
            });
          }
          // Reload
          const newSnapshot = await getDocs(spRef);
          let seededList: SalesPerson[] = [];
          newSnapshot.forEach(doc => {
            seededList.push({ id: doc.id, ...doc.data() } as SalesPerson);
          });
          setSalesPersons(seededList);
        } else {
          let list: SalesPerson[] = [];
          snapshot.forEach(doc => {
            list.push({ id: doc.id, ...doc.data() } as SalesPerson);
          });
          setSalesPersons(list);
        }
      } catch (err) {
        console.error("Error checking or seeding sales persons:", err);
      }
    };

    seedAndFetchReps();
  }, [currentUser]);

  // 3. Realtime low stock monitoring with 8-second delay popup on software open
  const { data: rawStock, loading: stockLoading } = useSharedCollection<StockItem>("stock");

  useEffect(() => {
    if (!currentUser || stockLoading || !rawStock) return;

    let dcrCount = 0;
    let nonDcrCount = 0;
    
    rawStock.forEach(data => {
      if (data.status === "Available") {
        if (data.panelType === "DCR") dcrCount++;
        if (data.panelType === "NON-DCR") nonDcrCount++;
      }
    });
    setLowStockCounts({ dcr: dcrCount, nonDcr: nonDcrCount });

    if (dcrCount < 5 || nonDcrCount < 5) {
      const timer = setTimeout(() => {
        const alreadyShownInSession = sessionStorage.getItem("low_stock_popup_shown_session");
        if (!alreadyShownInSession) {
          setShowLowStockPopup(true);
          sessionStorage.setItem("low_stock_popup_shown_session", "true");
        }
      }, 8000); // Exactly 8 seconds!
      return () => clearTimeout(timer);
    }
  }, [currentUser, rawStock, stockLoading]);

  const handleLogin = (user: AppUser) => {
    setCurrentUser(user);
    localStorage.setItem("solar_erp_user", JSON.stringify(user));
  };

  const handleLogout = () => {
    setCurrentUser(null);
    localStorage.removeItem("solar_erp_user");
    setActiveTab("dashboard");
    setCustomerForDetail(null);
    setCustomerForDocs(null);
    setShowCustomerForm(false);
  };

  // Switch helper
  const navigateToTab = (tab: string) => {
    setActiveTab(tab);
    setCustomerForDetail(null);
    setCustomerForDocs(null);
    setShowCustomerForm(false);
    setCustomerToEdit(null);
  };

  if (!currentUser) {
    return <LoginView onLoginSuccess={handleLogin} />;
  }

  // Sidebar navigation options
  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "customers", label: "Customers", icon: Users },
    { id: "vault", label: "Document Vault", icon: FolderOpen,
  Settings },
    { id: "nse", label: "NSE Module", icon: CheckSquare },
    { id: "inspection", label: "Inspections", icon: ClipboardList },
    { id: "portal", label: "National Portal", icon: Globe },
    { id: "reminder", label: "Payment Reminders", icon: MessageSquare },
    { id: "inverters", label: "Inverters Stock", icon: Zap },
    { id: "subsidy", label: "Subsidy Pipeline", icon: Coins },
    { id: "banking", label: "Banking & Loan", icon: Landmark },
    { id: "sales", label: "Sales Reps", icon: UserCheck2 },
    { id: "stock", label: "Warehouse Stock", icon: Warehouse },
    { id: "database", label: "Database Export", icon: Database },
    { id: "settings", label: "Settings", icon: Settings }
  ];

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-slate-50 via-slate-100 to-indigo-50/30 font-sans text-slate-800 animate-none">
      <Toaster 
        position="top-center" 
        toastOptions={{
          style: {
            fontSize: '18px',
            padding: '16px 24px',
            maxWidth: '500px'
          },
          duration: 4000
        }}
      />
      
      {/* 1. Sleek Navigation Sidebar */}
      <aside className="w-64 bg-[#0A0F1C] text-slate-300 flex flex-col border-r border-slate-800 shrink-0 no-print">
        {/* Branding header */}
        <div className="p-6 border-b border-slate-800/80 flex items-center gap-3">
          <div className="p-1 bg-white rounded-xl shadow-md">
            <img 
              src="https://raw.githubusercontent.com/sahil752k/solar-biling-software-sumit-bhandari/main/solr%20no%20back.png" 
              alt="Logo"
              className="h-8 w-auto object-contain"
            />
          </div>
          <div>
            <h1 className="text-sm font-display font-extrabold text-white tracking-wide">
              Bhandari Solar
            </h1>
            <p className="text-[10px] text-slate-500 font-semibold tracking-wider uppercase font-mono">
              ERP Control Hub
            </p>
          </div>
        </div>

        {/* Navigation list */}
        <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
          {navItems.map(item => {
            const Icon = item.icon;
            const isSelected = activeTab === item.id && !customerForDetail && !customerForDocs && !showCustomerForm;
            return (
              <button
                key={item.id}
                onClick={() => navigateToTab(item.id)}
                className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-xs font-semibold tracking-wide transition cursor-pointer ${
                  isSelected
                    ? "bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/5"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/50"
                }`}
              >
                <Icon className={`h-4.5 w-4.5 shrink-0 ${isSelected ? "text-slate-950" : "text-slate-400 group-hover:text-white"}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Sidebar logged in footer */}
        <div className="p-4 border-t border-slate-800/60 bg-slate-950/20 flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white capitalize truncate">{currentUser.username}</div>
            <div className="text-[10px] text-slate-500 truncate">{currentUser.role}</div>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="h-4.5 w-4.5" />
          </button>
        </div>
      </aside>

      {/* 2. Primary Page Shell Container */}
      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        
        {/* Header bar */}
        <header className="bg-white/70 backdrop-blur-md border-b border-indigo-100/60 px-8 py-4 flex items-center justify-between shrink-0 no-print">
          <div>
            <h2 className="text-base font-display font-bold text-slate-950 uppercase tracking-tight">
              {activeTab.toUpperCase()} BOARD
            </h2>
            <p className="text-[11px] text-slate-400 font-medium">
              Enterprise management system • Local Indian Solar Integrations ERP
            </p>
          </div>

          <div className="flex items-center gap-4">
            {/* Quick Add Customer Shortcut Button */}
            <button
              onClick={() => {
                setCustomerToEdit(null);
                setCustomerForDetail(null);
                setCustomerForDocs(null);
                setShowCustomerForm(true);
              }}
              className="bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Plus className="h-4 w-4 text-amber-400" />
              New Client
            </button>
          </div>
        </header>

        {/* Render View Shell based on selection */}
        <div className="p-8 flex-1">
          {/* Form Layer */}
          {showCustomerForm ? (
            <CustomerForm
              customerToEdit={customerToEdit}
              onBack={() => setShowCustomerForm(false)}
              onSuccess={() => {
                setShowCustomerForm(false);
                navigateToTab("customers");
              }}
            />
          ) : customerForDetail ? (
            <CustomerDetailView
              customer={customerForDetail}
              salesPersons={salesPersons}
              onBack={() => setCustomerForDetail(null)}
            />
          ) : customerForDocs ? (
            <DocumentUploadView
              customer={customerForDocs}
              onBack={() => setCustomerForDocs(null)}
            />
          ) : (
            /* Sub-Router Switch */
            (() => {
              switch (activeTab) {
                case "dashboard":
                  return (
                    <DashboardView
                      onNavigate={navigateToTab}
                      onSelectCustomer={(cust) => setCustomerForDetail(cust)}
                    />
                  );
                case "customers":
                  return (
                    <CustomerList
                      salesPersons={salesPersons}
                      onAddCustomer={() => {
                        setCustomerToEdit(null);
                        setShowCustomerForm(true);
                      }}
                      onEditCustomer={(cust) => {
                        setCustomerToEdit(cust);
                        setShowCustomerForm(true);
                      }}
                      onViewDetails={(cust) => {
                        // Open direct document or details page as selected
                        // In notebook images, documents and detail are connected
                        // Let's open detailed card where they can print and launch the document center or share whatsapp!
                        setCustomerForDetail(cust);
                      }}
                    />
                  );
                case "vault":
                  return <DocumentVaultView />;
                case "nse":
                  return <NseView />;
                case "inspection":
                  return <InspectionView />;
                case "portal":
                  return <NationalPortalView />;
                case "reminder":
                  return <PaymentReminderView />;
                case "inverters":
                  return <InverterView />;
                case "subsidy":
                  return <SubsidyView />;
                case "banking":
                  return <BankingView />;
                case "sales":
                  return <SalesPersonView />;
                case "stock":
                  return <StockView />;
                case "settings":
                  return <SettingsView />;
                case "database":
                  return <DatabaseExportView />;
                default:
                  return <div className="text-slate-400 text-xs">Module under construction</div>;
              }
            })()
          )}
        </div>
      </main>

      {/* 8-Second Low Stock Alert Popup */}
      {showLowStockPopup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-slate-150 p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in zoom-in duration-300">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-rose-50 text-rose-600 rounded-xl animate-pulse">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">Critical Warehouse Stock Alert</h3>
                <p className="text-[10px] text-slate-400 font-medium">Automatic system warning</p>
              </div>
            </div>
            
            <p className="text-xs text-slate-600 leading-relaxed">
              Attention! The panel stock count has fallen below the safety threshold of <span className="font-bold text-slate-800">5 units</span>. Please register additional stock to prevent project delays.
            </p>

            <div className="p-3 bg-rose-50/50 rounded-xl border border-rose-100 space-y-2 text-xs">
              <div className="flex justify-between items-center font-semibold">
                <span className="text-slate-700">DCR Solar Panels:</span>
                <span className={lowStockCounts.dcr < 5 ? "text-rose-600 font-bold" : "text-emerald-600"}>
                  {lowStockCounts.dcr} Available (Low)
                </span>
              </div>
              <div className="flex justify-between items-center font-semibold">
                <span className="text-slate-700">NON-DCR Solar Panels:</span>
                <span className={lowStockCounts.nonDcr < 5 ? "text-rose-600 font-bold" : "text-emerald-600"}>
                  {lowStockCounts.nonDcr} Available (Low)
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLowStockPopup(false)}
                className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                Dismiss Warning
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowLowStockPopup(false);
                  navigateToTab("stock");
                }}
                className="flex-1 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl shadow transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                Go to Warehouse Stock
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
