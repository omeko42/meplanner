import type { WeddingSettings } from '@/types';

export type Cinema3DWorldId =
  | 'PENDOPO_NUSANTARA'
  | 'GLASS_ATRIUM'
  | 'STARLIGHT_PAVILION';

export interface Cinema3DScenePalette {
  /** Architectural column / beam color */
  pillarColor: number;
  /** Decorative gold / bronze molding trim */
  trimColor: number;
  /** Ceremonial floor / walkway marble tone */
  floorColor: number;
  /** Flanking reflective water basin tint */
  waterColor: number;
  /** Exponential fog color matching horizon */
  fogColor: number;
  fogDensity: number;
  /** Ambient hemisphere sky & ground lighting */
  hemiSky: number;
  hemiGround: number;
  /** Main warm directional sunlight / moonlight */
  keyLightColor: number;
  keyLightIntensity: number;
  /** Emissive lantern & aisle glow tone */
  lanternColor: number;
  /** Roof style built in Three.js */
  roofStyle: 'JOGLO_BEAMS' | 'GLASS_VAULT' | 'OPEN_COLONNADE';
}

export interface Cinema3DWorldConfig {
  id: Cinema3DWorldId;
  catalogThemeId: string;
  nameId: string;
  nameEn: string;
  taglineId: string;
  taglineEn: string;
  accentHex: string;
  accentSoftHex: string;
  textPrimaryHex: string;
  textMutedHex: string;
  surfaceBgRgba: string;
  surfaceBorderRgba: string;
  mistRgb: string;
  backdropColor: string;
  particleKind: 'blencong_jasmine' | 'orchid_sunbeam' | 'twilight_lantern';
  particleColors: string[];
  /** Real 3D-guided Muse 2.0 r2v single-take 9:16 cinema flythrough MP4 (fast-seek GOP=4) */
  cinemaVideoUrl: string;
  /** Instant first-paint hero poster frame extracted from cinemaVideoUrl */
  cinemaPosterUrl: string;
  scene3d: Cinema3DScenePalette;
  plates: {
    coverCard: string;
    gateAlpha: string;
    courtyard: string;
    garden: string;
    horizon: string;
    /** Full-body alpha-trimmed 2.5D couple standee standing inside the 3D courtyard */
    coupleCutout: string;
    groomCutout: string;
    brideCutout: string;
    floralCluster: string;
  };
}

