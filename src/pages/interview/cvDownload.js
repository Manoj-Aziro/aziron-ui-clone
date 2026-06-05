import { API_ENDPOINTS } from '@/constants';
import interviewApiClient from '@/lib/interviewApiClient';

const headerValue = (headers, name) => (
  headers?.get?.(name)
  || headers?.[name]
  || headers?.[name.toLowerCase()]
  || ''
);

const fileNameFromHeaders = (headers, fallback) => {
  const encoded = headerValue(headers, 'x-aziron-file-name');
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      return encoded;
    }
  }

  const disposition = headerValue(headers, 'content-disposition');
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }
  const quotedMatch = disposition.match(/filename="([^"]+)"/i);
  if (quotedMatch?.[1]) return quotedMatch[1];
  const plainMatch = disposition.match(/filename=([^;]+)/i);
  if (plainMatch?.[1]) return plainMatch[1].trim();
  return fallback;
};

export const hasMNHCV = (candidate) => (
  candidate?.external_source === 'mynexthire'
  && Boolean(candidate?.resume_url || candidate?.cv_file_name)
);

export const downloadCandidateCV = async (candidate) => {
  const response = await interviewApiClient.get(
    API_ENDPOINTS.INTERVIEW.CANDIDATE_CV_DOWNLOAD(candidate.id),
    { responseType: 'blob' }
  );
  const contentType = headerValue(response.headers, 'content-type') || 'application/octet-stream';
  const blob = response.data instanceof Blob
    ? response.data
    : new Blob([response.data], { type: contentType });
  const fileName = fileNameFromHeaders(response.headers, `${candidate.name || 'candidate'}-cv.pdf`);
  const objectURL = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectURL;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
};
