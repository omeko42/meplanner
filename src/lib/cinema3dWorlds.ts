import type { WeddingSettings } from '@/types';

export type Cinema3DWorldId =
  | 'PENDOPO_NUSANTARA'
  | 'GLASS_ATRIUM'
  | 'STARLIGHT_PAVILION';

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
  plates: {
    coverCard: string;
    gateAlpha: string;
    courtyard: string;
    garden: string;
    horizon: string;
  };
}

export const CINEMA_3D_WORLDS: Record<Cinema3DWorldId, Cinema3DWorldConfig> = {
  PENDOPO_NUSANTARA: {
    id: 'PENDOPO_NUSANTARA',
    catalogThemeId: 'cinema-3d-pendopo',
    nameId: 'Pendopo Agung 3D',
    nameEn: 'Royal Javanese Pendopo 3D',
    taglineId: 'Gerbang Gapura Jati Emas, Cahaya Blencong & Melati 3D',
    taglineEn: 'Carved Teak Archway, Golden Blencong Beams & 3D Jasmine Courtyard',
    accentHex: '#E0B45A',
    accentSoftHex: '#F9E8BE',
    textPrimaryHex: '#FFFBF2',
    textMutedHex: '#E9D9B8',
    surfaceBgRgba: 'rgba(26, 17, 10, 0.72)',
    surfaceBorderRgba: 'rgba(224, 180, 90, 0.52)',
    mistRgb: '245, 224, 180',
    backdropColor: '#160E08',
    particleKind: 'blencong_jasmine',
    particleColors: ['#FFFDF7', '#F5D689', '#D9A441', '#F7E7C4'],
    plates: {
      coverCard: '/media/showcase/art-3d-pendopo.jpg',
      gateAlpha: '/media/cinema3d/pendopo-gate.webp',
      courtyard: '/media/cinema3d/pendopo-courtyard.webp',
      garden: '/media/cinema3d/pendopo-garden.webp',
      horizon: '/media/cinema3d/pendopo-horizon.webp',
    },
  },
  GLASS_ATRIUM: {
    id: 'GLASS_ATRIUM',
    catalogThemeId: 'cinema-3d-atrium',
    nameId: 'Atrium Kaca Botani 3D',
    nameEn: 'Botanical Glass Conservatory 3D',
    taglineId: 'Konservatori Kaca Marmer, Anggrek Putih & Sinar Pagi 3D',
    taglineEn: 'Sunlit Marble Glasshouse, White Orchids & 3D Botanical Colonnade',
    accentHex: '#6EA07B',
    accentSoftHex: '#EBF5EE',
    textPrimaryHex: '#FFFDF9',
    textMutedHex: '#E5EFE7',
    surfaceBgRgba: 'rgba(18, 30, 23, 0.68)',
    surfaceBorderRgba: 'rgba(218, 194, 134, 0.52)',
    mistRgb: '246, 249, 244',
    backdropColor: '#111C15',
    particleKind: 'orchid_sunbeam',
    particleColors: ['#FFFFFF', '#F6E8C8', '#C6DEC9', '#FCEFE4'],
    plates: {
      coverCard: '/media/showcase/art-3d-atrium.jpg',
      gateAlpha: '/media/cinema3d/atrium-gate.webp',
      courtyard: '/media/cinema3d/atrium-courtyard.webp',
      garden: '/media/cinema3d/atrium-garden.webp',
      horizon: '/media/cinema3d/atrium-horizon.webp',
    },
  },
  STARLIGHT_PAVILION: {
    id: 'STARLIGHT_PAVILION',
    catalogThemeId: 'cinema-3d-starlight',
    nameId: 'Teras Bintang Senja 3D',
    nameEn: 'Twilight Starlight Pavilion 3D',
    taglineId: 'Paviliun Marmer Tepi Langit, Lentera Emas & Langit Safir 3D',
    taglineEn: 'Travertine Sky Colonnade, Floating Gold Lanterns & 3D Twilight Horizon',
    accentHex: '#D8B36A',
    accentSoftHex: '#F3E5C2',
    textPrimaryHex: '#F8FAFF',
    textMutedHex: '#D4DFEE',
    surfaceBgRgba: 'rgba(12, 20, 36, 0.74)',
    surfaceBorderRgba: 'rgba(216, 179, 106, 0.52)',
    mistRgb: '205, 220, 245',
    backdropColor: '#0A1221',
    particleKind: 'twilight_lantern',
    particleColors: ['#FFE7A8', '#F2C567', '#DCE8FF', '#FFF6DA'],
    plates: {
      coverCard: '/media/showcase/art-3d-starlight.jpg',
      gateAlpha: '/media/cinema3d/starlight-gate.webp',
      courtyard: '/media/cinema3d/starlight-courtyard.webp',
      garden: '/media/cinema3d/starlight-garden.webp',
      horizon: '/media/cinema3d/starlight-horizon.webp',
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

  // Fallback by theme preset
  const preset = String(settings?.themePreset || '').toLowerCase();
  if (preset.includes('sage') || preset.includes('blush') || preset.includes('azure')) {
    return CINEMA_3D_WORLDS.GLASS_ATRIUM;
  }
  if (preset.includes('navy') || preset.includes('midnight')) {
    return CINEMA_3D_WORLDS.STARLIGHT_PAVILION;
  }
  return CINEMA_3D_WORLDS.PENDOPO_NUSANTARA;
}