export const CINEMA_3D_WORLDS: Record<Cinema3DWorldId, Cinema3DWorldConfig> = {
  PENDOPO_NUSANTARA: {
    id: 'PENDOPO_NUSANTARA',
    catalogThemeId: 'cinema-3d-pendopo',
    nameId: 'Pendopo Agung 3D',
    nameEn: 'Royal Javanese Pendopo 3D',
    taglineId: 'Arsitektur Pendopo Jati 3D, Standee Mempelai 2.5D & Cahaya Blencong',
    taglineEn: 'Real 3D Carved Teak Pendopo, 2.5D Couple Standee & Golden Blencong',
    accentHex: '#E0B45A',
    accentSoftHex: '#F9E8BE',
    textPrimaryHex: '#FFFBF2',
    textMutedHex: '#E9D9B8',
    surfaceBgRgba: 'rgba(22, 14, 8, 0.56)',
    surfaceBorderRgba: 'rgba(224, 180, 90, 0.48)',
    mistRgb: '245, 224, 180',
    backdropColor: '#160E08',
    particleKind: 'blencong_jasmine',
    particleColors: ['#FFFDF7', '#F5D689', '#D9A441', '#F7E7C4'],
    cinemaVideoUrl: '/media/cinema3d/pendopo-flythrough.mp4',
    cinemaPosterUrl: '/media/cinema3d/pendopo-poster.webp',
    scene3d: {
      pillarColor: 0x3b2314,
      trimColor: 0xd4a648,
      floorColor: 0x3a2a1d,
      waterColor: 0x16120c,
      fogColor: 0x1a1109,
      fogDensity: 0.022,
      hemiSky: 0xffe4b5,
      hemiGround: 0x2b180a,
      keyLightColor: 0xffd28a,
      keyLightIntensity: 2.35,
      lanternColor: 0xffb84d,
      roofStyle: 'JOGLO_BEAMS',
    },
    plates: {
      coverCard: '/media/showcase/art-3d-pendopo.jpg',
      gateAlpha: '/media/cinema3d/pendopo-gate.webp',
      courtyard: '/media/cinema3d/pendopo-courtyard.webp',
      garden: '/media/cinema3d/pendopo-garden.webp',
      horizon: '/media/cinema3d/pendopo-horizon.webp',
      coupleCutout: '/media/cinema3d/pendopo-couple-cutout.webp',
      groomCutout: '/media/cinema3d/groom-cutout.webp',
      brideCutout: '/media/cinema3d/bride-cutout.webp',
      floralCluster: '/media/cinema3d/floral-cluster-cutout.webp',
    },
  },
  GLASS_ATRIUM: {
    id: 'GLASS_ATRIUM',
    catalogThemeId: 'cinema-3d-atrium',
    nameId: 'Atrium Kaca Botani 3D',
    nameEn: 'Botanical Glass Conservatory 3D',
    taglineId: 'Kubah Kaca Marmer 3D, Standee Mempelai 2.5D & Taman Anggrek',
    taglineEn: 'Real 3D Vaulted Glasshouse, 2.5D Couple Standee & Sunlit Orchids',
    accentHex: '#88C497',
    accentSoftHex: '#EBF7EE',
    textPrimaryHex: '#FFFDF9',
    textMutedHex: '#E5EFE7',
    surfaceBgRgba: 'rgba(16, 28, 21, 0.54)',
    surfaceBorderRgba: 'rgba(218, 198, 148, 0.48)',
    mistRgb: '240, 248, 240',
    backdropColor: '#131F18',
    particleKind: 'orchid_sunbeam',
    particleColors: ['#FFFFFF', '#F6E8C8', '#C6DEC9', '#FCEFE4'],
    cinemaVideoUrl: '/media/cinema3d/atrium-flythrough.mp4',
    cinemaPosterUrl: '/media/cinema3d/atrium-poster.webp',
    scene3d: {
      pillarColor: 0xd9d2c5,
      trimColor: 0x8f774d,
      floorColor: 0x4b473e,
      waterColor: 0x1d2e26,
      fogColor: 0x1b2b21,
      fogDensity: 0.019,
      hemiSky: 0xf6fff6,
      hemiGround: 0x263529,
      keyLightColor: 0xfff3d6,
      keyLightIntensity: 2.5,
      lanternColor: 0xffe9b0,
      roofStyle: 'GLASS_VAULT',
    },
    plates: {
      coverCard: '/media/showcase/art-3d-atrium.jpg',
      gateAlpha: '/media/cinema3d/atrium-gate.webp',
      courtyard: '/media/cinema3d/atrium-courtyard.webp',
      garden: '/media/cinema3d/atrium-garden.webp',
      horizon: '/media/cinema3d/atrium-horizon.webp',
      coupleCutout: '/media/cinema3d/atrium-couple-cutout.webp',
      groomCutout: '/media/cinema3d/groom-cutout.webp',
      brideCutout: '/media/cinema3d/bride-cutout.webp',
      floralCluster: '/media/cinema3d/floral-cluster-cutout.webp',
    },
  },
  STARLIGHT_PAVILION: {
    id: 'STARLIGHT_PAVILION',
    catalogThemeId: 'cinema-3d-starlight',
    nameId: 'Teras Bintang Senja 3D',
    nameEn: 'Twilight Starlight Pavilion 3D',
    taglineId: 'Kolonade Marmer 3D, Standee Mempelai 2.5D & Lentera Langit Safir',
    taglineEn: 'Real 3D Travertine Colonnade, 2.5D Couple Standee & Sky Lanterns',
    accentHex: '#DFBC74',
    accentSoftHex: '#F5E7C6',
    textPrimaryHex: '#F8FAFF',
    textMutedHex: '#D4DFEE',
    surfaceBgRgba: 'rgba(10, 18, 34, 0.56)',
    surfaceBorderRgba: 'rgba(223, 188, 116, 0.48)',
    mistRgb: '205, 220, 245',
    backdropColor: '#0A1221',
    particleKind: 'twilight_lantern',
    particleColors: ['#FFE7A8', '#F2C567', '#DCE8FF', '#FFF6DA'],
    cinemaVideoUrl: '/media/cinema3d/starlight-flythrough.mp4',
    cinemaPosterUrl: '/media/cinema3d/starlight-poster.webp',
    scene3d: {
      pillarColor: 0x26334a,
      trimColor: 0xd8b263,
      floorColor: 0x1d2638,
      waterColor: 0x0b162a,
      fogColor: 0x0b1426,
      fogDensity: 0.02,
      hemiSky: 0x99b8ff,
      hemiGround: 0x131a2b,
      keyLightColor: 0xffd796,
      keyLightIntensity: 2.25,
      lanternColor: 0xffc663,
      roofStyle: 'OPEN_COLONNADE',
    },
    plates: {
      coverCard: '/media/showcase/art-3d-starlight.jpg',
      gateAlpha: '/media/cinema3d/starlight-gate.webp',
      courtyard: '/media/cinema3d/starlight-courtyard.webp',
      garden: '/media/cinema3d/starlight-garden.webp',
      horizon: '/media/cinema3d/starlight-horizon.webp',
      coupleCutout: '/media/cinema3d/starlight-couple-cutout.webp',
      groomCutout: '/media/cinema3d/groom-cutout.webp',
      brideCutout: '/media/cinema3d/bride-cutout.webp',
      floralCluster: '/media/cinema3d/floral-cluster-cutout.webp',
    },
  },
};

