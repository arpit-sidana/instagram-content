// Clip-relative, zero-based frame numbers. Apply to TV-range BT.709 yuv420p
// after crop, scale and any still-frame padding, before titles and encoding.
const maskKeys = ['x','y','rx','ry','feather','brightness','saturation','path']
const pointKeys = ['frame','x','y']
function record(value, allowed, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(value)) ||
      Object.keys(value).some(k => !allowed.includes(k))) {
    throw new TypeError(field + ' must be an object with supported fields')
  }
}
function number(x, min, max, field) {
  if (!Number.isFinite(x) || x<min || x>max) throw new RangeError(field+' must be between '+min+' and '+max)
  return x
}
function position(value, label) {
  return { x:number(value.x,0,1,label+'.x'), y:number(value.y,0,1,label+'.y') }
}
function keyframes(mask, frames, label) {
  const { path } = mask
  if (path === undefined) return [position(mask,label)]
  if ('x' in mask || 'y' in mask) position(mask,label)
  if (!Array.isArray(path) || !path.length) throw new TypeError(label+'.path requires at least one keyframe')
  const points = []
  for (const key of path) {
    record(key,pointKeys,label+' keyframe')
    const { frame } = key
    if (!Number.isSafeInteger(frame) || frame<0 || frame>=frames || frame<=points.at(-1)?.frame) {
      throw new RangeError(label+' keyframes need strictly increasing integer frames within the clip')
    }
    points.push({frame,...position(key,label+' keyframe')})
  }
  return points
}

// A balanced decision tree keeps long paths shallow. Clamp each segment to
// its endpoints, including the holds before the first and after the last key.
function center(points, axis, lo=0, hi=points.length-1) {
  const a=points[lo], b=points[hi]
  if (hi===lo) return String(a[axis])
  if (hi===lo+1) {
    if (a[axis]===b[axis]) return String(a[axis])
    return '('+a[axis]+'+('+ (b[axis]-a[axis]) +')*clip((N-'+a.frame+')/'+(b.frame-a.frame)+',0,1))'
  }
  const middle = Math.floor((lo+hi)/2)
  return 'if(lt(N,'+points[middle].frame+'),'+center(points,axis,lo,middle)+','+center(points,axis,middle,hi)+')'
}

function build(mask, frames, label) {
  record(mask,maskKeys,label)
  const points = keyframes(mask,frames,label)
  const rx=number(mask.rx,Number.EPSILON,1,label+'.rx')
  const ry=number(mask.ry,Number.EPSILON,1,label+'.ry')
  const { feather=.5, brightness=0, saturation=1 } = mask
  number(feather,0,1,label+'.feather')
  number(brightness,-1,1,label+'.brightness')
  number(saturation,0,3,label+'.saturation')
  if (brightness===0 && saturation===1) return null

  // geq evaluates each plane at its native size. Registers are private to
  // each slice, so recompute the center and vertical offset at each scanline.
  const first = 'if(eq(X,0),st(1,'+center(points,'x')+');st(2,((Y+0.5)/H-'+center(points,'y')+')/'+ry+'))'
  const d2 = 'st(3,((X+0.5)/W-ld(1))/'+rx+');st(3,ld(3)*ld(3)+ld(2)*ld(2))'
  const edge = feather===0 ? '1' :
    '(st(4,clip((1-sqrt(ld(3)))/'+feather+',0,1));ld(4)*ld(4)*(3-2*ld(4)))'
  function plane(adjustment) {
    if (!adjustment) return 'p(X,Y)'
    return first+';st(0,p(X,Y));if(gte(abs(ld(2)),1),ld(0),('+
      d2+';if(gte(ld(3),1),ld(0),'+adjustment+')))'
  }
  // Peak midtone shift is brightness * 219. The parabola vanishes at
  // reference black and white. Keep headroom and footroom samples unchanged.
  const y = plane(brightness && 'if(between(ld(0),16,235),round(clip(ld(0)+('+
    (4*brightness/219)+')*(ld(0)-16)*(235-ld(0))*'+edge+',16,235)),ld(0))')
  const uv = plane(saturation!==1 && 'round(clip(ld(0)+('+(saturation-1)+')*(ld(0)-128)*'+edge+',16,240))')
  return "geq=lum='"+y+"':cb='"+uv+"':cr='"+uv+"':interpolation=nearest"
}

/**
 * Return a list suitable for joining with commas in an FFmpeg video chain.
 * Radii use fractions of the final width and height. A path overrides x/y.
 * Feather is the fraction of each radius reserved for a smooth edge.
 * Overlapping adjustments are applied in the given order.
 */
export function motionFilters(masks, frames) {
  if (masks===undefined) return []
  if (!Array.isArray(masks)) throw new TypeError('Clip masks must be an array')
  if (!masks.length) return []
  if (!Number.isSafeInteger(frames) || frames<=0) throw new RangeError('Expected a positive integer frame count')
  const filters=[]
  for (const [index,mask] of masks.entries()) {
    const filter=build(mask,frames,'Mask '+(index+1))
    if (filter) filters.push(filter)
  }
  return filters
}
