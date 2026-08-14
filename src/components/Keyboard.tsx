// src/components/Keyboard.tsx
import { KEYBOARD_ROWS } from './keyboard-layout';
import type { LastKey } from '../engine/types';

interface KeyboardProps {
  activeChar: string | null;
  lastKey: LastKey | null;
}

export function Keyboard({ activeChar, lastKey }: KeyboardProps) {
  const active = activeChar ? activeChar.toLowerCase() : null;
  const flashChar = lastKey ? lastKey.char.toLowerCase() : null;

  return (
    <div className="keyboard" role="group" aria-label="On-screen keyboard">
      {KEYBOARD_ROWS.map((row, ri) => (
        <div className="keyboard-row" key={ri}>
          {row.map((k) => {
            const label = k.label.toLowerCase();
            const classes = ['key', `finger-${k.finger}`];
            if (label === ' ') classes.push('key-space');
            if (active !== null && label === active) classes.push('key-active');
            if (flashChar !== null && label === flashChar) {
              classes.push(lastKey!.correct ? 'key-correct' : 'key-error');
            }
            return (
              <div className={classes.join(' ')} key={label} data-key={label}>
                {label === ' ' ? 'SPACE' : k.label.toUpperCase()}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
