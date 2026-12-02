export async function scanVideo(video, onResult) {
  const { BrowserMultiFormatReader } = await import('@zxing/browser');
  const reader = new BrowserMultiFormatReader();
  let handled = false;
  return reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } }, audio: false }, video,
    (result, _error, controls) => {
      if (!result || handled) return;
      handled = true;
      controls.stop();
      onResult(result.getText());
    });
}
export async function compressPhoto(file) {
  try {
    if (!file.type.startsWith('image/') || file.size > 15_000_000) throw new Error();
    const image = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 280 / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      canvas.getContext('2d', { alpha: false }).drawImage(image, 0, 0, canvas.width, canvas.height);
      const photo = canvas.toDataURL('image/jpeg', 0.65);
      if (photo.length > 85000) throw new Error();
      return photo;
    } finally {
      image.close();
    }
  } catch {
    throw new Error('photoError');
  }
}
