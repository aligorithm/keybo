// Design-system tokens. CSS variables in src/index.css mirror these.
export const COLORS = {
  brand: '#1D9E75',
  ink: '#2C2C2A',
  slate: '#5F5E5A',
  cloud: '#F1EFE8',
  white: '#FFFFFF',
  success: '#639922',
  error: '#E24B4A',
  streak: '#EF9F27',
  spaceAccent: '#378ADD',
  robotAccent: '#D85A30',
  locked: '#B4B2A9',
} as const;

// One color per finger zone for keyboard finger-guidance coloring.
export const FINGER_COLORS: Record<string, string> = {
  'L-pinky': '#378ADD',
  'L-ring': '#1D9E75',
  'L-middle': '#EF9F27',
  'L-index': '#D85A30',
  'R-index': '#D85A30',
  'R-middle': '#EF9F27',
  'R-ring': '#1D9E75',
  'R-pinky': '#378ADD',
  'thumbs': '#639922',
};

export const RADII = { card: 12, button: 8 } as const;
