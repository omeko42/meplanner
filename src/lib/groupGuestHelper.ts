/**
 * Detects whether a guest record represents a shared/group invitation
 * (e.g., "Alumni Megamendung", "Keluarga Besar ...", "Grup ...", "Angkatan ...").
 *
 * Group invitations keep the group title on the invitation cover, while letting
 * each individual member enter their own personal name in RSVP and Digital Gift
 * without overwriting the shared group record or each other's responses.
 */
const GROUP_INVITATION_REGEX =
  /\b(alumni|grup|group|keluarga\s+besar|kel\.?\s*besar|angkatan|letting|rekan[\s-]rekan|teman[\s-]teman|sahabat|komunitas|paguyuban|warga|tim|team|divisi|subbag|satuan|rombongan|jamaah|jemaat|majelis|karang\s+taruna|pengurus|anggota|crew|kru|all\s+team)\b/i;

export function isGroupInvitationName(name?: string | null): boolean {
  const cleaned = String(name || '').trim();
  if (!cleaned) return false;
  return GROUP_INVITATION_REGEX.test(cleaned);
}
