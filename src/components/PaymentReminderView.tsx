import React, { useState, useEffect, useRef, useMemo } from "react";
import { db, handleFirestoreError, OperationType } from "../firebase";
import { Customer } from "../types";
import { useSharedCollection } from "../hooks/useSharedCollection";
import { MessageSquare, Download, Sparkles, Search, Coins, ArrowRight, X, Layout, RefreshCw, Landmark, Copy, Check } from "lucide-react";

export default function PaymentReminderView() {
  const { data: rawCustomers, loading } = useSharedCollection<Customer>("customers");

  // Local sorting
  const customers = useMemo(() => {
    return [...rawCustomers].sort((a, b) => {
      const aVal = a.pendingAmount || 0;
      const bVal = b.pendingAmount || 0;
      return bVal - aVal;
    });
  }, [rawCustomers]);

  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  // Template Customization fields
  const [companyName, setCompanyName] = useState("RS Bhandari Solar Energy Solution");
  const [reminderNote, setReminderNote] = useState("Friendly reminder to clear your outstanding solar balance.");
  const [contactNo, setContactNo] = useState("+91 99750 00000");

  const [language, setLanguage] = useState<"English" | "Hindi" | "Marathi">("English");

  // Automatically update the message and client phone number when a customer or language is selected
  useEffect(() => {
    if (selectedCustomer) {
      const pendingText = selectedCustomer.pendingAmount ? `₹${selectedCustomer.pendingAmount.toLocaleString()}` : "₹0";
      if (language === "English") {
        setReminderNote(`Dear ${selectedCustomer.name},\nThis is a friendly reminder that your payment of ${pendingText}\nis still pending.`);
      } else if (language === "Hindi") {
        setReminderNote(`प्रिय ${selectedCustomer.name},\nयह एक विनम्र अनुस्मारक है कि आपका ${pendingText} का भुगतान\nअभी भी लंबित है।`);
      } else {
        setReminderNote(`प्रिय ${selectedCustomer.name},\nहे एक नम्र स्मरणपत्र आहे की तुमचे ${pendingText} चे पेमेंट\nअद्याप प्रलंबित आहे.`);
      }
      setContactNo(selectedCustomer.mobile || "");
    }
  }, [selectedCustomer, language]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dragImgSrc, setDragImgSrc] = useState<string>("");
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [copySuccess, setCopySuccess] = useState<boolean>(false);



  // Filter customers with outstanding balances
  const filteredCustomers = customers.filter(c => {
    const isPending = (c.pendingAmount || 0) > 0;
    const matchSearch = 
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.customerNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.mobile.includes(searchTerm);
    return isPending && matchSearch;
  });

  // Re-draw Canvas poster whenever dependencies change
  useEffect(() => {
    if (!selectedCustomer || !canvasRef.current) return;
    drawReminderPoster();
    // Convert canvas to a real image on drawing completion to allow drag & drop
    const canvas = canvasRef.current;
    if (canvas) {
      try {
        canvas.toBlob((blob) => {
          if (blob) {
            // Clean up previous blob URL if any to prevent memory leak
            setDragImgSrc(prev => {
              if (prev && prev.startsWith("blob:")) {
                URL.revokeObjectURL(prev);
              }
              return URL.createObjectURL(blob);
            });
            setImageBlob(blob);
          }
        }, "image/png", 1.0);
      } catch (err) {
        console.error("Failed to generate blob image source", err);
        // Fallback to data URL
        try {
          const dataUrl = canvas.toDataURL("image/png");
          setDragImgSrc(dataUrl);
        } catch (e) {
          console.error("Fallback to dataURL failed", e);
        }
      }
    }
  }, [selectedCustomer, companyName, reminderNote, contactNo, language]);

  // Clean up object URL when component unmounts
  useEffect(() => {
    return () => {
      if (dragImgSrc && dragImgSrc.startsWith("blob:")) {
        URL.revokeObjectURL(dragImgSrc);
      }
    };
  }, []);

  // Render high-density payment poster onto HTML5 Canvas
  const drawReminderPoster = () => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedCustomer) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Helper functions for vector icons
    const drawPhone = (x: number, y: number) => {
      ctx.fillStyle = "#121212";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - 6, y - 9, 12, 18, 3);
      else ctx.rect(x - 6, y - 9, 12, 18);
      ctx.fill();
      
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(x - 4, y - 7, 8, 12);
      
      ctx.fillStyle = "#121212";
      ctx.beginPath();
      ctx.arc(x, y + 7, 1, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawMail = (x: number, y: number) => {
      ctx.fillStyle = "#121212";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - 9, y - 6, 18, 12, 2);
      else ctx.rect(x - 9, y - 6, 18, 12);
      ctx.fill();
      
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 5);
      ctx.lineTo(x, y + 1);
      ctx.lineTo(x + 8, y - 5);
      ctx.stroke();
    };

    const drawMapPin = (x: number, y: number) => {
      ctx.fillStyle = "#121212";
      ctx.beginPath();
      ctx.arc(x, y - 4, 6, 0, Math.PI * 2);
      ctx.fill();
      
      ctx.beginPath();
      ctx.moveTo(x - 6, y - 4);
      ctx.lineTo(x, y + 8);
      ctx.lineTo(x + 6, y - 4);
      ctx.closePath();
      ctx.fill();
      
      ctx.fillStyle = "#fbbf24";
      ctx.beginPath();
      ctx.arc(x, y - 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    };

    // Set dimensions for ultra-high-definition 3x rendering (2400x2400 pixels)
    const width = 800;
    const height = 800;
    const scaleFactor = 3;
    canvas.width = width * scaleFactor;
    canvas.height = height * scaleFactor;

    // Scale context so we can keep the exact same 800x800 logical layout coordinates but render at absolute HD
    ctx.scale(scaleFactor, scaleFactor);

    // 1. Draw elegant background gradient
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "#111111");
    grad.addColorStop(1, "#191919");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Elegant subtle background circles
    ctx.strokeStyle = "rgba(251, 191, 36, 0.02)";
    ctx.lineWidth = 40;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 350, 0, Math.PI * 2);
    ctx.stroke();

    // 2. Main Border Frame Accent (Exact gold border)
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, width - 36, height - 36);

    // 3. Header Section (RS BHANDARI SOLAR ENERGY SOLUTION)
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 26px 'Inter', system-ui, sans-serif";
    ctx.textAlign = "center";
    try {
      (ctx as any).letterSpacing = "1.5px";
    } catch (e) {}
    ctx.fillText(companyName.toUpperCase(), width / 2, 85);
    try {
      (ctx as any).letterSpacing = "0px";
    } catch (e) {}

    // Glowing golden light flare under the brand header
    const glowGrad = ctx.createLinearGradient(width / 2 - 150, 0, width / 2 + 150, 0);
    glowGrad.addColorStop(0, "rgba(251, 191, 36, 0)");
    glowGrad.addColorStop(0.5, "rgba(251, 191, 36, 1)");
    glowGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.strokeStyle = glowGrad;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 150, 110);
    ctx.lineTo(width / 2 + 150, 110);
    ctx.stroke();

    // 4. Large glowing PAYMENT REMINDER Title
    ctx.font = "900 56px 'Inter', system-ui, sans-serif";
    const word1 = language === "English" ? "PAYMENT" : language === "Hindi" ? "भुगतान" : "पेमेंट";
    const word2 = language === "English" ? "REMINDER" : language === "Hindi" ? "रिमाइंडर" : "स्मरणपत्र";
    const space = " ";
    const w1 = ctx.measureText(word1).width;
    const ws = ctx.measureText(space).width;
    const w2 = ctx.measureText(word2).width;
    const totalW = w1 + ws + w2;
    const startX = (width - totalW) / 2;
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(word1, startX, 185);
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(word2, startX + w1 + ws, 185);

    // Separator below title (Fine line with centered dot)
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 110, 225);
    ctx.lineTo(width / 2 + 110, 225);
    ctx.stroke();
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(width / 2, 225, 5, 0, Math.PI * 2);
    ctx.fill();

    // 5. Main Body Description Note
    ctx.textAlign = "center";
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "500 20px 'Inter', sans-serif";
    
    // Split by newline to respect layout constraints
    const lines = reminderNote.split("\n");
    let noteY = 270;
    
    lines.forEach(textLine => {
      const words = textLine.split(" ");
      let currentLine = "";
      const wrapW = width - 160;
      
      for (let n = 0; n < words.length; n++) {
        let testLine = currentLine + words[n] + " ";
        let metrics = ctx.measureText(testLine);
        if (metrics.width > wrapW && n > 0) {
          ctx.fillText(currentLine, width / 2, noteY);
          currentLine = words[n] + " ";
          noteY += 28;
        } else {
          currentLine = testLine;
        }
      }
      ctx.fillText(currentLine, width / 2, noteY);
      noteY += 30;
    });

    // 6. Client Metadata Card Container (Customer Name | Consumer Number)
    const cardX = 105;
    const cardY = 370;
    const cardW = 590;
    const cardH = 100;

    ctx.fillStyle = "rgba(18, 18, 18, 0.4)";
    ctx.strokeStyle = "rgba(251, 191, 36, 0.4)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cardX, cardY, cardW, cardH, 16);
    else ctx.rect(cardX, cardY, cardW, cardH);
    ctx.fill();
    ctx.stroke();

    // Center divider inside box
    ctx.strokeStyle = "rgba(251, 191, 36, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2, cardY + 20);
    ctx.lineTo(width / 2, cardY + 80);
    ctx.stroke();

    // Left Column: Customer Name
    const uX = cardX + 45;
    const uY = cardY + 50;
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(uX, uY, 24, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = "#121212";
    ctx.beginPath();
    ctx.arc(uX, uY - 5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(uX, uY + 14, 11, Math.PI, 0, false);
    ctx.fill();

    const labelName = language === "English" ? "CUSTOMER NAME" : language === "Hindi" ? "ग्राहक का नाम" : "ग्राहकाचे नाव";
    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 11.5px 'Inter', sans-serif";
    ctx.fillText(labelName, cardX + 85, cardY + 40);
    
    ctx.fillStyle = "#fbbf24";
    ctx.font = "800 19px 'Inter', sans-serif";
    ctx.fillText(selectedCustomer.name.toLowerCase(), cardX + 85, cardY + 68);

    // Right Column: Consumer Number
    const iX = width / 2 + 45;
    const iY = cardY + 50;
    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(iX, iY, 24, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = "#121212";
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(iX - 10, iY - 8, 20, 16, 3);
    else ctx.rect(iX - 10, iY - 8, 20, 16);
    ctx.fill();
    
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(iX - 7, iY - 5, 5, 5);
    
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(iX, iY - 4);
    ctx.lineTo(iX + 6, iY - 4);
    ctx.moveTo(iX, iY);
    ctx.lineTo(iX + 6, iY);
    ctx.moveTo(iX - 7, iY + 3);
    ctx.lineTo(iX + 6, iY + 3);
    ctx.stroke();

    const labelNo = language === "English" ? "CONSUMER NUMBER" : language === "Hindi" ? "उपभोक्ता संख्या" : "ग्राहक क्रमांक";
    ctx.textAlign = "left";
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 11.5px 'Inter', sans-serif";
    ctx.fillText(labelNo, width / 2 + 85, cardY + 40);
    
    ctx.fillStyle = "#fbbf24";
    ctx.font = "800 19px 'Inter', sans-serif";
    ctx.fillText(selectedCustomer.customerNo, width / 2 + 85, cardY + 68);

    // 7. Outstanding Amount Header/Dividers
    const labelAmt = language === "English" ? "OUTSTANDING AMOUNT" : language === "Hindi" ? "बकाया राशि" : "थकीत रक्कम";
    ctx.font = "800 13px 'Inter', sans-serif";
    try {
      (ctx as any).letterSpacing = "1.5px";
    } catch (e) {}
    const labelW = ctx.measureText(labelAmt).width;
    
    ctx.strokeStyle = "rgba(251, 191, 36, 0.4)";
    ctx.lineWidth = 1.5;
    
    ctx.beginPath();
    ctx.moveTo(105, 515);
    ctx.lineTo(width / 2 - labelW / 2 - 15, 515);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(width / 2 + labelW / 2 + 15, 515);
    ctx.lineTo(width - 105, 515);
    ctx.stroke();
    
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(labelAmt, width / 2, 519);
    try {
      (ctx as any).letterSpacing = "0px";
    } catch (e) {}

    // 8. Large Pending Amount Display
    ctx.fillStyle = "#fbbf24";
    ctx.font = "900 96px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`₹${(selectedCustomer.pendingAmount || 0).toLocaleString()}`, width / 2, 610);

    // Subtle yellow glow accent line below massive amount
    const amtGlow = ctx.createLinearGradient(width / 2 - 100, 0, width / 2 + 100, 0);
    amtGlow.addColorStop(0, "rgba(251, 191, 36, 0)");
    amtGlow.addColorStop(0.5, "rgba(251, 191, 36, 0.8)");
    amtGlow.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.strokeStyle = amtGlow;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 100, 630);
    ctx.lineTo(width / 2 + 100, 630);
    ctx.stroke();

    // 9. Call to Action Card Box
    const bBoxX = 105;
    const bBoxY = 655;
    const bBoxW = 590;
    const bBoxH = 80;

    ctx.fillStyle = "rgba(18, 18, 18, 0.4)";
    ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bBoxX, bBoxY, bBoxW, bBoxH, 16);
    else ctx.rect(bBoxX, bBoxY, bBoxW, bBoxH);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.beginPath();
    ctx.arc(bBoxX + 40, bBoxY + 40, 20, 0, Math.PI * 2);
    ctx.fill();
    
    ctx.fillStyle = "#121212";
    ctx.font = "900 18px 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("₹", bBoxX + 40, bBoxY + 46);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "500 11.5px 'Inter', sans-serif";
    const line1 = language === "English" 
      ? "Please clear the outstanding amount at the earliest to avoid any inconvenience."
      : language === "Hindi" 
      ? "किसी भी असुविधा से बचने के लिए कृपया जल्द से जल्द बकाया राशि का भुगतान करें।"
      : "कृपया कोणतीही गैरसोय टाळण्यासाठी लवकरात लवकर थकीत रक्कमेचा भरणा करावा.";
    
    const line2 = language === "English" 
      ? "Thank you for your cooperation!"
      : language === "Hindi" 
      ? "आपके सहयोग के लिए धन्यवाद!"
      : "आपल्या सहकार्याबद्दल धन्यवाद!";
      
    ctx.fillText(line1, bBoxX + 75, bBoxY + 34);
    
    ctx.fillStyle = "#fbbf24";
    ctx.font = "italic bold 11.5px 'Inter', sans-serif";
    ctx.fillText(line2, bBoxX + 75, bBoxY + 54);

    // 10. Bottom Solid Bar
    ctx.fillStyle = "#fbbf24";
    ctx.fillRect(0, 752, width, 48);

    ctx.strokeStyle = "rgba(18, 18, 18, 0.15)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(266, 758);
    ctx.lineTo(266, 794);
    ctx.moveTo(533, 758);
    ctx.lineTo(533, 794);
    ctx.stroke();

    // Column 1 Centering
    const col1Text = contactNo;
    ctx.font = "bold 12px 'Inter', sans-serif";
    const col1TextW = ctx.measureText(col1Text).width;
    const col1TotalW = 15 + 8 + col1TextW; // icon + gap + text
    const col1StartX = 133 - col1TotalW / 2;
    drawPhone(col1StartX + 6, 776);
    ctx.fillStyle = "#121212";
    ctx.textAlign = "left";
    ctx.fillText(col1Text, col1StartX + 20, 780);

    // Column 2 Centering
    const col2Text = "rsbhandarisolar@gmail.com";
    const col2TextW = ctx.measureText(col2Text).width;
    const col2TotalW = 18 + 8 + col2TextW;
    const col2StartX = 400 - col2TotalW / 2;
    drawMail(col2StartX + 9, 776);
    ctx.fillStyle = "#121212";
    ctx.textAlign = "left";
    ctx.fillText(col2Text, col2StartX + 24, 780);

    // Column 3 Centering
    const col3Text = "Washim, Maharashtra - 444505";
    const col3TextW = ctx.measureText(col3Text).width;
    const col3TotalW = 12 + 8 + col3TextW;
    const col3StartX = 666 - col3TotalW / 2;
    drawMapPin(col3StartX + 6, 776);
    ctx.fillStyle = "#121212";
    ctx.textAlign = "left";
    ctx.fillText(col3Text, col3StartX + 20, 780);
  };

  // Convert canvas to image and trigger download
  const handleDownloadImage = () => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedCustomer) return;
    
    const dataUrl = canvas.toDataURL("image/png");
    const link = document.createElement("a");
    link.download = `Solar_Reminder_${selectedCustomer.customerNo}_${selectedCustomer.name.replace(/\s+/g, "_")}.png`;
    link.href = dataUrl;
    link.click();
  };

  // Trigger WhatsApp with polite message content
  const handleWhatsAppShare = () => {
    if (!selectedCustomer) return;
    const cleanPhone = selectedCustomer.mobile.replace(/[^0-9]/g, "");
    const formattedPhone = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;

    const textMsg = `*Solar Software Bhandari - Payment Reminder*\n\n` +
      `Dear *${selectedCustomer.name}*,\n` +
      `${reminderNote}\n\n` +
      `*Customer No:* ${selectedCustomer.customerNo}\n` +
      `*Agreement Amount:* ₹${selectedCustomer.totalAmount?.toLocaleString() || "0"}\n` +
      `*Total Paid:* ₹${selectedCustomer.paidAmount?.toLocaleString() || "0"}\n` +
      `*Outstanding Pending Balance:* *₹${selectedCustomer.pendingAmount?.toLocaleString() || "0"}*\n\n` +
      `Please clear the outstanding amount as soon as possible. We have generated a custom receipt/statement graphic for your record.\n\n` +
      `Thank you,\n` +
      `*${companyName}*`;

    const encodedText = encodeURIComponent(textMsg);
    const url = `https://wa.me/${formattedPhone}?text=${encodedText}`;
    window.open(url, "_blank");
  };

  // Copy the generated HD image to Clipboard as a native Blob
  const handleCopyToClipboard = async () => {
    if (!imageBlob) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.toBlob(async (blob) => {
        if (blob) {
          try {
            await navigator.clipboard.write([
              new ClipboardItem({
                [blob.type]: blob
              })
            ]);
            setCopySuccess(true);
            setTimeout(() => setCopySuccess(false), 3000);
          } catch (err) {
            console.error("Clipboard copy failed", err);
            alert("Please right-click the image and click 'Copy Image'. (राईट क्लिक करून कॉपी करा)");
          }
        }
      }, "image/png");
      return;
    }

    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          [imageBlob.type]: imageBlob
        })
      ]);
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 3000);
    } catch (err) {
      console.error("Clipboard copy failed", err);
      alert("Please right-click the image and click 'Copy Image'. (राईट क्लिक करून कॉपी करा)");
    }
  };

  // Add rich transfer metadata during DragStart
  const handleDragStart = (e: React.DragEvent<HTMLImageElement>) => {
    if (!dragImgSrc) return;
    
    // Set standard data types
    e.dataTransfer.setData("text/uri-list", dragImgSrc);
    e.dataTransfer.setData("text/plain", dragImgSrc);
    
    // Provide standard download metadata for browser-to-desktop drops
    const fileName = `solar_reminder_${selectedCustomer?.name.replace(/\s+/g, "_") || "customer"}.png`;
    e.dataTransfer.setData("DownloadURL", `image/png:${fileName}:${dragImgSrc}`);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-slate-900 text-white p-6 rounded-2xl border border-slate-800 shadow-sm">
        <div>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Outstandings Portfolio</span>
          <div className="text-2xl font-black text-amber-500 mt-1">
            ₹{customers.reduce((acc, curr) => acc + (curr.pendingAmount || 0), 0).toLocaleString()}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Total combined unpaid client balances</p>
        </div>

        <div>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Pending Accounts</span>
          <div className="text-2xl font-black text-white mt-1">
            {customers.filter(c => (c.pendingAmount || 0) > 0).length} Clients
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Active customer installation lines</p>
        </div>

        <div>
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Reminder Standard</span>
          <div className="text-xs text-slate-300 font-semibold mt-1">
            Standard 10-Digit India Phone Redirection (+91 Prefix auto-injected)
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Redirects directly to WhatsApp Chat</p>
        </div>
      </div>

      {/* Main split dashboard view */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Customer list sidebar ledger */}
        <div className="xl:col-span-5 bg-gradient-to-br from-white to-slate-50/50 border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] rounded-2xl p-6 shadow-sm space-y-4">
          <div>
            <h2 className="text-sm font-display font-extrabold text-slate-900 uppercase tracking-tight">Pending Ledger accounts</h2>
            <p className="text-xs text-slate-500 mt-1">Select any client to draft custom reminders and generate posters</p>
          </div>

          {/* Search bar */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Search className="h-3.5 w-3.5" />
            </div>
            <input
              type="text"
              placeholder="Search by client name, ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-xl pl-9 pr-4 py-2 bg-slate-50/50 focus:bg-white focus:border-amber-500 outline-none transition"
            />
          </div>

          {loading ? (
            <div className="text-xs text-slate-400 text-center py-4">Syncing ledger records...</div>
          ) : filteredCustomers.length === 0 ? (
            <div className="text-xs text-slate-400 italic text-center py-8">No clients found with outstanding balances!</div>
          ) : (
            <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
              {filteredCustomers.map(cust => (
                <button
                  key={cust.id}
                  onClick={() => setSelectedCustomer(cust)}
                  className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer ${
                    selectedCustomer?.id === cust.id
                      ? "border-amber-500 bg-amber-500/5 shadow-sm"
                      : "border-slate-100 hover:border-slate-200 hover:bg-indigo-50/30"
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900">{cust.name}</div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">{cust.customerNo} • {cust.mobile}</div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-rose-600 font-mono">₹{cust.pendingAmount?.toLocaleString()}</div>
                    <div className="text-[9px] text-slate-400 uppercase mt-0.5 font-bold">Outstanding</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Generator poster card workshop */}
        <div className="xl:col-span-7">
          {selectedCustomer ? (
            <div className="bg-gradient-to-br from-white to-slate-50/50 border border-indigo-100/50 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.05)] rounded-2xl p-6 shadow-sm space-y-6">
              {/* Workshop Title */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-display font-extrabold text-slate-900 uppercase">Reminder Graphic Composer</h3>
                  <p className="text-xs text-slate-500 mt-1">Design and customize payment notification for {selectedCustomer.name}</p>
                </div>
                <button
                  onClick={() => setSelectedCustomer(null)}
                  className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-900 rounded-lg transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Composition Controls & Live Canvas Previews */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                
                {/* Customizer Input Fields */}
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                    <Layout className="h-3.5 w-3.5 text-slate-400" />
                    Customize Poster
                  </h4>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Company Brand Header</label>
                    <input
                      type="text"
                      value={companyName}
                      onChange={e => setCompanyName(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 focus:border-amber-500 outline-none transition"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Note Message</label>
                    <textarea
                      value={reminderNote}
                      onChange={e => setReminderNote(e.target.value)}
                      rows={3}
                      className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2 bg-white focus:border-amber-500 outline-none transition resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Accounts Phone</label>
                    <input
                      type="text"
                      value={contactNo}
                      onChange={e => setContactNo(e.target.value)}
                      className="w-full text-xs border border-slate-200 rounded-xl px-3 py-2.5 focus:border-amber-500 outline-none transition"
                    />
                  </div>

                  {/* Language selection */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Poster Language • भाषा निवडा • भाषा चुनें</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["English", "Hindi", "Marathi"] as const).map(lang => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setLanguage(lang)}
                          className={`text-xs py-2 font-bold rounded-xl border transition cursor-pointer ${
                            language === lang
                              ? "bg-slate-900 border-slate-950 text-white"
                              : "bg-slate-50 text-slate-600 hover:bg-slate-100 border-slate-200"
                          }`}
                        >
                          {lang === "English" ? "🇺🇸 English" : lang === "Hindi" ? "🇮🇳 हिंदी" : "🇮🇳 मराठी"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Action row buttons */}
                  <div className="pt-2 space-y-2">
                    <button
                      onClick={handleCopyToClipboard}
                      className={`w-full text-xs font-bold py-3 px-4 rounded-xl shadow transition flex items-center justify-center gap-2 cursor-pointer ${
                        copySuccess
                          ? "bg-amber-500 text-slate-900 font-extrabold"
                          : "bg-indigo-600 hover:bg-indigo-700 text-white"
                      }`}
                    >
                      {copySuccess ? (
                        <>
                          <Check className="h-4 w-4 animate-bounce" />
                          Copied! Go to WhatsApp & Paste (Ctrl+V)
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" />
                          Copy Poster to Clipboard
                        </>
                      )}
                    </button>

                    <button
                      onClick={handleDownloadImage}
                      className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-3 px-4 rounded-xl shadow transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Download className="h-4 w-4" />
                      Download Statement Image
                    </button>

                    <button
                      onClick={handleWhatsAppShare}
                      className="w-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-black py-3 px-4 rounded-xl shadow transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4 text-slate-950" />
                      Redirect to WhatsApp Chat
                    </button>
                  </div>
                </div>

                {/* Live canvas display preview */}
                <div className="space-y-3 flex flex-col items-center w-full">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    Live Image Preview (Draggable & Click to Copy)
                  </div>

                  <div className="w-full aspect-square border border-slate-200 rounded-2xl overflow-hidden shadow-lg bg-slate-100 flex items-center justify-center relative group">
                    {/* The canvas is rendered here in-memory to generate the image */}
                    <canvas
                      ref={canvasRef}
                      className="hidden"
                    />

                    {dragImgSrc ? (
                      <div className="relative w-full h-full group/img cursor-pointer" onClick={handleCopyToClipboard}>
                        <img
                          src={dragImgSrc}
                          alt="Outstanding Due Poster"
                          className="w-full h-full object-contain cursor-grab active:cursor-grabbing transition-all hover:brightness-95 duration-200"
                          draggable="true"
                          onDragStart={handleDragStart}
                        />
                        <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover/img:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-xs font-bold gap-2 select-none text-center p-4">
                          <Copy className="h-5 w-5 text-amber-400 animate-bounce" />
                          <span>Click to Copy Image</span>
                          <span className="text-[10px] text-slate-300 font-normal">Then press Ctrl+V (or Right Click and select Paste) in WhatsApp to send instantly!</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-400 text-xs animate-pulse">Generating HD image preview...</div>
                    )}
                  </div>
                  
                  <p className="text-[10px] text-slate-400 text-center">
                    💡 **WhatsApp Sharing:** Click the image or button above to copy it, then paste (**Ctrl+V**) directly into WhatsApp! Or drag and drop it!
                  </p>
                </div>

              </div>
            </div>
          ) : (
            <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl p-16 text-center text-slate-400 space-y-3">
              <Coins className="h-12 w-12 text-slate-300 mx-auto animate-pulse" />
              <div className="text-xs font-bold uppercase tracking-wider">No client account selected</div>
              <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                Please select any outstanding balance record from the left ledger list to open the poster composition panel.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
