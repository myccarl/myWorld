import * as T from 'three';

const V=(x,y,z)=>new T.Vector3(x,y,z);

export function workingBeach(root,sand,shelf){
  const materials=new Map();
  root.traverse(o=>{if(o.material?.name)materials.set(o.material.name,o.material);});
  const timber=materials.get('wood_plank_weathered'),oak=materials.get('wood_plank_oak');
  const iron=materials.get('metal_iron_rust'),tile=materials.get('roof_tile_clay');
  if(!timber||!iron||!oak||!tile)return;
  const ray=new T.Raycaster(),down=V(0,-1,0);
  function height(x,z){
    ray.set(V(x,2.5,z),down);
    return ray.intersectObjects([sand,shelf],false)[0]?.point.y ?? -1.55;
  }
  function put(geometry,material,position){
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Boat landing fittings';
    mesh.position.copy(position);root.add(mesh);
    return mesh;
  }
  function beam(a,b,width,depth,material){
    const axis=b.clone().sub(a);
    const mesh=put(new T.BoxGeometry(width,depth,axis.length()),material,a.clone().lerp(b,.5));
    // Preserve the flat upper face on the inclined skids.
    mesh.rotation.order='YXZ';
    mesh.rotation.y=Math.atan2(axis.x,axis.z);
    mesh.rotation.x=-Math.atan2(axis.y,Math.hypot(axis.x,axis.z));
    return mesh;
  }
  function block(x,y,z,w,h,d,material){
    return put(new T.BoxGeometry(w,h,d),material,V(x,y,z));
  }

  // Two skids with sleepers descend from the upturned skiff, west of the
  // fisherman's active net. The tips disappear under the water at low tide.
  const angle=.27, dx=Math.sin(angle),dz=Math.cos(angle);
  function slip(along,side,lift){
    const x=-43+dx*along+dz*side,z=32.4+dz*along-dx*side;
    return V(x,height(x,z)+lift,z);
  }
  for(let i=0;i<10;i++){
    const t=1.0+i*1.05+.089*Math.sin(i*2.7);
    beam(slip(t,-1.14,.045),slip(t,1.14,.045),.22,.11,timber);
  }
  for(const side of [-.79,.79])for(let i=0;i<7;i++){
    const start=.52+i*2.04;
    beam(slip(start,side,.112),slip(start+2.02,side,.112),.19,.16,timber);
  }

  // An iron hand winch between oak cheeks at the head of the slip.
  const foot=slip(.05,1.51,0);
  for(const sx of [-.40,.40]){
    block(foot.x+sx,foot.y+.45,foot.z,.15,.89,.25,oak);
    block(foot.x+sx,foot.y+.20,foot.z,.19,.11,.30,iron);
  }
  function drum(x,y,z,r,len,material){
    const m=put(new T.CylinderGeometry(r,r,len,14),material,V(x,y,z));m.rotation.z=Math.PI/2;
  }
  drum(foot.x,foot.y+.72,foot.z,.17,.74,timber);
  for(const side of [-1,1])drum(foot.x+side*.32,foot.y+.72,foot.z,.24,.049,iron);
  beam(V(foot.x+.52,foot.y+.72,foot.z),V(foot.x+.52,foot.y+.50,foot.z+.17),.043,.041,iron);
  drum(foot.x+.60,foot.y+.50,foot.z+.17,.033,.20,oak);

  // The west berth uses the existing pile centres and hanging tyres. At boat
  // height the load path is visible: rubbing plank, spacer, bolt and pile.
  const pileX=-11.32;
  const pileZ=i=>41+4.68*i;
  const piles=[1,2,3,4];
  for(const i of piles){
    const z=pileZ(i);
    block(-10,.125,z,2.91,.23,.19,timber);
    block(-11.435,-.065,z,.20,.48,.23,timber);
    if(i<4){
      const a=V(-11.27,i%2?-.71:.105,z+.03);
      const b=V(-11.27,i%2?.105:-.71,pileZ(i+1)-.03);
      beam(a,b,.105,.139,timber);
      const start=z-.14,end=pileZ(i+1)-.16;
      const rail=block(-11.527,-.072,(start+end)/2,.136,.195,end-start,timber);
      // Run the grey plank scan along the rubbing face. A little end grain
      // and the narrow gaps at the piles keep the repairs individually legible.
      const uv=rail.geometry.getAttribute('uv'),pos=rail.geometry.getAttribute('position');
      for(let k=0;k<uv.count;k++)
        uv.setXY(k,.19*i+pos.getY(k)*.78,pos.getZ(k)*.49+.13*i);
    }
    const bolt=put(new T.CylinderGeometry(.043,.043,.026,6),iron,V(-11.603,-.055,z));
    bolt.rotation.z=Math.PI/2;
  }

  // Replaceable sacrificial timber strips protect two of the old piles. Each
  // strip has an irregular lower edge, a dark soak line, and pale scuffing
  // where passing gunwales polish the wood. Grain runs along the upright.
  for(const [j,index] of [1,4].entries()){
    const z=pileZ(index),x=-11.53-j*.009;
    const levels=[[-.97,.120,.42,.52,.43],[-.56,.134,.51,.60,.47],
      [-.40,.137,.66,.69,.54],[-.20,.133,1.08,1.01,.79],[.23,.125,.86,.83,.76]];
    const xyz=[],uv=[],colour=[],indices=[];
    const corners=[[0,-1],[-1,-.76],[-1,.76],[0,1]];
    for(let row=0;row<levels.length;row++){
      const [y,half,r,g,b]=levels[row];
      for(let k=0;k<4;k++){
        const [side,w]=corners[k];
        const uneven=(row===0?.055:row===1||row===2?.020:.007)*Math.sin(j*4+k*3.1+row*.54);
        xyz.push(x+side*.093,y+uneven,z+w*half);
        uv.push(.16+j*.19+w*.057,.71*(y+1));
        colour.push(r,g,b);
        if(row&&k){
          const n=4*row+k;
          indices.push(n-5,n-4,n,n-5,n,n-1);
        }
      }
    }
    const geom=new T.BufferGeometry();
    geom.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geom.setAttribute('color',new T.Float32BufferAttribute(colour,3));
    geom.setIndex(indices);geom.computeVertexNormals();
    put(geom,timber,V(0,0,0));
    block(x+.04,-.71,z,.15,.14,.20,timber);
    block(x+.04,.15,z,.15,.14,.20,timber);
    for(const y of [-.69,.14]){
      const pin=put(new T.CylinderGeometry(.029,.029,.018,6),iron,V(x-.094,y,z));
      pin.rotation.z=Math.PI/2;
    }
  }

  // A single rope fender hangs beside the boarding gap. Both ends turn back
  // around the pile above the rail; the body sits at the skiff's gunwale.
  {
    const z=pileZ(3),rope=materials.get('life_canvas_rope_crust')||oak;
    function fibre(geometry,position){
      if(rope!==oak){
        // Same padded hemp swatch as the original tyre lashings.
        const uv=geometry.getAttribute('uv');
        for(let i=0;i<uv.count;i++)
          uv.setXY(i,(772+248*uv.getX(i))/1024,(260+248*(1-uv.getY(i)))/1024);
      }
      return put(geometry,rope,position);
    }
    function cord(points,steps,radius){
      const path=new T.CatmullRomCurve3(points);
      fibre(new T.TubeGeometry(path,steps,radius,4,false),V(0,0,0));
    }
    const x=-11.63;
    const profile=[[.040,-.385],[.086,-.331],[.100,-.267],
      [.102,.018],[.089,.094],[.051,.153],[.026,.187]];
    const fender=fibre(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),12),V(x,0,z));
    fender.rotation.x=.09;
    // Raised strands catch grazing light as the skiff passes.
    for(const hand of [-1,1]){
      for(let turn=0;turn<3;turn++){
        const pts=[];
        for(let n=0;n<=10;n++){
          const t=n/10,a=turn*Math.PI*2/3+hand*t*4.2;
          const r=.093+.012*Math.sin(t*Math.PI);
          const y=-.30+t*.376;
          pts.push(V(x+r*Math.cos(a),y,z+.09*y+r*Math.sin(a)));
        }
        cord(pts,10,.009);
      }
    }
    cord([V(x,.157,z),V(-11.57,.34,z-.025),V(-11.49,.53,z+.012),
      V(-11.43,.90,z+.04),V(pileX,.92,z+.125),V(pileX+.115,.91,z+.02),
      V(pileX+.035,.88,z-.118),V(pileX-.093,.87,z-.085),V(-11.5,.67,z-.07),
      V(-11.54,.48,z-.083)],22,.021);
  }

  // Front of the working store: a sagging canvas shade, short sorting bench
  // and braces. Keep the entry to its right and the shore approach open.
  const canvas=new T.MeshStandardMaterial({name:'Salt-washed sailcloth',color:0xc4b69a,
    roughness:1,side:T.DoubleSide});
  const pos=[],uv=[],idx=[];
  for(let j=0;j<=4;j++)for(let i=0;i<=12;i++){
    const u=i/12,v=j/4;
    pos.push(-25.64+u*3.57,3.05-.57*v-.14*Math.sin(Math.PI*u)*(.3+.7*v)
      -.085*Math.sin(v*Math.PI)+.035*Math.cos(u*Math.PI*8)*v,24.48+v*2.61);
    uv.push(u,v);
    if(i&&j){const k=j*13+i;idx.push(k-14,k-1,k,k-14,k,k-13);}
  }
  const cover=new T.BufferGeometry();
  cover.setAttribute('position',new T.Float32BufferAttribute(pos,3));cover.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  cover.setIndex(idx);cover.computeVertexNormals();put(cover,canvas,V(0,0,0));
  for(const x of [-25.64,-22.07]){
    block(x,1.24,27.08,.105,2.48,.105,timber);
    beam(V(x,1.99,27.08),V(x,2.62,26.29),.075,.08,timber);
    block(x,.14,27.08,.22,.28,.23,iron);
  }
  beam(V(-25.7,2.39,27.08),V(-22.01,2.39,27.08),.08,.085,timber);
  block(-24.45,.94,25.53,1.93,.078,.68,oak);
  for(const x of [-25.28,-23.62])for(const z of [25.25,25.79])block(x,.46,z,.082,.90,.082,timber);

  // The rope shop's seaward side is visible for the length of the rowing run.
  // Shuttered loft hatch, rain hood and lower boarded doors on the rear wall.
  const hatchX=-61.7,wallZ=12.06;
  block(hatchX,3.58,wallZ,1.77,1.48,.16,timber);
  for(const side of [-1,1]){
    block(hatchX+side*.41,3.58,wallZ+.11,.76,1.34,.095,oak);
    block(hatchX+side*.41,3.91,wallZ+.18,.73,.072,.046,iron);
  }
  block(hatchX,4.43,wallZ+.27,2.16,.13,.86,tile).rotation.x=.16;
  block(-63.44,1.14,wallZ,1.36,2.22,.17,timber);
  block(-63.44,.075,wallZ+.25,1.60,.15,.62,oak);

  // Above the sail loft's loading doors, a sheave at the projecting beam
  // carries a slack hemp line. Shutter battens catch light on the dark doors.
  for(const dx of [-.42,.42]){
    block(-48.6+dx,3.67,12.47,.77,2.20,.075,oak);
    for(const y of [3.05,4.26])block(-48.6+dx,y,12.53,.76,.087,.04,timber);
  }
  drum(-48.6,4.98,14.19,.122,.13,iron);
  beam(V(-48.65,4.91,14.19),V(-48.65,2.10,14.19),.024,.027,oak);
  beam(V(-48.55,4.91,14.19),V(-48.26,2.99,12.59),.025,.028,oak);

  // Flattened shingle in pockets along the intertidal band. Render one mesh;
  // individual pebbles should not obstruct a hull or change the height field.
  const vertices=[],colors=[],faces=[];
  let seed=62297;
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
  const samples=173,x0=-58,x1=-14,band=[];
  for(let i=0;i<samples;i++){
    const x=T.MathUtils.lerp(x0,x1,i/(samples-1));
    let a=37,b=49;
    for(let j=0;j<7;j++){
      const z=(a+b)*.5;
      if(height(x,z)>-.31)a=z;else b=z;
    }
    band.push((a+b)*.5);
  }
  for(let i=0;i<410;i++){
    const u=rnd(),x=x0+u*(x1-x0),z=band[Math.round(u*(samples-1))]+(rnd()-.52)*2.65;
    if(.55+.44*Math.sin(.74*x+.67*z)<rnd()*.92)continue;
    const y=height(x,z),w=.046+.16*rnd()**2,h=w*(.28+.27*rnd()),long=w*(1+.75*rnd()),yaw=rnd()*Math.PI;
    const stone=new T.Color([0x858984,0x817e74,0xa49d8b,0x686e70,0x9f998e][Math.floor(rnd()*5)]);
    const base=vertices.length/3;
    for(let ring=0;ring<2;ring++)for(let k=0;k<7;k++){
      const angle=k*Math.PI*2/7,r=ring?.66:1;
      const xx=Math.cos(angle)*long*r,zz=Math.sin(angle)*w*r;
      vertices.push(x+xx*Math.cos(yaw)-zz*Math.sin(yaw),y+(ring?h*.72:-.013),z+xx*Math.sin(yaw)+zz*Math.cos(yaw));
      stone.toArray(colors,colors.length);
    }
    vertices.push(x+.12*w,y+h,z-.10*w);stone.toArray(colors,colors.length);
    for(let k=0;k<7;k++){
      const a=base+k,b=base+(k+1)%7;
      faces.push(a,a+7,b,b,a+7,b+7,base+14,b+7,a+7);
    }
  }
  // Wrack is left in broken arcs on the upper reach of a wave, mixed into the
  // same opaque batch as the shingle to keep the shore cheap to render.
  for(let j=0;j<65;j++){
    const x=x0+1+rnd()*(x1-x0-2);
    if(Math.sin(x*.41)<-.18)continue;
    const k=Math.round((x-x0)/(x1-x0)*(samples-1)),z=band[k]-1.0+rnd()*.89;
    const len=.24+rnd()*.62,phase=rnd()*6.28,width=.023+.040*rnd();
    const first=vertices.length/3,kelp=new T.Color(j%3?0x625437:0x696843);
    for(let t=0;t<=5;t++){
      const u=t/5, xx=x+len*u,zz=z+.085*Math.sin(phase+u*5.2);
      const w=width*(.16+.84*Math.sin(Math.PI*u)),yy=height(xx,zz)+.018;
      vertices.push(xx,yy,zz-w,xx,yy+.013*Math.sin(phase+u*8),zz+w);
      kelp.toArray(colors,colors.length);kelp.toArray(colors,colors.length);
      if(t){const a=first+t*2;faces.push(a-2,a-1,a,a-1,a+1,a);}
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(faces);g.computeVertexNormals();
  const pebbles=put(g,new T.MeshLambertMaterial({vertexColors:true,name:'Tide-line shingle'}),V(0,0,0));
  pebbles.userData.shorePebbles=true;
  root.updateMatrixWorld(true);
}
