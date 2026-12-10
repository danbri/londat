// Riverside South: indicative 2026 proposal, not a measured or approved building.
// Original procedural geometry from the supplied architectural perspective.
// Keep the published height separate from the estimates; no rendering is copied.
import { Mesh } from '../build.js';
import { geoOf } from '../overlay-kit.js';

export const proposal = Object.freeze({
  name: 'JPMorgan Riverside South (proposed)', status: 'proposed',
  announced: '2026-12-10', architect: 'Foster + Partners',
  lon: -0.026583, lat: 51.504111, height: 265,
  baseWidth: 125, baseDepth: 105, roofWidth: 40, roofDepth: 34,
  rotationDeg: 0, floorBands: 55,
  source: 'https://riverside-south.com/',
  site: 'https://www.wikidata.org/wiki/Q3496849',
  estimates: 'Site-centre anchor, footprint, depth, orientation, floor bands and hidden elevations are estimates.'
});

// Local metres, y up. Four corners of a rectangular tapered envelope.
export function corner(i, t, outset = 0) {
  const p = proposal, w = (p.baseWidth + (p.roofWidth - p.baseWidth) * t) / 2 + outset;
  const d = (p.baseDepth + (p.roofDepth - p.baseDepth) * t) / 2 + outset;
  return [[-w,-d],[w,-d],[w,d],[-w,d]][i % 4];
}
export function buildProposal(THREE, material) {
  const p = proposal, group = new THREE.Group(), shell = new Mesh();
  const glass = [[.43,.49,.53],[.55,.53,.49],[.47,.52,.55],[.51,.48,.45]];
  const point = (i,t,o=0) => { const [x,z] = corner(i,t,o); return [x,t*p.height,z]; };
  const face = (i,u,t,o=0) => { const a=point(i,t,o), b=point(i+1,t,o); return a.map((v,j)=>v+(b[j]-v)*u); };
  const roof = .985;
  for(let i=0;i<4;i++) shell.quad(point(i,0),point(i+1,0),point(i+1,roof),point(i,roof),glass[i]);
  shell.quad(...[0,1,2,3].map(i=>point(i,roof)), [.35,.36,.37]);
  const skin = new THREE.Mesh(shell.geometry(),material({roughness:.32,metalness:.22}));
  group.add(skin);
  // Merge beam boxes into one mesh per detail class, rather than hundreds of draw calls.
  const steel = new Mesh(), detail = new Mesh();
  function beam(mesh,a,b,w,col) {
    const A=new THREE.Vector3(...a), B=new THREE.Vector3(...b), axis=B.clone().sub(A).normalize();
    const ref=Math.abs(axis.y)>.9?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0);
    const u=new THREE.Vector3().crossVectors(axis,ref).normalize().multiplyScalar(w/2);
    const v=new THREE.Vector3().crossVectors(axis,u).normalize().multiplyScalar(w/2);
    const ring=P=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([s,t])=>P.clone().addScaledVector(u,s).addScaledVector(v,t).toArray());
    const R=ring(A), S=ring(B);
    for(let i=0;i<4;i++) mesh.quad(R[i],R[(i+1)%4],S[(i+1)%4],S[i],col);
    mesh.quad(...R,col); mesh.quad(...S,col);
  }
  const bronze=[.26,.19,.15], mullion=[.55,.55,.52], levels=[.055,.42,.76,.985];
  for(let i=0;i<4;i++){
    beam(steel,point(i,0,1),point(i,1,1),2.1,bronze);
    for(const t of [0,...levels,1]) beam(steel,point(i,t,1),point(i+1,t,1),t===1?1.2:1.8,bronze);
    for(let j=0;j<levels.length-1;j++){
      const a=levels[j], b=levels[j+1];
      beam(steel,face(i,j%2,a,1),face(i,1-j%2,b,1),2.3,bronze);
      // A second diagonal on the adjacent bay makes the visible triangular bracing.
      beam(steel,face(i,.5,a,1),face(i,j%2,b,1),1.8,bronze);
    }
    beam(steel,face(i,0,0,1),face(i,.5,levels[0],1),1.7,bronze);
    beam(steel,face(i,1,0,1),face(i,.5,levels[0],1),1.7,bronze);
    beam(steel,point(i,roof,1),point(i+1,1,1),.7,bronze);
    for(let j=1;j<p.floorBands;j++){
      const t=j/p.floorBands*roof;
      beam(detail,face(i,0,t,.16),face(i,1,t,.16),.19,mullion);
    }
    for(let j=1;j<24;j++) beam(detail,face(i,j/24,0,.13),face(i,j/24,roof,.13),.12,mullion);
  }
  const frame=new THREE.Mesh(steel.geometry(),material({roughness:.55,metalness:.15}));
  const windows=new THREE.Mesh(detail.geometry(),material({roughness:.65}));
  group.add(frame,windows); group.name=p.name; group.userData.proposal=p;
  return {group,skin,frame,windows};
}
export default {
  id:'riverside-south', label:'JPMorgan Riverside South (proposed)', on:false, reveal:false,
  async init(ctx,on) {
    const {THREE}=ctx, p=proposal, [x,z]=geoOf(ctx.A)(p.lon,p.lat);
    const {group,skin,frame,windows}=buildProposal(THREE,ctx.materials.vertexColourMaterial);
    group.position.set(x,ctx.groundAt(x,z),z); group.rotation.y=p.rotationDeg*Math.PI/180;
    let enabled=on;
    const sync=()=>{
      const past=/^\\d{4}$/.test(ctx.qs.get('year')||'') && Number(ctx.qs.get('year'))<2026;
      group.visible=enabled && ctx.meshes.buildings.visible && !past;
      windows.visible=ctx.U.win.value!==0 && ctx.camera.position.distanceTo(group.position)<3000;
    };
    ctx.onFrame(sync);
    ctx.ui.note('Indicative 265 m tower, announced 10 December 2026. Not approved or measured. Position and dimensions except height are estimates. <a href="https://riverside-south.com/" target="_blank" rel="noopener">Site consultation</a>.');
    ctx.addPick(ray=>{
      if(!group.visible)return null;
      const h=ray.intersectObjects([skin,frame],false).find(h=>h.point.y<=ctx.U.cut.value);
      return h&&{distance:h.distance,open:()=>ctx.showCard('<h2>'+p.name+'</h2><p>Proposed · Foster + Partners · 265 m reported height</p><p>'+p.estimates+'</p><p><a href="'+p.source+'">Site consultation</a> · <a href="'+p.site+'">Site identity</a></p>')};
    });
    return {object:group,proposal:p,setVisible(v){enabled=v;sync();ctx.draw();}};
  }
};
