/* global Event, Headers, ReadableStream, TextEncoder, document, window */

import React from 'react';
import { act, cleanup, renderHook } from '@testing-library/react';

import { parseSseResponseBuffer, useSSE } from '/src/hooks/useSSE.js';

const wait = (ms = 0) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function waitUntil(predicate, label, timeoutMs = 5000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (predicate()) return true;
    await wait(15);
  }
  throw new Error(`Timed out waiting for ${label}`);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function makeFetchMock(queue = []) {
  const fn = async (...args) => {
    fn.calls.push(args);
    const entry = queue.shift();
    if (!entry) {
      return new Promise(() => {});
    }
    if (entry.reject) {
      throw entry.value;
    }
    if (typeof entry === 'function') {
      return entry(...args);
    }
    return entry;
  };
  fn.calls = [];
  return fn;
}

function streamResponse(chunks, options = {}) {
  const encoder = new TextEncoder();
  return {
    ok: options.ok ?? true,
    status: options.status ?? 200,
    url: options.url || 'https://stream.aziron.local/api/events',
    body:
      options.body === null
        ? null
        : new ReadableStream({
            start(controller) {
              chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
              controller.close();
            },
          }),
  };
}

class FakeEventSource {
  constructor(url, opts) {
    this.url = url;
    this.opts = opts;
    this.listeners = {};
    this.onerror = null;
    this.closed = false;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type, listener) {
    this.listeners[type] = this.listeners[type] || [];
    this.listeners[type].push(listener);
  }

  removeEventListener(type, listener) {
    this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== listener);
  }

  emit(type, event = {}) {
    (this.listeners[type] || []).forEach((listener) => listener({ type, ...event }));
  }

  fail(event = {}) {
    this.onerror?.(event);
  }

  close() {
    this.closed = true;
  }
}

FakeEventSource.instances = [];

async function runCase(name, stats, fn) {
  try {
    await fn();
    stats.hookCases += 1;
  } catch (error) {
    stats.failures.push(`${name}: ${error?.message || String(error)}`);
  } finally {
    stats.eventSources = Math.max(stats.eventSources, FakeEventSource.instances.length);
    cleanup();
    await wait();
  }
}

function runParseCases(stats) {
  const parsedEmpty = parseSseResponseBuffer('data: hello');
  assert(parsedEmpty.events.length === 0, 'unterminated SSE event should be retained');
  assert(parsedEmpty.remainder === 'data: hello', 'unterminated remainder should be preserved');
  stats.parseCases += 1;

  const comments = parseSseResponseBuffer(': comment only\n\n');
  assert(comments.events.length === 0, 'comment-only SSE block should be skipped');
  stats.parseCases += 1;

  const parsedMultiple = parseSseResponseBuffer(
    'event: ping\ndata: 1\n\nevent: notification\ndata: {"id":1}\nid: e2\n\ndata: partial',
    'https://origin.aziron.local'
  );
  assert(parsedMultiple.events.length === 2, 'multiple SSE events should parse');
  assert(parsedMultiple.events[1].lastEventId === 'e2', 'last event id should parse');
  assert(parsedMultiple.remainder === 'data: partial', 'partial SSE remainder should stay buffered');
  stats.parseCases += 1;

  const defaultType = parseSseResponseBuffer('data\nfoo: bar\ndata: line2\n\n');
  assert(defaultType.events[0].type === 'message', 'missing event field should default to message');
  assert(defaultType.events[0].data === '\nline2', 'data lines should join with newline');
  stats.parseCases += 1;

  const emptyEventType = parseSseResponseBuffer('event:\ndata: x\n\n');
  assert(emptyEventType.events[0].type === 'message', 'empty event field should default to message');
  stats.parseCases += 1;
}

