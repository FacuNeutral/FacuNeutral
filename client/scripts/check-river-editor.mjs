import {chromium,expect} from '@playwright/test';
import fs from 'node:fs';
const browser=await chromium.launch({headless:true});
try{
 const db=JSON.parse(fs.readFileSync('app/iagro/use-cases/canvas/data/scenarios.json','utf8'));
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.route('**/api/scenarios',route=>route.fulfill({json:db}));
 await page.goto(process.env.EDITOR_URL ?? 'http://127.0.0.1:8080');
 await page.getByRole('button',{name:'Editar escenario',exact:true}).click();
 await page.getByRole('combobox',{name:'Escenario',exact:true}).selectOption('main-3');
 await page.getByRole('button',{name:'Terreno',exact:true}).click();
 for(const label of ['Agua del río','Costa · elevación suave','Borde de piedras grandes','Pasto']){
  await page.getByRole('button',{name:'Pintar',exact:true}).click();
  await page.getByRole('button',{name:label,exact:true}).click();
  const expected=label==='Agua del río'?'water':label==='Costa · elevación suave'?'bank-raised':label==='Borde de piedras grandes'?'border':'paint';
  await expect(page.getByRole('combobox',{name:'Tile modular',exact:true})).toHaveValue(expected);
 }
 console.log('Paint menu selects new tiles and switches back to base soils.');
}finally{await browser.close();}

