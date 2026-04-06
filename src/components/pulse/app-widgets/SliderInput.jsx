/**
 * SliderInput — shadcn Slider bound to AppStateContext.
 *
 * Props (from AppComponentNode.config / node.props):
 *   label    — display label
 *   min      — number
 *   max      — number
 *   step     — number (default 1)
 *   default  — initial value
 *   unit     — suffix string (e.g. "%" or "yrs")
 *   stateKey — key to read/write in AppStateContext
 */
import { useEffect } from 'react';
import { useAppState } from '../app-renderer/AppStateContext';

export default function SliderInput({ node }) {
  const cfg = node?.config ?? node?.props ?? {};
  const {
    label = 'Value',
    min = 0,
    max = 100,
    step = 1,
    unit = '',
    stateKey,
  } = cfg;
  const defaultVal = cfg.default ?? cfg.defaultValue ?? Math.round((min + max) / 2);

  const { appState, setAppStateKey } = useAppState();

  // Seed initial value into shared state (only once)
  const currentVal = stateKey && appState[stateKey] != null ? appState[stateKey] : defaultVal;

  useEffect(() => {
    if (stateKey && appState[stateKey] == null) {
      setAppStateKey(stateKey, defaultVal);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateKey]);

  const formatted =
    typeof currentVal === 'number'
      ? currentVal.toLocaleString()
      : String(currentVal);

  const handleChange = (e) => {
    if (stateKey) setAppStateKey(stateKey, Number(e.target.value));
  };

  return (
    <div className="space-y-2 w-full px-1">
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium text-foreground">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {formatted}
          {unit ? <span className="ml-0.5 text-xs">{unit}</span> : null}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={currentVal}
        onChange={handleChange}
        className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-primary"
      />
    </div>
  );
}
