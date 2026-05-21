export const fetchFolders = async (accessToken: string) => {
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.folder' and trashed=false");
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=50`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Failed to fetch folders');
  const data = await res.json();
  return data.files || [];
};

export const fetchFilesInFolder = async (folderId: string, accessToken: string) => {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`);
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,mimeType)&pageSize=50`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Failed to fetch files');
  const data = await res.json();
  return data.files || [];
};

export const fetchFileContent = async (fileId: string, mimeType: string, accessToken: string) => {
  let url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  
  if (mimeType === 'application/vnd.google-apps.document') {
    url = `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`;
  } else if (mimeType === 'application/vnd.google-apps.spreadsheet') {
    url = `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/csv`;
  } else if (mimeType === 'application/vnd.google-apps.presentation') {
    url = `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`;
  }
  
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  
  if (!res.ok) {
    if (res.status === 403 || res.status === 400) {
      console.warn(`Cannot export or read file ${fileId} with mimeType ${mimeType}. Skipping.`);
      return "";
    }
    throw new Error('Failed to fetch file content');
  }
  
  return await res.text();
};

export const getFolderContext = async (folderId: string, accessToken: string) => {
  const files = await fetchFilesInFolder(folderId, accessToken);
  let context = "";
  
  // To prevent loading too much and hitting size limits or rate limits, we limit to 5 readable files for now
  const queryableFiles = files.filter(f => 
    f.mimeType === 'text/plain' || 
    f.mimeType === 'text/csv' ||
    f.mimeType === 'text/markdown' ||
    f.mimeType === 'application/vnd.google-apps.document' ||
    f.mimeType === 'application/vnd.google-apps.spreadsheet'
  ).slice(0, 10);
  
  for (const file of queryableFiles) {
    try {
      const content = await fetchFileContent(file.id, file.mimeType, accessToken);
      if (content) {
        context += `--- File: ${file.name} ---\n${content.slice(0, 15000)}\n\n`;
      }
    } catch (e) {
      console.error(`Error reading ${file.name}:`, e);
    }
  }
  
  return { files, context };
};
