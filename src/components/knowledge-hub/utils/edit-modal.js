import { ADD_COLLECTIONS } from '@/constants';

export function handleUploadClick() {
  const input = document.getElementById(ADD_COLLECTIONS);

  if (input) {
    input.click();
  }
}
