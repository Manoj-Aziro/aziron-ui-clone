import { describe, expect, it } from 'vitest';

import reducer, { closeViewer, openViewer, setCurrentPage, setZoom } from '../documentViewerSlice';

describe('documentViewerSlice', () => {
  it('returns initial state', () => {
    expect(reducer(undefined, { type: 'unknown' })).toEqual({
      isOpen: false,
      originalFile: null,
      convertedData: null,
      zoom: 100,
      currentPage: 1,
    });
  });

  it('opens and closes viewer with reset behavior', () => {
    const payload = {
      originalFile: { name: 'file.pdf', type: 'application/pdf', data: 'abc', size: 11 },
      convertedData: { pages: 2 },
    };

    let state = reducer(undefined, openViewer(payload));
    expect(state.isOpen).toBe(true);
    expect(state.originalFile).toEqual(payload.originalFile);
    expect(state.convertedData).toEqual(payload.convertedData);
    expect(state.zoom).toBe(100);
    expect(state.currentPage).toBe(1);

    state = reducer(state, setZoom(150));
    state = reducer(state, setCurrentPage(3));
    expect(state.zoom).toBe(150);
    expect(state.currentPage).toBe(3);

    state = reducer(state, closeViewer());
    expect(state).toEqual({
      isOpen: false,
      originalFile: null,
      convertedData: null,
      zoom: 100,
      currentPage: 1,
    });
  });
});
