import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
await mkdir('docs/walls', { recursive: true });
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto('http://127.0.0.1:8082/');
await page.getByRole('button', { name: 'main', exact: true }).waitFor();
await page.waitForTimeout(2400);
await page.screenshot({ path: 'docs/walls/main.png' });
const originalCamera = await page.evaluate(async () => {
 const resource=performance.getEntriesByType('resource').find(e=>/\/@react-three_fiber\.js/.test(e.name));
 const {_roots}=await import(resource.name); const state=_roots.get(document.querySelector('canvas')).store.getState();
 const position=state.camera.position.toArray();
 state.camera.position.set(state.controls.target.x,35,state.controls.target.z+0.0001);
 state.camera.up.set(0,0,-1); state.controls.update(); state.invalidate(); return position;
});
await page.waitForTimeout(500); await page.locator('canvas').screenshot({path:'docs/walls/main-top.png'});
await page.evaluate(async position => {
 const resource=performance.getEntriesByType('resource').find(e=>/\/@react-three_fiber\.js/.test(e.name));
 const {_roots}=await import(resource.name); const state=_roots.get(document.querySelector('canvas')).store.getState();
 state.camera.up.set(0,1,0); state.camera.position.fromArray(position); state.controls.update(); state.invalidate();
},originalCamera);
await page.waitForTimeout(350);

// Exercise real raycast picking on each door, including both leaves of the double gate.
for (const [name, partName, expected] of [
 ['enclosure-open-double-gate-instances','double-left-plank-1','enclosure-double-gate-instances'],
 ['enclosure-double-gate-instances','double-right-plank-1','enclosure-open-double-gate-instances'],
 ['enclosure-open-gate-instances','gate-plank-3','enclosure-gate-instances'],
 ['enclosure-gate-instances','gate-plank-3','enclosure-open-gate-instances'],
]) {
 const point=await page.evaluate(async ({name,partName})=>{
  const resource=performance.getEntriesByType('resource').find(e=>/\/@react-three_fiber\.js/.test(e.name));
  const {_roots}=await import(resource.name); const state=_roots.get(document.querySelector('canvas')).store.getState();
  const mesh=state.scene.getObjectByName(name); if(!mesh) throw new Error(`Missing ${name}`);
  const part=mesh.geometry.userData.parts.find(p=>p.name===partName);
  const positions=mesh.geometry.getAttribute('position');
  const point=state.camera.position.clone().set(0,0,0);
  for(let i=part.start;i<part.start+part.count;i++) {
   point.x+=positions.getX(i); point.y+=positions.getY(i); point.z+=positions.getZ(i);
  }
  point.divideScalar(part.count);
  const matrix=mesh.matrixWorld.clone(); mesh.getMatrixAt(0,matrix); point.applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld).project(state.camera);
  const rect=document.querySelector('canvas').getBoundingClientRect();
  return {x:rect.left+(point.x+1)*rect.width/2,y:rect.top+(1-point.y)*rect.height/2};
 },{name,partName});
 await page.mouse.click(point.x,point.y); await page.waitForTimeout(350);
 await page.waitForFunction(async expected=>{
  const resource=performance.getEntriesByType('resource').find(e=>/\/@react-three_fiber\.js/.test(e.name));
  const {_roots}=await import(resource.name); return Boolean(_roots.get(document.querySelector('canvas')).store.getState().scene.getObjectByName(expected));
 },expected,{timeout:3000});
}

await page.getByRole('button', { name: 'Paredes y cercas', exact: true }).first().click();
await page.waitForTimeout(1000);
await page.screenshot({ path: 'docs/walls/variants.png' });
for (const [label, x, z] of [['rear',-12,-12],['side',12,-12]]) {
 await page.evaluate(async ({x,z}) => {
  const resource=performance.getEntriesByType('resource').find(e=>/\/@react-three_fiber\.js/.test(e.name));
  const {_roots}=await import(resource.name); const state=_roots.get(document.querySelector('canvas')).store.getState();
  state.camera.position.set(x,10,z); state.controls.update(); state.invalidate();
 },{x,z});
 await page.waitForTimeout(500); await page.locator('canvas').screenshot({path:`docs/walls/variants-${label}.png`});
}

const names = ['Pared','Esquina de pared','Cerca','Esquina de cerca','Portón'];
for (let i = 0; i < 5; i++) {
 await page.getByRole('button', {name:`Objeto ${i+1}`,exact:true}).click();
 if (await page.getByRole('button',{name:names[i],exact:true}).getAttribute('aria-pressed') !== 'true') throw new Error(`Missing variant ${names[i]}`);
}
await page.getByRole('button',{name:'main',exact:true}).click();
const meshes = await page.evaluate(async () => {
 const resource = performance.getEntriesByType('resource').find(e => /\/@react-three_fiber\.js/.test(e.name));
 const { _roots } = await import(resource.name);
 const state = _roots.get(document.querySelector('canvas')).store.getState();
 const items=[]; state.scene.traverse(o => { if(o.isInstancedMesh && o.name.startsWith('enclosure')) items.push({name:o.name,count:o.count}); });
 return items;
});
await writeFile('docs/walls/verification.json',JSON.stringify({errors,meshes,variants:names},null,2));
console.log(JSON.stringify({errors,meshes}));
await browser.close();
if(errors.length) process.exitCode=1;
