import {chromium} from '@playwright/test';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1500,height:1050}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 await page.goto('http://127.0.0.1:8093');
 await page.getByRole('button',{name:'Editar escenario',exact:true}).click();
 await page.getByRole('combobox',{name:'Escenario',exact:true}).selectOption('main-3');
 await page.waitForTimeout(1500);
 await page.evaluate(async()=>{
  const urls=performance.getEntriesByType('resource').map(e=>e.name);
  const fiber=await import(urls.find(u=>u.includes('/@react-three_fiber.js')));
  const root=fiber._roots.get(document.querySelector('canvas')).store.getState();
  root.controls.target.set(0,0,13);root.camera.position.set(30,35,43);
  root.camera.zoom=65;root.camera.near=0.1;root.camera.far=300;root.camera.updateProjectionMatrix();root.controls.update();root.invalidate();
 });
 await page.waitForTimeout(1000);
 await page.screenshot({path:'artifacts/coast-tile-separations.png'});
 console.log(JSON.stringify({errors}));if(errors.length)throw Error('Browser errors');
}finally{await browser.close();}
