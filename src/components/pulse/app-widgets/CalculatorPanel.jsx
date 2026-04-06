/**
 * CalculatorPanel — assembles SliderInput components + optional BreakevenHeadline.
 *
 * Props (from node.config):
 *   sliders       — array of SliderInput config objects (label, min, max, step, default, unit, stateKey)
 *   resultBinding — {type: "breakeven", stateKey, ciLowKey, ciHighKey} | null
 *   title         — optional panel title
 *
 * URL hash sync: encodes AppStateContext slider values → URLSearchParams on every change
 * (debounced 500ms). On mount reads URL hash → initialises AppStateContext.
 */
import { useEffect, useRef } from 'react';
import SliderInput from './SliderInput';
import BreakevenHeadline from './BreakevenHeadline';
import { useAppState } from '../app-renderer/AppStateContext';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';

function encodeState(keys, appState) {
  const params = new URLSearchParams();
  for (const key of keys) {
    if (appState[key] != null) params.set(key, appState[key]);
  }
  return params.toString();
}

function decodeHash() {
  const hash = window.location.hash.replace(/^#/, '');
  const params = new URLSearchParams(hash);
  const out = {};
  for (const [k, v] of params.entries()) {
    const num = Number(v);
    out[k] = Number.isFinite(num) ? num : v;
  }
  return out;
}

export default function CalculatorPanel({ node }) {
  const cfg = node?.config ?? node?.props ?? {};
  const { sliders = [], resultBinding = null, title } = cfg;

  const { appState, mergeAppState } = useAppState();
  const timerRef = useRef(null);
  const sliderKeys = sliders.map((s) => s.stateKey).filter(Boolean);

  // On mount: seed from URL hash
  useEffect(() => {
    const fromHash = decodeHash();
    if (Object.keys(fromHash).length > 0) {
      mergeAppState(fromHash);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced URL hash sync
  useEffect(() => {
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const encoded = encodeState(sliderKeys, appState);
      if (encoded) {
        window.history.replaceState(null, '', `#${encoded}`);
      }
    }, 500);
    return () => clearTimeout(timerRef.current);
  }, [appState, sliderKeys]);

  // Build synthetic nodes for SliderInput
  const sliderNodes = sliders.map((s) => ({ config: s, props: s }));

  const isBreakeven = resultBinding?.type === 'breakeven';

  return (
    <Card className="w-full">
      {title && (
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{title}</CardTitle>
        </CardHeader>
      )}
      <CardContent className="space-y-5 pt-3">
        {sliderNodes.map((sNode, i) => (
          <SliderInput key={sliders[i]?.stateKey ?? i} node={sNode} />
        ))}

        {isBreakeven && (
          <>
            <Separator />
            <BreakevenHeadline
              node={{
                config: {
                  stateKey: resultBinding.stateKey ?? 'breakevenYear',
                  ciLowKey: resultBinding.ciLowKey ?? 'breakevenCiLow',
                  ciHighKey: resultBinding.ciHighKey ?? 'breakevenCiHigh',
                  label: resultBinding.label ?? 'Breakeven',
                },
              }}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
