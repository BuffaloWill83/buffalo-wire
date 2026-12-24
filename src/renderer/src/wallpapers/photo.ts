// The picture you pick for behind the rain. Kept on this computer only, next to the app's own data.

const open = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const q = indexedDB.open('bw-wallpaper', 1)
    q.onupgradeneeded = () => q.result.createObjectStore('files')
    q.onsuccess = () => ok(q.result)
    q.onerror = () => no(q.error)
  })

async function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction('files', mode)
      const q = run(tx.objectStore('files'))
      tx.oncomplete = () => ok(q.result)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } finally {
    db.close()
  }
}

/** Shrinks the picture to at most 1920 px and saves it. Throws when the file isn't a readable picture. */
export async function savePhoto(file: Blob): Promise<void> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1920 / Math.max(bmp.width, bmp.height))
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(bmp.width * k))
  cv.height = Math.max(1, Math.round(bmp.height * k))
  cv.getContext('2d')!.drawImage(bmp, 0, 0, cv.width, cv.height)
  bmp.close()
  const blob = await new Promise<Blob | null>((ok) => cv.toBlob(ok, 'image/jpeg', 0.9))
  if (!blob) throw new Error('That picture could not be read.')
  await store('readwrite', (s) => s.put(blob, 'rain'))
}

export async function loadPhoto(): Promise<ImageBitmap | null> {
  try {
    const blob = await store<Blob | undefined>('readonly', (s) => s.get('rain'))
    return blob ? await createImageBitmap(blob) : null
  } catch {
    return null
  }
}
