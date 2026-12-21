// Perkecil gambar di browser sebelum diunggah.
// Jika file > maxBytes atau sisi terpanjang > maxSide, gambar diubah menjadi
// JPEG dengan sisi terpanjang maksimal maxSide. Selain itu file asli dipakai.
export async function compressImage(
  file,
  { maxBytes = 1024 * 1024, maxSide = 1600, quality = 0.8 } = {}
) {
  const bitmap = await loadImage(file);
  const longest = Math.max(bitmap.width, bitmap.height);
  if (file.size <= maxBytes && longest <= maxSide) {
    return { blob: file, ext: extFromType(file.type), type: file.type };
  }

  const scale = Math.min(1, maxSide / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff"; // latar putih untuk PNG transparan
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Gagal memproses gambar."))),
      "image/jpeg",
      quality
    )
  );
  return { blob, ext: "jpg", type: "image/jpeg" };
}

function extFromType(type) {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("File bukan gambar yang valid."));
    };
    img.src = url;
  });
}
