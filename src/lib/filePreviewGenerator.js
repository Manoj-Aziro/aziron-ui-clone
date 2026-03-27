/**
 * Generates preview URLs/data for files to be stored with messages
 */

/**
 * Generate a preview URL or data for a file
 * @param {File} file - The file object
 * @returns {Promise<string|null>} - Preview URL or null if preview not available
 */
export async function generateFilePreview(file) {
  if (!file) return null;

  const fileType = file.type.toLowerCase();

  try {
    // For images, generate base64 data URL
    if (fileType.startsWith('image/')) {
      return await readFileAsDataURL(file);
    }

    // For PDFs, we'll use a placeholder since rendering requires react-pdf
    // The actual preview will be generated on-the-fly when displayed
    if (fileType === 'application/pdf') {
      return 'pdf-preview'; // Marker that PDF preview is available
    }

    // For text files, read first few lines
    if (fileType === 'text/plain' || fileType === 'text/csv') {
      const text = await readFileAsText(file);
      return text.substring(0, 500); // Store first 500 chars
    }

    // For Excel files
    if (
      fileType === 'application/vnd.ms-excel' ||
      fileType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ) {
      return 'excel-preview'; // Marker that Excel preview is available
    }

    // For Word documents
    if (
      fileType === 'application/msword' ||
      fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      return 'docx-preview'; // Marker that DOCX preview is available
    }

    return null;
  } catch (error) {
    console.error('Error generating file preview:', error);
    return null;
  }
}

/**
 * Read file as data URL (base64)
 * @param {File} file - The file to read
 * @returns {Promise<string>} - Data URL
 */
function readFileAsDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Read file as text
 * @param {File} file - The file to read
 * @returns {Promise<string>} - File text content
 */
function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsText(file);
  });
}
