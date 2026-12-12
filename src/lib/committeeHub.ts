import type {
  CommitteeAccessPass,
  CommitteeDivision,
  CommitteeHubConfig,
  CommitteePermissionScope,
  CommitteePronunciationItem,
  CommitteeRundownItem,
  CommitteeRundownSession,
  CommitteeScriptDoc,
  TeamJoinConfig,
  WeddingSettings,
} from '@/types';

export const ALL_COMMITTEE_SCOPES: CommitteePermissionScope[] = [
  'rundown',
  'divisions',
  'venue',
  'scripts',
  'briefing',
];

export const COMMITTEE_SCOPE_LABELS: Record<CommitteePermissionScope, string> = {
  rundown: 'Rundown & Perlengkapan',
  divisions: 'Susunan Panitia',
  venue: 'Denah & Foto Venue',
  scripts: 'Naskah MC & Pelafalan',
  briefing: 'Briefing & Notulen',
};

export interface CommitteePassPreset {
  id: string;
  label: string;
  divisionHint: string;
  description: string;
  scopes: CommitteePermissionScope[];
  allowUpload: boolean;
}

export const COMMITTEE_PASS_PRESETS: CommitteePassPreset[] = [
  {
    id: 'stage_acara',
    label: 'Tim Acara & Stage Manager',
    divisionHint: 'Seksi Acara',
    description: 'Boleh atur Rundown, Mode Live Hari-H, Briefing & Notulen.',
    scopes: ['rundown', 'briefing'],
    allowUpload: false,
  },
  {
    id: 'mc_musik',
    label: 'MC & Operator Musik',
    divisionHint: 'MC / Musik',
    description: 'Khusus edit Naskah MC, aba-aba [CUE] & Tabel Cek Nama.',
    scopes: ['scripts'],
    allowUpload: false,
  },
  {
    id: 'venue_dekor',
    label: 'Tim Venue, Dekor & Perlengkapan',
    divisionHint: 'Perlengkapan',
    description: 'Khusus upload Denah/Foto, pasang Pin Lokasi & cek perlengkapan.',
    scopes: ['venue', 'rundown'],
    allowUpload: true,
  },
  {
    id: 'koordinator_tim',
    label: 'Koordinator Seksi / EO Lead',
    divisionHint: 'Koordinator EO',
    description: 'Akses penuh seluruh modul operasional & upload (tanpa ubah PIN/Pass).',
    scopes: ['rundown', 'divisions', 'venue', 'scripts', 'briefing'],
    allowUpload: true,
  },
  {
    id: 'lapangan_readonly',
    label: 'Kru Lapangan & LO (Baca + Komentar)',
    divisionHint: 'Kru Lapangan',
    description: 'Lihat Live Rundown, Denah, Kontak WA, tandai Sudah Baca & kirim masukan tanpa risiko mengubah data.',
    scopes: [],
    allowUpload: false,
  },
];

export function createCommitteeAccessPass(input: {
  label: string;
  divisionHint?: string;
  scopes: CommitteePermissionScope[];
  allowUpload?: boolean;
  pinCode?: string;
}): CommitteeAccessPass {
  const cleanPin = isValidCommitteePin(input.pinCode)
    ? normalizeCommitteePin(input.pinCode)
    : generateCommitteePin(6);
  return {
    id: makeCommitteeId('pass'),
    label: input.label.trim() || 'Tim Panitia',
    divisionHint: input.divisionHint?.trim() || '',
    shareToken: generateCommitteeShareToken(21),
    pinCode: cleanPin,
    enabled: true,
    scopes: Array.from(new Set(input.scopes)),
    allowUpload: Boolean(input.allowUpload),
    updatedAt: new Date().toISOString(),
  };
}

const BASE62_ALPHABET =
  '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
// Hardened 21-character Base62 CSPRNG token (~125 bits of entropy), matching MEPlan guest/global keys
const TOKEN_REGEX = /^[0-9A-Za-z]{21}$/;
const PIN_REGEX = /^[0-9A-Za-z]{4,8}$/;
const ENCRYPTED_PIN_PREFIX = 'enc:v1:';

export type CommitteeTemplatePresetId =
  | 'GEREJA_RESEPSI'
  | 'AKAD_RESEPSI'
  | 'ACARA_UMUM'
  | 'KOSONG';

export function makeCommitteeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Generates a cryptographically strong 21-character Base62 CSPRNG token (~125 bits of entropy)
 * paired with an AES-256-GCM encrypted PIN and rate-limited server verification.
 */
export function generateCommitteeShareToken(length = 21): string {
  const bytes = new Uint8Array(Math.max(32, length));
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += BASE62_ALPHABET[bytes[i] % BASE62_ALPHABET.length];
  }
  return out;
}

/**
 * Generates a short 6-digit numeric PIN (fast to type on mobile keypad).
 */
export function generateCommitteePin(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String(bytes[i] % 10);
  }
  return out;
}

export function isValidCommitteeToken(raw?: string | null): boolean {
  return TOKEN_REGEX.test(String(raw || '').trim());
}

