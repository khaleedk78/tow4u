export const COLORS = {
  primary: '#6200EA',
  primaryDark: '#3700B3',
  primaryLight: '#BB86FC',
  secondary: '#03DAC6',
  background: '#F5F5F5',
  surface: '#FFFFFF',
  error: '#B00020',
  success: '#4CAF50',
  warning: '#FF9800',
  text: '#1A1A1A',
  textSecondary: '#666666',
  textLight: '#999999',
  border: '#E0E0E0',
  disabled: '#BDBDBD',
  white: '#FFFFFF',
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.5)',
};

export const FONTS = {
  regular: {
    fontWeight: '400' as const,
  },
  medium: {
    fontWeight: '500' as const,
  },
  semiBold: {
    fontWeight: '600' as const,
  },
  bold: {
    fontWeight: '700' as const,
  },
};

export const SIZES = {
  // Global sizes
  base: 8,
  font: 14,
  radius: 12,
  padding: 16,
  paddingLarge: 24,

  // Font sizes
  h1: 32,
  h2: 24,
  h3: 20,
  h4: 18,
  body1: 16,
  body2: 14,
  body3: 12,
  caption: 10,

  // App dimensions
  buttonHeight: 52,
  inputHeight: 52,
  iconSize: 24,
};

export const SERVICE_TYPES = [
  { id: 'flat_tire', label: 'Flat Tire', icon: 'car-tire-alert' },
  { id: 'dead_battery', label: 'Dead Battery / Boost', icon: 'car-battery' },
  { id: 'tow', label: 'Tow', icon: 'tow-truck' },
  { id: 'accident_recovery', label: 'Accident Recovery', icon: 'car-wrench' },
  { id: 'vehicle_stuck', label: 'Vehicle Stuck / Ditch', icon: 'car-off' },
  { id: 'lockout', label: 'Lockout', icon: 'car-key' },
  { id: 'other', label: 'Other', icon: 'help-circle' },
];

export const TRUCK_TYPES = [
  { id: 'flatbed', label: 'Flatbed' },
  { id: 'wheel_lift', label: 'Wheel Lift' },
  { id: 'heavy_duty', label: 'Heavy Duty' },
];

export const REQUEST_STATUS = {
  pending: { label: 'Pending', color: COLORS.warning },
  quoted: { label: 'Quoted', color: COLORS.primary },
  accepted: { label: 'Accepted', color: COLORS.success },
  in_progress: { label: 'In Progress', color: COLORS.primary },
  completed: { label: 'Completed', color: COLORS.success },
  cancelled: { label: 'Cancelled', color: COLORS.error },
};

export const WINNIPEG_CENTER = {
  lat: 49.8951,
  lng: -97.1384,
};

export const MAX_SERVICE_RADIUS_KM = 100;
