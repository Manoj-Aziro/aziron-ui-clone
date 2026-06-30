import { stripAnsi } from './ansi';

const FRAME_RE = /File ["']([^"']+)["'], line (\d+)(?:, in (\S+))?/g;
const ERROR_LINE_RE = /^([A-Za-z_][\w.]*(?:Error|Warning|Exception|Interrupt)): ?(.*)$/m;

export function parseTraceback(text) {
  if (!text) return null;
  const clean = stripAnsi(text);
  if (!/Traceback \(most recent call last\)/i.test(clean) && !ERROR_LINE_RE.test(clean)) {
    return null;
  }

  const frames = [];
  let m;
  FRAME_RE.lastIndex = 0;
  while ((m = FRAME_RE.exec(clean)) !== null) {
    frames.push({
      file: m[1],
      line: Number.parseInt(m[2], 10),
      func: m[3] || null,
    });
  }

  let errorType = 'Error';
  let errorMessage = '';
  const errMatch = ERROR_LINE_RE.exec(clean);
  if (errMatch) {
    errorType = errMatch[1];
    errorMessage = errMatch[2].trim();
  }

  return {
    type: errorType,
    message: errorMessage,
    frames,
    raw: clean,
  };
}

export function detectErrorInLines(lines) {
  if (!Array.isArray(lines) || lines.length === 0) return null;
  const joined = lines.join('\n');
  return parseTraceback(joined);
}
