import { GoogleGenAI } from '@google/genai';
import * as fs from 'fs';

const EVALUATOR_PROMPT = `
Jesteś Głównym Inżynierem QA i UX. 
Otrzymujesz serię zrzutów ekranu zebranych podczas rozgrywki przez testującego bota AI.

Twoim jedynym zadaniem jest wygenerowanie surowego raportu tekstowego (Markdown), który zostanie bezpośrednio wklejony do INNEGO AGENTA KODUJĄCEGO (który pisał tę grę), aby wiedział, co dokładnie ma poprawić w kodzie.

Raport musi być BARDZO KONKRETNY i podzielony na:
1. 🐛 KRYTYCZNE BŁĘDY (Bugfixy) - nakładające się teksty, zepsuty layout, rzeczy które całkowicie nie działają.
2. 🎨 POPRAWKI GRAFICZNE (UI/UX) - jak ulepszyć CSS/HTML by gra wyglądała bardziej profesjonalnie i nowocześnie.
3. 🎮 GRYWALNOŚĆ - co zmienić w mechanice, sterowaniu lub instrukcjach dla gracza, by gra była lepsza.

Używaj formy bezpośrednich rozkazów (np. "W pliku CSS powiększ font-size dla elementu X", "Zmień kolor tła na ciemniejszy, np. #1a1a1a"). Ogranicz lanie wody do zera.
`;

export async function evaluateGame(history, emitter, modelName = 'gemini-2.0-flash', previousReport = null) {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'twój_klucz_tutaj' || process.env.GEMINI_API_KEY === 'dummy_key') {
    const msg = 'Brak klucza API Gemini. Pomijam ewaluację końcową.';
    console.log(msg);
    if(emitter) emitter.emit('log', `⚠️ ${msg}`);
    return null;
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const startMsg = 'Przygotowywanie zrzutów ekranu do ewaluacji...';
  console.log(startMsg);
  if(emitter) emitter.emit('log', `📊 ${startMsg}`);

  // Bierzemy maksymalnie 10 ostatnich zrzutów do ewaluacji, aby nie przekroczyć limitów API/Promptu w drastyczny sposób.
  const screenshotsToEvaluate = history.slice(-10).map(h => h.screenshot);
  
  let dynamicPrompt = EVALUATOR_PROMPT;
  if (previousReport) {
    dynamicPrompt = `
Jesteś Głównym Inżynierem QA i UX prowadzącym TESTY REGRESYJNE.
Otrzymujesz serię zrzutów ekranu zebranych podczas rozgrywki.

W POPRZEDNIM TEŚCIE ZGŁOSZONO NASTĘPUJĄCE BŁĘDY:
---
${previousReport}
---

Twoim zadaniem jest na podstawie nowych zrzutów ekranu zweryfikować stan gry.
Wygeneruj surowy raport tekstowy (Markdown), który musi zawierać wyłącznie te 3 sekcje:

1. ✅ NAPRAWIONE (Fixed) - Wypisz ze starego raportu to, co zostało naprawione i już nie występuje.
2. ❌ WCIĄŻ ZEPSUTE (Still broken) - Wypisz ze starego raportu to, co nadal wygląda źle, jest zepsute i wymaga poprawek inżyniera. Bądź bardzo precyzyjny!
3. ⚠️ NOWE BŁĘDY (Regressions) - KRYTYCZNE błędy lub wady wizualne (nakładający się tekst, fatalny layout), których nie było wcześniej w raporcie.
`;
  }

  const contents = [dynamicPrompt];
  
  for (const path of screenshotsToEvaluate) {
    if (fs.existsSync(path)) {
      contents.push({
        inlineData: {
          data: fs.readFileSync(path).toString("base64"),
          mimeType: 'image/png'
        }
      });
    }
  }

  try {
    if(emitter) emitter.emit('log', `🤖 Generowanie końcowego raportu z ${screenshotsToEvaluate.length} zrzutów... Może to zająć chwilę.`);
    
    const response = await ai.models.generateContent({
      model: modelName,
      contents: contents
    });

    const report = response.text;
    
    // Zapisz raport tylko lokalnie do archiwum (runner i tak zapisuje do URL)
    const reportPath = `EVALUATION_REPORT_${Date.now()}.md`;
    fs.writeFileSync(reportPath, report);
    
    const endMsg = `EWALUACJA ZAKOŃCZONA. Raport zapisano do pliku: ${reportPath}`;
    console.log(endMsg);
    if(emitter) {
        emitter.emit('log', `✅ ${endMsg}`);
        emitter.emit('report', report);
    }
    return report;
  } catch (error) {
    const errMsg = `Błąd podczas generowania ewaluacji końcowej: ${error.message}`;
    console.error(errMsg);
    if(emitter) emitter.emit('log', `❌ ${errMsg}`);
    return null;
  }
}
