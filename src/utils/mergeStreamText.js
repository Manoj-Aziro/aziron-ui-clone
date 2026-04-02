export const mergeStreamText = (existing, incoming) => {
  const currentText = typeof existing === 'string' ? existing : '';
  const nextText = typeof incoming === 'string' ? incoming : '';

  if (!nextText) {
    return currentText;
  }

  if (!currentText) {
    return nextText;
  }

  // Some backends send the full response-so-far instead of a delta.
  if (nextText.startsWith(currentText)) {
    return nextText;
  }

  // Ignore duplicate chunks that were already merged.
  if (currentText.endsWith(nextText)) {
    return currentText;
  }

  const maxOverlap = Math.min(currentText.length, nextText.length);
  for (let overlap = maxOverlap; overlap > 0; overlap -= 1) {
    if (currentText.slice(-overlap) === nextText.slice(0, overlap)) {
      return `${currentText}${nextText.slice(overlap)}`;
    }
  }

  return `${currentText}${nextText}`;
};

export default mergeStreamText;
