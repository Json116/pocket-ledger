// Saving a file from the app: the iOS share sheet (Save to Files, iCloud Drive) when
// available, otherwise a normal download. Nothing is uploaded anywhere.

/**
 * Offers a file to the user. Returns 'shared', 'downloaded' or 'cancelled'.
 * Throws an error named NotAllowedError if the browser wants a fresh tap first.
 */
export async function saveFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (error) {
      if (error.name === 'AbortError') return 'cancelled';
      throw error;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}

