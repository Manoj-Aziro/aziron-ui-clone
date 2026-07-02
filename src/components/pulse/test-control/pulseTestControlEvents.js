export const START_RUN_EVENT = 'pulse:start-run';

export function requestStartRun() {
  window.dispatchEvent(new window.CustomEvent(START_RUN_EVENT));
}
