// Existing Poly Haven scans from town.glb. Only the original town owns its
// texture handles. Story inserts use their own views over the same Sources.
const scans=new WeakMap();
const names={wood_painted_plank:'paint',cloth_denim:'cloth',brick_wall_salt:'brick',wood_plank_weathered:'wood',wood_plank_oak:'oak',metal_iron_rust:'iron'};
export function sceneFinishes(world){
  if(!world?.scene||!world.foundry||world.qualityName==='low')return {};
  if(scans.has(world.scene))return scans.get(world.scene);
  const set={};
  world.scene.traverse(o=>{
    if(!o.isMesh)return;
    for(const m of [].concat(o.material||[])){
      const key=names[m.name];
      if(key&&m.map&&(!set[key]||(!set[key].normalMap&&m.normalMap)))set[key]=m;
    }
  });
  if(set.wood&&set.iron)scans.set(world.scene,set);
  return set;
}

export function patina(m,scan,amount=.27){
  if(!scan)return;
  m.name='Greylock / '+scan.name;
  if(scan.normalMap){
    m.normalMap=scan.normalMap;
    m.normalScale.copy(scan.normalScale).multiplyScalar(amount);
  }
  if(scan.roughnessMap)m.roughnessMap=scan.roughnessMap;
  m.onBeforeCompile=s=>{
    s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',
      '#include <roughnessmap_fragment>\nroughnessFactor=clamp(.27+.67*roughnessFactor,.34,.92);');
  };
}

export function finishProps(world,root,brass,iron,wood){
  const set=sceneFinishes(world);
  if(!set.wood&&!set.iron)return;
  const views=new Map();
  function view(tex){
    if(!tex)return null;
    if(!views.has(tex))views.set(tex,tex.clone());
    return views.get(tex);
  }
  root.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material,c=m.color?.getHex();
    const grain=m.name==='Story counter'||c===wood;
    if(!grain&&c!==brass&&c!==iron)return;
    const source=grain?(set.oak||set.wood):set.iron;
    if(!source)return;
    patina(m,source,grain?.43:.19);
    m.normalMap=view(m.normalMap);m.roughnessMap=view(m.roughnessMap);
    if(grain){
      // Keep ink, labels, and actor-specific paper atlases untouched.
      if(m.emissiveMap){m.emissiveMap.dispose();m.emissiveMap=null;}
      m.map=view(source.map);m.color.setHex(0xe4c3a9);
      m.emissive.setHex(0x593721);m.emissiveIntensity=.20;
    }else{
      m.metalness=c===brass?.61:.52;m.roughness=.69;
    }
  });
}
