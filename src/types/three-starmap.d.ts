declare module 'three-starmap/src/data/visibleStarsFormatted.js' {
  export interface HYGStar {
    x: number;
    y: number;
    z: number;
    ra: number;
    dec: number;
    mag: number;
    ci: number;
    bf: string | null;
    hr: number;
    proper: string | null;
    az: number;
    alt: number;
  }
  export const visibleStars: HYGStar[];
}

declare module 'three-starmap/src/data/ConstellationLines.js' {
  export const constelations: Record<string, { count: number; stars: number[] }>;
}
