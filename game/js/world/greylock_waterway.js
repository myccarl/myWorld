// Greylock's collision profile is stored on the same GLB node as its towpath.
// A bridge deck is walkable overhead while a checked arch remains open below.
function edgeAt(points,x){
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    if(x<=b[0])return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
  }
  return points.at(-1)[1];
}

export function waterColumnTop(district,x,z,level){
  if(!district)return 22;
  if(z>=edgeAt(district.bank,x)-.06 || z<=edgeAt(district.nearBank,x)+.06)return -Infinity;
  for(const [x0,x1,z0,z1,spring,rise] of district.arches){
    if(x<x0-.05||x>x1+.05||z<=z0+.06||z>=z1-.06)continue;
    const u=(z-z0)/(z1-z0);
    const soffit=spring+rise*Math.sqrt(Math.max(0,1-(2*u-1)**2));
    return soffit>=level+1.75 ? level+1.60 : -Infinity;
  }
  return 22;
}

// Distance outside the authored bank pair. The lighting blends across the
// towpaths too, before returning to the open fields beyond the freight yard.
export function distanceToCanal(district,x,z){
  const bank=district.bank,near=district.nearBank;
  const clamped=Math.max(near[0][0],Math.min(near.at(-1)[0],x));
  const gap=Math.max(0,edgeAt(near,clamped)-z,z-edgeAt(bank,clamped));
  return Math.hypot(x-clamped,gap);
}
