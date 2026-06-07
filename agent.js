import { GoogleGenAI } from '@google/genai';
import * as fs from 'fs';

// Inicializacja klienta Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// System prompt dla Agenta
const AGENT_SYSTEM_PROMPT = `
Jesteś AI-testerem gier komputerowych uruchomionych w przeglądarce.
Twoim zadaniem jest grać w grę. Otrzymujesz aktualny zrzut ekranu.
Musisz zdecydować o jednej akcji, jaką wykonasz.

Możliwe akcje (zwróć TYLKO poprawny format JSON z tymi polami):
{
  "action": "click",
  "x": 100,
  "y": 200,
  "reason": "Klikam przycisk 'Start'"
}
lub
{
  "action": "keypress",
  "key": "Space",
  "reason": "Skaczę"
}
lub
{
  "action": "wait",
  "time_ms": 1000,
  "reason": "Czekam aż animacja się skończy"
}

Zwróć TYLKO obiekt JSON bez znaczników markdown, żadnych \`\`\`json.
Musisz wybrać sensowną akcję na podstawie tego, co widzisz na ekranie.

BARDZO WAŻNE:
Rozdzielczość ekranu to 1280x720. 
Współrzędne 'x' muszą być z przedziału 0-1280.
Współrzędne 'y' muszą być z przedziału 0-720. 
NIGDY nie podawaj 'y' większego niż 720 (zawsze celuj poniżej tej wartości), bo klikniesz poza ekran i akcja się nie powiedzie!
`;

async function abortableSleep(ms, testState) {
  const interval = 200;
  for (let waited = 0; waited < ms; waited += interval) {
    if (testState && testState.abort) return;
    await new Promise(r => setTimeout(r, interval));
  }
}

export async function runAgentLoop(page, iterations, history, emitter, testState, modelName = 'gemini-2.0-flash', previousReport = null) {
  let dynamicPrompt = AGENT_SYSTEM_PROMPT;
  if (previousReport) {
    dynamicPrompt += `\n\n[PAMIĘĆ Z POPRZEDNIEGO TESTU]:\nZnalazłeś wcześniej następujące błędy w tej grze:\n${previousReport}\nTwoim celem jest spróbować zweryfikować, czy błędy te nadal występują (czy zostały naprawione). Szukaj ich celowo!`;
  }

  for (let i = 0; i < iterations; i++) {
    if (testState && testState.abort) {
      if(emitter) emitter.emit('log', '🛑 Pętla agenta została przerwana.');
      break;
    }

    const iterMsg = `\n--- Iteracja ${i + 1}/${iterations} ---`;
    console.log(iterMsg);
    if(emitter) emitter.emit('log', iterMsg);
    
    // 1. Zrób zrzut ekranu
    const screenshotPath = `screenshots/step_${i}.png`;
    await page.screenshot({ path: screenshotPath });
    
    const snapMsg = `Zapisano zrzut ekranu: ${screenshotPath}`;
    console.log(snapMsg);
    if(emitter) {
        emitter.emit('log', snapMsg);
        emitter.emit('screenshot', `/` + screenshotPath);
    }

    // Jeśli nie mamy klucza API, przerywamy na etapie AI
    if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'twój_klucz_tutaj' || process.env.GEMINI_API_KEY === 'dummy_key') {
      const waitMsg = 'Brak klucza API Gemini. Symulowanie "wait" (1s).';
      console.log(waitMsg);
      if(emitter) emitter.emit('log', waitMsg);

      history.push({ step: i, action: 'wait', reason: 'Brak API, symulacja', screenshot: screenshotPath });
      await page.waitForTimeout(1000);
      continue;
    }

    // 2. Zapytaj Gemini co robić
    try {
      if(emitter) emitter.emit('log', `🤖 Zapytanie do Gemini AI (${modelName || 'gemini-2.0-flash'})...`);
      const response = await ai.models.generateContent({
        model: modelName || 'gemini-2.0-flash', 
        contents: [
          dynamicPrompt,
          {
            inlineData: {
              data: fs.readFileSync(screenshotPath).toString("base64"),
              mimeType: 'image/png'
            }
          }
        ],
        config: {
          responseMimeType: 'application/json'
        }
      });

      const responseText = response.text;
      const decision = JSON.parse(responseText);
      const decMsg = `Decyzja AI: ${JSON.stringify(decision)}`;
      console.log(decMsg);
      if(emitter) {
          emitter.emit('log', `💡 AI myśli: ${decision.reason || 'Brak uzasadnienia'}`);
          emitter.emit('log', decMsg);
      }
      
      // Dodaj do historii
      history.push({ step: i, action: decision, screenshot: screenshotPath });

      // 3. Wykonaj akcję w Playwright
      if (decision.action === 'click') {
        if(emitter) emitter.emit('log', `🖱️ Klikam w (${decision.x}, ${decision.y})`);
        await page.mouse.click(decision.x, decision.y);
        await abortableSleep(500, testState); // krótka pauza po kliknięciu
      } else if (decision.action === 'keypress') {
        if(emitter) emitter.emit('log', `⌨️ Wciskam klawisz: ${decision.key}`);
        await page.keyboard.press(decision.key);
        await abortableSleep(500, testState);
      } else if (decision.action === 'wait') {
        if(emitter) emitter.emit('log', `⏳ Czekam ${decision.time_ms || 1000} ms...`);
        await abortableSleep(decision.time_ms || 1000, testState);
      } else {
        const warnMsg = `Nieznana akcja: ${decision.action}`;
        console.warn(warnMsg);
        if(emitter) emitter.emit('log', `⚠️ ${warnMsg}`);
        await abortableSleep(1000, testState);
      }

      // Odśwież widok dla użytkownika OD RAZU po wykonaniu akcji (żeby widział skutek)
      const afterActionPath = `screenshots/step_${i}_after.png`;
      await page.screenshot({ path: afterActionPath });
      if(emitter) emitter.emit('screenshot', `/` + afterActionPath);

    } catch (error) {
      if (error.message && error.message.includes('429')) {
        let waitTime = 15000; // domyślnie 15s
        
        // Spróbuj wyciągnąć dokładny czas z komunikatu błędu (np. "Please retry in 56.2s.")
        const match = error.message.match(/retry in ([\d\.]+)s/);
        if (match) {
          waitTime = Math.ceil(parseFloat(match[1])) * 1000 + 2000; // +2 sekundy zapasu
        }
        
        const errMsg = `Limit API przekroczony. Wymuszona pauza przez Google: czekam ${Math.round(waitTime/1000)} sekund...`;
        console.error(errMsg);
        if(emitter) emitter.emit('log', `⏳ ${errMsg}`);
        await abortableSleep(waitTime, testState); 
        i--; // Cofamy licznik iteracji, aby spróbować ponownie ten sam krok
      } else {
        const errMsg = `Błąd API: ${error.message}`;
        console.error(errMsg);
        if(emitter) emitter.emit('log', `❌ ${errMsg}`);
        await abortableSleep(2000, testState);
      }
    }
    
    // Wymuszamy 5-sekundowe opóźnienie, by mieć absolutną gwarancję, że nie przekroczymy 12-15 zapytań na minutę w darmowym API
    await abortableSleep(5000, testState);
  }
}
