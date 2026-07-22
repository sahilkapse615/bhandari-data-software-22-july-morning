import React, { useState, useEffect, useRef, useMemo } from "react";
import { usePagination } from "../hooks/usePagination";
import Pagination from "./Pagination";
import { collection, query, orderBy, addDoc, deleteDoc, doc, serverTimestamp, getDocs, setDoc, getCountFromServer } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer, CustomerDocument } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { formatDate } from "../utils";
import toast from "react-hot-toast";
import { getAccessToken, uploadFileToDrive, deleteFileFromDrive } from "../lib/google-workspace";
import { 
  FolderOpen, 
  Search, 
  UploadCloud, 
  FileText, 
  Image as ImageIcon, 
  Trash2, 
  Download, 
  Eye, 
  X, 
  FileCheck, 
  User, 
  ChevronRight, 
  Layers, 
  Plus,
  Minimize2,
  Maximize2,
  AlertTriangle
} from "lucide-react";

export default function DocumentVaultView() {
  const { data: rawCustomers, loading: customersLoading } = useSharedCollection<Customer>("customers");
  const loading = customersLoading;
  const customers = useMemo(() => {
    return [...(rawCustomers || [])].sort((a, b) => {
      const aVal = a.name || "";
      const bVal = b.name || "";
      return aVal.localeCompare(bVal);
    });
  }, [rawCustomers]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  const { data: rawDocuments, loading: documentsLoading } = useSharedCollection<CustomerDocument>(
    selectedCustomer ? `customers/${selectedCustomer.id}/documents` : "empty_documents"
  );
  
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);
  const loadingDocs = selectedCustomer ? documentsLoading : false;
  const [uploading, setUploading] = useState(false);
  const [customLabel, setCustomLabel] = useState("");
  const [documentCategory, setDocumentCategory] = useState<"site_photo" | "dcr_pdf" | "other">("other");
  
  // Drag and drop state
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fetchedChunksRef = useRef<Record<string, string>>({});

  // Preview lightbox state
  const [previewDoc, setPreviewDoc] = useState<CustomerDocument | null>(null);
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Map to store counts of documents per customer
  const [docCounts, setDocCounts] = useState<Record<string, number>>({});

  // Custom delete confirmation state
  const [docToDelete, setDocToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // PDF blob URL state for inline iframe preview
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (previewDoc && previewDoc.type === "application/pdf" && previewDoc.dataUrl) {
      if (previewDoc.isGoogleDrive && previewDoc.driveFileId) {
        setPdfBlobUrl(`https://drive.google.com/file/d/${previewDoc.driveFileId}/preview`);
        return;
      }
      try {
        const base64Data = previewDoc.dataUrl;
        const parts = base64Data.split(",");
        const contentType = parts[0].split(":")[1].split(";")[0];
        const byteCharacters = atob(parts[1]);
        const byteArrays = [];
        
        for (let offset = 0; offset < byteCharacters.length; offset += 512) {
          const slice = byteCharacters.slice(offset, offset + 512);
          const byteNumbers = new Array(slice.length);
          for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
          }
          const byteArray = new Uint8Array(byteNumbers);
          byteArrays.push(byteArray);
        }
        
        const blob = new Blob(byteArrays, { type: contentType });
        const blobUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(blobUrl);
        
        return () => {
          URL.revokeObjectURL(blobUrl);
          setPdfBlobUrl(null);
        };
      } catch (e) {
        console.error("Error creating Blob URL for PDF:", e);
      }
    } else {
      setPdfBlobUrl(null);
    }
  }, [previewDoc]);

  // Fetch document counts for all customers ONCE instead of onSnapshot loop
  useEffect(() => {
    const fetchCounts = async () => {
      const counts: Record<string, number> = {};
      for (const cust of customers) {
        if (!cust.id) continue;
        try {
          const path = `customers/${cust.id}/documents`;
          const snap = await getCountFromServer(collection(db, path));
          counts[cust.id] = snap.data().count;
        } catch (e) {
          // ignore
        }
      }
      setDocCounts(counts);
    };
    if (customers.length > 0) {
      fetchCounts();
    }
  }, [customers.length]);

  // Load documents of selected customer from shared collection
  useEffect(() => {
    if (!selectedCustomer?.id || !rawDocuments) {
      setDocuments([]);
      return;
    }

    let docsList = [...rawDocuments].sort((a, b) => {
      const timeA = a.uploadedAt?.seconds || 0;
      const timeB = b.uploadedAt?.seconds || 0;
      return timeB - timeA;
    });

    docsList = docsList.map(docItem => {
      if (docItem.isChunked && fetchedChunksRef.current[docItem.id!]) {
        return { ...docItem, dataUrl: fetchedChunksRef.current[docItem.id!] };
      }
      return docItem;
    });

    setDocuments(docsList);

    // Dynamically load chunks for any documents that are stored as chunked
    const customerId = selectedCustomer.id;
    docsList.forEach(async (docItem) => {
      if (docItem.isChunked && !docItem.dataUrl && customerId) {
        if (fetchedChunksRef.current[docItem.id!] === "fetching") return;
        fetchedChunksRef.current[docItem.id!] = "fetching";

        try {
          const chunksPath = `customers/${customerId}/documents/${docItem.id}/chunks`;
          const chunksSnap = await getDocs(query(collection(db, chunksPath), orderBy("index", "asc")));
          let fullDataUrl = "";
          chunksSnap.forEach(chunkDoc => {
            fullDataUrl += chunkDoc.data().chunk || "";
          });
          if (fullDataUrl) {
            fetchedChunksRef.current[docItem.id!] = fullDataUrl;
            setDocuments(prev => prev.map(d => d.id === docItem.id ? { ...d, dataUrl: fullDataUrl } : d));
          } else {
            delete fetchedChunksRef.current[docItem.id!];
          }
        } catch (err) {
          console.error("Error loading chunks for doc:", docItem.id, err);
          delete fetchedChunksRef.current[docItem.id!];
        }
      }
    });
  }, [selectedCustomer?.id, rawDocuments]);

  // Handle Drag Events
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  // Image Compression Utility
  const compressImage = (file: File, maxWidth = 1200, maxHeight = 1200, quality = 0.75): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(event.target?.result as string);
            return;
          }

          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL("image/jpeg", quality);
          resolve(compressedDataUrl);
        };
        img.onerror = err => reject(err);
      };
      reader.onerror = err => reject(err);
    });
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const uploadFiles = async (files: FileList) => {
    if (!selectedCustomer?.id) return;
    setUploading(true);
    const path = `customers/${selectedCustomer.id}/documents`;

    const uploadPromises = Array.from(files).map(async (file, i) => {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const isImage = ["jpg", "jpeg", "png", "img", "gif", "webp"].includes(ext);
      const isPdf = ext === "pdf";

      try {
        let dataUrl = "";
        let finalSize = file.size;

        if (isImage) {
          dataUrl = await compressImage(file, 1000, 1000, 0.70);
          const head = dataUrl.split(",")[0] || "";
          finalSize = Math.round(((dataUrl.length - head.length) * 3) / 4);

          // If still larger than 1MB, try to compress a bit harder as a background optimization,
          // but we will still proceed with the upload regardless of the final size.
          if (finalSize > 1048576) {
            try {
              const compressedHarder = await compressImage(file, 800, 800, 0.45);
              const head2 = compressedHarder.split(",")[0] || "";
              const sizeHarder = Math.round(((compressedHarder.length - head2.length) * 3) / 4);
              if (sizeHarder < finalSize) {
                dataUrl = compressedHarder;
                finalSize = sizeHarder;
              }
            } catch (e) {
              console.warn("Failed harder compression, proceeding with standard compressed image:", e);
            }
          }
        } else {
          dataUrl = await fileToBase64(file);
        }

        // Custom name if specified, otherwise original filename
        let displayName = file.name;
        if (customLabel && customLabel.trim()) {
          displayName = files.length === 1 ? customLabel.trim() : `${customLabel.trim()} (${i + 1})`;
        }

                        const token = await getAccessToken();
        const docRef = doc(collection(db, path));
        
        if (!token) {
          throw new Error("Google Drive connection is required. Please sign in to Google in Settings.");
        }
        
        const fileBlob = await (await fetch(dataUrl)).blob();
        const driveData = await uploadFileToDrive(fileBlob, file.name, fileBlob.type, token);
        await setDoc(docRef, {
          name: displayName,
          type: fileBlob.type,
          size: finalSize,
          dataUrl: driveData.webViewLink,
          isChunked: false,
          category: documentCategory,
          uploadedAt: serverTimestamp(),
          uploadedFrom: "vault",
          isGoogleDrive: true,
          driveFileId: driveData.id
        });
        return true;
      } catch (err: any) {
        console.error("Failed to upload file:", file.name, err);
        toast.error(`Failed to upload ${file.name}: ${err instanceof Error ? err.message : "Unknown error"}`);
      }
    });

    try {
      await Promise.all(uploadPromises);
      toast.success("Document(s) successfully uploaded!");
    } catch (err) {
      console.error("Error uploading files:", err);
      toast.error("An error occurred during upload.");
    } finally {
      setUploading(false);
      setCustomLabel(""); // Reset label
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await uploadFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadFiles(e.target.files);
      e.target.value = "";
    }
  };

  const handleDeleteDoc = (docId: string, docName: string) => {
    setDocToDelete({ id: docId, name: docName });
  };

  const handleDeleteConfirm = async () => {
    if (!selectedCustomer?.id || !docToDelete) return;
    
    const docId = docToDelete.id;
    const docName = docToDelete.name;
    const customerId = selectedCustomer.id;

    // Close the modal instantly to make the UI feel fast!
    setDocToDelete(null);
    if (previewDoc?.id === docId) {
      setPreviewDoc(null);
    }

    try {
      // Delete any chunks in the chunks subcollection
      const chunksPath = `customers/${customerId}/documents/${docId}/chunks`;
      try {
        const chunksSnap = await getDocs(collection(db, chunksPath));
        const deletePromises = chunksSnap.docs.map(chunkDoc => deleteDoc(chunkDoc.ref));
        await Promise.all(deletePromises);
      } catch (chunkErr) {
        console.warn("Error deleting subcollection chunks, proceeding to parent doc deletion:", chunkErr);
      }

      // Now delete the parent document
      await deleteDoc(doc(db, `customers/${customerId}/documents`, docId));
      toast.success(`Document deleted`);
    } catch (err: any) {
      console.error("Failed to delete document:", err);
      toast.error(`Failed to delete "${docName}"`);
    }
  };

  // Filtered customer list
  const filteredCustomers = customers.filter(c => {
    return (
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.customerNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mobile.includes(searchTerm) ||
      c.village.toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  const { currentPage, setCurrentPage, totalPages, currentData: paginatedCustomers } = usePagination(filteredCustomers, 20);

  return (
    <div className="bg-gradient-to-br from-white to-slate-50/50 rounded-2xl border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] shadow-sm p-6 space-y-6 min-h-[calc(100vh-10rem)] flex flex-col">
      {/* Header */}
      <div className="border-b border-slate-100 pb-4">
        <h2 className="text-base font-display font-bold text-slate-900 flex items-center gap-2">
          <FolderOpen className="h-5 w-5 text-amber-500" />
          General Document Vault
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Upload, manage, and view customer documents inline without downloading. Supports images and PDFs up to 1MB.
        </p>
      </div>

      {/* Main Grid View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 flex-1 items-stretch">
        
        {/* Left Column: Customers List (Cols Span 4) */}
        <div className="lg:col-span-4 border border-slate-100 rounded-2xl p-4 bg-slate-50/50 flex flex-col max-h-[600px]">
          <div className="relative mb-3">
            <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search customers..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 bg-white"
            />
          </div>

          <div className="overflow-y-auto flex-1 space-y-1.5 pr-1">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider px-2 mb-1">
              Customers ({filteredCustomers.length})
            </h3>
            {loading ? (
              <div className="text-center py-8 text-xs text-slate-400 animate-pulse">
                Loading customers...
              </div>
            ) : filteredCustomers.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 italic">
                No customers found.
              </div>
            ) : (
              paginatedCustomers.map(cust => {
                const count = docCounts[cust.id || ""] || 0;
                const isSelected = selectedCustomer?.id === cust.id;
                return (
                  <button
                    key={cust.id}
                    onClick={() => {
                      setSelectedCustomer(cust);
                      setPreviewDoc(null);
                    }}
                    className={`w-full text-left p-3 rounded-xl transition-all flex items-center justify-between border ${
                      isSelected
                        ? "bg-amber-500 text-slate-950 border-amber-600 font-semibold shadow-sm"
                        : "bg-white text-slate-700 border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <p className="text-xs font-semibold truncate">{cust.name}</p>
                      <p className={`text-[10px] mt-0.5 ${isSelected ? "text-slate-800" : "text-slate-400"}`}>
                        {cust.customerNo} • {cust.village}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        isSelected 
                          ? "bg-slate-950/20 text-slate-950" 
                          : count > 0 
                            ? "bg-amber-100 text-amber-800 border border-amber-200" 
                            : "bg-slate-100 text-slate-400"
                      }`}>
                        {count} {count === 1 ? "doc" : "docs"}
                      </span>
                      <ChevronRight className={`h-3.5 w-3.5 ${isSelected ? "text-slate-950" : "text-slate-400"}`} />
                    </div>
                  </button>
                );
              })
            )}
          </div>
          <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />

        </div>

        {/* Right Column: Vault Manager (Cols Span 8) */}
        <div className="lg:col-span-8 flex flex-col border border-slate-100 rounded-2xl p-5 bg-white min-h-[450px]">
          {selectedCustomer ? (
            <div className="space-y-6 flex-1 flex flex-col justify-between">
              
              {/* Selected Customer Header Banner */}
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-amber-500 rounded-xl text-slate-950 shadow-sm">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-extrabold text-slate-800">{selectedCustomer.name}</h4>
                    <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                      Client No: {selectedCustomer.customerNo} • Mobile: {selectedCustomer.mobile}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-slate-600 font-bold">
                    System Size: {selectedCustomer.systemSize}
                  </span>
                </div>
              </div>

              {/* Upload Zone & Custom Label Forms */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 border-b border-slate-100 pb-5">
                <div className="md:col-span-4 space-y-3">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Document Title / Label (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Aadhaar Card, Bill"
                      value={customLabel}
                      onChange={e => setCustomLabel(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/15 focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                      Category Tag
                    </label>
                    <div className="flex gap-1.5">
                      {(["other", "site_photo", "dcr_pdf"] as const).map(cat => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setDocumentCategory(cat)}
                          className={`text-[10px] font-bold px-2.5 py-1.5 rounded-lg border flex-1 transition ${
                            documentCategory === cat
                              ? "bg-amber-500/10 text-amber-700 border-amber-300"
                              : "bg-white text-slate-500 border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          {cat === "other" ? "Other" : cat === "site_photo" ? "Photo" : "DCR PDF"}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Upload drag drop panel */}
                <div className="md:col-span-8">
                  <div
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition flex flex-col justify-center items-center h-full min-h-[120px] ${
                      dragActive
                        ? "border-amber-500 bg-amber-500/5 animate-pulse"
                        : "border-slate-200 hover:border-amber-400 hover:bg-indigo-50/30"
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      onChange={handleFileChange}
                      className="hidden"
                      accept="image/*,application/pdf"
                    />
                    <UploadCloud className={`h-8 w-8 text-slate-400 mb-1.5 ${uploading ? "animate-bounce" : ""}`} />
                    <p className="text-[11px] font-bold text-slate-700">
                      {uploading ? (
                        <span className="text-amber-600">Uploading and compressing files...</span>
                      ) : (
                        <>Drag & drop files here, or <span className="text-amber-600 underline">browse</span></>
                      )}
                    </p>
                    <p className="text-[9px] text-slate-400 mt-1">
                      Images (Auto-Compressed) & PDFs (under 730 KB). Max 1MB database limit.
                    </p>
                  </div>
                </div>
              </div>

              {/* Uploaded Documents List Grid */}
              <div className="flex-1 overflow-y-auto max-h-[300px] min-h-[220px]">
                <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-3">
                  Uploaded Vault Documents ({documents.length})
                </h5>

                {loadingDocs ? (
                  <div className="text-center py-12 text-xs text-slate-400 animate-pulse">
                    Retrieving vault documents...
                  </div>
                ) : documents.length === 0 ? (
                  <div className="text-center py-12 border border-dashed border-slate-100 rounded-xl bg-slate-50/40">
                    <FileCheck className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-semibold text-slate-600">No documents found in this vault</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">Upload invoices, approvals, photos, or forms above.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {documents.map(docItem => {
                      const isImage = docItem.type.startsWith("image/") || ["site_photo"].includes(docItem.category);
                      
                      return (
                        <div 
                          key={docItem.id} 
                          className="border border-slate-150 hover:border-slate-300 rounded-xl p-3 bg-white hover:shadow-sm transition-all flex items-center justify-between gap-3 group"
                        >
                          {/* File Type Icon or Mini Thumbnail Thumbnail */}
                          <div className="h-10 w-10 bg-slate-50 rounded-lg overflow-hidden flex items-center justify-center shrink-0 border border-slate-100 relative">
                            {isImage ? (
                              <img 
                                src={docItem.dataUrl} 
                                alt={docItem.name} 
                                className="object-cover h-full w-full"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <FileText className="h-5 w-5 text-sky-600" />
                            )}
                            
                            <span className={`absolute top-0 right-0 text-[7px] font-bold px-1 py-0.5 rounded-bl uppercase ${
                              docItem.category === "site_photo"
                                ? "bg-amber-500 text-slate-950"
                                : docItem.category === "dcr_pdf"
                                  ? "bg-sky-500 text-white"
                                  : "bg-slate-200 text-slate-600"
                            }`}>
                              {docItem.category === "site_photo" ? "IMG" : docItem.category === "dcr_pdf" ? "DCR" : "Vault"}
                            </span>
                          </div>

                          {/* File Details */}
                          <div className="flex-1 min-w-0">
                            <h6 className="text-xs font-bold text-slate-700 truncate" title={docItem.name}>
                              {docItem.name}
                            </h6>
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {(docItem.size / 1024).toFixed(1)} KB • {docItem.uploadedAt ? formatDate(docItem.uploadedAt) : "Just now"}
                            </p>
                          </div>

                          {/* Fast Action Buttons */}
                          <div className="flex items-center gap-1.5 shrink-0 opacity-80 group-hover:opacity-100 transition-opacity">
                            {/* Inline view (WITHOUT DOWNLOAD) */}
                            <button
                              onClick={() => {
                                if (docItem.isGoogleDrive) {
                                  window.open(docItem.dataUrl, "_blank", "noopener,noreferrer");
                                } else {
                                  setPreviewDoc(docItem);
                                  setIsFullScreen(false);
                                }
                              }}
                              className="p-1.5 bg-slate-100 hover:bg-amber-500 hover:text-slate-950 rounded-lg text-slate-500 transition cursor-pointer"
                              title={docItem.isGoogleDrive ? "Open in Google Drive" : "Show Preview"}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            {/* Download */}
                            <a
                              href={docItem.dataUrl}
                              download={docItem.name}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg text-slate-500 transition cursor-pointer"
                              title="Download File"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>

                            {/* Delete */}
                            <button
                              onClick={() => handleDeleteDoc(docItem.id!, docItem.name)}
                              className="p-1.5 bg-slate-100 hover:bg-red-500 hover:text-white rounded-lg text-slate-500 transition cursor-pointer"
                              title="Delete File"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-center items-center text-center p-8 border-2 border-dashed border-slate-100 rounded-2xl bg-slate-50/20">
              <div className="h-14 w-14 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-500 shadow-sm mb-4 border border-amber-100">
                <FolderOpen className="h-7 w-7" />
              </div>
              <h4 className="text-xs font-bold text-slate-700">No Customer Selected</h4>
              <p className="text-[11px] text-slate-400 max-w-sm mt-1">
                Please select a customer from the left-hand panel to view or manage their uploaded documents, photos, and files.
              </p>
            </div>
          )}
        </div>

      </div>

      {/* Lightbox / IN-APP INLINE PREVIEW MODAL WITHOUT DOWNLOAD */}
      {previewDoc && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-all">
          <div className={`bg-white rounded-2xl shadow-2xl flex flex-col overflow-hidden transition-all duration-300 ${
            isFullScreen ? "w-[96vw] h-[96vh]" : "w-full max-w-4xl h-[80vh]"
          }`}>
            {/* Modal Header */}
            <div className="bg-slate-900 px-5 py-4 flex items-center justify-between text-white shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-800 rounded-lg text-amber-500">
                  {previewDoc.type.startsWith("image/") ? (
                    <ImageIcon className="h-4 w-4" />
                  ) : (
                    <FileText className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold truncate pr-4">{previewDoc.name}</h3>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Category: <span className="uppercase text-amber-400 font-semibold">{previewDoc.category}</span> • 
                    Size: {(previewDoc.size / 1024).toFixed(1)} KB • 
                    Type: {previewDoc.type}
                  </p>
                </div>
              </div>

              {/* Header Controls */}
              <div className="flex items-center gap-2">
                {/* Full Screen Toggle */}
                <button
                  onClick={() => setIsFullScreen(!isFullScreen)}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
                  title={isFullScreen ? "Exit Fullscreen" : "Maximize"}
                >
                  {isFullScreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
                </button>

                {/* Direct Download */}
                <a
                  href={previewDoc.dataUrl}
                  download={previewDoc.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition inline-flex items-center gap-1 cursor-pointer text-[10px] font-bold"
                  title="Download File"
                >
                  <Download className="h-4 w-4" />
                </a>

                {/* Close Button */}
                <button
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 bg-slate-800 hover:bg-red-500 hover:text-white rounded-lg text-slate-400 transition cursor-pointer ml-1"
                  title="Close Preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Modal Body / Inline Viewer Area */}
            <div className="flex-1 bg-slate-100 p-6 flex items-center justify-center overflow-auto">
              {previewDoc.type.startsWith("image/") ? (
                <div className="max-w-full max-h-full flex items-center justify-center p-2 rounded-lg bg-white shadow-sm border border-slate-200">
                  <img
                    src={previewDoc.isGoogleDrive ? `https://drive.google.com/thumbnail?id=${previewDoc.driveFileId}&sz=w1200` : previewDoc.dataUrl}
                    alt={previewDoc.name}
                    className="max-h-[60vh] object-contain max-w-full rounded"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : previewDoc.type === "application/pdf" ? (
                <div className="w-full h-full bg-slate-200 rounded-lg border border-slate-300 overflow-hidden relative">
                  {/* Embedded PDF iframe with Blob URL for secure preview */}
                  {previewDoc.isGoogleDrive ? (
                    <div className="flex flex-col items-center justify-center h-full p-4 text-center">
                      <FileText className="h-16 w-16 text-slate-300 mb-4" />
                      <h4 className="text-sm font-bold text-slate-700">Preview Available in Google Drive</h4>
                      <p className="text-xs text-slate-500 mt-1 mb-4 max-w-sm">
                        This document is securely stored in Google Drive. Due to browser security inside the preview sandbox, please open it in a new tab.
                      </p>
                      <a
                        href={previewDoc.dataUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-6 py-2.5 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-xl shadow-sm inline-flex items-center gap-2 transition cursor-pointer"
                      >
                        <FileText className="h-4 w-4" />
                        Open in Google Drive
                      </a>
                    </div>
                  ) : pdfBlobUrl ? (
                    <iframe
                      src={`${pdfBlobUrl}#toolbar=0`}
                      className="w-full h-full rounded border-none bg-white"
                      title={previewDoc.name}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full p-4 text-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mb-2"></div>
                      <p className="text-xs text-slate-500">Preparing secure PDF viewer...</p>
                    </div>
                  )}
                </div>
              ) : (
                // Fallback uploader preview message
                <div className="text-center p-8 bg-white border border-slate-200 rounded-xl shadow-sm max-w-md">
                  <FileText className="h-12 w-12 text-slate-400 mx-auto mb-3" />
                  <h4 className="text-xs font-bold text-slate-700">Preview Unsupported for this type</h4>
                  <p className="text-[10px] text-slate-400 mt-1 mb-4">
                    This file format cannot be parsed directly by your browser inline. Please use the download link below.
                  </p>
                  <a
                    href={previewDoc.dataUrl}
                    download={previewDoc.name}
                  target="_blank"
                  rel="noopener noreferrer"
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Download className="h-4 w-4" />
                    Download to View
                  </a>
                </div>
              )}
            </div>
            
            {/* Modal Footer */}
            <div className="bg-slate-50 px-5 py-3 border-t border-slate-150 flex justify-end shrink-0 text-[10px] text-slate-500 font-mono">
              In-app Secure Sandbox Sandbox • Press ESC or Click (X) to exit
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      {docToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-2xl border border-slate-150 p-6 max-w-sm w-full shadow-2xl space-y-4 animate-in fade-in zoom-in duration-200">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-red-50 text-red-600 rounded-xl">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Delete Document</h3>
                <p className="text-[10px] text-slate-400 font-medium">This action is permanent</p>
              </div>
            </div>
            
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete <span className="font-bold text-slate-800">"{docToDelete.name}"</span>? You cannot undo this action.
            </p>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDocToDelete(null)}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={isDeleting}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5"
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
