// ZIP WRITER (09/12/2026) — cho xuất bản thảo sách: EPUB 3 + Leanpub (manuscript/).
// Tự viết tối giản (phương pháp STORE — không nén) thay vì thêm dependency: EPUB
// bắt buộc entry "mimetype" phải là entry ĐẦU TIÊN và STORED (không nén) — mọi
// entry đều stored nên thoả mãn; Leanpub chỉ cần zip thường. Số entry của một
// cuốn sách (~vài trăm file) và tổng dung lượng (<4GB) nằm dưới giới hạn ZIP32.
//
// Tham chiếu định dạng: PKWARE APPNOTE.TXT — Local File Header (sig 0x04034b50),
// Central Directory Header (0x02014b50), End of Central Directory (0x06054b50).

export type ZipEntry = { path: string; data: Buffer | string }

// ── CRC-32 (IEEE 802.3, poly 0xEDB88320) — bảng tĩnh 256 phần tử ──────────
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

// Ngày/giờ DOS (giây bị chia 2 — độ phân giải 2s của định dạng ZIP)
function dosDateTime(d: Date): { date: number; time: number } {
  const year = Math.max(1980, d.getFullYear())
  return {
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
  }
}

/**
 * Ghép danh sách entry thành một file ZIP (không nén, thứ tự giữ nguyên —
 * entry đầu tiên của EPUB PHẢI là "mimetype" do caller tự xếp).
 */
export function makeZip(entries: ZipEntry[]): Buffer {
  const { date, time } = dosDateTime(new Date())
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const name = Buffer.from(entry.path, "utf8")
    const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data, "utf8")
    const crc = crc32(data)

    // Local File Header (30 byte cố định) + tên file + dữ liệu
    const lfh = Buffer.alloc(30)
    lfh.writeUInt32LE(0x04034b50, 0) // signature
    lfh.writeUInt16LE(20, 4) // version needed (2.0)
    lfh.writeUInt16LE(0, 6) // flags
    lfh.writeUInt16LE(0, 8) // method = STORE
    lfh.writeUInt16LE(time, 10)
    lfh.writeUInt16LE(date, 12)
    lfh.writeUInt32LE(crc, 14)
    lfh.writeUInt32LE(data.length, 18) // compressed size
    lfh.writeUInt32LE(data.length, 22) // uncompressed size
    lfh.writeUInt16LE(name.length, 26)
    lfh.writeUInt16LE(0, 28) // extra length
    locals.push(lfh, name, data)

    // Central Directory Header (46 byte cố định) + tên file
    const cdh = Buffer.alloc(46)
    cdh.writeUInt32LE(0x02014b50, 0)
    cdh.writeUInt16LE(20, 4) // version made by
    cdh.writeUInt16LE(20, 6) // version needed
    cdh.writeUInt16LE(0, 8) // flags
    cdh.writeUInt16LE(0, 10) // method = STORE
    cdh.writeUInt16LE(time, 12)
    cdh.writeUInt16LE(date, 14)
    cdh.writeUInt32LE(crc, 16)
    cdh.writeUInt32LE(data.length, 20)
    cdh.writeUInt32LE(data.length, 24)
    cdh.writeUInt16LE(name.length, 28)
    cdh.writeUInt16LE(0, 30) // extra length
    cdh.writeUInt16LE(0, 32) // comment length
    cdh.writeUInt16LE(0, 34) // disk number start
    cdh.writeUInt16LE(0, 36) // internal attrs
    cdh.writeUInt32LE(0, 38) // external attrs
    cdh.writeUInt32LE(offset, 42) // offset của local header
    centrals.push(cdh, name)

    offset += 30 + name.length + data.length
  }

  const centralBuf = Buffer.concat(centrals)
  // End of Central Directory (22 byte)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4) // disk number
  eocd.writeUInt16LE(0, 6) // disk với central dir
  eocd.writeUInt16LE(entries.length, 8) // entry trên đĩa này
  eocd.writeUInt16LE(entries.length, 10) // tổng entry
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16) // offset central dir
  eocd.writeUInt16LE(0, 20) // comment length

  return Buffer.concat([...locals, centralBuf, eocd])
}