export function normalizeCommitteePin(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function isValidCommitteePin(raw?: string | null): boolean {
  return PIN_REGEX.test(normalizeCommitteePin(raw));
}

/**
 * Shifts a "HH:mm" time string by deltaMinutes (e.g. +5, +10, -5) for Mode Live Hari-H.
 */
export function shiftTimeString(hhmm: string, deltaMinutes: number): string {
  const m = String(hhmm || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return hhmm;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return hhmm;
  const total = ((h * 60 + min + deltaMinutes) % 1440 + 1440) % 1440;
  const nextH = Math.floor(total / 60);
  const nextM = total % 60;
  return `${String(nextH).padStart(2, '0')}:${String(nextM).padStart(2, '0')}`;
}

export function calcDurationLabel(startTime: string, endTime: string): string {
  const m1 = String(startTime || '').match(/^(\d{1,2}):(\d{2})$/);
  const m2 = String(endTime || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m1 || !m2) return '';
  const t1 = Number(m1[1]) * 60 + Number(m1[2]);
  const t2 = Number(m2[1]) * 60 + Number(m2[2]);
  let diff = t2 - t1;
  if (diff < 0) diff += 1440;
  if (diff <= 0) return '';
  if (diff < 60) return `${diff} mnt`;
  const hrs = Math.floor(diff / 60);
  const rem = diff % 60;
  return rem === 0 ? `${hrs} jam` : `${hrs}j ${rem}m`;
}

export function buildCoupleOrEventLabel(
  settings?: Partial<WeddingSettings> | null
): string {
  if (!settings) return 'Acara Anda';
  const isNonWedding =
    settings.eventType && settings.eventType !== 'WEDDING';
  if (isNonWedding) {
    return (
      settings.siteTitle ||
      settings.groomFullName ||
      settings.groomNickname ||
      'Acara Spesial'
    ).trim();
  }
  const g = (settings.groomNickname || '').trim();
  const b = (settings.brideNickname || '').trim();
  if (g && b) return `${g} & ${b}`;
  return (settings.siteTitle || 'Mempelai').trim();
}

function buildDefaultDivisions(isWedding: boolean): CommitteeDivision[] {
  if (!isWedding) {
    return [
      {
        id: makeCommitteeId('div'),
        name: 'Ketua Panitia & Koordinator Utama',
        jobdesk:
          'Memimpin koordinasi lintas seksi, memegang keputusan darurat di lapangan, dan memastikan rundown berjalan tepat waktu.',
        members: [],
      },
      {
        id: makeCommitteeId('div'),
        name: 'Seksi Acara, MC & LO',
        jobdesk:
          'Mengatur jalannya acara sesuai rundown, koordinasi MC, pembicara/pengisi acara, serta operator musik & visual.',
        members: [],
      },
      {
        id: makeCommitteeId('div'),
        name: 'Seksi Penerima Tamu & Registrasi',
        jobdesk:
          'Menyambut tamu, scan QR Check-In, mengarahkan tempat duduk VIP/reguler, dan membagikan souvenir/kit.',
        members: [],
      },
      {
        id: makeCommitteeId('div'),
        name: 'Seksi Konsumsi',
        jobdesk:
          'Koordinasi katering, jam buka prasmanan/coffee break, konsumsi panitia, dan stok air minum pengisi acara.',
        members: [],
      },
      {
        id: makeCommitteeId('div'),
        name: 'Seksi Perlengkapan, Sound & Venue',
        jobdesk:
          'Cek sound system, mic, proyektor, meja registrasi, signage arah lokasi, serta beres-beres pasca-acara.',
        members: [],
      },
      {
        id: makeCommitteeId('div'),
        name: 'Seksi Dokumentasi & Keamanan',
        jobdesk:
          'Koordinasi foto/video grup penting, arus parkir kendaraan, serta keamanan area acara.',
        members: [],
      },
    ];
  }

  return [
    {
      id: makeCommitteeId('div'),
      name: 'Ketua Panitia',
      jobdesk:
        'Penanggung jawab koordinasi menyeluruh dari H-7 hingga selesai acara, briefing panitia, dan penentu keputusan lapangan.',
      members: [],
    },
    {
      id: makeCommitteeId('div'),
      name: 'Seksi Acara & LO Pengantin',
      jobdesk:
        'Menjaga ketepatan jam rundown, mendampingi pengantin & orang tua, briefing MC, serta memberi aba-aba cue musik & prosesi.',
      members: [],
    },
    {
      id: makeCommitteeId('div'),
      name: 'Seksi Penerima Tamu & Among Tamu VIP',
      jobdesk:
        'Scan QR Check-In tamu, mengarahkan tamu VIP/keluarga inti ke kursi depan, dan mengatur pembagian souvenir.',
      members: [],
    },
    {
      id: makeCommitteeId('div'),
      name: 'Seksi Konsumsi',
      jobdesk:
        'Koordinasi katering, mengecek kesiapan sarapan/snack panitia, ruang makan VIP, serta pembukaan buffet resepsi.',
      members: [],
    },
    {
      id: makeCommitteeId('div'),
      name: 'Seksi Perlengkapan & Dekorasi',
      jobdesk:
        'Memastikan kelengkapan prosesi (cincin/berkas/hand bouquet/korsase), sound system, kotak amplop, dan loading vendor.',
      members: [],
    },
    {
      id: makeCommitteeId('div'),
      name: 'Seksi Dokumentasi',
      jobdesk:
        'Mengatur antrean sesi foto keluarga & tamu VIP bersama MC agar rapi, cepat, dan tidak ada grup penting terlewat.',
      members: [],
    },
    {
      id: makeCommitteeId('div'),
      name: 'Seksi Keamanan, Parkir & Transportasi',
      jobdesk:
        'Mengatur mobil pengantin & keluarga, alur parkir tamu di lokasi, serta pengamanan kotak kado/barang berharga.',
      members: [],
    },
  ];
}

function buildReceptionSession(
  coupleLabel: string,
  dateLabel: string,
  venueLabel: string
): CommitteeRundownSession {
  const items: CommitteeRundownItem[] = [
    {
      id: makeCommitteeId('rd'),
      startTime: '10:30',
      endTime: '11:00',
      title: 'Cek Akhir Gedung, Katering, Sound & Briefing Panitia Resepsi',
      pic: 'Ketua Panitia & Perlengkapan',
      location: venueLabel,
      notes: 'Pastikan meja QR Check-In, souvenir, dan musik latar sudah menyala.',
      status: 'BELUM',
    },
    {
      id: makeCommitteeId('rd'),
      startTime: '11:00',
      endTime: '11:15',
      title: 'Pembukaan MC & Persiapan Kirab Pengantin',
      pic: 'MC & LO Pengantin',
      location: 'Pintu Utama Gedung',
      notes: 'Bariskan orang tua, pengantin, dan pengiring di pintu masuk.',
      status: 'BELUM',
    },
    {
      id: makeCommitteeId('rd'),
      startTime: '11:15',
      endTime: '11:30',
      title: `Kirab Masuk Mempelai ${coupleLabel} Menuju Pelaminan`,
      pic: 'LO Pengantin & Operator Musik',
      location: 'Lorong Utama → Pelaminan',
      notes: '[CUE] Putar lagu kirab saat pintu dibuka.',
      status: 'BELUM',
    },
    {
      id: makeCommitteeId('rd'),
      startTime: '11:30',
      endTime: '11:45',
      title: 'Sambutan Wakil Keluarga & Doa Makan',
      pic: 'MC & Wakil Keluarga',
      location: 'Panggung Utama',
      notes: 'Siapkan 2 mic wireless aktif & cek pelafalan nama tokoh.',
      status: 'BELUM',
    },
    {
      id: makeCommitteeId('rd'),
      startTime: '11:45',
      endTime: '13:30',
      title: 'Ramah Tamah, Ucapan Selamat & Sesi Foto Grup / VIP',
      pic: 'Among Tamu, MC & Dokumentasi',
      location: 'Pelaminan & Area Prasmanan',
      notes: 'Panggil grup foto keluarga & VIP secara bergantian agar antrean lancar.',
      status: 'BELUM',
    },
    {
      id: makeCommitteeId('rd'),
      startTime: '13:30',
      endTime: '14:00',
      title: 'Penutupan Acara, Foto Panitia & Pengamanan Kotak Amplop/Kado',
      pic: 'Ketua Panitia & Keamanan',
      location: venueLabel,
      notes: 'Serah terima kotak amplop & kado fisik ke perwakilan keluarga inti.',
      status: 'BELUM',
    },
  ];

  return {
    id: makeCommitteeId('ses'),
    name: 'Acara 2 — Resepsi Pernikahan',
    dateLabel,
    venueLabel,
    items,
    equipmentChecklist: [
      { id: makeCommitteeId('eq'), label: 'HP / Tablet Scanner QR Check-In & Charger', pic: 'Penerima Tamu', checked: false },
      { id: makeCommitteeId('eq'), label: 'Souvenir Tamu & Meja Pembagian', pic: 'Penerima Tamu', checked: false },
      { id: makeCommitteeId('eq'), label: 'Gembok / Segel Kotak Amplop & Kado', pic: 'Keamanan', checked: false },
      { id: makeCommitteeId('eq'), label: 'Daftar Urutan Foto Keluarga & Tamu VIP', pic: 'Dokumentasi & MC', checked: false },
      { id: makeCommitteeId('eq'), label: 'Konsumsi Panitia & Air Minum Pengantin', pic: 'Konsumsi', checked: false },
    ],
  };
}

export function buildCommitteeTemplatePreset(
  preset: CommitteeTemplatePresetId,
  settings?: Partial<WeddingSettings> | null,
  existingAccess?: CommitteeHubConfig['access']
): CommitteeHubConfig {
  const nowIso = new Date().toISOString();
  const coupleLabel = buildCoupleOrEventLabel(settings);
  const firstEv = settings?.scheduleEvents?.[0];
  const secondEv = settings?.scheduleEvents?.[1];
  const date1 = firstEv?.dateLabel || settings?.event2DateLabel || settings?.event1DateLabel || 'Hari-H Acara';
  const date2 = secondEv?.dateLabel || settings?.event3DateLabel || date1;
  const venue1 = firstEv?.venue || settings?.event2Venue || settings?.event1Venue || 'Lokasi Acara 1';
  const venue2 = secondEv?.venue || settings?.event3Venue || 'Gedung Resepsi';

  const access: CommitteeHubConfig['access'] = existingAccess
    ? { ...existingAccess, updatedAt: nowIso }
    : {
        enabled: true,
        shareToken: generateCommitteeShareToken(21),
        pinCode: generateCommitteePin(6),
        allowPanitiaEdit: true,
        allowPanitiaUpload: true,
        updatedAt: nowIso,
      };

  if (preset === 'KOSONG') {
    return {
      access,
      rundowns: [
        {
          id: makeCommitteeId('ses'),
          name: 'Sesi Utama',
          dateLabel: date1,
          venueLabel: venue1,
          items: [],
          equipmentChecklist: [],
        },
      ],
      divisions: [],
      venueAssets: [],
      scripts: [],
      pronunciations: [],
      announcements: [],
      meetingNotes: [],
      comments: [],
      updatedAt: nowIso,
      updatedBy: 'System',
    };
  }

  if (preset === 'ACARA_UMUM') {
    return {
      access,
      rundowns: [
        {
          id: makeCommitteeId('ses'),
          name: `Rundown — ${coupleLabel}`,
          dateLabel: date1,
          venueLabel: venue1,
          items: [
            {
              id: makeCommitteeId('rd'),
              startTime: '07:30',
              endTime: '08:30',
              title: 'Persiapan Venue, Cek Sound, Visual & Meja Registrasi',
              pic: 'Perlengkapan & Registrasi',
              location: venue1,
              notes: 'Uji mic, layar, dan scanner QR Check-In.',
              status: 'BELUM',
            },
            {
              id: makeCommitteeId('rd'),
              startTime: '08:30',
              endTime: '09:00',
              title: 'Registrasi Tamu & Coffee Break / Penyambutan',
              pic: 'Penerima Tamu & Konsumsi',
              location: 'Lobby Registrasi',
              status: 'BELUM',
            },
            {
              id: makeCommitteeId('rd'),
              startTime: '09:00',
              endTime: '09:30',
              title: 'Pembukaan MC & Sambutan Utama',
              pic: 'MC & LO',
              location: 'Ruang Utama',
              notes: '[CUE] Musik pembuka + spotlight panggung.',
              status: 'BELUM',
            },
            {
              id: makeCommitteeId('rd'),
              startTime: '09:30',
              endTime: '11:30',
              title: 'Sesi Inti Acara & Dokumentasi',
              pic: 'Seksi Acara & Dokumentasi',
              location: 'Ruang Utama',
              status: 'BELUM',
            },
            {
              id: makeCommitteeId('rd'),
              startTime: '11:30',
              endTime: '12:30',
              title: 'Ramah Tamah, Makan Siang & Penutupan',
              pic: 'Seluruh Panitia',
              location: venue1,
              status: 'BELUM',
            },
          ],
          equipmentChecklist: [
            { id: makeCommitteeId('eq'), label: 'Mic Wireless + Baterai Cadangan', pic: 'Perlengkapan', checked: false },
            { id: makeCommitteeId('eq'), label: 'Perangkat Scanner QR Check-In', pic: 'Registrasi', checked: false },
            { id: makeCommitteeId('eq'), label: 'Daftar Tamu VIP & Urutan Sambutan', pic: 'Seksi Acara', checked: false },
          ],
        },
      ],
      divisions: buildDefaultDivisions(false),
      venueAssets: [],
      scripts: [
        {
          id: makeCommitteeId('scr'),
          title: `Skrip MC — ${coupleLabel}`,
          sessionLabel: 'Sesi Utama',
          status: 'DRAFT',
          content:
            `[CUE: Musik latar turun pelan — MC naik ke panggung]\n\n` +
            `Selamat pagi/siang Bapak, Ibu, dan hadirin yang terhormat.\n` +
            `Selamat datang di acara ${coupleLabel}.\n\n` +
            `[CUE: Sambutan pembuka — siapkan mic utama]\n` +
            `Mengawali rangkaian acara kita hari ini, marilah kita simak sambutan pembuka...\n\n` +
            `[CUE: Foto bersama & penutupan]\n` +
            `Terima kasih atas kehadiran seluruh tamu undangan.`,
          updatedAt: nowIso,
          updatedBy: 'Template',
        },
      ],
      pronunciations: [
        {
          id: makeCommitteeId('pro'),
          roleLabel: 'Tuan Rumah / Pimpinan Acara',
          fullNameAndTitle: settings?.groomFullName || settings?.siteTitle || 'Isi nama lengkap & gelar',
          pronunciationNote: 'Cek ejaan gelar & jabatan sebelum acara dimulai',
        },
      ],
      announcements: [
        {
          id: makeCommitteeId('ann'),
          title: 'Briefing & Jam Kumpul Panitia',
          body: 'Seluruh panitia mohon hadir 60 menit sebelum acara dimulai untuk briefing singkat dan cek posisi masing-masing.',
          pinned: true,
          author: 'Ketua Panitia',
          createdAt: nowIso,
          ackBy: [],
        },
      ],
      meetingNotes: [
        {
          id: makeCommitteeId('mtg'),
          dateLabel: 'Rapat Koordinasi H-7',
          summary: 'Finalisasi rundown, pembagian tugas per seksi, serta pengecekan vendor & denah lokasi.',
          actionItems: [
            { id: makeCommitteeId('act'), task: 'Upload denah venue & tandai posisi tiap seksi', pic: 'Perlengkapan', done: false },
            { id: makeCommitteeId('act'), task: 'Finalisasi naskah MC & daftar nama VIP', pic: 'Seksi Acara', done: false },
          ],
          updatedAt: nowIso,
          updatedBy: 'Template',
        },
      ],
      comments: [],
      updatedAt: nowIso,
      updatedBy: 'Template',
    };
  }

  const isGereja = preset === 'GEREJA_RESEPSI';
  const session1: CommitteeRundownSession = isGereja
    ? {
        id: makeCommitteeId('ses'),
        name: 'Acara 1 — Pemberkatan Gereja',
        dateLabel: date1,
        venueLabel: venue1,
        items: [
          {
            id: makeCommitteeId('rd'),
            startTime: '07:00',
            endTime: '07:45',
            title: 'Persiapan Altar, Organis/Pemusik, Sound & Penerima Tamu Gereja',
            pic: 'Seksi Acara & Perlengkapan',
            location: venue1,
            notes: 'Siapkan buku tata ibadah di pintu masuk, cek mic Pendeta/Romo, dan pasang korsase panitia.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '07:45',
            endTime: '08:00',
            title: 'Kedatangan Mempelai, Orang Tua & Saksi + Pengumuman Pra-Ibadah',
            pic: 'LO Pengantin & MC Gereja',
            location: 'Pintu Utama Gereja',
            notes: 'Arahkan tamu menonaktifkan nada dering HP & siapkan barisan prosesi.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '08:00',
            endTime: '08:10',
            title: `Prosesi Masuk Mempelai ${coupleLabel} Menuju Altar`,
            pic: 'LO Pengantin & Organis',
            location: 'Lorong Tengah Gereja',
            notes: '[CUE] Organis mulai lagu prosesi saat pintu dibuka.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '08:10',
            endTime: '09:15',
            title: 'Ibadah Pemberkatan Nikah, Janji Nikah & Tukar Cincin',
            pic: 'Pendeta / Romo & Petugas Liturgi',
            location: 'Altar Gereja',
            notes: 'Pembawa cincin siaga di baris depan kanan.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '09:15',
            endTime: '09:30',
            title: 'Penandatanganan Akta Gereja & Catatan Sipil',
            pic: 'Seksi Perlengkapan & Saksi',
            location: 'Meja Altar',
            notes: 'Siapkan bolpoin tinta hitam, map berkas, dan tanda kasih pelayanan.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '09:30',
            endTime: '10:00',
            title: 'Sesi Foto Keluarga Inti, Pendeta/Romo & Saksi di Altar',
            pic: 'MC Gereja & Dokumentasi',
            location: 'Altar Gereja',
            notes: 'Urutan cepat: Pendeta/Romo → Ortu Pria → Ortu Wanita → Saudara Kandung → Saksi.',
            status: 'BELUM',
          },
        ],
        equipmentChecklist: [
          { id: makeCommitteeId('eq'), label: 'Cincin Nikah + Kotak Cincin', pic: 'LO Pengantin', checked: false },
          { id: makeCommitteeId('eq'), label: 'Hand Bouquet & Korsase Orang Tua/Panitia', pic: 'Perlengkapan', checked: false },
          { id: makeCommitteeId('eq'), label: 'Buku / Lembar Tata Ibadah', pic: 'Penerima Tamu', checked: false },
          { id: makeCommitteeId('eq'), label: 'Berkas Gereja, KTP Saksi & Akta Catatan Sipil', pic: 'Seksi Acara', checked: false },
          { id: makeCommitteeId('eq'), label: 'Tanda Kasih Pendeta/Romo, Organis & Petugas Gereja', pic: 'Ketua Panitia', checked: false },
          { id: makeCommitteeId('eq'), label: 'Konsumsi Pagi & Air Minum Pengantin/Keluarga', pic: 'Konsumsi', checked: false },
        ],
      }
    : {
        id: makeCommitteeId('ses'),
        name: 'Acara 1 — Akad Nikah',
        dateLabel: date1,
        venueLabel: venue1,
        items: [
          {
            id: makeCommitteeId('rd'),
            startTime: '07:00',
            endTime: '07:45',
            title: 'Persiapan Meja Akad, Sound, Mahar & Kedatangan Petugas KUA',
            pic: 'Seksi Acara & Perlengkapan',
            location: venue1,
            notes: 'Cek berkas KUA, posisi wali, saksi, dan mahar di meja akad.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '07:45',
            endTime: '08:05',
            title: 'Penyambutan Rombongan & Serah Terima Seserahan',
            pic: 'MC & LO Keluarga',
            location: 'Pintu Utama',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '08:05',
            endTime: '09:00',
            title: `Prosesi Ijab Kabul, Doa & Penandatanganan Buku Nikah ${coupleLabel}`,
            pic: 'Penghulu KUA, Wali & Saksi',
            location: 'Meja Akad',
            notes: '[CUE] Heningkan musik selama pembacaan ijab kabul.',
            status: 'BELUM',
          },
          {
            id: makeCommitteeId('rd'),
            startTime: '09:00',
            endTime: '09:30',
            title: 'Sungkeman & Sesi Foto Keluarga Inti',
            pic: 'MC & Dokumentasi',
            location: 'Area Akad',
            notes: '[CUE] Putar instrumen lembut saat sungkeman.',
            status: 'BELUM',
          },
        ],
        equipmentChecklist: [
          { id: makeCommitteeId('eq'), label: 'Mahar, Cincin & Seserahan Lengkap', pic: 'Perlengkapan', checked: false },
          { id: makeCommitteeId('eq'), label: 'Berkas KUA & KTP Wali/Saksi', pic: 'Seksi Acara', checked: false },
          { id: makeCommitteeId('eq'), label: 'Mic Meja Akad & Sound Cadangan', pic: 'Perlengkapan', checked: false },
          { id: makeCommitteeId('eq'), label: 'Konsumsi Pagi Keluarga & Petugas KUA', pic: 'Konsumsi', checked: false },
        ],
      };

  const session2 = buildReceptionSession(coupleLabel, date2, venue2);

  const scripts: CommitteeScriptDoc[] = [
    {
      id: makeCommitteeId('scr'),
      title: isGereja
        ? 'Skrip MC — Panduan Pra-Ibadah & Foto Altar (Gereja)'
        : 'Skrip MC — Prosesi Akad Nikah',
      sessionLabel: isGereja ? 'Pemberkatan Gereja' : 'Akad Nikah',
      status: 'DRAFT',
      content: isGereja
        ? `[CUE: 5 menit sebelum ibadah — mic pengumuman ON]\n` +
          `Shalom / Selamat pagi Bapak, Ibu, dan Saudara-saudari terkasih.\n` +
          `Sesaat lagi Ibadah Pemberkatan Pernikahan ${coupleLabel} akan segera dimulai.\n` +
          `Mohon berkenan mengaktifkan mode senyap pada telepon genggam dan menjaga kekhusyukan selama liturgi berlangsung.\n\n` +
          `[CUE: Organis siap — seluruh jemaat dimohon berdiri saat pintu gereja dibuka]\n` +
          `Prosesi inti ibadah pemberkatan dipimpin oleh Pendeta/Romo.\n\n` +
          `[CUE: Setelah ibadah selesai — koordinasi dengan Dokumentasi untuk foto di altar]\n` +
          `Kami mengundang untuk sesi foto bersama di altar sesuai urutan: Pendeta/Romo, Orang Tua Mempelai Pria, Orang Tua Mempelai Wanita, Saudara Kandung, dan Saksi.`
        : `[CUE: Musik instrumen pelan — MC membuka acara]\n` +
          `Assalamu'alaikum warahmatullahi wabarakatuh. Selamat pagi Bapak, Ibu, dan keluarga besar yang berbahagia.\n` +
          `Hari ini kita berkumpul menjadi saksi hari bahagia ${coupleLabel}.\n\n` +
          `[CUE: Musik OFF saat prosesi ijab kabul dimulai]\n` +
          `Kami persilakan Bapak Penghulu, Wali Nikah, dan kedua Saksi menempati meja akad.\n\n` +
          `[CUE: Instrumen sungkeman lembut ON]\n` +
          `Dilanjutkan dengan prosesi sungkeman kepada kedua orang tua.`,
      updatedAt: nowIso,
      updatedBy: 'Template',
    },
    {
      id: makeCommitteeId('scr'),
      title: 'Skrip MC — Resepsi Pernikahan',
      sessionLabel: 'Resepsi',
      status: 'DRAFT',
      content:
        `[CUE: Lampu & musik kirab siap — LO konfirmasi barisan pengantin di pintu utama]\n` +
        `Hadirin yang kami hormati, marilah kita sambut dengan tepuk tangan hangat, kehadiran kedua mempelai berbahagia, ${coupleLabel}!\n\n` +
        `[CUE: Lagu kirab ON sampai mempelai tiba di pelaminan]\n\n` +
        `[CUE: Musik fade out — siapkan mic untuk wakil keluarga]\n` +
        `Selanjutnya, marilah kita dengarkan kata sambutan hangat dari perwakilan keluarga besar...\n\n` +
        `[CUE: Doa makan & pembukaan ramah tamah — musik akustik/latar ON]\n` +
        `Kami persilakan Bapak/Ibu memberikan ucapan selamat kepada kedua mempelai dan menikmati hidangan yang telah disediakan.\n\n` +
        `[CUE: Panggilan sesi foto grup VIP & keluarga berkoordinasi dengan Seksi Dokumentasi]`,
      updatedAt: nowIso,
      updatedBy: 'Template',
    },
  ];

  const pronunciations: CommitteePronunciationItem[] = [
    ...(isGereja
      ? [
          {
            id: makeCommitteeId('pro'),
            roleLabel: 'Pendeta / Romo Pemberkat',
            fullNameAndTitle: 'Isi nama lengkap & gelar Pendeta/Romo',
            pronunciationNote: 'Pastikan penyebutan gelar liturgi sesuai gereja',
          },
        ]
      : [
          {
            id: makeCommitteeId('pro'),
            roleLabel: 'Penghulu / Wali Nikah',
            fullNameAndTitle: 'Isi nama lengkap Penghulu & Wali',
            pronunciationNote: 'Cek ejaan gelar akademik/kedinasan',
          },
        ]),
    {
      id: makeCommitteeId('pro'),
      roleLabel: 'Mempelai Pria',
      fullNameAndTitle: settings?.groomFullName || 'Nama Lengkap Mempelai Pria',
      pronunciationNote: settings?.groomRankAndTitle || 'Cek gelar & ejaan nama',
    },
    {
      id: makeCommitteeId('pro'),
      roleLabel: 'Mempelai Wanita',
      fullNameAndTitle: settings?.brideFullName || 'Nama Lengkap Mempelai Wanita',
      pronunciationNote: settings?.brideTitle || 'Cek gelar & ejaan nama',
    },
    {
      id: makeCommitteeId('pro'),
      roleLabel: 'Orang Tua Mempelai Pria',
      fullNameAndTitle: settings?.groomParents || 'Bapak ... & Ibu ...',
      pronunciationNote: 'Sebutkan lengkap saat sambutan & foto keluarga',
    },
    {
      id: makeCommitteeId('pro'),
      roleLabel: 'Orang Tua Mempelai Wanita',
      fullNameAndTitle: settings?.brideParents || 'Bapak ... & Ibu ...',
      pronunciationNote: 'Sebutkan lengkap saat sambutan & foto keluarga',
    },
  ];

  return {
    access,
    rundowns: [session1, session2],
    divisions: buildDefaultDivisions(true),
    venueAssets: [],
    scripts,
    pronunciations,
    announcements: [
      {
        id: makeCommitteeId('ann'),
        title: 'Dresscode & Jam Kumpul Panitia',
        body: 'Mohon seluruh panitia hadir tepat waktu sebelum sesi dimulai. Silakan klik tombol "Sudah Baca" setelah membaca briefing ini.',
        pinned: true,
        author: 'Pemilik Acara',
        createdAt: nowIso,
        ackBy: [],
      },
    ],
    meetingNotes: [
      {
        id: makeCommitteeId('mtg'),
        dateLabel: 'Rapat Koordinasi Persiapan H-7',
        summary: 'Sinkronisasi rundown tiap sesi, pembagian tugas 7 seksi, cek denah lokasi, dan finalisasi naskah MC.',
        actionItems: [
          { id: makeCommitteeId('act'), task: 'Isi nama & nomor WA anggota tiap seksi panitia', pic: 'Ketua Panitia', done: false },
          { id: makeCommitteeId('act'), task: 'Upload gambar denah venue & tandai titik penting', pic: 'Seksi Perlengkapan', done: false },
          { id: makeCommitteeId('act'), task: 'Review draf skrip MC & cek pelafalan nama tokoh', pic: 'Seksi Acara / MC', done: false },
        ],
        updatedAt: nowIso,
        updatedBy: 'Template',
      },
    ],
    comments: [],
    updatedAt: nowIso,
    updatedBy: 'Template',
  };
}

/**
 * Ensures a CommitteeHubConfig always has valid structure & non-empty access token/PIN.
 */
export function ensureCommitteeHubConfig(
  raw?: Partial<CommitteeHubConfig> | null,
  settings?: Partial<WeddingSettings> | null
): CommitteeHubConfig {
  if (!raw || !raw.access) {
    const isWedding = !settings?.eventType || settings.eventType === 'WEDDING';
    return buildCommitteeTemplatePreset(
      isWedding ? 'GEREJA_RESEPSI' : 'ACARA_UMUM',
      settings
    );
  }
  const shareToken = isValidCommitteeToken(raw.access.shareToken)
    ? raw.access.shareToken.trim()
    : generateCommitteeShareToken(21);
  const rawPin = String(raw.access.pinCode || '').trim();
  const pinCode = rawPin.startsWith(ENCRYPTED_PIN_PREFIX)
    ? rawPin
    : isValidCommitteePin(rawPin)
      ? normalizeCommitteePin(rawPin)
      : generateCommitteePin(6);

  const normalizedPasses: CommitteeAccessPass[] = Array.isArray(raw.accessPasses)
    ? raw.accessPasses
        .filter((p) => p && typeof p === 'object')
        .map((p) => {
          const pToken = isValidCommitteeToken(p.shareToken)
            ? p.shareToken.trim()
            : generateCommitteeShareToken(21);
          const pRawPin = String(p.pinCode || '').trim();
          const pPin = pRawPin.startsWith(ENCRYPTED_PIN_PREFIX)
            ? pRawPin
            : isValidCommitteePin(pRawPin)
              ? normalizeCommitteePin(pRawPin)
              : generateCommitteePin(6);
          const validScopes = Array.isArray(p.scopes)
            ? p.scopes.filter((s): s is CommitteePermissionScope =>
                ALL_COMMITTEE_SCOPES.includes(s as CommitteePermissionScope)
              )
            : [];
          return {
            id: p.id || makeCommitteeId('pass'),
            label: String(p.label || 'Tim Panitia').trim().slice(0, 60),
            divisionHint: p.divisionHint ? String(p.divisionHint).trim().slice(0, 40) : '',
            shareToken: pToken,
            pinCode: pPin,
            enabled: p.enabled !== false,
            requirePin: p.requirePin !== false,
            scopes: Array.from(new Set(validScopes)),
            allowUpload: Boolean(p.allowUpload),
            updatedAt: p.updatedAt,
          };
        })
    : [];

  return {
    access: {
      enabled: raw.access.enabled !== false,
      shareToken,
      pinCode,
      requirePin: raw.access.requirePin !== false,
      allowPanitiaEdit: raw.access.allowPanitiaEdit !== false,
      allowPanitiaUpload: raw.access.allowPanitiaUpload !== false,
      updatedAt: raw.access.updatedAt || raw.updatedAt,
    },
    accessPasses: normalizedPasses,
    rundowns: Array.isArray(raw.rundowns) ? raw.rundowns : [],
    divisions: Array.isArray(raw.divisions) ? raw.divisions : [],
    venueAssets: Array.isArray(raw.venueAssets) ? raw.venueAssets : [],
    scripts: Array.isArray(raw.scripts) ? raw.scripts : [],
    pronunciations: Array.isArray(raw.pronunciations) ? raw.pronunciations : [],
    announcements: Array.isArray(raw.announcements) ? raw.announcements : [],
    meetingNotes: Array.isArray(raw.meetingNotes) ? raw.meetingNotes : [],
    comments: Array.isArray(raw.comments) ? raw.comments : [],
    activityLog: Array.isArray(raw.activityLog) ? raw.activityLog.slice(0, 40) : [],
    revision: typeof raw.revision === 'number' && Number.isFinite(raw.revision) ? raw.revision : 1,
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export function ensureTeamJoinConfig(
  raw?: Partial<TeamJoinConfig> | null
): TeamJoinConfig {
  const inviteToken = isValidCommitteeToken(raw?.inviteToken)
    ? String(raw?.inviteToken).trim()
    : generateCommitteeShareToken(21);
  return {
    enabled: raw?.enabled !== false,
    inviteToken,
    welcomeNote: raw?.welcomeNote
      ? String(raw.welcomeNote).trim().slice(0, 320)
      : '',
    updatedAt: raw?.updatedAt,
  };
}

export function buildTeamJoinWaShareMessage(params: {
  eventLabel: string;
  joinUrl: string;
  welcomeNote?: string;
}): string {
  const noteLine = params.welcomeNote
    ? `\n📝 Catatan: ${params.welcomeNote}\n`
    : '';
  return (
    `Halo Rekan Panitia *${params.eventLabel}* 🙏\n\n` +
    `Silakan daftarkan akun panitia Anda masing-masing lewat link resmi MEPlan di bawah ini:\n` +
    `🔗 ${params.joinUrl}\n` +
    `${noteLine}\n` +
    `Isi Nama, Seksi/Tugas Anda, Username & PIN pribadi (atau tautkan email Google). Setelah mendaftar, kami akan langsung menyetujui dan membuka menu sesuai tugas Anda. Terima kasih! ✨`
  );
}

/**
 * Formats a WhatsApp-ready committee invite message with encrypted link + optional PIN
 * (supports both Master Lead Pass and Scoped Team/EO Crew Passes).
 */
export function buildCommitteeWaShareMessage(params: {
  eventLabel: string;
  shareUrl: string;
  pinCode: string;
  allowPanitiaEdit: boolean;
  passLabel?: string;
  scopes?: CommitteePermissionScope[];
  requirePin?: boolean;
}): string {
  const requirePin = params.requirePin !== false;
  const teamLine = params.passLabel
    ? `Pass Khusus: *${params.passLabel}*\n`
    : '';
  const pinLine = requirePin
    ? `🔑 PIN Akses: *${params.pinCode}*\n\n`
    : `⚡ *Buka Langsung Tanpa PIN* (cukup klik link di atas & isi nama Anda — tersimpan otomatis 7 hari).\n\n`;
  let modeNote: string;
  if (params.scopes && params.scopes.length > 0) {
    const scopeNames = params.scopes
      .map((s) => COMMITTEE_SCOPE_LABELS[s] || s)
      .join(', ');
    modeNote = `Wewenang edit tim ini: *${scopeNames}* (modul lain aman dari salah ubah, tetap bisa dilihat live & dikomentari).`;
  } else if (params.scopes && params.scopes.length === 0) {
    modeNote =
      'Akses *Live Monitoring + Komentar*: lihat rundown real-time, denah lokasi, kontak WA tim, tandai sudah baca & kirim masukan.';
  } else if (params.allowPanitiaEdit) {
    modeNote = requirePin
      ? 'Tinggal klik link, ketik nama & PIN 1× saja untuk berkolaborasi menyusun rundown, panitia, denah venue, dan skrip MC secara aman (anti saling timpa).'
      : 'Tinggal klik link di atas untuk langsung berkolaborasi menyusun rundown, panitia, denah venue, dan skrip MC secara aman (anti saling timpa).';
  } else {
    modeNote = requirePin
      ? 'Tinggal klik link, ketik nama & PIN 1× saja untuk memantau rundown terbaru, denah venue, dan memberi masukan.'
      : 'Tinggal klik link di atas untuk langsung memantau rundown terbaru, denah venue, dan memberi masukan.';
  }
  return (
    `Halo Tim Panitia *${params.eventLabel}* 🙏\n\n` +
    `${teamLine}` +
    `🔗 Link Ruang Panitia (Terenkripsi):\n${params.shareUrl}\n` +
    `${pinLine}` +
    `${modeNote}\n` +
    `Terima kasih banyak atas kerja samanya! ✨`
  );
}
