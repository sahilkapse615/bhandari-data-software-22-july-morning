const fs = require('fs');

function fixFile(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  
  // Use a targeted regex to replace everything from `const token = await getAccessToken();` up to `} catch (err: any) {`
  content = content.replace(/const token = await getAccessToken\(\);[\s\S]*?} catch \(err: any\) {/, 
`        const token = await getAccessToken();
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
          category: ${filePath.includes('Vault') ? 'documentCategory' : 'forcedCategory'},
          uploadedAt: serverTimestamp(),
          uploadedFrom: "${filePath.includes('Vault') ? 'vault' : 'portal'}",
          isGoogleDrive: true,
          driveFileId: driveData.id
        });
        return true;
      } catch (err: any) {`);
      
  fs.writeFileSync(filePath, content);
  console.log("Fixed", filePath);
}

fixFile('src/components/DocumentVaultView.tsx');
fixFile('src/components/DocumentUploadView.tsx');

