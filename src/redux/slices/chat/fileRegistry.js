/**
 * File Registry - Stores File objects outside Redux state to avoid serialization issues
 * Maps file IDs to actual File objects for preview functionality
 */

class FileRegistry {
  constructor() {
    this.files = new Map();
  }

  /**
   * Register a file and return its ID
   * @param {File} file - The File object to register
   * @param {string} id - Optional custom ID, otherwise generates one
   * @returns {string} - The file ID
   */
  register(file, id = null) {
    const fileId = id || `file-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    this.files.set(fileId, file);
    return fileId;
  }

  /**
   * Get a file by its ID
   * @param {string} fileId - The file ID
   * @returns {File|null} - The File object or null if not found
   */
  get(fileId) {
    return this.files.get(fileId) || null;
  }

  /**
   * Remove a file from the registry
   * @param {string} fileId - The file ID
   */
  remove(fileId) {
    this.files.delete(fileId);
  }

  /**
   * Clear all files from the registry
   */
  clear() {
    this.files.clear();
  }

  /**
   * Get all file IDs
   * @returns {Array<string>} - Array of file IDs
   */
  getIds() {
    return Array.from(this.files.keys());
  }
}

// Create a singleton instance
export const fileRegistry = new FileRegistry();

// Export the class for testing
export { FileRegistry };
