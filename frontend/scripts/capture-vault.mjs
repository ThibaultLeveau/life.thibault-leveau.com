import { expect } from '@playwright/test';
// Synthetic, self-contained PDF fixture. No personal documents or remote assets.
function pdf(lines) {
  const text = lines.map((line,i)=>`${i?'0 -32 Td ':''}(${line.replace(/[()\\]/g,' ')}) Tj`).join('\n');
  const stream = `0.15 0.28 0.38 rg BT /F1 18 Tf 48 740 Td ${text} ET`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',`<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`];
  let result='%PDF-1.4\n'; const offsets=[0];
  objects.forEach((value,i)=>{offsets.push(Buffer.byteLength(result));result+=`${i+1} 0 obj\n${value}\nendobj\n`;});
  const start=Buffer.byteLength(result);
  result+=`xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(result);
}
export async function captureVault({api,page,capture,t}){
 await api('PUT','/applications/vault',{enabled:true});
 await api('PUT','/vault/preferences',{view:'list'});
 const folders=[];
 for(const name of [t('Maison','Home'),t('Administratif','Personal records'),t('Finances','Finances'),t('Voyages','Travel')]) folders.push(await api('POST','/vault/folders',{name}));
 const samples=[
  [t('Assurance habitation 2027','Home insurance 2027'),0,['maison','assurance'],'2027-01-15',true],
  [t('Contrat de location','Rental agreement'),0,['maison'],null,true],
  [t('Attestation de droits','Coverage certificate'),1,['santé'],null,false],
  [t('Garantie de l’ordinateur','Laptop warranty'),1,['garantie'],'2027-06-30',false],
  [t('Relevé de décembre','December statement'),2,['banque'],null,false],
  [t('Billets pour Lisbonne','Tickets to Lisbon'),3,['voyage'],null,true],
 ];
 let first;
 for(const [index,[title,folder,tags,expires_on,favorite]] of samples.entries()){
  const raw=pdf([t('DOCUMENT DE DEMONSTRATION','DEMONSTRATION DOCUMENT'),title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\x20-\x7e]/g,''),'LifeOS Documents',`Reference: DEMO-${index+1}-2026`,'',t('Donnees fictives - aucun document personnel','Synthetic data - no personal document'),'','Date: 02 / 12 / 2026']);
  const doc=await api('POST',`/vault/files?filename=${encodeURIComponent(title+'.pdf')}&folder_id=${folders[folder].id}`,raw);
  const updated=await api('PUT',`/vault/documents/${doc.id}`,{expected_version:doc.version,title,folder_id:folders[folder].id,tags,favorite,expires_on,document_date:'2026-12-02',notes:t('Document de démonstration pour le guide LifeOS.','Demonstration document for the LifeOS guide.')});
  if(!index)first=updated;
 }
 await api('POST','/vault/folders',{name:t('Contrats','Contracts'),parent_id:folders[0].id});
 await api('POST','/vault/files?filename='+encodeURIComponent(t('À classer.txt','To file.txt')),Buffer.from('Synthetic root document for the file explorer guide.'));
 await capture('vault-overview','/vault',async()=>{await expect(page.locator('.vault-folder-card')).toHaveCount(4);await expect(page.locator('.vault-document')).toHaveCount(1)});
 await capture('vault-folder',`/vault?folder=${folders[0].id}`,async()=>{await expect(page.locator('.vault-folder-card')).toHaveCount(1);await expect(page.locator('.vault-document')).toHaveCount(2)});
 const firstRow=await page.locator('.vault-folder-card').first().boundingBox();
 const lastRow=await page.locator('.vault-document').last().boundingBox();
 await page.mouse.move(firstRow.x-6,firstRow.y+2); await page.mouse.down();
 await page.mouse.move(lastRow.x+lastRow.width-6,lastRow.y+lastRow.height-2,{steps:12}); await page.mouse.up();
 await capture('vault-selection',null,async()=>{await expect(page.locator('.vault-bulk')).toBeVisible();await expect(page.locator('.is-selected')).toHaveCount(3)});
 await page.keyboard.press('Escape');
 await page.locator('.vault-document').first().click({button:'right'});
 await page.getByRole('menuitem',{name:t('Déplacer','Move'),exact:true}).click();
 await capture('vault-move',null,async()=>{await expect(page.locator('.vault-folder-browser')).toBeVisible()});
 await page.keyboard.press('Escape');
 await capture('vault-document',`/vault?document=${first.id}`,async()=>{await expect(page.getByRole('dialog')).toBeVisible();await expect(page.locator(await page.evaluate(()=>navigator.pdfViewerEnabled) ? '.vault-preview iframe' : '.vault-preview pre')).toBeVisible()});
 await api('PUT','/preferences',{theme:'dark'});
 await page.setViewportSize({width:320,height:844});
 await capture('vault-mobile','/vault',async()=>{await expect(page.locator('.vault-folder-card')).toHaveCount(4);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)});
 await page.locator('.vault-folder-card').first().getByRole('button',{name:/Actions/}).click();
 await capture('vault-actions-mobile',null,async()=>{await expect(page.getByRole('menu')).toBeVisible()});
 await page.keyboard.press('Escape');
 await api('PUT','/preferences',{theme:'light'});
 await page.setViewportSize({width:1360,height:920});
}
