const fs = require('fs');

const file = 'src/components/DocumentVaultView.tsx';
let content = fs.readFileSync(file, 'utf8');

// Replace the iframe rendering part
content = content.replace(
  /{pdfBlobUrl \? \([\s\S]*?<iframe[\s\S]*?\/>[\s\S]*?\) : \([\s\S]*?Preparing secure PDF viewer\.\.\.<\/p>\s*<\/div>\s*\)}/g,
  `{previewDoc.isGoogleDrive ? (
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
                      src={\`\${pdfBlobUrl}#toolbar=0\`}
                      className="w-full h-full rounded border-none bg-white"
                      title={previewDoc.name}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full p-4 text-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500 mb-2"></div>
                      <p className="text-xs text-slate-500">Preparing secure PDF viewer...</p>
                    </div>
                  )}`
);

fs.writeFileSync(file, content);
console.log("Fixed iframe");
