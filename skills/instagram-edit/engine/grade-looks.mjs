import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Toe, exposure, contrast, shoulder, saturation, three RGB tints, then
// foliage, petal and water chroma adjustments. Values are display-referred.
const recipes = {
  alpine:  [3, 2, .16, 3, .91, [-3,1,4], [-1,1,3], [2,1,-1], -.06, -.035, -.09],
  pools:   [2, 7, .07, 3, .99, [0,2,2], [0,3,2], [2,2,1], .04, -.04, .035],
  summer:  [4, 3, .12, 7, .967, [1,1,0], [7,2,-5], [6,3,-6], -.08, .09, -.06],
  ember:   [4, -4, .075, 7, .906, [2,-1,0], [10,0,-4], [9,2,-4], -.11, .055, -.12],
  mist:    [8, 0, -.046, 8, .874, [-4,0,5], [-2,1,4], [6,3,-4], -.10, -.035, .04],
  print:   [10, -5, -.072, 10, .784, [3,1,-1], [4,2,-6], [6,4,-10], -.04, .014, -.11],
  juniper: [1, -9, .175, 9, .935, [-9,3,5], [-6,3,-1], [9,4,-9], -.09, -.1, -.025]
}

export const LOOKS = Object.freeze([
  ['natural', 'Natural', 'Original', 'Keep the source corrections and original colors.'],
  ['alpine', 'Alpine light', 'Clear', 'Crisp snow, quiet blues and graphite shadows. A little warmth stays in sunlit grass.'],
  ['pools', 'Blue pools', 'Clear', 'Brighter open shadows, leafy greens and clear turquoise water. Warm wood holds its color.'],
  ['summer', 'Lupin summer', 'Warm', 'Warm light on petals and faces, deeper olive leaves and softer lake blues.'],
  ['ember', 'Last light', 'Warm', 'Peach light on the peaks, rose reflections and gentle contrast at dusk.'],
  ['mist', 'Cloud cover', 'Soft', 'Layered cool ridges, pale warm clouds and muted grass. Softens the brightest areas.'],
  ['print', 'Faded print', 'Soft', 'Cream whites, lifted dark tones and subdued color in the distance.'],
  ['juniper', 'Juniper', 'Film', 'Inky teal shadows against warm highlights. The strongest color separation in the set.']
].map(([key, name, family, detail]) => Object.freeze({ key, name, detail, family })))

export const clamp = x => Math.min(1, Math.max(0, x))
export function smooth(a, b, v) {
  const t = clamp((v - a) / (b - a))
  return t * t * (3 - 2 * t)
}

export function hues(r, g, b, y) {
  const skin = smooth(.012,.12,r-g) * smooth(-.025,.088,g-b) * smooth(.95,.69,y) * smooth(.09,.31,y)
  const leaf = smooth(-.03,.078,g-r) * smooth(.012,.113,g-b)
  const bloom = smooth(.016,.12,b-g) * smooth(-.08,.058,r-g) + smooth(.08,.21,r-g) * smooth(-.02,.08,b-g)
  const blue = smooth(.02,.165,b-r) * smooth(-.02,.135,g-r)
  return { skin, leaf, bloom, blue }
}

function shoulder(v) {
  if (v < .03) return .03 * Math.exp((v - .03) * 33)
  if (v > .951) return .951 + .049 * (1 - Math.exp(-20.4 * (v - .951)))
  return v
}

function film(r, g, b, key) {
  const [black, exposure, contrast, white, sat, shadow, mid, light, f, p, w] = recipes[key]
  const y = .2126*r + .7152*g + .0722*b
  const h = smooth(.38,.95,y), m = 4*y*(1-y), s = smooth(.61,.045,y)
  const c = Math.max(r,g,b) - Math.min(r,g,b)
  const { skin, leaf, bloom, blue } = hues(r, g, b, y)
  const neutral = 1 - smooth(.045,.21,c)
  const strength = 1 - .48*skin
  const tone = y + (black*s*s - white*h*h + exposure*m*(1.12-.22*y))/255 + (y-.47)*m*contrast
  const chroma = 1 + (sat-1 + f*leaf + p*bloom + w*blue)*(1-.46*skin) - .055*smooth(.46,.85,c)
  const offset = [0,1,2].map(i => (shadow[i]*s + mid[i]*m + light[i]*h)*(.48+.52*m)*(1-.24*neutral))
  switch (key) {
    case 'alpine': offset[0] += 2*leaf; offset[2] -= 5*leaf; break
    case 'pools': offset[1] += 5*blue; offset[2] -= 5*blue; break
    case 'summer': offset[0] += 4*leaf; offset[2] -= 5*leaf + 6*blue; offset[1] += 5*blue; break
    case 'ember': offset[0] += 4*neutral*m; offset[2] += 3*bloom; offset[1] -= 2*leaf; break
    case 'mist': offset[1] += 4*blue; offset[0] += 5*leaf; break
    case 'print': offset[0] += 3*leaf; offset[2] -= 4*leaf; break
    case 'juniper': offset[1] += 6*blue; offset[2] -= 6*blue; offset[0] -= 6*leaf; break
  }
  const paper = smooth(.937,1,y)*neutral
  return [r,g,b].map((v,i) => {
    const shifted = shoulder(tone + (v-y)*chroma + offset[i]/255)
    return clamp(v + strength*(shifted-v))*(1-paper) + v*paper
  })
}

/** Write 33³ tables in red-fastest CUBE order. Natural is the unfiltered master. */
export function writeLooks(dir, keys = Object.keys(recipes)) {
  if (!Array.isArray(keys)) throw new TypeError('Expected an array of look keys')
  const selected = [...new Set(['natural', ...keys])].map(key => {
    const look = LOOKS.find(l => l.key === key)
    if (!look) throw new RangeError('Unknown look ' + String(key))
    return look
  })
  mkdirSync(dir, { recursive: true })
  for (const { key, name } of selected.slice(1)) {
    const lines = ['TITLE "' + name + '"', 'LUT_3D_SIZE 33']
    for (let b = 0; b < 33; b++) for (let g = 0; g < 33; g++) for (let r = 0; r < 33; r++) {
      lines.push(film(r/32, g/32, b/32, key).map(v => v.toFixed(6)).join(' '))
    }
    writeFileSync(join(dir, key + '.cube'), lines.join('\n') + '\n')
  }
  return selected
}
