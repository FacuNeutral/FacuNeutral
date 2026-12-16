import { chromium } from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1600,height:1050}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/scenarios',async route=>{if(route.request().method()==='PUT')await route.fulfill({json:{ok:true}});else await route.continue();});
 await page.goto(process.env.EDITOR_URL ?? 'http://127.0.0.1:8080');
 await page.getByRole('button',{name:'Editar escenario',exact:true}).click();
 await page.getByRole('combobox',{name:'Escenario',exact:true}).selectOption('main-3');
 await page.waitForTimeout(3000);
 await page.screenshot({path:'artifacts/river-grass-varied-borders.png'});
 const result=await page.evaluate(async()=>{
  const urls=performance.getEntriesByType('resource').map(e=>e.name);
  const fiber=await import(urls.find(u=>u.includes('/@react-three_fiber.js')));
  const root=fiber._roots.get(document.querySelector('canvas')).store.getState();
  const terrain=root.scene.getObjectByName('illustrated-terrain');
  const textures=terrain.children.filter(n=>n.isMesh&&n.material.map&&n.material.map.image?.width===128).map(n=>({vertices:n.geometry.getAttribute('position').count,wrap:n.material.map.wrapS,uuid:n.material.map.image.toDataURL().slice(-32)}));
  const grass=root.scene.getObjectByName('border-grass-tufts');
  const banks=root.scene.getObjectByName('bank-rocks');
  let bankMax=0;
  banks.traverse(n=>{if(n.isInstancedMesh)for(let i=0;i<n.count;i++){const a=n.instanceMatrix.array;bankMax=Math.max(bankMax,Math.hypot(a[i*16],a[i*16+1],a[i*16+2]));}});
  return {textures,tufts:grass?.count,bankMax};
 });
 console.log(JSON.stringify({errors,...result}));
 if(errors.length||result.tufts<5||result.bankMax>0.9||result.textures.length!==4)throw Error('Scene verification failed');
 const looseCount=()=>page.evaluate(async()=>{
  const urls=performance.getEntriesByType('resource').map(e=>e.name);
  const fiber=await import(urls.find(u=>u.includes('/@react-three_fiber.js')));
  const root=fiber._roots.get(document.querySelector('canvas')).store.getState();
  const mesh=root.scene.getObjectByName('illustrated-terrain').children.find(n=>n.isMesh&&n.material.roughness===0.9&&!n.material.map);
  return mesh.geometry.getAttribute('position').count;
 });
 const setDensity=async stones=>page.evaluate(async stones=>{
  const url=performance.getEntriesByType('resource').map(e=>e.name).filter(u=>u.includes('/app/iagro/use-cases/zustand/editor/editor.store.ts')).at(-1);
  const {useEditorStore}=await import(url);useEditorStore.getState().patchScenario({stones});
 },stones);
 await setDensity(0);await page.waitForTimeout(700);const without=await looseCount();
 await setDensity(1);await page.waitForTimeout(700);const withAll=await looseCount();
 console.log(JSON.stringify({looseStonesWithout:without,looseStonesAtFullDensity:withAll}));
 if(without!==0||withAll===0)throw Error('Coast ignores map stone density');
}finally{await browser.close();}
