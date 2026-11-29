// Exporta el logo de Rotllo (el mismo que src/components/Marca.tsx) en PNG.
// uso: node scripts/prototipos/logo.cjs node_modules/@expo-google-fonts/anton/400Regular/Anton_400Regular.ttf prototipos/logo
const { chromium } = require('playwright');
const fs = require('fs');
const [FUENTE, OUT] = process.argv.slice(2);
const anton = fs.readFileSync(FUENTE).toString('base64');
const pop = { rosa: '#FF3EA5', amarillo: '#FFD400', tinta: '#111111', papel: '#F4F1EA', noche: '#0B0B0D' };
const logo = (letras, circulo, t = 240) => `<div class="logo" style="font-size:${t}px;color:${letras}"><span>ROTLL</span><i style="width:${t * 0.62}px;height:${t * 0.62}px;margin-left:${t * 0.06}px;background:${circulo}"></i></div>`;
const css = `@font-face{font-family:Anton;src:url(data:font/ttf;base64,${anton})}
  body{margin:0} .logo{display:inline-flex;align-items:center;font-family:Anton;letter-spacing:.022em;line-height:1.2}
  .logo i{display:inline-block;border-radius:999px} .caja{display:inline-flex;padding:70px 90px}`;
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ deviceScaleFactor: 2, viewport: { width: 1600, height: 900 } })).newPage();
  const versiones = [
    ['logo-oscuro', pop.noche, pop.papel, pop.amarillo],
    ['logo-claro', pop.papel, pop.tinta, pop.rosa],
    ['logo-rosa', pop.rosa, pop.tinta, pop.amarillo],
    ['logo-amarillo', pop.amarillo, pop.tinta, pop.rosa],
    ['logo-transparente-para-fondo-claro', null, pop.tinta, pop.rosa],
    ['logo-transparente-para-fondo-oscuro', null, pop.papel, pop.amarillo],
  ];
  for (const [nombre, fondo, letras, circulo] of versiones) {
    await p.setContent(`<style>${css} body{background:${fondo ?? 'transparent'}}</style><div class="caja">${logo(letras, circulo)}</div>`);
    await p.evaluate(() => document.fonts.ready);
    await p.locator('.caja').screenshot({ path: `${OUT}/${nombre}.png`, omitBackground: !fondo });
  }
  // Lámina con todas
  const tarjeta = (fondo, letras, circulo, texto) => `<figure><div class="fondo" style="background:${fondo}">${logo(letras, circulo, 120)}</div><figcaption>${texto}</figcaption></figure>`;
  await p.setContent(`<style>${css} body{background:#1b1b1f;font:15px system-ui;color:#f4f1ea} .hoja{display:inline-block;padding:40px;background:#1b1b1f} h1{font:600 22px system-ui;margin:0 0 6px} p{margin:0 0 24px;opacity:.75}
    .g{display:grid;grid-template-columns:repeat(2,560px);gap:24px} figure{margin:0} .fondo{height:240px;border-radius:18px;display:flex;align-items:center;justify-content:center}
    figcaption{margin-top:8px;font-size:13px;opacity:.75}</style>
    <div class="hoja"><h1>Logo de Rotllo</h1><p>«ROTLL» con un círculo en lugar de la última O: el corro de gente que da nombre a la app. Tipografía Anton.</p>
    <div class="g">${tarjeta(pop.noche, pop.papel, pop.amarillo, 'Sobre oscuro (como en la app de noche)')}${tarjeta(pop.papel, pop.tinta, pop.rosa, 'Sobre claro')}${tarjeta(pop.rosa, pop.tinta, pop.amarillo, 'Sobre rosa')}${tarjeta(pop.amarillo, pop.tinta, pop.rosa, 'Sobre amarillo')}</div></div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.locator('.hoja').screenshot({ path: `${OUT}/logo.png` });
  await b.close();
})();
