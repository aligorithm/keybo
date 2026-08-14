// src/components/Keyboard.test.tsx
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Keyboard } from './Keyboard';

describe('Keyboard', () => {
  it('renders the QWERTY keys', () => {
    render(<Keyboard activeChar={null} lastKey={null} />);
    expect(screen.getByText('A')).toBeInTheDocument();
    expect(screen.getByText('SPACE')).toBeInTheDocument();
  });

  it('marks the active key', () => {
    render(<Keyboard activeChar="a" lastKey={null} />);
    const a = screen.getByText('A').closest('.key');
    expect(a?.className).toContain('key-active');
  });

  it('flashes the last key as correct or incorrect', () => {
    const { rerender } = render(<Keyboard activeChar="a" lastKey={{ char: 'a', correct: true, seq: 1 }} />);
    expect(screen.getByText('A').closest('.key')?.className).toContain('key-correct');
    rerender(<Keyboard activeChar="a" lastKey={{ char: 'a', correct: false, seq: 2 }} />);
    expect(screen.getByText('A').closest('.key')?.className).toContain('key-error');
  });

  it('colors each key by its finger zone', () => {
    render(<Keyboard activeChar={null} lastKey={null} />);
    const a = screen.getByText('A').closest('.key');
    expect(a?.className).toContain('finger-L-pinky');
  });
});
