import { CarColor } from '../core/types.ts';

export interface CarStyle {
  body: string;
  roof: string;
  dark: string;
  light: string;
  symbol: string;
  label: string;
}

/**
 * High-contrast colorblind-friendly palette with distinct roof shapes/symbols.
 */
export const CAR_PALETTE: Record<CarColor, CarStyle> = {
  red: {
    body: '#ef4444',
    roof: '#fca5a5',
    dark: '#991b1b',
    light: '#fee2e2',
    symbol: '●',
    label: 'Đỏ',
  },
  blue: {
    body: '#3b82f6',
    roof: '#93c5fd',
    dark: '#1e40af',
    light: '#dbeafe',
    symbol: '▲',
    label: 'Xanh dương',
  },
  green: {
    body: '#22c55e',
    roof: '#86efac',
    dark: '#166534',
    light: '#dcfce7',
    symbol: '■',
    label: 'Xanh lá',
  },
  yellow: {
    body: '#eab308',
    roof: '#fde047',
    dark: '#854d0e',
    light: '#fef9c3',
    symbol: '★',
    label: 'Vàng',
  },
  purple: {
    body: '#a855f7',
    roof: '#d8b4fe',
    dark: '#6b21a8',
    light: '#f3e8ff',
    symbol: '◆',
    label: 'Tím',
  },
  orange: {
    body: '#f97316',
    roof: '#fdba74',
    dark: '#9a3412',
    light: '#ffedd5',
    symbol: '✚',
    label: 'Cam',
  },
  cyan: {
    body: '#06b6d4',
    roof: '#67e8f9',
    dark: '#155e75',
    light: '#cffafe',
    symbol: '▼',
    label: 'Ngọc',
  },
  pink: {
    body: '#ec4899',
    roof: '#f9a8d4',
    dark: '#9d174d',
    light: '#fce7f3',
    symbol: '♥',
    label: 'Hồng',
  },
};
