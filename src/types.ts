export interface BankLoanInfo {
  bankName: string;
  loanAmount: number;
  firstInstallment: number;
  secondInstallment: number;
  paymentMode: "cash" | "online";
}

export interface Customer {
  id?: string;
  customerNo: string;
  name: string;
  mobile: string;
  email?: string;
  alternateMobile?: string;
  address: string;
  village: string;
  taluka: string;
  district: string;
  pin: string;
  aadharNo: string;
  panNo: string;
  customerType: "Residential" | "Commercial";
  systemSize: string; // e.g., "2 kW", "3 kW", "5 kW", "10 kW", or custom
  salesPersonId: string;
  panelType: "DCR" | "NON-DCR";
  panelBrand: string;
  panelCapacity: string;
  inverterBrand: string;
  inverterSerialNo: string;
  inverterCapacity: string;
  
  // Workflow Statuses
  nseStatus: "Pending" | "Completed";
  inspectionStatus: "Pending" | "Completed";
  nationalPortalStatus: "Pending" | "Completed";
  subsidyStatus: "Redeem" | "Subsidy pending" | "Disbursed";

  // Financial Info
  bankLoan: BankLoanInfo;
  downpayment: number;
  additionalPayment?: number;
  otherPartPayments?: { amount: number; label?: string }[];
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;

  createdAt?: any;
  updatedAt?: any;
}

export interface SalesPerson {
  id?: string;
  name: string;
  status: "active" | "locked";
  createdAt?: any;
}

export interface StockItem {
  id?: string;
  panelType: "DCR" | "NON-DCR";
  serialNumber: string;
  brand: string;
  capacity: string;
  pdfUrl?: string;
  pdfName?: string;
  date?: string;
  assignedCustomerId?: string | null;
  assignedCustomerName?: string | null;
  status: "Available" | "Assigned";
  createdAt?: any;
}

export interface CustomerDocument {
  id?: string;
  name: string;
  type: string;
  size: number;
  dataUrl: string; // Base64 string or Object URL
  category: "site_photo" | "dcr_pdf" | "other";
  isChunked?: boolean;
  chunkCount?: number;
  uploadedAt?: any;
  isGoogleDrive?: boolean;
  driveFileId?: string;
}

export interface AppUser {
  username: string;
  role: string;
  pass: string;
}

