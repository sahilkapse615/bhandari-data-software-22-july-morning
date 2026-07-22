import React, { useState, useEffect, useMemo } from "react";
import { collection, addDoc, updateDoc, doc, serverTimestamp, getDocs, query, orderBy, limit, where } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer, SalesPerson, StockItem } from "../types";
import { SEED_SALES_PERSONS, PANEL_BRANDS, INVERTER_BRANDS, INVERTER_CAPACITIES, SYSTEM_SIZES } from "../initialData";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { User, Phone, MapPin, Hash, ShieldCheck, Cpu, Database, Save, ArrowLeft, Plus } from "lucide-react";

interface CustomerFormProps {
  onBack: () => void;
  onSuccess: () => void;
  customerToEdit?: Customer | null;
}

export default function CustomerForm({ onBack, onSuccess, customerToEdit }: CustomerFormProps) {
  const [loading, setLoading] = useState(false);
  const { data: rawSalesPersons, loading: spLoading } = useSharedCollection<SalesPerson>("salesPersons");
  const { data: rawStock, loading: stockLoading } = useSharedCollection<StockItem>("stock");
  const { data: rawCustomers, loading: custLoading } = useSharedCollection<Customer>("customers");
  
  const salesPersons = useMemo(() => rawSalesPersons || [], [rawSalesPersons]);
  const availableDcrSerials = useMemo(() => {
    return (rawStock || []).filter(item => 
      item.status === "Available" || (customerToEdit && item.assignedCustomerId === customerToEdit.id)
    );
  }, [rawStock, customerToEdit]);

  const [nextCustomerNo, setNextCustomerNo] = useState("");

  // Form Fields
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [alternateMobile, setAlternateMobile] = useState("");
  const [address, setAddress] = useState("");
  const [village, setVillage] = useState("");
  const [taluka, setTaluka] = useState("");
  const [district, setDistrict] = useState("");
  const [pin, setPin] = useState("");
  const [aadharNo, setAadharNo] = useState("");
  const [panNo, setPanNo] = useState("");
  const [customerType, setCustomerType] = useState<"Residential" | "Commercial">("Residential");
  
  // System size (standard or manual custom entry)
  const [systemSize, setSystemSize] = useState("2 kW");
  const [isCustomSize, setIsCustomSize] = useState(false);
  const [customSizeVal, setCustomSizeVal] = useState("");

  const [salesPersonId, setSalesPersonId] = useState("");
  const [panelType, setPanelType] = useState<"DCR" | "NON-DCR">("DCR");
  const [panelBrand, setPanelBrand] = useState("Waaree");
  const [panelCapacity, setPanelCapacity] = useState("580 W");
  const [inverterBrand, setInverterBrand] = useState("Polycab");
  const [inverterSerialNo, setInverterSerialNo] = useState("");
  const [inverterCapacity, setInverterCapacity] = useState("2 kW");
  const [isCustomSerial, setIsCustomSerial] = useState(false);

  // Load Initial defaults
  useEffect(() => {
    if (!customerToEdit && salesPersons.length > 0 && !salesPersonId) {
      const firstActive = salesPersons.find(sp => sp.status !== "locked");
      setSalesPersonId(firstActive ? (firstActive.id || "") : (salesPersons[0].id || ""));
    }
  }, [customerToEdit, salesPersons, salesPersonId]);

  useEffect(() => {
    if (!customerToEdit && rawCustomers && rawCustomers.length > 0) {
      let maxNum = 0;
      rawCustomers.forEach(data => {
        const match = data.customerNo?.match(/C-(\d+)/);
        if (match) {
          const num = parseInt(match[1]);
          if (num > maxNum) maxNum = num;
        }
      });
      const nextNumStr = String(maxNum + 1).padStart(3, "0");
      setNextCustomerNo(`C-${nextNumStr}`);
    } else if (!customerToEdit && rawCustomers && rawCustomers.length === 0) {
      setNextCustomerNo("C-001");
    }
  }, [customerToEdit, rawCustomers]);

  // Handle selected brand change to update default capacities
  useEffect(() => {
    const brandData = PANEL_BRANDS.find(b => b.name === panelBrand);
    if (brandData && brandData.capacities.length > 0) {
      setPanelCapacity(brandData.capacities[0]);
    }
  }, [panelBrand]);

  // Set form fields if editing
  useEffect(() => {
    if (customerToEdit) {
      setName(customerToEdit.name);
      setMobile(customerToEdit.mobile);
      setEmail(customerToEdit.email || "");
      setAlternateMobile(customerToEdit.alternateMobile || "");
      setAddress(customerToEdit.address);
      setVillage(customerToEdit.village || "");
      setTaluka(customerToEdit.taluka || "");
      setDistrict(customerToEdit.district || "");
      setPin(customerToEdit.pin || "");
      setAadharNo(customerToEdit.aadharNo || "");
      setPanNo(customerToEdit.panNo || "");
      setCustomerType(customerToEdit.customerType);
      
      // Handle system size
      if (SYSTEM_SIZES.includes(customerToEdit.systemSize)) {
        setSystemSize(customerToEdit.systemSize);
        setIsCustomSize(false);
      } else {
        setIsCustomSize(true);
        setCustomSizeVal(customerToEdit.systemSize);
      }

      setSalesPersonId(customerToEdit.salesPersonId || "");
      setPanelType(customerToEdit.panelType);
      setPanelBrand(customerToEdit.panelBrand);
      setPanelCapacity(customerToEdit.panelCapacity);
      setInverterBrand(customerToEdit.inverterBrand);
      setInverterSerialNo(customerToEdit.inverterSerialNo);
      setInverterCapacity(customerToEdit.inverterCapacity);
    }
  }, [customerToEdit]);

  useEffect(() => {
    if (customerToEdit && customerToEdit.inverterSerialNo && availableDcrSerials.length > 0) {
      const existsInStock = availableDcrSerials.some(
        s => s.serialNumber === customerToEdit.inverterSerialNo
      );
      setIsCustomSerial(!existsInStock);
    }
  }, [customerToEdit, availableDcrSerials]);

  // Filter available serial numbers based on selected panel type & panel brand
  const filteredSerials = availableDcrSerials.filter(
    item =>
      item.panelType === panelType &&
      item.brand.toLowerCase() === panelBrand.toLowerCase()
  );

  // Automatically find & assign an available serial number from stock
  const handleAutoAssignDcrNo = () => {
    const matched = availableDcrSerials.find(
      item =>
        item.panelType === panelType &&
        item.brand.toLowerCase() === panelBrand.toLowerCase() &&
        item.status === "Available"
    );
    if (matched) {
      setInverterSerialNo(matched.serialNumber);
      setIsCustomSerial(false);
      alert(`Automatically assigned serial number: ${matched.serialNumber} (${matched.brand})`);
    } else {
      alert(`No available ${panelType} stock serial numbers found in system for brand ${panelBrand}. Please add stock first.`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !mobile || !address) {
      alert("Name, mobile number, and address are required.");
      return;
    }

    setLoading(true);
    const selectedSystemSize = isCustomSize ? customSizeVal : systemSize;

    const finalCustomerData: Omit<Customer, "id"> = {
      customerNo: customerToEdit ? customerToEdit.customerNo : nextCustomerNo,
      name,
      mobile,
      email,
      alternateMobile,
      address,
      village,
      taluka,
      district,
      pin,
      aadharNo,
      panNo,
      customerType,
      systemSize: selectedSystemSize,
      salesPersonId,
      panelType,
      panelBrand,
      panelCapacity,
      inverterBrand,
      inverterSerialNo,
      inverterCapacity,
      
      // Default initial statuses if new
      nseStatus: customerToEdit ? customerToEdit.nseStatus : "Pending",
      inspectionStatus: customerToEdit ? customerToEdit.inspectionStatus : "Pending",
      nationalPortalStatus: customerToEdit ? customerToEdit.nationalPortalStatus : "Pending",
      subsidyStatus: customerToEdit ? customerToEdit.subsidyStatus : "Subsidy pending",

      // Financials
      bankLoan: customerToEdit ? customerToEdit.bankLoan : {
        bankName: "",
        loanAmount: 0,
        firstInstallment: 0,
        secondInstallment: 0,
        paymentMode: "cash"
      },
      downpayment: customerToEdit ? customerToEdit.downpayment : 0,
      additionalPayment: customerToEdit ? (customerToEdit.additionalPayment || 0) : 0,
      totalAmount: customerToEdit ? customerToEdit.totalAmount : 0,
      paidAmount: customerToEdit ? customerToEdit.paidAmount : 0,
      pendingAmount: customerToEdit ? customerToEdit.pendingAmount : 0,
      
      updatedAt: serverTimestamp()
    };

    try {
      if (customerToEdit && customerToEdit.id) {
        await updateDoc(doc(db, "customers", customerToEdit.id), finalCustomerData);

        const oldSerial = customerToEdit.inverterSerialNo;
        const newSerial = inverterSerialNo;

        if (oldSerial !== newSerial) {
          // 1. Release old stock item
          if (oldSerial) {
            const oldStockQ = query(collection(db, "stock"), where("serialNumber", "==", oldSerial), limit(1));
            const oldStockSnap = await getDocs(oldStockQ);
            if (!oldStockSnap.empty) {
              await updateDoc(doc(db, "stock", oldStockSnap.docs[0].id), {
                status: "Available",
                assignedCustomerId: null,
                assignedCustomerName: null
              });
            }
          }

          // 2. Assign new stock item
          if (newSerial) {
            const newStockQ = query(collection(db, "stock"), where("serialNumber", "==", newSerial), limit(1));
            const newStockSnap = await getDocs(newStockQ);
            if (!newStockSnap.empty) {
              await updateDoc(doc(db, "stock", newStockSnap.docs[0].id), {
                status: "Assigned",
                assignedCustomerId: customerToEdit.id,
                assignedCustomerName: name
              });
            }
          }
        } else if (newSerial && customerToEdit.name !== name) {
          // Update assigned customer name if the name changed
          const stockQ = query(collection(db, "stock"), where("serialNumber", "==", newSerial), limit(1));
          const stockSnap = await getDocs(stockQ);
          if (!stockSnap.empty) {
            await updateDoc(doc(db, "stock", stockSnap.docs[0].id), {
              assignedCustomerName: name
            });
          }
        }
      } else {
        const docRef = await addDoc(collection(db, "customers"), {
          ...finalCustomerData,
          createdAt: serverTimestamp()
        });

        // Also if we assigned a stock serial, update its status in inventory!
        if (inverterSerialNo) {
          const matchedStock = availableDcrSerials.find(s => s.serialNumber === inverterSerialNo);
          if (matchedStock && matchedStock.id) {
            await updateDoc(doc(db, "stock", matchedStock.id), {
              status: "Assigned",
              assignedCustomerId: docRef.id,
              assignedCustomerName: name
            });
          } else {
            // Find in Firestore in case it's not pre-loaded (e.g. manually entered valid available serial)
            const stockQ = query(collection(db, "stock"), where("serialNumber", "==", inverterSerialNo), where("status", "==", "Available"), limit(1));
            const stockSnap = await getDocs(stockQ);
            if (!stockSnap.empty) {
              await updateDoc(doc(db, "stock", stockSnap.docs[0].id), {
                status: "Assigned",
                assignedCustomerId: docRef.id,
                assignedCustomerName: name
              });
            }
          }
        }
      }
      onSuccess();
    } catch (err) {
      handleFirestoreError(err, customerToEdit ? OperationType.UPDATE : OperationType.CREATE, "customers");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1.5 hover:bg-slate-800 rounded-lg transition text-slate-300 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h2 className="text-lg font-display font-semibold">
              {customerToEdit ? `Edit Customer (${customerToEdit.customerNo})` : "Add New Customer"}
            </h2>
            <p className="text-xs text-slate-400">
              {customerToEdit ? "Modify installation and panel parameters" : "Register a new solar client"}
            </p>
          </div>
        </div>
        {!customerToEdit && (
          <div className="bg-amber-500/10 border border-amber-500/20 text-amber-400 px-3 py-1 rounded-lg text-xs font-mono font-medium">
            Assigned: {nextCustomerNo}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {/* Module 1: Personal Details */}
        <div>
          <div className="flex items-center gap-2 mb-4 text-slate-900 border-b border-slate-100 pb-2">
            <User className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              1. Customer Identity & Detail
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Full Name *</label>
              <input
                type="text"
                placeholder="Enter client's legal name"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Mobile Number *</label>
              <input
                type="tel"
                placeholder="10-digit mobile number"
                maxLength={12}
                value={mobile}
                onChange={e => setMobile(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Email Address</label>
              <input
                type="email"
                placeholder="Client's email ID"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Alternate Mobile (Optional)</label>
              <input
                type="tel"
                placeholder="Alternate phone contact"
                maxLength={12}
                value={alternateMobile}
                onChange={e => setAlternateMobile(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* Module 2: Installation Address */}
        <div>
          <div className="flex items-center gap-2 mb-4 text-slate-900 border-b border-slate-100 pb-2">
            <MapPin className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              2. Installation Site Address
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Street Address *</label>
              <input
                type="text"
                placeholder="House no, apartment details, colony name"
                value={address}
                onChange={e => setAddress(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Village</label>
              <input
                type="text"
                placeholder="Village / Town"
                value={village}
                onChange={e => setVillage(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Taluka</label>
              <input
                type="text"
                placeholder="Sub-district / Block"
                value={taluka}
                onChange={e => setTaluka(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">District</label>
              <input
                type="text"
                placeholder="District"
                value={district}
                onChange={e => setDistrict(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Postal PIN Code</label>
              <input
                type="text"
                placeholder="6-digit PIN code"
                maxLength={6}
                value={pin}
                onChange={e => setPin(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Aadhar Card Number</label>
              <input
                type="text"
                placeholder="12-digit Aadhar No"
                maxLength={14}
                value={aadharNo}
                onChange={e => setAadharNo(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">PAN Card Number</label>
              <input
                type="text"
                placeholder="10-character PAN No"
                maxLength={10}
                value={panNo}
                onChange={e => setPanNo(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
              />
            </div>
          </div>
        </div>

        {/* Module 3: Technical Configuration */}
        <div>
          <div className="flex items-center gap-2 mb-4 text-slate-900 border-b border-slate-100 pb-2">
            <Cpu className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              3. Solar System Configuration & Scope
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Customer Type</label>
              <div className="flex gap-4">
                <label className="inline-flex items-center text-xs text-slate-700 font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="customerType"
                    checked={customerType === "Residential"}
                    onChange={() => setCustomerType("Residential")}
                    className="mr-2 text-amber-500 focus:ring-amber-500"
                  />
                  Residential
                </label>
                <label className="inline-flex items-center text-xs text-slate-700 font-medium cursor-pointer">
                  <input
                    type="radio"
                    name="customerType"
                    checked={customerType === "Commercial"}
                    onChange={() => setCustomerType("Commercial")}
                    className="mr-2 text-amber-500 focus:ring-amber-500"
                  />
                  Commercial
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">System Size</label>
              <div className="space-y-2">
                {!isCustomSize ? (
                  <select
                    value={systemSize}
                    onChange={e => setSystemSize(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
                  >
                    {SYSTEM_SIZES.map(sz => (
                      <option key={sz} value={sz}>{sz}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="E.g. 7.5 kW"
                    value={customSizeVal}
                    onChange={e => setCustomSizeVal(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
                  />
                )}
                <label className="inline-flex items-center text-[11px] text-slate-500 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isCustomSize}
                    onChange={e => setIsCustomSize(e.target.checked)}
                    className="mr-1.5 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                  />
                  Enable Custom Manual Entry (kW)
                </label>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Linked Salesperson</label>
              <select
                value={salesPersonId}
                onChange={e => setSalesPersonId(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition animate-none"
              >
                {salesPersons
                  .filter(sp => sp.status !== "locked" || (customerToEdit && customerToEdit.salesPersonId === sp.id))
                  .map(sp => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))
                }
              </select>
            </div>
          </div>
        </div>

        {/* Module 4: Panels & Inverter Inventory Details */}
        <div>
          <div className="flex items-center gap-2 mb-4 text-slate-900 border-b border-slate-100 pb-2">
            <Database className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
              4. Panels & Inverter Serial Inventory Mapping
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Panel Category / Type</label>
              <select
                value={panelType}
                onChange={e => setPanelType(e.target.value as "DCR" | "NON-DCR")}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                <option value="DCR">DCR (Domestic Content Requirement)</option>
                <option value="NON-DCR">NON-DCR (Standard / Import)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Panel Brand</label>
              <select
                value={panelBrand}
                onChange={e => setPanelBrand(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                {PANEL_BRANDS.map(brand => (
                  <option key={brand.name} value={brand.name}>{brand.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Panel Capacity (Watts)</label>
              <select
                value={panelCapacity}
                onChange={e => setPanelCapacity(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                {(PANEL_BRANDS.find(b => b.name === panelBrand)?.capacities || ["580 W"]).map(sz => (
                  <option key={sz} value={sz}>{sz}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Inverter Brand</label>
              <select
                value={inverterBrand}
                onChange={e => setInverterBrand(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                {INVERTER_BRANDS.map(brand => (
                  <option key={brand} value={brand}>{brand}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Inverter Capacity (kW)</label>
              <select
                value={inverterCapacity}
                onChange={e => setInverterCapacity(e.target.value)}
                className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
              >
                {INVERTER_CAPACITIES.map(cap => (
                  <option key={cap} value={cap}>{cap}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5 flex justify-between items-center">
                <span>Panel Serial Number (Stock Allocation)</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleAutoAssignDcrNo}
                    className="text-[10px] text-amber-600 font-semibold hover:underline bg-amber-50 px-2 py-0.5 rounded cursor-pointer"
                  >
                    Auto-Assign
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCustomSerial(!isCustomSerial)}
                    className="text-[10px] text-slate-500 font-semibold hover:underline bg-slate-100 px-2 py-0.5 rounded cursor-pointer"
                  >
                    {isCustomSerial ? "Select from Stock" : "Enter Manually"}
                  </button>
                </div>
              </label>
              
              {!isCustomSerial ? (
                <div className="space-y-1">
                  <select
                    value={inverterSerialNo}
                    onChange={e => setInverterSerialNo(e.target.value)}
                    className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition cursor-pointer"
                  >
                    <option value="">-- Select Available Serial Number --</option>
                    {inverterSerialNo && !filteredSerials.some(s => s.serialNumber === inverterSerialNo) && (
                      <option value={inverterSerialNo}>{inverterSerialNo} (Currently Assigned)</option>
                    )}
                    {filteredSerials.map(s => (
                      <option key={s.id} value={s.serialNumber}>
                        {s.serialNumber}
                      </option>
                    ))}
                  </select>
                  {filteredSerials.length === 0 && (
                    <p className="text-[10px] text-rose-500 font-medium">
                      No matching {panelType} serial numbers available in stock for brand {panelBrand}. Click "Enter Manually" to type one.
                    </p>
                  )}
                </div>
              ) : (
                <input
                  type="text"
                  placeholder="Enter Serial Number manually"
                  value={inverterSerialNo}
                  onChange={e => setInverterSerialNo(e.target.value.trim().toUpperCase())}
                  className="w-full text-xs border border-slate-200 rounded-xl px-3.5 py-2.5 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition uppercase font-mono"
                />
              )}
            </div>
          </div>
        </div>

        {/* Form Actions */}
        <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-semibold rounded-xl shadow transition inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {loading ? "Saving Customer..." : customerToEdit ? "Update Client" : "Register Client"}
          </button>
        </div>
      </form>
    </div>
  );
}
