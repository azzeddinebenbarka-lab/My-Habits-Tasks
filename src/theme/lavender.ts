import type { Theme } from './themes';

export const lavenderTheme = (theme: Theme, isDark: boolean): Theme => ({
  ...theme,
  background: isDark ? '#1D152D' : '#F3EBFC',
  cardBackground: isDark ? '#2A203C' : '#FFFCFF',
  border: isDark ? '#513D66' : '#E5D8F4',
  separator: isDark ? '#49385D' : '#EEE5F8',
  primary: isDark ? '#B890FF' : '#7434C9',
});

export const lavenderAction = '#7434C9';
export const lavenderCard = {
  shadowColor: '#4F3178',
  shadowOpacity: 0.13,
  shadowOffset: { width: 0, height: 3 },
  shadowRadius: 8,
  elevation: 2,
};
