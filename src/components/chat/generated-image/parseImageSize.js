export const DEFAULT_GENERATED_IMAGE_SIZE = '1024x1024';

// Largest width (px) we render a generated image at inside the chat bubble.
// The intrinsic size still drives the aspect ratio so the image never distorts.
const MAX_DISPLAY_WIDTH = 384;

/**
 * Parse a backend size string like "1024x1024" into intrinsic dimensions and a
 * capped display size that preserves the aspect ratio. Falls back to
 * DEFAULT_GENERATED_IMAGE_SIZE when the value is missing or malformed.
 */
export function parseImageSize(size) {
  const raw = typeof size === 'string' && size.trim() ? size.trim() : DEFAULT_GENERATED_IMAGE_SIZE;
  const match = raw.match(/^(\d+)\s*[x×]\s*(\d+)$/i);

  let width = 1024;
  let height = 1024;
  if (match) {
    width = Number(match[1]) || 1024;
    height = Number(match[2]) || 1024;
  }

  const scale = width > MAX_DISPLAY_WIDTH ? MAX_DISPLAY_WIDTH / width : 1;
  const displayWidth = Math.round(width * scale);
  const displayHeight = Math.round(height * scale);

  return { width, height, displayWidth, displayHeight, aspectRatio: `${width} / ${height}` };
}
