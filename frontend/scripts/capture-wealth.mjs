import { randomUUID } from 'node:crypto';

/** Called only with the documentation generator's disposable account and local server. */
export async function captureWealth({ api, page, capture, t, today }) {
  await api('PUT', '/applications/wealth', { enabled: true });
  let state = await api('GET', '/wealth/state');
  if (!state.history.length) {
    const type = key => state.types.find(value => value.builtin_key === key).id;
    const names = [t('Compte quotidien', 'Everyday account'), t('Épargne de précaution', 'Emergency savings'), t('PEA · Projets à long terme', 'PEA · Long-term plans'), t('Portefeuille crypto', 'Crypto portfolio'), t('Prêt personnel', 'Personal loan')];
    const ids = names.map(() => randomUUID());
    for (let month = 0; month < 12; month++) {
      const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 11 + month);
      const date = month === 11 ? today : d.toISOString().slice(0,10);
      const values = [380000 + month * 18000, 1200000 + month * 65000, 1800000 + month * 88000 + [0,20000,-40000,35000][month%4], 220000 + month * 5000, 1200000 - month * 25000];
      const keys = ['current','savings','pea','crypto','monthly'];
      const entries = names.map((name,i) => ({ id:ids[i], name, type_id:type(keys[i]), balance_cents:values[i], schedule:i===4?{payment_cents:25000,annual_rate_bps:0,first_payment_on:date.slice(0,8)+'05'}:null }));
      await api('POST','/wealth/reports',{expected_version:state.version,request_id:randomUUID(),as_of:date,entries,removed_ids:[],note:month===11?t('Un nouveau point de repère.', 'A fresh point of reference.') : ''});
      state = await api('GET','/wealth/state');
    }
  }
  await page.setViewportSize({width:1360,height:1000});
  await capture('wealth-overview','/wealth');
  await capture('wealth-entry','/wealth?view=entry');
  await capture('wealth-settings','/settings?application=wealth');
  await page.setViewportSize({width:320,height:844});
  await capture('wealth-entry-mobile','/wealth?view=entry');
  await page.setViewportSize({width:1360,height:920});
}
