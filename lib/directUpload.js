// lib/directUpload.js
export async function uploadToSpacesDirect(file) {
  // 1) Ask server for signed URL
  const signRes = await fetch('/api/upload/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      size: file.size
    })
  })
  if (!signRes.ok) throw new Error(await signRes.text())
  const { uploadUrl, publicUrl } = await signRes.json()

  // 2) Upload directly to Spaces
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file
  })
  if (!putRes.ok) throw new Error('Upload failed')

  // 3) Return public URL you store in Mongo
  return publicUrl
}
