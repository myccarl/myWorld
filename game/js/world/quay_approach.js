import * as T from 'three';

const bounds=new T.Box3(new T.Vector3(-14,-.15,2),new T.Vector3(4,.71,48));

// This narrow carriage crossing rides up over the original kerb. Its mesh is
// shared by the wheel probes and the renderer, including the sloping cheeks.
export function makeQuayApron(texture,walkables){
  const rows=[
    // z, half width, top, height where the cheek meets the existing road
    [2.68,2.12,.014,.014],[2.94,2.02,.043,.014],[3.25,1.94,.098,.032],
    [3.31,1.91,.101,.094],[3.46,1.87,.101,.094],[3.55,1.85,.093,.036],
    [4.1,1.65,.060,.034],[4.65,1.54,.038,.034],[5.20,1.46,.032,.032]
  ];
  const xyz=[],uv=[],uv1=[],idx=[];
  const stones=walkables.filter(m=>m.material?.name==='stone_pave_road' && m.geometry.attributes.uv1);
  const ray=new T.Raycaster();ray.ray.direction.set(0,-1,0);ray.far=1;
  let streetMesh;
  for(let i=0;i<rows.length;i++){
    const [z,w,top,edge]=rows[i];
    for(const lateral of [-1,-.70,0,.70,1]){
      const x=lateral*w;
      xyz.push(x,Math.abs(lateral)===1?edge:top,z);
      uv.push(z*.53+.18*Math.sin(x*.27)+.061*Math.sin(x*.57+z*.3),
              x*.64+.21*Math.sin(.12*x+.31*z)+.075*Math.cos(.34*x));
      // Stay on one contiguous chart at the edge of the carriageway.
      ray.ray.origin.set(x,.5,Math.min(z,2.90));
      const hit=ray.intersectObjects(stones,false)[0];
      if(hit?.uv1){uv1.push(hit.uv1.x,hit.uv1.y);streetMesh=hit.object;}
    }
    if(!i)continue;
    for(let j=0;j<4;j++){
      const a=(i-1)*5+j;
      idx.push(a,a+5,a+1,a+1,a+5,a+6);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  const hasBake=uv1.length===uv.length;
  if(hasBake)g.setAttribute('uv1',new T.Float32BufferAttribute(uv1,2));
  else for(let i=0;i<xyz.length;i+=3){
    uv[2*i/3]=(xyz[i]+14)/18;uv[2*i/3+1]=(xyz[i+2]-2)/46;
  }
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  const m=hasBake?streetMesh.material:new T.MeshStandardMaterial({name:'Quay crossing stone',map:texture,roughness:.82,alphaTest:.12});
  const apron=new T.Mesh(g,m);apron.name='Towpath dropped crossing';apron.receiveShadow=true;
  return {apron,streetMesh:hasBake?streetMesh:null};
}

// Project onto the actual grass, sand and shoulder meshes so their crests,
// sunlight and baked shadows meet precisely; no coplanar grit decals.
export function finishQuaySurfaces(root,texture){
  const patched=new Set(),box=new T.Box3();
  root.traverse(mesh=>{
    if(!mesh.isMesh)return;
    const m=mesh.material;
    if(!m || Array.isArray(m)||patched.has(m))return;
    const wood=/^wood_plank_(weathered|oak)$/.test(m.name);
    if(!wood&&!/^(grass_ground|dirt_gravel_road|sand_damp_beach|stone_pave_road|Packed lane shoulder|stone_coastal_rock|Coast \/ dock)$/.test(m.name))return;
    if(!m.isMeshStandardMaterial && !m.isMeshLambertMaterial)return;
    if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
    box.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld);
    if(!bounds.intersectsBox(box))return;
    patched.add(m);
    const previous=m.onBeforeCompile,oldKey=m.customProgramCacheKey();
    m.onBeforeCompile=(shader,renderer)=>{
      previous.call(m,shader,renderer);
      shader.uniforms.quaySurface={value:texture};
      shader.vertexShader='varying vec3 quayPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nquayPosition=(modelMatrix*vec4(transformed,1.)).xyz;');
      const band=wood?`
        float rampY=mix(.018,.622,clamp((quayPosition.z-35.60)/4.20,0.,1.));
        bool ramp=quayPosition.z>=35.59 && quayPosition.z<40.52 && abs(quayPosition.x+10.)<.80 && abs(quayPosition.y-rampY)<.045;
        bool deck=quayPosition.z>=40.52 && abs(quayPosition.x+10.)<1.65 && abs(quayPosition.y-.60)<.045;
        bool applyQuay=ramp||deck;`:`
        bool applyQuay=quayPosition.y<.45 && (quayPosition.z<35.59 || abs(quayPosition.x+10.)>.81) && quayPosition.z<37.;`;
      shader.fragmentShader='varying vec3 quayPosition;uniform sampler2D quaySurface;\n'+shader.fragmentShader
        .replace('#include <color_fragment>',`#include <color_fragment>
          vec2 quayUv=(quayPosition.xz-vec2(-14.,2.))/vec2(18.,46.);
          ${band}
          float quayCover=0.;
          if(applyQuay && all(greaterThan(quayUv,vec2(0.))) && all(lessThan(quayUv,vec2(1.)))){
            vec4 finish=texture2D(quaySurface,quayUv);
            quayCover=finish.a;
            diffuseColor.rgb=mix(diffuseColor.rgb,finish.rgb,quayCover);
          }`)
        .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
          roughnessFactor=mix(roughnessFactor,${wood?'.72':'.86'},quayCover);`);
    };
    m.customProgramCacheKey=()=>oldKey+'|quay-approach-'+Number(wood);
    m.needsUpdate=true;
  });
}
