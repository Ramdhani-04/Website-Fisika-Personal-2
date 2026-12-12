(() => {
  const keys = {
    materials: "gelombang-bunyi-material-rooms-v1",
    assessments: "gelombang-bunyi-assessment-rooms-v1",
    submissions: "gelombang-bunyi-assessment-submissions-v1",
    labSubmissions: "gelombang-bunyi-lab-submissions-v1",
    labDrafts: "gelombang-bunyi-lab-drafts-v1",
    activities: "gelombang-bunyi-activities-v1",
    accounts: "gelombang-bunyi-accounts-v1",
    session: "gelombang-bunyi-session-v1"
  };
  const objectURLs = new Map();
  let databasePromise;

  function read(key) {
    try { const value = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(value) ? value : []; }
    catch { return []; }
  }
  function write(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function id() { return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  function currentAccount() {
    try {
      const session = JSON.parse(localStorage.getItem(keys.session) || sessionStorage.getItem(keys.session) || "null");
      return read(keys.accounts).find((account) => account.username === session?.username && account.role === session?.role) || null;
    } catch { return null; }
  }
  function recordActivity(kind, detail = "") {
    const account = currentAccount();
    if (!account || account.role !== "student") return;
    const items = read(keys.activities);
    items.push({ id: id(), username: account.username, studentName: `${account.firstName} ${account.lastName}`.trim(), kind, detail, timestamp: new Date().toISOString() });
    write(keys.activities, items.slice(-3000));
  }
  function openDatabase() {
    if (!globalThis.indexedDB) return Promise.reject(new Error("Penyimpanan berkas tidak tersedia di browser ini."));
    if (!databasePromise) databasePromise = new Promise((resolve, reject) => {
      const request = indexedDB.open("gelombang-bunyi-files-v2", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("files");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Penyimpanan berkas gagal dibuka."));
    });
    return databasePromise;
  }
  function saveFile(file) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const fileId = id();
      const transaction = database.transaction("files", "readwrite");
      transaction.objectStore("files").put(file, fileId);
      transaction.oncomplete = () => resolve({ id: fileId, name: file.name || "Berkas", type: file.type || "application/octet-stream", size: file.size || 0 });
      transaction.onerror = () => reject(transaction.error || new Error("Berkas belum dapat disimpan."));
      transaction.onabort = () => reject(transaction.error || new Error("Penyimpanan berkas dibatalkan."));
    }));
  }
  function getFile(fileId) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const request = database.transaction("files", "readonly").objectStore("files").get(fileId);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Berkas tidak dapat dibaca."));
    }));
  }
  function putFile(fileId, blob) {
    return openDatabase().then((database) => new Promise((resolve, reject) => {
      const transaction = database.transaction("files", "readwrite");
      transaction.objectStore("files").put(blob, fileId);
      transaction.oncomplete = () => resolve(true);
      transaction.onerror = () => reject(transaction.error || new Error("Berkas bahan ajar gagal dipulihkan."));
      transaction.onabort = () => reject(transaction.error || new Error("Pemulihan berkas bahan ajar dibatalkan."));
    }));
  }
  function bytesToBase64(buffer) {
    const bytes = new Uint8Array(buffer); let binary = ""; const chunkSize = 0x8000;
    for (let offset = 0; offset < bytes.length; offset += chunkSize) binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
    return btoa(binary);
  }
  function base64ToBlob(base64, type) {
    const binary = atob(base64); const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return new Blob([bytes], { type: type || "application/octet-stream" });
  }
  async function decodeGzipPackage(buffer) {
    try {
      if (!globalThis.DecompressionStream) throw new Error("Dekompresi GZIP tidak tersedia.");
      const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
      return JSON.parse(await new Response(stream).text());
    } catch (error) {
      // Static hosts may transparently decompress .gz responses.
      try { return JSON.parse(new TextDecoder().decode(buffer)); }
      catch { throw error; }
    }
  }
  async function exportMaterialsBundle() {
    const rooms = read(keys.materials);
    const publicAssessments = read(keys.assessments).map((room) => ({
      ...room,
      publicPractice: true,
      questions: (room.questions || []).map((question) => {
        const { answerIndex, ...studentQuestion } = question;
        return studentQuestion;
      })
    }));
    const fileIds = new Map();
    const findFiles = (value) => {
      if (!value || typeof value !== "object") return;
      if (typeof value.id === "string" && typeof value.name === "string" && ("size" in value || "type" in value)) fileIds.set(value.id, value);
      if (Array.isArray(value)) value.forEach(findFiles);
      else Object.values(value).forEach(findFiles);
    };
    findFiles([rooms, publicAssessments]);
    const files = [];
    for (const [fileId, metadata] of fileIds) {
      const blob = await getFile(fileId);
      if (!blob) throw new Error(`Berkas “${metadata.name}” tidak ditemukan di penyimpanan browser.`);
      files.push({ id: fileId, name: metadata.name || "Berkas", type: metadata.type || blob.type || "application/octet-stream", size: blob.size, data: bytesToBase64(await blob.arrayBuffer()) });
    }
    return { format: "physverse-materials", version: 1, exportedAt: new Date().toISOString(), materials: rooms, assessments: publicAssessments, files };
  }
  async function loadPublishedMaterials({ force = false } = {}) {
    let bundle = null;
    try {
      const manifestResponse = await fetch(new URL("./physverse-bahan-ajar.manifest.json", location.href), { cache: "no-store" });
      if (manifestResponse.ok) {
        const manifest = await manifestResponse.json();
        if (manifest?.format === "physverse-parts" && manifest.version === 1 && Array.isArray(manifest.parts) && manifest.parts.length) {
          const parts = await Promise.all(manifest.parts.map(async (filename) => {
            const response = await fetch(new URL(`./${encodeURIComponent(filename)}`, location.href), { cache: "no-store" });
            if (!response.ok) throw new Error(`Bagian paket ${filename} tidak ditemukan.`);
            return response.arrayBuffer();
          }));
          const totalLength = parts.reduce((sum, part) => sum + part.byteLength, 0); const joined = new Uint8Array(totalLength); let offset = 0;
          for (const part of parts) { joined.set(new Uint8Array(part), offset); offset += part.byteLength; }
          bundle = await decodeGzipPackage(joined.buffer);
        }
      }
    } catch { bundle = null; }
    for (const filename of ["physverse-bahan-ajar.json.gz", "physverse-bahan-ajar.json"]) {
      if (bundle) break;
      try {
        const response = await fetch(new URL(`./${filename}`, location.href), { cache: "no-store" });
        if (!response.ok) continue;
        if (filename.endsWith(".gz")) {
          const compressed = await response.arrayBuffer();
          bundle = await decodeGzipPackage(compressed);
        } else bundle = await response.json();
        break;
      } catch { /* Try the compatible JSON package next. */ }
    }
    if (!bundle) return false;
    if (bundle?.format !== "physverse-materials" || bundle.version !== 1 || !Array.isArray(bundle.materials) || !Array.isArray(bundle.files)) return false;
    if (!force && read(keys.materials).length) return false;
    for (const file of bundle.files) {
      if (!file?.id || typeof file.data !== "string") continue;
      await putFile(file.id, base64ToBlob(file.data, file.type));
    }
    write(keys.materials, bundle.materials);
    if (Array.isArray(bundle.assessments)) write(keys.assessments, bundle.assessments);
    return true;
  }
  async function fileURL(fileId) {
    if (!fileId) return "";
    if (objectURLs.has(fileId)) return objectURLs.get(fileId);
    const file = await getFile(fileId);
    if (!file) return "";
    const url = URL.createObjectURL(file);
    objectURLs.set(fileId, url);
    return url;
  }

  window.LearningStore = { keys, read, write, id, currentAccount, recordActivity, saveFile, getFile, fileURL, exportMaterialsBundle, loadPublishedMaterials };
})();
