import React, { useState, useEffect, useRef } from "react";
import { addDoc, deleteDoc, doc, updateDoc, serverTimestamp, getDocs, setDoc, query, orderBy, collection } from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer, CustomerDocument } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { UploadCloud, File, Trash2, Eye, Camera, ShieldCheck, Check, Clock, Plus, ArrowLeft, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { getAccessToken, uploadFileToDrive, deleteFileFromDrive } from "../lib/google-workspace";

interface DocumentUploadViewProps {
  customer: Customer;
  onBack: () => void;
}

export default function DocumentUploadView({ customer, onBack }: DocumentUploadViewProps) {
  const { data: documentsList, loading: documentsLoading } = useSharedCollection<CustomerDocument>(`customers/${customer.id}/documents`);
  const [documents, setDocuments] = useState<CustomerDocument[]>([]);
  const loading = documentsLoading;
  const [uploading, setUploading] = useState(false);
  
  // Separate drag active states for image and pdf
  const [dragActiveImage, setDragActiveImage] = useState(false);
  const [dragActivePdf, setDragActivePdf] = useState(false);

  const [inverterNo, setInverterNo] = useState(customer.inverterSerialNo || "");
  const [savingInverter, setSavingInverter] = useState(false);
  const [inverterSavedStatus, setInverterSavedStatus] = useState(false);

  // Cache to store loaded chunked base64 strings to prevent infinite loop of fetches
  const fetchedChunksRef = useRef<Record<string, string>>({});

  // Custom delete confirmation state
  const [docToDelete, setDocToDelete] = useState<{ id: string; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Separate file input refs for Site Photo (image) and DCR Certificate (pdf)
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let docsList: CustomerDocument[] = [];
    documentsList?.forEach(docItem => {
      // Filter out documents uploaded directly from the Document Vault
      if (docItem.uploadedFrom === "vault") return;
      
      const clonedDoc = { ...docItem };
      // Inject cached dataUrl if already downloaded
      if (clonedDoc.isChunked && fetchedChunksRef.current[clonedDoc.id!]) {
        clonedDoc.dataUrl = fetchedChunksRef.current[clonedDoc.id!];
      }
      docsList.push(clonedDoc);
    });
    setDocuments(docsList);

    // Dynamically load chunks for any documents that are stored as chunked
    const customerId = customer.id;
    docsList.forEach(async (docItem) => {
      if (docItem.isChunked && !docItem.dataUrl && customerId) {
        // Guard against simultaneous fetches for the same document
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
  }, [customer.id, documentsList]);

  // Handle Drag Over for Image
  const handleDragImage = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActiveImage(true);
    } else if (e.type === "dragleave") {
      setDragActiveImage(false);
    }
  };

  // Handle Drag Over for PDF
  const handleDragPdf = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActivePdf(true);
    } else if (e.type === "dragleave") {
      setDragActivePdf(false);
    }
  };

  // Compress image if it is large, converting it to an optimized JPEG to fit in Firestore's 1MB limit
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

          // Calculate aspect ratio preserving dimensions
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
            resolve(event.target?.result as string); // fallback to original base64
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

  // Convert File to Base64 to store in Firestore securely (as a small attachment/image)
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const uploadFiles = async (files: FileList, forcedCategory: "site_photo" | "dcr_pdf") => {
    setUploading(true);
    const path = `customers/${customer.id}/documents`;

    const uploadPromises = Array.from(files).map(async (file) => {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      
      const isImage = ["jpg", "jpeg", "png", "img", "gif", "webp"].includes(ext);
      const isPdf = ext === "pdf";

      // Strict validation based on selected uploader
      if (forcedCategory === "site_photo" && !isImage) {
        toast.error(`This uploader is only for site photo images (JPG, PNG, WEBP, etc.).`);
        return;
      }
      if (forcedCategory === "dcr_pdf" && !isPdf) {
        toast.error(`This uploader is only for DCR certificates in PDF format.`);
        return;
      }

      try {
        let dataUrl = "";
        let finalSize = file.size;

        if (forcedCategory === "site_photo") {
          // Compress the image automatically to JPEG format
          dataUrl = await compressImage(file, 1000, 1000, 0.70);
          
          // Estimate final Base64 byte length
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

                        const token = await getAccessToken();
        const docRef = doc(collection(db, path));
        
        if (!token) {
          throw new Error("Google Drive connection is required. Please sign in to Google in Settings.");
        }
        
        const fileBlob = await (await fetch(dataUrl)).blob();
        const driveData = await uploadFileToDrive(fileBlob, file.name, fileBlob.type, token);
        await setDoc(docRef, {
          name: file.name,
          type: fileBlob.type,
          size: finalSize,
          dataUrl: driveData.webViewLink,
          isChunked: false,
          category: forcedCategory,
          uploadedAt: serverTimestamp(),
          uploadedFrom: "portal",
          isGoogleDrive: true,
          driveFileId: driveData.id
        });
        return true;
      } catch (err: any) {
        console.error("Failed to upload file:", file.name, err);
        toast.error(`Failed to upload ${file.name}: ${err instanceof Error ? err.message : "Unknown error"}`);
        return false;
      }
    });

    try {
      const results = await Promise.all(uploadPromises);
      const successes = results.filter(r => r === true);
      const failures = results.filter(r => r === false);
      
      if (successes.length > 0 && failures.length === 0) {
        toast.success("Document(s) successfully uploaded!");
      } else if (successes.length > 0 && failures.length > 0) {
        toast.error(`Partially successful. ${failures.length} failed.`);
      }
      // If all failed, the individual catch blocks already showed the toast.error
    } catch (err) {
      console.error("Error uploading files:", err);
      toast.error("An error occurred during upload.");
    } finally {
      setUploading(false);
    }
  };

  // Drop File handler for Image
  const handleDropImage = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActiveImage(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await uploadFiles(e.dataTransfer.files, "site_photo");
    }
  };

  // Drop File handler for PDF
  const handleDropPdf = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActivePdf(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await uploadFiles(e.dataTransfer.files, "dcr_pdf");
    }
  };

  // Manual File Select handlers
  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadFiles(e.target.files, "site_photo");
      e.target.value = "";
    }
  };

  const handlePdfChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await uploadFiles(e.target.files, "dcr_pdf");
      e.target.value = "";
    }
  };

  // Delete Document
  const handleDeleteDoc = (docId: string, docName: string) => {
    setDocToDelete({ id: docId, name: docName });
  };

  const handleDeleteConfirm = async () => {
    if (!docToDelete) return;
    
    const docId = docToDelete.id;
    const docName = docToDelete.name;
    const path = `customers/${customer.id}/documents`;

    // Check if it is a Google Drive document
    const docItem = documents.find(d => d.id === docId);

    // Close the modal instantly to make the UI feel fast!
    setDocToDelete(null);

    try {
      if (docItem?.isGoogleDrive && docItem.driveFileId) {
        const token = await getAccessToken();
        if (token) {
          try {
            await deleteFileFromDrive(docItem.driveFileId, token);
          } catch (e) {
            console.warn("Could not delete from Drive:", e);
          }
        }
      }

      // Delete any chunks in the chunks subcollection
      const chunksPath = `customers/${customer.id}/documents/${docId}/chunks`;
      try {
        const chunksSnap = await getDocs(collection(db, chunksPath));
        const deletePromises = chunksSnap.docs.map(chunkDoc => deleteDoc(chunkDoc.ref));
        await Promise.all(deletePromises);
      } catch (chunkErr) {
        console.warn("Error deleting subcollection chunks, proceeding to parent doc deletion:", chunkErr);
      }

      // Now delete the parent document
      await deleteDoc(doc(db, path, docId));
      toast.success("Document deleted");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${path}/${docId}`);
      toast.error("Failed to delete document");
    }
  };

  // Save Inverter Number
  const handleSaveInverterNo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingInverter(true);
    setInverterSavedStatus(false);
    try {
      await updateDoc(doc(db, "customers", customer.id!), {
        inverterSerialNo: inverterNo,
        updatedAt: serverTimestamp()
      });
      setInverterSavedStatus(true);
      setTimeout(() => setInverterSavedStatus(false), 3000);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customer.id}`);
    } finally {
      setSavingInverter(false);
    }
  };

  // Update overall national portal status
  const handleTogglePortalStatus = async () => {
    const nextStatus = customer.nationalPortalStatus === "Pending" ? "Completed" : "Pending";
    try {
      await updateDoc(doc(db, "customers", customer.id!), {
        nationalPortalStatus: nextStatus,
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `customers/${customer.id}`);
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
            <h2 className="text-base font-display font-bold">Document & Portal Upload ({customer.customerNo})</h2>
            <p className="text-xs text-slate-400">Manage site photos, DCR certificates, and National Portal credentials for {customer.name}</p>
          </div>
        </div>

        <button
          onClick={handleTogglePortalStatus}
          className={`text-xs px-3 py-1.5 rounded-lg font-bold border transition cursor-pointer ${
            customer.nationalPortalStatus === "Completed"
              ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
              : "bg-amber-500 text-slate-950 border-amber-400 hover:bg-amber-600"
          }`}
        >
          National Portal: {customer.nationalPortalStatus === "Completed" ? "Completed" : "Pending"}
        </button>
      </div>

      <div className="p-6 space-y-6">
        {/* National Portal parameters */}
        <div className="bg-slate-50 border border-slate-200/60 p-4 rounded-xl">
          <h3 className="text-xs font-semibold text-slate-800 uppercase tracking-wider mb-3">
            Inverter Serial Association
          </h3>
          <form onSubmit={handleSaveInverterNo} className="flex flex-col gap-2">
            <div className="flex gap-3">
              <input
                type="text"
                placeholder="Enter Inverter Serial Number"
                value={inverterNo}
                onChange={e => setInverterNo(e.target.value)}
                className="flex-1 text-xs border border-slate-200 rounded-lg px-3 py-2 bg-white focus:border-amber-500 outline-none transition"
              />
              <button
                type="submit"
                disabled={savingInverter}
                className="bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold px-4 py-2 rounded-lg transition shrink-0 cursor-pointer"
              >
                {savingInverter ? "Saving..." : "Save Inverter No"}
              </button>
            </div>
            {inverterSavedStatus && (
              <p className="text-[10px] text-emerald-600 font-bold flex items-center gap-1 animate-pulse mt-1">
                ✓ Inverter Serial Number saved successfully and updated in database!
              </p>
            )}
          </form>
        </div>

        {/* Drag and drop module */}
        <div className="space-y-4">
          <h3 className="text-xs font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <span>Client Document Attachment Center</span>
            {uploading && (
              <span className="text-[10px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded-full font-bold animate-pulse">
                Uploading...
              </span>
            )}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Box 1: Site Photo (Image) */}
            <div
              onDragEnter={handleDragImage}
              onDragOver={handleDragImage}
              onDragLeave={handleDragImage}
              onDrop={handleDropImage}
              onClick={() => imageInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col justify-center items-center gap-3 ${
                dragActiveImage
                  ? "border-amber-500 bg-amber-500/5"
                  : "border-slate-200 hover:border-amber-400 hover:bg-indigo-50/30"
              }`}
            >
              <input
                ref={imageInputRef}
                type="file"
                multiple
                onChange={handleImageChange}
                className="hidden"
                accept="image/*"
              />
              <div className="h-12 w-12 bg-amber-50 rounded-2xl flex items-center justify-center text-amber-600 shadow-sm border border-amber-100">
                <Camera className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">1. Upload Site Photo</h4>
                <p className="text-[10px] text-slate-500 mt-1">
                  Drag & drop site photo image here, or <span className="text-amber-600 underline font-semibold">browse file</span>
                </p>
                <p className="text-[9px] text-slate-400 mt-1 font-mono">
                  Supports JPG, PNG, WEBP (Auto-Compressed)
                </p>
              </div>
            </div>

            {/* Box 2: DCR Certificate (PDF) */}
            <div
              onDragEnter={handleDragPdf}
              onDragOver={handleDragPdf}
              onDragLeave={handleDragPdf}
              onDrop={handleDropPdf}
              onClick={() => pdfInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col justify-center items-center gap-3 ${
                dragActivePdf
                  ? "border-amber-500 bg-amber-500/5"
                  : "border-slate-200 hover:border-amber-400 hover:bg-indigo-50/30"
              }`}
            >
              <input
                ref={pdfInputRef}
                type="file"
                multiple
                onChange={handlePdfChange}
                className="hidden"
                accept="application/pdf"
              />
              <div className="h-12 w-12 bg-sky-50 rounded-2xl flex items-center justify-center text-sky-600 shadow-sm border border-sky-100">
                <File className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-slate-800">2. Upload DCR PDF</h4>
                <p className="text-[10px] text-slate-500 mt-1">
                  Drag & drop DCR certificate here, or <span className="text-sky-600 underline font-semibold">browse file</span>
                </p>
                <p className="text-[9px] text-slate-400 mt-1 font-mono">
                  Supports PDF format (Max raw size ~730 KB)
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Uploaded Documents List */}
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-slate-800">
            Attached Files ({documents.length})
          </h4>

          {loading ? (
            <div className="text-xs text-slate-400">Loading documents...</div>
          ) : documents.length === 0 ? (
            <div className="text-xs text-slate-400 italic py-4">No documents have been uploaded for this customer yet.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {documents.map(docItem => (
                <div
                  key={docItem.id}
                  className="border border-slate-100 rounded-xl p-3.5 flex items-center justify-between gap-3 shadow-sm bg-slate-50/20 hover:bg-indigo-50/30 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
                      {docItem.category === "site_photo" ? (
                        <Camera className="h-4 w-4" />
                      ) : (
                        <File className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate max-w-[180px]" title={docItem.name}>
                        {docItem.name}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 uppercase tracking-wider font-semibold">
                        {docItem.category.replace("_", " ")} • {(docItem.size / 1024).toFixed(1)} KB
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={docItem.dataUrl}
                      download={docItem.name}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 hover:bg-slate-100 text-slate-500 hover:text-slate-900 rounded-lg transition"
                      title="Download/View File"
                    >
                      <Eye className="h-4 w-4" />
                    </a>
                    <button
                      onClick={() => handleDeleteDoc(docItem.id!, docItem.name)}
                      className="p-1.5 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-lg transition cursor-pointer"
                      title="Delete File"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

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
