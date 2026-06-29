import { beforeEach, describe, expect, it, vi } from 'vitest';

import PulseMessenger, {
  MESSAGE_TYPES,
  destroyPulseMessenger,
  getPulseMessenger,
} from '../pulseMessenger';

describe('pulseMessenger', () => {
  beforeEach(() => {
    destroyPulseMessenger();
    vi.restoreAllMocks();
  });

  it('creates and destroys singleton instance', () => {
    const a = getPulseMessenger();
    const b = getPulseMessenger();
    expect(a).toBe(b);

    destroyPulseMessenger();

    const c = getPulseMessenger();
    expect(c).not.toBe(a);
  });

  it('validates init iframe and allowed origin', () => {
    const messenger = new PulseMessenger();

    expect(() => messenger.init(null)).toThrow('Invalid iframe reference');
    expect(() => messenger.init({ contentWindow: {} }, 'not a url')).toThrow(
      'Invalid target origin'
    );
    expect(() => messenger.init({ contentWindow: {} }, 'https://evil.example.com')).toThrow(
      'Origin not allowed'
    );
  });

  it('initializes idempotently by resetting then adding message listener', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');
    const messenger = new PulseMessenger();
    const iframe = { contentWindow: { postMessage: vi.fn() } };

    messenger.init(iframe, 'http://localhost:8080');
    messenger.init(iframe, 'http://localhost:8080/path?q=1');

    expect(removeSpy).toHaveBeenCalledWith('message', messenger.messageHandler);
    expect(addSpy).toHaveBeenCalledWith('message', messenger.messageHandler);
  });

  it('sends commands and resolves response payload', async () => {
    const messenger = new PulseMessenger();
    const iframeWindow = { postMessage: vi.fn() };
    messenger.init({ contentWindow: iframeWindow }, 'http://localhost:8080');

    const pending = messenger.sendCommand(MESSAGE_TYPES.FILE_OPEN, { filePath: '/tmp/a' }, 1000);
    const [{ requestId }] = iframeWindow.postMessage.mock.calls[0];

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8080',
      data: {
        type: MESSAGE_TYPES.RESPONSE,
        requestId,
        payload: { result: { ok: true } },
      },
    });

    await expect(pending).resolves.toEqual({ ok: true });
  });

  it('rejects command when response carries error or timeout happens', async () => {
    vi.useFakeTimers();

    const messenger = new PulseMessenger();
    const iframeWindow = { postMessage: vi.fn() };
    messenger.init({ contentWindow: iframeWindow }, 'http://localhost:8080');

    const errored = messenger.sendCommand(MESSAGE_TYPES.COMMAND_EXECUTE, { command: 'x' }, 1000);
    const [{ requestId }] = iframeWindow.postMessage.mock.calls[0];

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8080',
      data: {
        type: MESSAGE_TYPES.RESPONSE,
        requestId,
        payload: { error: 'boom' },
      },
    });

    await expect(errored).rejects.toThrow('boom');

    const timeoutPromise = messenger.sendCommand(
      MESSAGE_TYPES.TERMINAL_RUN,
      { command: 'sleep' },
      5
    );
    const timeoutAssertion = expect(timeoutPromise).rejects.toThrow(
      'Command timeout: terminal.run'
    );
    await vi.advanceTimersByTimeAsync(10);
    await timeoutAssertion;

    vi.useRealTimers();
  });

  it('supports event subscriptions and safe listener execution', () => {
    const messenger = new PulseMessenger();
    const iframeWindow = { postMessage: vi.fn() };
    messenger.init({ contentWindow: iframeWindow }, 'http://localhost:8080');

    const callback = vi.fn();
    const unsubscribe = messenger.on(MESSAGE_TYPES.FILE_OPENED, callback);

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8080',
      data: { type: MESSAGE_TYPES.FILE_OPENED, payload: { filePath: '/a' } },
    });
    expect(callback).toHaveBeenCalledWith({ filePath: '/a' });

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = vi.fn(() => {
      throw new Error('listener fail');
    });
    messenger.on(MESSAGE_TYPES.FILE_OPENED, bad);

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8080',
      data: { type: MESSAGE_TYPES.FILE_OPENED, payload: { filePath: '/b' } },
    });
    expect(errorSpy).toHaveBeenCalled();

    unsubscribe();
    messenger.off(MESSAGE_TYPES.FILE_OPENED);

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8080',
      data: { type: MESSAGE_TYPES.FILE_OPENED, payload: { filePath: '/c' } },
    });
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it('posts review comment events without waiting for a response', () => {
    const messenger = new PulseMessenger();
    const iframeWindow = { postMessage: vi.fn() };
    messenger.init({ contentWindow: iframeWindow }, 'http://localhost:8080');

    const payload = { session_id: 's1', comments: [{ id: 'c1' }] };
    messenger.setReviewComments(payload);
    messenger.openReviewComment({ findingId: 'c1' });

    expect(iframeWindow.postMessage).toHaveBeenNthCalledWith(
      1,
      { type: MESSAGE_TYPES.REVIEW_COMMENTS_SET, payload },
      'http://localhost:8080'
    );
    expect(iframeWindow.postMessage).toHaveBeenNthCalledWith(
      2,
      { type: MESSAGE_TYPES.REVIEW_COMMENT_OPEN, payload: { findingId: 'c1' } },
      'http://localhost:8080'
    );
  });

  it('ignores message from wrong source/origin and invalid message shape', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const messenger = new PulseMessenger();
    const iframeWindow = { postMessage: vi.fn() };
    messenger.init({ contentWindow: iframeWindow }, 'http://localhost:8080');

    messenger.handleMessage({
      source: { postMessage: vi.fn() },
      origin: 'http://localhost:8080',
      data: { type: MESSAGE_TYPES.FILE_OPENED },
    });

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8081',
      data: { type: MESSAGE_TYPES.FILE_OPENED },
    });

    messenger.handleMessage({
      source: iframeWindow,
      origin: 'http://localhost:8080',
      data: { payload: 1 },
    });

    expect(warnSpy).toHaveBeenCalledTimes(2);
  });

  it('rejects pending requests when destroyed and supports command helpers', async () => {
    const messenger = new PulseMessenger();
    const iframeWindow = { postMessage: vi.fn() };
    messenger.init({ contentWindow: iframeWindow }, 'http://localhost:8080');

    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const pending = messenger.openFile('/tmp/file');
    const exec = messenger.executeCommand('workbench.action.files.save', 1, 2);
    const terminal = messenger.runTerminalCommand('echo hi');
    const active = messenger.getActiveFile();

    const sent = iframeWindow.postMessage.mock.calls.map(([msg]) => msg.type);
    expect(sent).toEqual([
      MESSAGE_TYPES.FILE_OPEN,
      MESSAGE_TYPES.COMMAND_EXECUTE,
      MESSAGE_TYPES.TERMINAL_RUN,
      MESSAGE_TYPES.GET_ACTIVE_FILE,
    ]);

    messenger.destroy();

    await expect(pending).rejects.toThrow('PulseMessenger destroyed');
    await expect(exec).rejects.toThrow('PulseMessenger destroyed');
    await expect(terminal).rejects.toThrow('PulseMessenger destroyed');
    await expect(active).rejects.toThrow('PulseMessenger destroyed');

    expect(removeSpy).toHaveBeenCalledWith('message', messenger.messageHandler);
    await expect(messenger.sendCommand(MESSAGE_TYPES.FILE_OPEN, {})).rejects.toThrow(
      'PulseMessenger not initialized'
    );
  });
});
