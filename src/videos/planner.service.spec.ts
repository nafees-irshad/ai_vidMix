import { describe, expect, it } from 'vitest';
import { sampleTimes } from './planner.service.js';

describe('sampleTimes', () => {
  it('spreads a three-frame model limit across the video', () => {
    expect(sampleTimes(60, 3)).toEqual([0, 29.9, 59.8]);
  });

  it('keeps ordinary frame sampling unchanged', () => {
    expect(sampleTimes(10, 4)).toEqual([0, 2.5, 5, 7.5]);
  });
});