export const CINEMA_3D_WORLD_LIST: Cinema3DWorldConfig[] = [
  CINEMA_3D_WORLDS.PENDOPO_NUSANTARA,
  CINEMA_3D_WORLDS.GLASS_ATRIUM,
  CINEMA_3D_WORLDS.STARLIGHT_PAVILION,
];

export function resolveCinema3DWorld(
  settings?: Partial<WeddingSettings> | null,
  explicitThemeId?: string | null
): Cinema3DWorldConfig {
  const explicitWorld = (
    settings as (Partial<WeddingSettings> & { cinema3dWorld?: Cinema3DWorldId }) | null
  )?.cinema3dWorld;
  if (explicitWorld && CINEMA_3D_WORLDS[explicitWorld]) {
    return CINEMA_3D_WORLDS[explicitWorld];
  }

  const rawId = (
    explicitThemeId ||
    settings?.selectedCatalogThemeId ||
    settings?.selectedCatalogThemeName ||
    ''
  )
    .trim()
    .toLowerCase();

  if (
    rawId.includes('atrium') ||
    rawId.includes('botani') ||
    rawId.includes('garden') ||
    rawId.includes('sage')
  ) {
    return CINEMA_3D_WORLDS.GLASS_ATRIUM;
  }
  if (
    rawId.includes('starlight') ||
    rawId.includes('bintang') ||
    rawId.includes('senja') ||
    rawId.includes('midnight') ||
    rawId.includes('gala') ||
    rawId.includes('sapphire')
  ) {
    return CINEMA_3D_WORLDS.STARLIGHT_PAVILION;
  }
  if (
    rawId.includes('pendopo') ||
    rawId.includes('nusantara') ||
    rawId.includes('jawa') ||
    rawId.includes('wayang')
  ) {
    return CINEMA_3D_WORLDS.PENDOPO_NUSANTARA;
  }

  const preset = String(settings?.themePreset || '').toLowerCase();
  if (preset.includes('sage') || preset.includes('blush') || preset.includes('azure')) {
    return CINEMA_3D_WORLDS.GLASS_ATRIUM;
  }
  if (preset.includes('navy') || preset.includes('midnight')) {
    return CINEMA_3D_WORLDS.STARLIGHT_PAVILION;
  }
  return CINEMA_3D_WORLDS.PENDOPO_NUSANTARA;
}
