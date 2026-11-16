// src/react/useOnceOnComplete.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useOnceOnComplete } from './useOnceOnComplete';

describe('useOnceOnComplete', () => {
  it('fires once when complete, not on re-renders', () => {
    const onFire = vi.fn();
    const { rerender } = renderHook(({ done }: { done: boolean }) =>
      useOnceOnComplete(done, onFire), { initialProps: { done: false } });
    expect(onFire).not.toHaveBeenCalled();
    rerender({ done: true });
    expect(onFire).toHaveBeenCalledTimes(1);
    rerender({ done: true }); // still complete: no second fire
    expect(onFire).toHaveBeenCalledTimes(1);
  });

  it('re-arms after a reset to incomplete', () => {
    const onFire = vi.fn();
    const { rerender } = renderHook(({ done }: { done: boolean }) =>
      useOnceOnComplete(done, onFire), { initialProps: { done: false } });
    rerender({ done: true });
    rerender({ done: false }); // reset (new target / new round)
    rerender({ done: true });
    expect(onFire).toHaveBeenCalledTimes(2);
  });

  it('tolerates an unstable callback without double-firing', () => {
    const calls: string[] = [];
    const { rerender } = renderHook(({ done, tag }: { done: boolean; tag: string }) =>
      useOnceOnComplete(done, () => calls.push(tag)), { initialProps: { done: true, tag: 'a' } });
    expect(calls).toEqual(['a']);
    rerender({ done: true, tag: 'b' }); // new callback identity, still complete
    expect(calls).toEqual(['a']);
  });
});
