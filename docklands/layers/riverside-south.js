// Hosted georeferenced glTF model layers, manifest v1. No building-specific geometry.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { geoOf, inBoxOf } from '../overlay-kit.js';

export async function initHostedModels(ctx, initial, manifestURL, select = () => true) {
  const {THREE,qs}=ctx, root=new THREE.Group(), geo=geoOf(ctx.A), inside=inBoxOf(ctx.A);
  const manifest=await ctx.loadJSON(manifestURL);
  if(manifest.version!==1 || !Array.isArray(manifest.models)) throw Error('Unsupported model layer manifest');
  const entries=manifest.models.filter(select), items=[], loader=new GLTFLoader();
  let enabled=initial, pending=null;
  const base=new URL(manifestURL,location.href);
  const valid=p=>typeof p.model==='string' && Number.isFinite(p.longitude) && Number.isFinite(p.latitude) && Math.abs(p.longitude)<=180 && Math.abs(p.latitude)<=90;
  const sync=()=>{
    const skyline=globalThis.__docklands3?.layers?.skyline?.api?.stats?.year;
    const year=skyline ?? qs.get('year');
    root.visible=enabled && ctx.meshes.buildings.visible && !(/^\d{4}$/.test(String(year)) && Number(year)<2026);
    for(const {group,detail} of items) if(detail) detail.visible=ctx.U.win.value!==0 && ctx.camera.position.distanceTo(group.position)<3000;
  };
  async function load(){
    if(pending)return pending;
    pending=Promise.all(entries.filter(valid).map(async p=>{
      const [x,z]=geo(p.longitude,p.latitude); if(!inside(x,z))return;
      const url=new URL(p.model,base);
      if(url.origin!==base.origin || !/^https?:$/.test(url.protocol))throw Error('Model must be hosted with its manifest');
      const {scene:group}=await loader.loadAsync(url.href);
      group.name=p.name; group.userData.proposal=p;
      group.position.set(x,(p.altitudeMode==='absolute'?0:ctx.groundAt(x,z))+(p.altitude||0),z);
      group.rotation.y=-(p.heading||0)*Math.PI/180;
      group.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=o.receiveShadow=true;
        // Existing glTF loader materials render on both backends. Do not replace their PBR
        // properties with a custom shader; below-ground visibility is handled at group level.
      });
      const detail=group.getObjectByName('Facade detail');
      root.add(group); items.push({group,detail,p}); 
    })).then(()=>{sync();ctx.draw();}).catch(e=>{pending=null;console.warn('hosted model layer',e);ctx.ui.note('Model layer failed to load: '+ctx.esc(e.message));});
    return pending;
  }
  ctx.onFrame(()=>{sync(); if(ctx.U.cut.value<250)root.visible=false;});
  ctx.addPick(ray=>{
    if(!root.visible)return null;
    const h=ray.intersectObjects(items.map(i=>i.group),true).find(h=>h.object.visible && h.point.y<=ctx.U.cut.value);
    if(!h)return null;
    let o=h.object;while(o&&!o.userData.proposal)o=o.parent;const p=o?.userData.proposal;if(!p)return null;
    const esc=ctx.esc;
    const source=typeof p.source==='string' && /^https?:\/\//.test(p.source)?'<p><a href="'+esc(p.source)+'">Source</a></p>':'';
    return {distance:h.distance,open:()=>ctx.showCard('<h2>'+esc(p.name)+'</h2><p>'+esc([p.status,p.architect,p.height!=null?p.height+' m reported height':null].filter(Boolean).join(' · '))+'</p><p>'+esc(p.estimates||'')+'</p>'+source)};
  });
  if(initial)await load();
  return {object:root,manifest,items,setVisible(v){enabled=v;sync();if(v)load();ctx.draw();}};
}
export default {
  id:'riverside-south',label:'Proposed buildings (hosted models)',on:false,reveal:false,
  async init(ctx,on){
    const url=new URL('../model-layers/proposals.json',import.meta.url).href;
    ctx.ui.note('Hosted glTF proposals. Indicative geometry, not measured or approved. <a href="'+url+'">Layer manifest</a>.');
    return initHostedModels(ctx,on,url);
  }
};
