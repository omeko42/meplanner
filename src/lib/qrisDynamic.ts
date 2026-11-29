/**
 * Pure EMVCo Static-to-Dynamic QRIS Converter (Indonesia / Bank Indonesia standard).
 *
 * Given a static QRIS payload string (decoded from a merchant's static QRIS image,
 * typically starting with `000201010211...` and ending with `6304XXXX`), this helper:
 *  1. Switches Point of Initiation Method (tag 01) from `11` (static) to `12` (dynamic).
 *  2. Removes any existing Transaction Amount (tag 54) and CRC (tag 63).
 *  3. Injects Transaction Amount (tag 54) right before Country Code (tag 58) with exact IDR nominal.
 *  4. Recomputes the EMVCo CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF) checksum for tag 63.
 *
 * Returns `null` if the input is not a valid EMVCo QRIS string.
 */
function crc16CcittFalse(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i += 1) {
    crc ^= (input.charCodeAt(i) & 0xff) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function isValidEmvQrisPayload(payload?: string | null): boolean {
  if (!payload) return false;
  const trimmed = payload.trim();
  return (
    trimmed.length >= 60 &&
    trimmed.startsWith('000201') &&
    trimmed.includes('5802ID') &&
    /6304[0-9A-Fa-f]{4}$/.test(trimmed)
  );
}

export function buildDynamicQrisPayload(
  staticPayload: string,
  amountIdr: number
): string | null {
  const trimmed = staticPayload.trim();
  if (!isValidEmvQrisPayload(trimmed)) return null;

  const cleanAmount = Math.round(Number(amountIdr) || 0);
  if (cleanAmount <= 0) return trimmed;

  // Strip trailing CRC tag (6304XXXX)
  const withoutCrc = trimmed.slice(0, -8);

  // Parse top-level TLV tags safely so we never corrupt nested merchant sub-tags
  const tags: Array<{ id: string; value: string }> = [];
  let cursor = 0;
  while (cursor + 4 <= withoutCrc.length) {
    const id = withoutCrc.slice(cursor, cursor + 2);
    const lenStr = withoutCrc.slice(cursor + 2, cursor + 4);
    const len = Number.parseInt(lenStr, 10);
    if (!Number.isFinite(len) || len < 0 || cursor + 4 + len > withoutCrc.length) {
      return null;
    }
    const value = withoutCrc.slice(cursor + 4, cursor + 4 + len);
    tags.push({ id, value });
    cursor += 4 + len;
  }

  if (cursor !== withoutCrc.length || tags.length === 0) {
    return null;
  }

  const amountStr = String(cleanAmount);
  const rebuilt: Array<{ id: string; value: string }> = [];
  let insertedAmount = false;

  for (const tag of tags) {
    if (tag.id === '54' || tag.id === '63') {
      continue;
    }
    if (tag.id === '01') {
      rebuilt.push({ id: '01', value: '12' });
      continue;
    }
    if (tag.id === '58' && !insertedAmount) {
      rebuilt.push({ id: '54', value: amountStr });
      insertedAmount = true;
    }
    rebuilt.push(tag);
  }

  if (!insertedAmount) {
    rebuilt.push({ id: '54', value: amountStr });
  }

  const body =
    rebuilt
      .map(
        (t) =>
          `${t.id}${String(t.value.length).padStart(2, '0')}${t.value}`
      )
      .join('') + '6304';

  const checksum = crc16CcittFalse(body);
  return `${body}${checksum}`;
}
