// sRGB matrix/TRC display profile. JPEG's Y'CbCr matrix alone does not
// declare the decoded RGB color space. Build the ICC v4 tags numerically.
const fixed = (buffer, offset, v) => buffer.writeInt32BE(Math.round(v * 65536), offset)

function values(type, numbers) {
  const bytes = Buffer.alloc(8 + 4 * numbers.length)
  bytes.write(type)
  numbers.forEach((n, i) => fixed(bytes, 8 + 4*i, n))
  return bytes
}

function localized(text) {
  const data = Buffer.from(text, 'utf16le').swap16()
  const tag = Buffer.alloc(28 + data.length)
  tag.write('mluc')
  tag.writeUInt32BE(1, 8)
  tag.writeUInt32BE(12, 12)
  tag.write('enUS', 16)
  tag.writeUInt32BE(data.length, 20)
  tag.writeUInt32BE(28, 24)
  data.copy(tag, 28)
  return tag
}

function makeProfile() {
  const d50 = [.9642, 1, .8249]
  const transfer = values('para', [0, 2.4, 1/1.055, .055/1.055, 1/12.92, .04045])
  transfer.writeUInt16BE(3, 8)
  const tags = {
    desc: localized('sRGB'),
    cprt: localized('Public domain'),
    wtpt: values('XYZ ', d50),
    chad: values('sf32', [1.0478112,.0228866,-.050127, .0295424,.9904844,-.0170491, -.0092345,.0150436,.7521316]),
    rXYZ: values('XYZ ', [.4360747,.2225045,.0139322]),
    gXYZ: values('XYZ ', [.3850649,.7168786,.0971045]),
    bXYZ: values('XYZ ', [.1430804,.0606169,.7141733]),
    rTRC: transfer, gTRC: transfer, bTRC: transfer
  }
  const count = Object.keys(tags).length
  const header = Buffer.alloc(132 + count*12)
  header.writeUInt32BE(0x04300000, 8)
  header.write('mntrRGB XYZ ', 12)
  ;[2000, 1, 1].forEach((n,i) => header.writeUInt16BE(n, 24 + i*2))
  header.write('acsp', 36)
  header.writeUInt32BE(1, 64)
  d50.forEach((v,i) => fixed(header, 68 + i*4, v))
  header.writeUInt32BE(count, 128)
  const parts = [header], offsets = new Map()
  let end = header.length
  Object.entries(tags).forEach(([key, tag], i) => {
    if (!offsets.has(tag)) {
      offsets.set(tag, end)
      const padding = (4 - tag.length%4)%4
      parts.push(tag, Buffer.alloc(padding))
      end += tag.length + padding
    }
    const at = 132 + 12*i
    header.write(key, at)
    header.writeUInt32BE(offsets.get(tag), at + 4)
    header.writeUInt32BE(tag.length, at + 8)
  })
  header.writeUInt32BE(end, 0)
  return Buffer.concat(parts)
}

const profile = makeProfile()
const app2 = Buffer.alloc(18)
app2.writeUInt16BE(0xffe2)
app2.writeUInt16BE(profile.length + 16, 2)
app2.write('ICC_PROFILE', 4)
app2[16] = app2[17] = 1

export function tagSRGB(jpeg) {
  if (jpeg.readUInt16BE(0) !== 0xffd8) throw new Error('Expected JPEG data')
  // The encoder receives raw RGB with no source metadata.
  const start = jpeg.readUInt16BE(2) === 0xffe0 ? 4 + jpeg.readUInt16BE(4) : 2
  return Buffer.concat([jpeg.subarray(0, start), app2, profile, jpeg.subarray(start)])
}
