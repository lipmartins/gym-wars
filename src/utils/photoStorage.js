import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { storage } from '../firebase'

export async function uploadFotoUsuario(uid, file, tipo = 'checkin') {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const ts = Date.now()
  const path = `usuarios/${uid}/${tipo}/${ts}.${ext}`
  const storageRef = ref(storage, path)
  await uploadBytes(storageRef, file)
  return await getDownloadURL(storageRef)
}