export async function exerciseSseDeepCoverage() {
  const stats = {
    failures: [],
    parseCases: 0,
    hookCases: 0,
    fetchCalls: 0,
    eventSources: 0,
  };
  const originalEventSource = window.EventSource;
  const originalSetTimeout = window.setTimeout.bind(window);
  const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');

  window.setTimeout = (handler, timeout = 0, ...args) =>
    originalSetTimeout(handler, timeout >= 3000 ? 5 : timeout, ...args);

  try {
    runParseCases(stats);

    await runCase('falsy url returns disconnected controls', stats, async () => {
      const rendered = renderHook(() => useSSE('', { transport: 'fetch', fetchImpl: makeFetchMock() }));
      act(() => rendered.result.current.reconnect());
      act(() => rendered.result.current.close());
      assert(rendered.result.current.isConnected === false, 'falsy URL should stay disconnected');
    });

    await runCase('fetch transport reports missing fetch implementation', stats, async () => {
      const rendered = renderHook(() =>
        useSSE('/api/events', { transport: 'fetch', fetchImpl: null })
      );
      await waitUntil(() => rendered.result.current.error?.message.includes('Fetch SSE'), 'fetch unsupported');
    });

    await runCase('fetch transport reports unreadable body', stats, async () => {
      const fetchImpl = makeFetchMock([{ ok: true, url: 'https://x.test/events', body: null }]);
      const rendered = renderHook(() => useSSE('/api/events', { transport: 'fetch', fetchImpl }));
      await waitUntil(() => rendered.result.current.error?.message.includes('not readable'), 'unreadable body');
      stats.fetchCalls += fetchImpl.calls.length;
    });

    await runCase('fetch transport emits data and reconnects after EOF', stats, async () => {
      const headers = { 'X-Coverage': 'sse' };
      const fetchImpl = makeFetchMock([
        streamResponse(['event: notification\ndata: {"id":1}\nid: fetch-1\n\n']),
        () => new Promise(() => {}),
      ]);
      const rendered = renderHook(() =>
        useSSE('/api/events', {
          transport: 'fetch',
          fetchImpl,
          withCredentials: true,
          headers,
        })
      );
      await waitUntil(() => rendered.result.current.data?.lastEventId === 'fetch-1', 'fetch event data');
      await waitUntil(() => fetchImpl.calls.length >= 2, 'fetch EOF reconnect');
      const firstOptions = fetchImpl.calls[0][1];
      assert(firstOptions.credentials === 'include', 'fetch withCredentials should request include credentials');
      assert(firstOptions.headers instanceof Headers, 'fetch headers should be normalized');
      assert(firstOptions.headers.get('X-Coverage') === 'sse', 'custom fetch header should be forwarded');
      stats.fetchCalls += fetchImpl.calls.length;
    });

    await runCase('fetch transport stops after non-retryable status', stats, async () => {
      const fetchImpl = makeFetchMock([
        {
          ok: false,
          status: 403,
          body: { cancel: async () => undefined },
        },
      ]);
      const rendered = renderHook(() => useSSE('/api/events', { transport: 'fetch', fetchImpl }));
      await waitUntil(() => rendered.result.current.error?.status === 403, 'fetch 403 stop');
      stats.fetchCalls += fetchImpl.calls.length;
    });

    await runCase('fetch transport retries retryable failures', stats, async () => {
      const fetchImpl = makeFetchMock([
        { ok: false, status: 500, body: { cancel: async () => undefined } },
        () => new Promise(() => {}),
      ]);
      const rendered = renderHook(() => useSSE('/api/events', { transport: 'fetch', fetchImpl }));
      await waitUntil(() => rendered.result.current.error?.status === 500, 'fetch 500 error');
      await waitUntil(() => fetchImpl.calls.length >= 2, 'fetch 500 retry');
      stats.fetchCalls += fetchImpl.calls.length;
    });

    await runCase('fetch transport handles thrown errors', stats, async () => {
      const fetchImpl = makeFetchMock([{ reject: true, value: new Error('network down') }, () => new Promise(() => {})]);
      const rendered = renderHook(() => useSSE('/api/events', { transport: 'fetch', fetchImpl }));
      await waitUntil(() => rendered.result.current.error?.message === 'network down', 'fetch thrown error');
      await waitUntil(() => fetchImpl.calls.length >= 2, 'fetch thrown retry');
      stats.fetchCalls += fetchImpl.calls.length;
    });

    await runCase('fetch transport tears down when url changes', stats, async () => {
      const fetchImpl = makeFetchMock([() => new Promise(() => {})]);
      const rendered = renderHook(
        ({ url }) => useSSE(url, { transport: 'fetch', fetchImpl }),
        { initialProps: { url: '/api/events' } }
      );
      await waitUntil(() => fetchImpl.calls.length > 0, 'fetch initial call');
      rendered.rerender({ url: '' });
      assert(rendered.result.current.isConnected === false, 'empty URL rerender should disconnect');
      stats.fetchCalls += fetchImpl.calls.length;
    });

    await runCase('EventSource transport reports unsupported environment', stats, async () => {
      Object.defineProperty(window, 'EventSource', {
        configurable: true,
        writable: true,
        value: undefined,
      });
      const rendered = renderHook(() => useSSE('/api/events', { transport: 'eventsource' }));
      await waitUntil(() => rendered.result.current.error?.message.includes('EventSource'), 'eventsource unsupported');
    });

    await runCase('EventSource transport opens, receives data and handles retryable error', stats, async () => {
      FakeEventSource.instances = [];
      Object.defineProperty(window, 'EventSource', {
        configurable: true,
        writable: true,
        value: FakeEventSource,
      });
      const rendered = renderHook(() =>
        useSSE('/api/events', { transport: 'eventsource', withCredentials: true })
      );
      await waitUntil(() => FakeEventSource.instances.length === 1, 'eventsource created');
      const source = FakeEventSource.instances[0];
      act(() => source.emit('open'));
      assert(rendered.result.current.isConnected === true, 'EventSource open should connect');
      act(() =>
        source.emit('notification', {
          data: '{"id":2}',
          lastEventId: 'eventsource-1',
          origin: 'https://origin.aziron.local',
        })
      );
      assert(rendered.result.current.data?.lastEventId === 'eventsource-1', 'EventSource data should update hook state');
      act(() => source.fail({}));
      await waitUntil(() => FakeEventSource.instances.length >= 2, 'retryable EventSource reconnect');
    });

    await runCase('EventSource transport stops when getToken is empty', stats, async () => {
      FakeEventSource.instances = [];
      const getToken = async () => '';
      Object.defineProperty(window, 'EventSource', {
        configurable: true,
        writable: true,
        value: FakeEventSource,
      });
      const rendered = renderHook(() =>
        useSSE('/api/events', { transport: 'eventsource', getToken })
      );
      await waitUntil(() => rendered.result.current.error?.status === 401, 'empty token 401');
      assert(FakeEventSource.instances.length === 0, 'EventSource should not open without token');
    });

    await runCase('EventSource transport appends token-ready URL and handles fatal status', stats, async () => {
      FakeEventSource.instances = [];
      const getToken = async () => 'token-1';
      Object.defineProperty(window, 'EventSource', {
        configurable: true,
        writable: true,
        value: FakeEventSource,
      });
      const rendered = renderHook(() =>
        useSSE('/api/events', { transport: 'eventsource', getToken })
      );
      await waitUntil(() => FakeEventSource.instances.length === 1, 'token EventSource created');
      act(() => FakeEventSource.instances[0].fail({ status: 410 }));
      await waitUntil(() => rendered.result.current.error?.status === 410, 'EventSource fatal status');
    });

    await runCase('EventSource transport reconnects on online and visible document', stats, async () => {
      FakeEventSource.instances = [];
      Object.defineProperty(window, 'EventSource', {
        configurable: true,
        writable: true,
        value: FakeEventSource,
      });
      renderHook(() => useSSE('/api/events', { transport: 'eventsource' }));
      await waitUntil(() => FakeEventSource.instances.length === 1, 'initial EventSource');
      act(() => window.dispatchEvent(new Event('online')));
      await waitUntil(() => FakeEventSource.instances.length >= 2, 'online reconnect');
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      await waitUntil(() => FakeEventSource.instances.length >= 3, 'visible reconnect');
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      const beforeHidden = FakeEventSource.instances.length;
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      assert(FakeEventSource.instances.length === beforeHidden, 'hidden visibility change should not reconnect');
    });
  } finally {
    window.setTimeout = originalSetTimeout;
    Object.defineProperty(window, 'EventSource', {
      configurable: true,
      writable: true,
      value: originalEventSource,
    });
    if (originalVisibility) {
      Object.defineProperty(document, 'visibilityState', originalVisibility);
    }
    cleanup();
  }

  if (stats.failures.length) {
    throw new Error(stats.failures.join('\n'));
  }

  return stats;
}
