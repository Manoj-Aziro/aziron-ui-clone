import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/backendUrl', () => ({ joinBackendUrl: (path) => `https://api.local${path}` }));

import { APP_BUILD_NUMBER, APP_RELEASE, APP_VERSION, getAppReleaseInfo } from '../appVersion';
import {
  buildVscodeCallbackUrl,
  extractRedirectUriFromSearch,
  getVscodeCallbackUri,
  isVscodeRedirect,
} from '../oauth';
import {
  buildAwaitingApprovalState,
  buildFlowExecuteStreamUrl,
  buildGenerateFlowDynamicUrl,
  getFlowGenerationErrorDetails,
  mapFlowNodeStatusFromEventType,
  resolveCurrentFlowNode,
} from '../flow-util';

describe('oauth/flow/appVersion utils', () => {
  it('returns consistent app release info from exported constants', () => {
    const info = getAppReleaseInfo();
    expect(info.version).toBe(APP_VERSION);
    expect(info.buildNumber).toBe(APP_BUILD_NUMBER);
    expect(info.release).toBe(APP_RELEASE);
  });

  it('extracts and builds vscode callback urls', () => {
    expect(getVscodeCallbackUri()).toMatch(/^vscode:\/\//);
    expect(extractRedirectUriFromSearch('')).toBe('');
    expect(extractRedirectUriFromSearch('?foo=bar')).toBe('');

    const raw = extractRedirectUriFromSearch('?redirect_uri=vscode%3A%2F%2Fabc%2Fcallback');
    expect(raw).toBe('vscode://abc/callback');

    // Non-vscode:// targets must NOT be returned — they would otherwise become the
    // post-login navigation target and leak the auth token (open redirect).
    expect(extractRedirectUriFromSearch('?redirect_uri=https://evil.com')).toBe('');
    expect(extractRedirectUriFromSearch('?state=https%3A%2F%2Fevil.com')).toBe('');
    // malformed/partial encoding that is not vscode:// must return empty.
    expect(extractRedirectUriFromSearch('?redirect_uri=%E0%A4%A')).toBe('');

    const built = buildVscodeCallbackUrl('vscode://abc/callback', 'tok');
    expect(built).toContain('token=tok');

    const fallbackBuilt = buildVscodeCallbackUrl('vscode://abc/callback?x=1', 'tok2');
    expect(fallbackBuilt).toContain('token=tok2');
    expect(buildVscodeCallbackUrl('vscode://abc/callback', null)).toContain(
      'vscode://abc/callback'
    );

    // A non-vscode:// base must never carry the token to that origin: it falls back
    // to the safe vscode:// default instead of building an https://evil.com?token=... URL.
    const evilBuilt = buildVscodeCallbackUrl('https://evil.com', 'tok3');
    expect(evilBuilt).not.toContain('evil.com');
    expect(evilBuilt).toMatch(/^vscode:\/\//);
    expect(buildVscodeCallbackUrl('://broken', 'tok3')).toMatch(/^vscode:\/\//);

    expect(isVscodeRedirect('vscode://abc')).toBe(true);
    expect(isVscodeRedirect('https://abc')).toBe(false);
  });

  it('maps flow status and resolves current node', () => {
    expect(mapFlowNodeStatusFromEventType('node_started')).toBe('Executing');
    expect(mapFlowNodeStatusFromEventType('node_completed')).toBe('Completed');
    expect(mapFlowNodeStatusFromEventType('node_failed')).toBe('Failed');
    expect(mapFlowNodeStatusFromEventType('other', 'Idle')).toBe('Idle');

    expect(
      resolveCurrentFlowNode({
        status: { current_node: 'n1' },
        eventType: 'node_started',
        nodeId: 'n2',
      })
    ).toBe('n1');
    expect(resolveCurrentFlowNode({ status: {}, eventType: 'node_started', nodeId: 'n2' })).toBe(
      'n2'
    );
    expect(
      resolveCurrentFlowNode({
        status: {},
        eventType: 'noop',
        nodeId: 'n2',
        existingCurrentNode: 'n0',
      })
    ).toBe('n0');
  });

  it('builds flow urls and approval state', () => {
    expect(buildFlowExecuteStreamUrl('flow-1', 'v2')).toBe(
      'https://api.local/api/v1/flows/flow-1/execute/stream?version=v2'
    );
    expect(buildFlowExecuteStreamUrl('flow-1', null)).toBe(
      'https://api.local/api/v1/flows/flow-1/execute/stream'
    );
    expect(buildGenerateFlowDynamicUrl()).toBe(
      'https://api.local/api/v1/flows/generate-flow-dynamic'
    );

    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(1234);
    const approval = buildAwaitingApprovalState({
      parsedEvent: { node_id: 'n1', node_name: 'Approve', node_type: 'human_approval' },
      executionId: 'e1',
      inputRequest: { prompt: 'Approve?', input_type: 'choice', options: ['yes'] },
    });
    expect(approval).toEqual(
      expect.objectContaining({ executionId: 'e1', nodeId: 'n1', capturedAt: 1234 })
    );
    nowSpy.mockRestore();
  });

  it('extracts flow generation errors from event payloads', () => {
    expect(getFlowGenerationErrorDetails({ type: 'ok' })).toBeNull();

    const detail = getFlowGenerationErrorDetails({
      event: { type: 'error', error: { code: 'PROMPT_INJECTION_DETECTED', retryable: false } },
      message: { content: 'blocked' },
    });
    expect(detail).toEqual(
      expect.objectContaining({ code: 'PROMPT_INJECTION_DETECTED', retryable: false })
    );
    expect(detail.message).toContain('unsafe');
  });
});
