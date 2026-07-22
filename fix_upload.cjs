const fs = require('fs');

function replaceInFile(file) {
  let content = fs.readFileSync(file, 'utf8');
  
  const tokenBlock = `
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
          category: file === "DocumentUploadView.tsx" ? "forcedCategory" : (file.includes("DocumentVaultView") ? "documentCategory" : "other"),
          uploadedAt: serverTimestamp(),
          uploadedFrom: file.includes("Vault") ? "vault" : "portal",
          isGoogleDrive: true,
          driveFileId: driveData.id
        });
        return true;
`;

  // We need to carefully replace the entire block from `const token = await getAccessToken();`
  // up to the `} catch (err: any) {` inside the try/catch in uploadFiles.
  
  // For DocumentVaultView.tsx
  if (file.includes("DocumentVaultView")) {
      content = content.replace(/const token = await getAccessToken\(\);[\s\S]*?uploadedFrom: "vault"\s*}\);\s*}/, `        const token = await getAccessToken();
        const docRef = doc(collection(db, path));
        
        if (!token) {
          throw new Error("Google Drive connection is required. Please sign in to Google in Settings.");
        }
        
        const fileBlob = await (await fetch(dataUrl)).blob();
        const driveData = await uploadFileToDrive(fileBlob, file.name, fileBlob.type, token);
        await setDoc(docRef, {
          name: displayName, // Use displayName here!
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
        return true;`);
  }
  
  // For DocumentUploadView.tsx
  if (file.includes("DocumentUploadView")) {
      content = content.replace(/const token = await getAccessToken\(\);[\s\S]*?uploadedFrom: "portal"\s*}\);\s*}/, `        const token = await getAccessToken();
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
          category: forcedCategory,
          uploadedAt: serverTimestamp(),
          uploadedFrom: "portal",
          isGoogleDrive: true,
          driveFileId: driveData.id
        });
        return true;`);
  }

  fs.writeFileSync(file, content);
  console.log("Updated", file);
}

replaceInFile('src/components/DocumentVaultView.tsx');
replaceInFile('src/components/DocumentUploadView.tsx');

