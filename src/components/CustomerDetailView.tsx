import React, { useState, useEffect } from "react";
import { getDocs, doc, deleteDoc, updateDoc, collection, query, where } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer, CustomerDocument, SalesPerson } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { ArrowLeft, Printer, MessageSquare, Landmark, HelpCircle, Phone, MapPin, CheckCircle2, Clock, Calendar, FileText, Trash2, Download } from "lucide-react";
import { formatDate } from "../utils";
import { jsPDF } from 'jspdf';
import * as htmlToImage from 'html-to-image';

interface CustomerDetailViewProps {
  customer: Customer;
  salesPersons: SalesPerson[];
  onBack: () => void;
}

export default function CustomerDetailView({ customer, salesPersons, onBack }: CustomerDetailViewProps) {
  const { data: documentsList, loading: loadingDocs } = useSharedCollection<CustomerDocument>(`customers/${customer.id}/documents`);
  const documents = documentsList || [];
  

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDeleteCustomer = async () => {
    if (!customer.id) return;

    // Close the modal instantly and navigate back to list for a super fast feel
    setShowConfirmModal(false);
    onBack();

    try {
      // 1. Release assigned panel stock
      const stockQ = query(collection(db, "stock"), where("assignedCustomerId", "==", customer.id));
      const stockSnap = await getDocs(stockQ);
      for (const stockDoc of stockSnap.docs) {
        await updateDoc(doc(db, "stock", stockDoc.id), {
          status: "Available",
          assignedCustomerId: null,
          assignedCustomerName: null
        });
      }

      // 2. Release assigned inverter stock
      const inverterQ = query(collection(db, "inverters"), where("assignedCustomerId", "==", customer.id));
      const inverterSnap = await getDocs(inverterQ);
      for (const invDoc of inverterSnap.docs) {
        await updateDoc(doc(db, "inverters", invDoc.id), {
          status: "Available",
          assignedCustomerId: null,
          assignedCustomerName: null
        });
      }

      // 3. Delete subcollection "documents"
      const docsPath = `customers/${customer.id}/documents`;
      const docsSnap = await getDocs(collection(db, docsPath));
      for (const docSnap of docsSnap.docs) {
        await deleteDoc(doc(db, docsPath, docSnap.id));
      }

      // 4. Delete the main customer doc
      await deleteDoc(doc(db, "customers", customer.id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `customers/${customer.id}`);
    }
  };



  const getSalesPersonName = (spId: string) => {
    const sp = salesPersons.find(s => s.id === spId);
    return sp ? sp.name : "Unlinked";
  };

  const formatDateTime = (input: any): string => {
    if (!input) return "-";
    let d: Date | null = null;
    if (typeof input === "object" && input !== null) {
      if (typeof input.toDate === "function") {
        try { d = input.toDate(); } catch (e) {}
      } else if (typeof input.seconds === "number") {
        try { d = new Date(input.seconds * 1000); } catch (e) {}
      }
    }
    if (input instanceof Date) {
      d = input;
    }
    if (typeof input === "string") {
      const parsed = Date.parse(input);
      if (!isNaN(parsed)) {
        d = new Date(parsed);
      }
    }
    if (!d) return "-";
    
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12;
    const strTime = `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
    return `${day}/${month}/${year} ${strTime}`;
  };

  const findPaymentDate = (amount: number, type: 'downpayment' | 'firstInstallment' | 'secondInstallment' | 'partPayment', partLabel?: string) => {
    if (!amount) return "-";
    return formatDateTime(customer.updatedAt || customer.createdAt);
  };

  const handleDownloadPDF = async () => {
    const input = document.getElementById('printable-card');
    if (!input) return;
    
    // Create a deep clone to modify for PDF generation without affecting UI
    const clone = input.cloneNode(true) as HTMLElement;
    
    // Add specific PDF styling to the clone
    clone.style.padding = '30px'; // Keep some padding for aesthetic
    clone.style.width = '1200px'; // Wider for higher base resolution
    clone.style.maxWidth = 'none'; // Remove max-width restrictions
    clone.style.backgroundColor = '#ffffff'; // Ensure white background
    clone.style.margin = '0';
    clone.style.boxShadow = 'none';
    clone.style.border = 'none';
    
    // Remove any scrollbars or overflow issues in the clone
    const scrollableElements = clone.querySelectorAll('.overflow-hidden, .overflow-x-auto');
    scrollableElements.forEach(el => {
      (el as HTMLElement).style.overflow = 'visible';
    });

    // Create a temporary container for the clone
    const container = document.createElement('div');
    container.style.position = 'absolute';
    container.style.left = '-9999px';
    container.style.top = '-9999px';
    container.appendChild(clone);
    document.body.appendChild(container);

    try {
      // Use html-to-image which properly supports oklch colors and latest CSS
      const dataUrl = await htmlToImage.toPng(clone, { 
        quality: 1.0, 
        backgroundColor: '#ffffff',
        pixelRatio: 3, // High resolution for crisp text (HD quality)
        skipFonts: false
      });
      
      const pdfWidth = 210; // Standard A4 width in mm
      // Create a temporary jsPDF instance just to get image properties
      const tempPdf = new jsPDF();
      const imgProps = tempPdf.getImageProperties(dataUrl);
      
      // Calculate exact height needed to fit the full width perfectly
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      // Create final PDF with exact dimensions so there is zero white space on sides/bottom
      const pdf = new jsPDF({
        orientation: 'p',
        unit: 'mm',
        format: [pdfWidth, pdfHeight]
      });
      
      // Draw image to fill the exact dimensions
      pdf.addImage(dataUrl, 'PNG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
      
      pdf.save(`Installation_Statement_${customer.customerNo}.pdf`);
    } catch (error) {
      console.error("Error generating PDF", error);
      alert("There was an issue generating the PDF.");
    } finally {
      document.body.removeChild(container);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Generate WhatsApp Redirect Link
  const handleWhatsAppRedirect = () => {
    const cleanPhone = customer.mobile.replace(/[^0-9]/g, "");
    // Default country code to +91 (India) if 10 digits
    const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
    
    const textMessage = `*Solar Software Bhandari - Payment Reminder*\n\n` +
      `Dear *${customer.name}*,\n` +
      `This is a friendly reminder regarding your solar installation payment.\n\n` +
      `*Customer No:* ${customer.customerNo}\n` +
      `*Total Sales Value:* ₹${customer.totalAmount?.toLocaleString() || "0"}\n` +
      `*Amount Paid till date:* ₹${customer.paidAmount?.toLocaleString() || "0"}\n` +
      `*Outstanding Pending Balance:* *₹${customer.pendingAmount?.toLocaleString() || "0"}*\n\n` +
      `Please clear the pending amount as soon as possible.\n` +
      `Thank you,\n` +
      `*Solar Software Bhandari Team*`;

    const encodedText = encodeURIComponent(textMessage);
    const url = `https://wa.me/${formattedPhone}?text=${encodedText}`;
    window.open(url, "_blank");
  };

  return (
    <div className="space-y-6">
      {/* Print suggestion tip */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 no-print">
        <HelpCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-800 leading-normal">
          <span className="font-bold">💡 Print Suggestion:</span> To print this statement flawlessly with all banking & payment ledgers without parent browser framing borders, please open the application in a <span className="font-bold">New Tab</span> (using the icon in the very top-right corner of your screen), and then click the <span className="font-bold">"Print Installation Statement"</span> button below.
        </div>
      </div>

      {/* Top action controls */}
      <div className="flex items-center justify-between bg-gradient-to-br from-white to-sky-50/20 border border-indigo-50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] p-4 rounded-xl shadow-sm no-print">
        <button
          onClick={onBack}
          className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to List
        </button>

        <div className="flex items-center gap-3">
          {/* Delete customer */}
          <button
            onClick={() => setShowConfirmModal(true)}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow"
          >
            {isDeleting ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <Trash2 className="h-4 w-4" />
            )}
            Delete Customer
          </button>

          {/* WhatsApp share */}
          <button
            onClick={handleWhatsAppRedirect}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-emerald-500 hover:bg-emerald-600 rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow"
          >
            <MessageSquare className="h-4 w-4" />
            Share WhatsApp Reminder
          </button>

          {/* Download PDF client card */}
          <button
            onClick={handleDownloadPDF}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            <Download className="h-4 w-4" />
            Download PDF
          </button>

          {/* Print client card */}
          <button
            onClick={handlePrint}
            disabled={isDeleting}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition inline-flex items-center gap-1.5 cursor-pointer shadow"
          >
            <Printer className="h-4 w-4" />
            Print Installation Statement
          </button>
        </div>
      </div>

      {/* Main Client Printable Invoice Card Sheet */}
      <div id="printable-card" className="bg-white rounded-3xl border border-slate-100 shadow-lg p-8 space-y-8 print-card relative">
        
        {/* Colorful visual backdrop accent */}
        <div className="absolute top-0 inset-x-0 h-2 bg-gradient-to-r from-amber-500 via-sky-500 to-amber-500 rounded-t-3xl no-print" />

        {/* Invoice / Receipt Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-slate-100 pb-8 gap-6">
          <div className="flex items-center gap-6">
            <img 
              src="https://raw.githubusercontent.com/sahil752k/solar-biling-software-sumit-bhandari/main/solr%20no%20back.png" 
              alt="Solar Software Bhandari" 
              className="h-24 w-auto object-contain"
              referrerPolicy="no-referrer"
              crossOrigin="anonymous"
            />
            <div>
              <span className="bg-amber-100 text-amber-800 text-xs font-bold px-3 py-1.5 rounded-full uppercase tracking-wider">
                INSTALLATION STATEMENT
              </span>
              <h1 className="text-4xl font-display font-extrabold text-slate-900 tracking-tight mt-3">
                Solar Software Bhandari
              </h1>
              <p className="text-sm text-slate-500 mt-1.5 font-medium">Industrial & Domestic Solar Electrification Integrators</p>
            </div>
          </div>

          <div className="text-left md:text-right">
            <div className="text-sm font-bold text-slate-400 uppercase tracking-wider">Customer Number</div>
            <div className="text-3xl font-mono font-black text-amber-600 mt-1">{customer.customerNo}</div>
            <div className="text-xs text-slate-400 mt-2 font-medium">Generated: {formatDate(customer.createdAt)}</div>
          </div>
        </div>

        {/* Grid: Columns of customer parameters */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-b border-slate-100 pb-8">
          
          {/* Customer info */}
          <div className="space-y-4">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
              <MapPin className="h-4 w-4" />
              Client Parameters
            </h3>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Legal Name</span>
                <span className="font-bold text-slate-950">{customer.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Mobile Phone</span>
                <span className="font-bold text-slate-950">{customer.mobile}</span>
              </div>
              {customer.email && (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-700">Email Address</span>
                  <span className="font-bold text-slate-950">{customer.email}</span>
                </div>
              )}
              {customer.alternateMobile && (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-700">Alternate Phone</span>
                  <span className="font-bold text-slate-950">{customer.alternateMobile}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Installation Address</span>
                <span className="font-bold text-slate-950 text-right max-w-[200px]">{customer.address}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Village / Town</span>
                <span className="font-bold text-slate-950">{customer.village || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Taluka & District</span>
                <span className="font-bold text-slate-950">
                  {customer.taluka || "N/A"} • {customer.district || "N/A"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Aadhar / PAN Card</span>
                <span className="font-mono font-bold text-slate-950">
                  {customer.aadharNo || "-"} / {customer.panNo || "-"}
                </span>
              </div>
            </div>
          </div>

          {/* System Hardware specs */}
          <div className="space-y-4">
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
              <Landmark className="h-4 w-4" />
              Solar Installation Specs
            </h3>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">System Load Size</span>
                <span className="font-bold text-slate-950">{customer.systemSize}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Connection Category</span>
                <span className="font-bold text-slate-950">{customer.customerType}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Panel Brand & Type</span>
                <span className="font-bold text-slate-950">
                  {customer.panelBrand} ({customer.panelType})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Panel Capacity</span>
                <span className="font-bold text-slate-950">{customer.panelCapacity}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Inverter Brand & kW</span>
                <span className="font-bold text-slate-950">
                  {customer.inverterBrand} ({customer.inverterCapacity})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Inverter Serial No</span>
                <span className="font-mono font-bold text-slate-950">{customer.inverterSerialNo || "N/A"}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-semibold text-slate-700">Assigned Salesperson</span>
                <span className="font-bold text-slate-950">{getSalesPersonName(customer.salesPersonId)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Progress Pipeline Section */}
        <div className="space-y-4 border-b border-slate-100 pb-8">
          <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
            Connection Approval Milestones
          </h3>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 rounded-2xl text-center border border-slate-100">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Net Metering (NSE)</div>
              <div className={`mt-2 text-xs font-bold ${customer.nseStatus === "Completed" ? "text-emerald-600" : "text-amber-600"}`}>
                {customer.nseStatus}
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl text-center border border-slate-100">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Site Inspection</div>
              <div className={`mt-2 text-xs font-bold ${customer.inspectionStatus === "Completed" ? "text-emerald-600" : "text-amber-600"}`}>
                {customer.inspectionStatus === "Completed" ? "Completed" : "Pending"}
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl text-center border border-slate-100">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">National Portal</div>
              <div className={`mt-2 text-xs font-bold ${customer.nationalPortalStatus === "Completed" ? "text-emerald-600" : "text-amber-600"}`}>
                {customer.nationalPortalStatus}
              </div>
            </div>

            <div className="p-4 bg-slate-50 rounded-2xl text-center border border-slate-100">
              <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">Govt Subsidy</div>
              <div className={`mt-2 text-xs font-bold ${customer.subsidyStatus === "Disbursed" ? "text-emerald-600" : "text-amber-600"}`}>
                {customer.subsidyStatus}
              </div>
            </div>
          </div>
        </div>

        {/* Financial ledger details */}
        <div className="space-y-6 border-b border-slate-100 pb-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 uppercase tracking-tight flex items-center gap-1.5">
                <Landmark className="h-5 w-5 text-slate-800" />
                Comprehensive Financial Ledger
              </h3>
              <p className="text-xs text-slate-500 mt-1">Itemized funding structures, disbursements, out of pocket and credit balances</p>
            </div>
            <div className="flex gap-2 text-[10px] text-slate-500 font-mono self-start no-print">
              <span className="bg-slate-100 px-2 py-0.5 rounded border border-slate-200 font-bold">RECONCILED ON DEMAND</span>
            </div>
          </div>

          {/* Quick Stats Grid for Print & View */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-900 text-white p-5 rounded-xl flex flex-col justify-between shadow-sm">
              <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">Total Project Cost</span>
              <div className="text-2xl font-black mt-2 font-mono">₹{customer.totalAmount?.toLocaleString() || "0"}</div>
            </div>
            <div className="bg-slate-100 border border-slate-200 text-slate-900 p-5 rounded-xl flex flex-col justify-between shadow-sm">
              <span className="text-xs uppercase font-bold text-slate-500 tracking-wider">Total Received</span>
              <div className="text-2xl font-black mt-2 font-mono text-slate-900">₹{customer.paidAmount?.toLocaleString() || "0"}</div>
            </div>
            <div className="bg-slate-100 border border-slate-200 text-slate-900 p-5 rounded-xl flex flex-col justify-between shadow-sm">
              <span className="text-xs uppercase font-bold text-slate-500 tracking-wider">Total Outstanding</span>
              <div className="text-2xl font-black mt-2 font-mono text-slate-900">₹{customer.pendingAmount?.toLocaleString() || "0"}</div>
            </div>
          </div>

          {/* Detailed Itemized Ledger Table */}
          <div className="border border-slate-300 rounded-xl shadow-sm bg-white overflow-hidden">
            <table className="w-full text-left border-collapse text-base">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-extrabold border-b border-slate-300 uppercase tracking-wider text-sm">
                  <th className="py-4 px-4">Component Head</th>
                  <th className="py-4 px-4">Mode / Provider</th>
                  <th className="py-4 px-4 text-right">Contracted Amount</th>
                  <th className="py-4 px-4 text-right">Received Amount</th>
                  <th className="py-4 px-4 text-right">Dues Outstanding</th>
                  <th className="py-4 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-900">
                {/* Cash Downpayment row */}
                <tr className="hover:bg-slate-50">
                  <td className="py-4 px-4 font-bold text-slate-950">Cash Downpayment</td>
                  <td className="py-4 px-4 text-slate-800 font-medium text-sm">Cash / Direct Bank</td>
                  <td className="py-4 px-4 text-right font-mono font-bold text-slate-900">₹{(customer.downpayment || 0).toLocaleString()}</td>
                  <td className="py-4 px-4 text-right font-mono font-black text-slate-900">₹{(customer.downpayment || 0).toLocaleString()}</td>
                  <td className="py-4 px-4 text-right font-mono font-medium text-slate-400">₹0</td>
                  <td className="py-4 px-4 text-right text-slate-600 font-mono text-sm font-semibold">{findPaymentDate(customer.downpayment || 0, 'downpayment')}</td>
                </tr>

                {/* Additional or Other Part payments */}
                {customer.otherPartPayments && customer.otherPartPayments.length > 0 ? (
                  customer.otherPartPayments.map((p, idx) => {
                    if (!p.amount) return null;
                    return (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-4 px-4 font-bold text-slate-950">
                          Part Payment ({p.label || `Part Payment ${idx + 1}`})
                        </td>
                        <td className="py-4 px-4 text-slate-800 font-medium text-sm">Cash / Online Transfer</td>
                        <td className="py-4 px-4 text-right font-mono font-bold text-slate-900">₹{p.amount.toLocaleString()}</td>
                        <td className="py-4 px-4 text-right font-mono font-black text-slate-900">₹{p.amount.toLocaleString()}</td>
                        <td className="py-4 px-4 text-right font-mono font-medium text-slate-400">₹0</td>
                        <td className="py-4 px-4 text-right text-slate-600 font-mono text-sm font-semibold">{findPaymentDate(p.amount, 'partPayment', p.label || `Part Payment ${idx + 1}`)}</td>
                      </tr>
                    );
                  })
                ) : customer.additionalPayment ? (
                  <tr className="hover:bg-slate-50">
                    <td className="py-4 px-4 font-bold text-slate-950">Direct Part Payment</td>
                    <td className="py-4 px-4 text-slate-800 font-medium text-sm">Cash / Online Transfer</td>
                    <td className="py-4 px-4 text-right font-mono font-bold text-slate-900">₹{customer.additionalPayment.toLocaleString()}</td>
                    <td className="py-4 px-4 text-right font-mono font-black text-slate-900">₹{customer.additionalPayment.toLocaleString()}</td>
                    <td className="py-4 px-4 text-right font-mono font-medium text-slate-400">₹0</td>
                    <td className="py-4 px-4 text-right text-slate-600 font-mono text-sm font-semibold">{findPaymentDate(customer.additionalPayment, 'partPayment', 'Part Payment')}</td>
                  </tr>
                ) : null}

                {/* Bank Loan Row */}
                {customer.bankLoan && customer.bankLoan.loanAmount > 0 ? (
                  <>
                    {/* Main Loan Row */}
                    <tr className="bg-slate-50 hover:bg-slate-100/50">
                      <td className="py-4 px-4 font-black text-slate-900 flex items-center gap-2">
                        <Landmark className="h-5 w-5 text-slate-700 shrink-0" />
                        Financed Bank Loan ({customer.bankLoan.bankName})
                      </td>
                      <td className="py-4 px-4 font-bold uppercase text-sm text-slate-700 tracking-wide">
                        {customer.bankLoan.paymentMode || "Bank Loan"}
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-black text-slate-900">
                        ₹{customer.bankLoan.loanAmount.toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-black text-slate-900">
                        ₹{((Number(customer.bankLoan.firstInstallment) || 0) + (Number(customer.bankLoan.secondInstallment) || 0)).toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-right font-mono font-black text-slate-900">
                        ₹{Math.max(0, customer.bankLoan.loanAmount - ((Number(customer.bankLoan.firstInstallment) || 0) + (Number(customer.bankLoan.secondInstallment) || 0))).toLocaleString()}
                      </td>
                      <td className="py-4 px-4 text-right text-slate-500 font-mono font-bold text-sm">-</td>
                    </tr>
                    {/* Sub Row 1st Release */}
                    {(Number(customer.bankLoan.firstInstallment) || 0) > 0 && (
                      <tr className="text-sm bg-slate-50">
                        <td className="py-3 px-8 text-slate-800 font-semibold flex items-center gap-2">
                          <span className="text-slate-400 font-black">↳</span> 1st Installment Release
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">Direct Bank Disbursal</td>
                        <td className="py-3 px-4 text-right text-slate-400 font-mono">-</td>
                        <td className="py-3 px-4 text-right text-slate-900 font-mono font-black">
                          ₹{(Number(customer.bankLoan.firstInstallment) || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-400 font-mono">-</td>
                        <td className="py-3 px-4 text-right text-slate-600 font-mono text-xs font-bold">{findPaymentDate(Number(customer.bankLoan.firstInstallment) || 0, 'firstInstallment')}</td>
                      </tr>
                    )}
                    {/* Sub Row 2nd Release */}
                    {(Number(customer.bankLoan.secondInstallment) || 0) > 0 && (
                      <tr className="text-sm bg-slate-50">
                        <td className="py-3 px-8 text-slate-800 font-semibold flex items-center gap-2">
                          <span className="text-slate-400 font-black">↳</span> 2nd Installment Release
                        </td>
                        <td className="py-3 px-4 text-slate-700 font-medium">Direct Bank Disbursal</td>
                        <td className="py-3 px-4 text-right text-slate-400 font-mono">-</td>
                        <td className="py-3 px-4 text-right text-slate-900 font-mono font-black">
                          ₹{(Number(customer.bankLoan.secondInstallment) || 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right text-slate-400 font-mono">-</td>
                        <td className="py-3 px-4 text-right text-slate-600 font-mono text-xs font-bold">{findPaymentDate(Number(customer.bankLoan.secondInstallment) || 0, 'secondInstallment')}</td>
                      </tr>
                    )}
                  </>
                ) : (
                  <tr className="font-medium text-slate-600 bg-slate-50 text-sm">
                    <td className="py-4 px-4" colSpan={6}>
                      ℹ️ No bank loan registered for this client. 100% Self-Funded project installation.
                    </td>
                  </tr>
                )}

                {/* Outstanding Personal Balance Row */}
                {(() => {
                  const lAmt = customer.bankLoan?.loanAmount || 0;
                  const dPay = customer.downpayment || 0;
                  const otherPaymentsTotal = customer.otherPartPayments?.reduce((sum, item) => sum + (Number(item.amount) || 0), 0) || customer.additionalPayment || 0;
                  const personalAgreed = Math.max(0, customer.totalAmount - lAmt);
                  const personalPaid = dPay + otherPaymentsTotal;
                  const personalPending = Math.max(0, personalAgreed - personalPaid);

                  if (personalPending > 0) {
                    return (
                      <tr className="bg-slate-100">
                        <td className="py-4 px-4 font-black text-slate-900">Direct Client Outstanding Dues</td>
                        <td className="py-4 px-4 text-slate-800 font-bold text-sm">Self Out of Pocket</td>
                        <td className="py-4 px-4 text-right font-mono font-bold text-slate-900">₹{personalAgreed.toLocaleString()}</td>
                        <td className="py-4 px-4 text-right font-mono font-bold text-slate-900">₹{personalPaid.toLocaleString()}</td>
                        <td className="py-4 px-4 text-right font-mono font-black text-slate-900">₹{personalPending.toLocaleString()}</td>
                        <td className="py-4 px-4 text-right text-slate-500 font-mono text-sm font-bold">-</td>
                      </tr>
                    );
                  }
                  return null;
                })()}

                {/* Total Summary Row */}
                <tr className="bg-slate-900 text-white font-black text-base border-t-4 border-slate-900">
                  <td className="py-5 px-4 uppercase text-sm tracking-wider">Reconciliation Grand Totals</td>
                  <td className="py-5 px-4 font-mono text-sm text-slate-300 tracking-wider">FULL LEDGER</td>
                  <td className="py-5 px-4 text-right font-mono text-white">₹{(customer.totalAmount || 0).toLocaleString()}</td>
                  <td className="py-5 px-4 text-right font-mono text-white">₹{(customer.paidAmount || 0).toLocaleString()}</td>
                  <td className="py-5 px-4 text-right font-mono text-white">₹{(customer.pendingAmount || 0).toLocaleString()}</td>
                  <td className="py-5 px-4 text-right font-mono text-slate-400 text-xs">Updated: {formatDateTime(customer.updatedAt || customer.createdAt)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Attached Document Summary */}
        <div className="space-y-3">
          <h3 className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
            Verified Customer Files List
          </h3>

          {loadingDocs ? (
            <div className="text-xs text-slate-400">Loading document verification lists...</div>
          ) : documents.length === 0 ? (
            <div className="text-xs text-slate-400 italic">No files uploaded to the National Portal or document module yet.</div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {documents.map(doc => (
                <div key={doc.id} className="border border-slate-100 rounded-xl p-3 bg-slate-50/40 text-xs">
                  <div className="font-semibold text-slate-800 truncate" title={doc.name}>{doc.name}</div>
                  <div className="text-[9px] text-slate-400 uppercase font-bold mt-1 tracking-wider">{doc.category}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer info for print */}
        <div className="mt-8 pt-6 border-t border-slate-100 flex justify-between text-[10px] text-slate-400 font-mono">
          <span>REAL-TIME ERP PERSISTED ON CLOUD FIRESTORE</span>
          <span>SOLAR SOFTWARE BHANDARI CO.</span>
        </div>
      </div>

      {/* Elegant Custom Deletion Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in no-print">
          <div className="bg-white rounded-2xl max-w-md w-full border border-slate-100 shadow-2xl p-6 space-y-5 animate-scale-up">
            <div className="flex items-start gap-3 text-rose-600">
              <div className="p-2.5 bg-rose-50 rounded-xl shrink-0">
                <Trash2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Client Installation?</h3>
                <p className="text-xs text-slate-500 mt-1">
                  You are about to delete <span className="font-bold text-slate-800">"{customer.name}"</span> ({customer.customerNo}).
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
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition cursor-pointer"
              >
                No, Keep Client
              </button>
              <button
                type="button"
                onClick={handleDeleteCustomer}
                disabled={isDeleting}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 active:bg-rose-800 rounded-xl transition cursor-pointer shadow flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isDeleting ? (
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
