// lib/directUpload.js
export async function uploadToSpacesDirect(file) {
  if (!file) throw new Error('No file provided')

  // 1) Ask server for signed URL
  const signRes = await fetch('/api/upload/sign', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
    }),
  })

  if (!signRes.ok) throw new Error(await signRes.text())

  const { uploadUrl, publicUrl } = await signRes.json()
  if (!uploadUrl || !publicUrl) throw new Error('Bad sign response')

  // 2) Upload directly to Spaces (MUST send the same signed headers)
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    mode: 'cors',
    credentials: 'omit',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-amz-acl': 'public-read', // ✅ THIS is the missing header
    },
    body: file,
  })

  if (!putRes.ok) {
    throw new Error(`Upload failed: ${putRes.status} ${putRes.statusText}`)
  }

  // 3) Return public URL you store in Mongo
  return publicUrl
}
