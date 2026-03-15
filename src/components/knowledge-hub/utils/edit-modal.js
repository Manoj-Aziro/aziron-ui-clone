import { ADD_COLLECTIONS, DATA_EDIT, VIEW_KHUB } from '@/constants';

export function handleUploadClick() {
  const input = document.getElementById(ADD_COLLECTIONS);

  if (input) {
    input.click();
  }
}
export function getMode() {
  return document.getElementById(VIEW_KHUB)?.attributes?.[DATA_EDIT]?.value;
}
