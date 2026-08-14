// src/react/useKeystrokeCapture.test.tsx
import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { act } from 'react'; // for dispatching
import { useKeystrokeCapture, eventToChar } from './useKeystrokeCapture';

describe('eventToChar', () => {
  it('returns the character for a printable key', () => {
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'a' }))).toBe('a');
    expect(eventToChar(new KeyboardEvent('keydown', { key: ' ' }))).toBe(' ');
  });
  it('returns null for non-printing or modifier keys', () => {
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'Shift' }))).toBeNull();
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'Enter' }))).toBeNull();
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'Backspace' }))).toBeNull();
  });
  it('returns null when ctrl/meta/alt are held (ignore shortcuts)', () => {
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'r', ctrlKey: true }))).toBeNull();
    expect(eventToChar(new KeyboardEvent('keydown', { key: 'r', metaKey: true }))).toBeNull();
  });
});

describe('useKeystrokeCapture', () => {
  it('calls onChar for printable keydowns while active', () => {
    const onChar = vi.fn();
    renderHook(() => useKeystrokeCapture(onChar, true));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    });
    expect(onChar).toHaveBeenCalledWith('a');
  });

  it('does nothing when not active', () => {
    const onChar = vi.fn();
    renderHook(() => useKeystrokeCapture(onChar, false));
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
    });
    expect(onChar).not.toHaveBeenCalled();
  });
});
