import { chromium } from 'playwright';
import 'dotenv/config';
import { runAgentLoop } from './agent.js';
import { evaluateGame } from './evaluator.js';
import * as fs from 'fs';
import * as path from 'path';
import crypto from 'crypto';

export async function runTest(url, steps = 30, model = 'gemini-1.5-flash', emitter, testState) {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'twój_klucz_tutaj' || process.env.GEMINI_API_KEY === 'dummy_key') {
    const w = 'Ostrzeżenie: GEMINI_API_KEY nie został poprawnie ustawiony w .env. Bot będzie działał w trybie symulacji.';
    console.warn(w);
    if(emitter) emitter.emit('log', `⚠️ ${w}`);
  }

  const startMsg = `Uruchamianie GameTester dla: ${url}`;
  console.log(startMsg);
  if(emitter) emitter.emit('log', `🚀 ${startMsg}`);
  
  const browser = await chromium.launch({ headless: true }); // Zmieniamy na headless dla serwera, można to skonfigurować!
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();

  if(emitter) emitter.emit('log', '🌐 Otwieranie strony...');
  
  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 15000 });
  } catch(e) {
    if(emitter) emitter.emit('log', `❌ Błąd podczas ładowania strony: ${e.message}`);
    await browser.close();
    if(emitter) emitter.emit('done');
    return;
  }

  if (!fs.existsSync('screenshots')) {
    fs.mkdirSync('screenshots');
  }

  const iterationCount = parseInt(steps) || 30; 
  const history = [];

  // Pamięć: Wczytaj poprzedni raport dla tego URL
  const reportsDir = path.join(process.cwd(), 'reports');
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir);
  }
  const urlHash = crypto.createHash('md5').update(url).digest('hex');
  const reportPath = path.join(reportsDir, `${urlHash}.md`);
  
  let previousReport = null;
  if (fs.existsSync(reportPath)) {
    previousReport = fs.readFileSync(reportPath, 'utf8');
    if(emitter) emitter.emit('log', `🧠 Wczytano poprzedni raport z pamięci dla tego URL. Będę szukał poprawek!`);
  }

  if(emitter) emitter.emit('log', `🔄 Rozpoczynanie pętli agenta AI (${iterationCount} iteracji)...`);
  await runAgentLoop(page, iterationCount, history, emitter, testState, model, previousReport);

  if (testState && testState.abort) {
    if(emitter) emitter.emit('log', '🛑 Test zatrzymany przez użytkownika.');
    if(emitter) emitter.emit('done');
    await browser.close();
    return;
  }

  if(emitter) emitter.emit('log', '🏁 Zakończono pętlę agenta. Rozpoczynanie ewaluacji końcowej...');
  const report = await evaluateGame(history, emitter, model, previousReport);

  if (report) {
    fs.writeFileSync(reportPath, report);
    if(emitter) emitter.emit('log', `💾 Zapisano nowy raport z pamięcią testu (Zastąpił stary raport).`);
  }

  await browser.close();
  
  const finishMsg = 'Test całkowicie zakończony!';
  console.log(finishMsg);
  if(emitter) emitter.emit('log', `🎉 ${finishMsg}`);
  if(emitter) emitter.emit('done');
}

// Obsługa uruchamiania bezpośrednio z CLI, dla wstecznej kompatybilności
if (process.argv[1] && process.argv[1].endsWith('runner.js') && process.argv[2]) {
  runTest(process.argv[2]).catch(console.error);
}
