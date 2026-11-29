function openPdfStore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("equalstart-local-pdfs", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("pdfs");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function rememberPdf(id: string, pdf: File): Promise<void> {
  const db = await openPdfStore();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("pdfs", "readwrite");
      transaction.objectStore("pdfs").put(pdf.slice(0, pdf.size, "application/pdf"), id);
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function readPdf(id: string): Promise<Blob | undefined> {
  const db = await openPdfStore();
  try {
    return await new Promise<Blob | undefined>((resolve, reject) => {
      const request = db.transaction("pdfs").objectStore("pdfs").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
