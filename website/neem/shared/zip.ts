// Copied from src/shared/zip.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A ZIP file made in memory, for the copy of a person's data (the website's my-data page). Files are
// stored as they are: photos are compressed already. Pure: runs in the browser and in Node.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipFile = { name: string; bytes: Uint8Array };

/** The archive's pieces in order, ready for `new Blob(pieces)`: the files' bytes are never copied. */
export function zip(files: ZipFile[], at: Date): Uint8Array[] {
  // DOS date and time: local, to 2 seconds, from 1980.
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const pieces: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const { name, bytes } of files) {
    const encoded = new TextEncoder().encode(name);
    // What the file's own header and the directory's entry share: version 2.0, UTF-8 names, stored.
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true);
    shared.setUint16(2, 0x0800, true);
    shared.setUint16(6, time, true);
    shared.setUint16(8, date, true);
    shared.setUint32(10, crc32(bytes), true);
    shared.setUint32(14, bytes.length, true);
    shared.setUint32(18, bytes.length, true);
    shared.setUint16(22, encoded.length, true);
    const common = new Uint8Array(shared.buffer);

    const local = new Uint8Array(30 + encoded.length);
    new DataView(local.buffer).setUint32(0, 0x04034b50, true);
    local.set(common, 4);
    local.set(encoded, 30);
    pieces.push(local, bytes);

    const entry = new Uint8Array(46 + encoded.length);
    const view = new DataView(entry.buffer);
    view.setUint32(0, 0x02014b50, true);
    view.setUint16(4, 20, true);
    entry.set(common, 6);
    view.setUint32(42, offset, true);
    entry.set(encoded, 46);
    directory.push(entry);
    offset += local.length + bytes.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directory.reduce((sum, entry) => sum + entry.length, 0), true);
  end.setUint32(16, offset, true);
  return [...pieces, ...directory, new Uint8Array(end.buffer)];
}
