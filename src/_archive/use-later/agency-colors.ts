// Agency badge colors — extracted from MissionsContent.tsx for future use
export const AGENCY_COLORS: Record<string, { bg: string; fg: string }> = {
  NASA:  { bg: 'rgba(60, 130, 246, 0.18)',  fg: '#6ba8ff' },
  ESA:   { bg: 'rgba(45, 190, 180, 0.18)',  fg: '#55ccbb' },
  JAXA:  { bg: 'rgba(220, 70, 70, 0.18)',   fg: '#e07070' },
  CNSA:  { bg: 'rgba(220, 180, 50, 0.18)',  fg: '#ddb844' },
  ISRO:  { bg: 'rgba(240, 140, 40, 0.18)',  fg: '#ee9944' },
  Роскосмос: { bg: 'rgba(140, 120, 220, 0.18)', fg: '#aa99dd' },
};

export const DEFAULT_AGENCY_COLOR = { bg: 'rgba(160, 160, 160, 0.15)', fg: '#999' };
