# 🎮 GameTester AI

GameTester AI to inteligentne narzędzie typu "QA w przeglądarce", które wykorzystuje modele z rodziny Google Gemini do automatycznego testowania gier i aplikacji internetowych HTML5 w czasie rzeczywistym. Bot "widzi" interfejs, klika w niego i raportuje wszystkie napotkane błędy!

## 🌟 Główne funkcje

* **Wizualna Inteligencja**: Narzędzie analizuje zrzuty ekranu, rozpoznając interfejs, przyciski i teksty, a następnie zgłasza błędy w układzie (layout) lub zacinające się elementy.
* **Testowanie Regresyjne (Pamięć AI)**: Narzędzie zapisuje raporty końcowe. Przy następnym uruchomieniu pod tym samym adresem URL, Agent automatycznie weryfikuje stary raport, sprawdzając co zostało naprawione (Fixed), co wciąż jest zepsute (Still broken) oraz znajduje zupełnie nowe wady (Regressions).
* **Błyskawiczne Przerywanie Testów**: Skrypty posiadają mechanizm wybudzania uśpienia (abortable sleep), co oznacza natychmiastowe przerwanie pracy w przypadku zatrzymania przez użytkownika bez względu na limity API.
* **Wsparcie najnowszych modeli AI**: Możesz dynamicznie przełączać modele (Gemini 3.5 Flash, Gemini Flash Lite, Gemini 2.5 Pro) bez potrzeby restartowania aplikacji, prosto z poziomu interfejsu przeglądarki.

## 🚀 Szybki start

### Wymagania
* Zainstalowany **Node.js** (rekomendowana wersja v18 lub nowsza)
* Zmienna środowiskowa `GEMINI_API_KEY` zawierająca klucz API z [Google AI Studio](https://aistudio.google.com/)

### Instalacja

1. Pobierz repozytorium:
```bash
git clone https://github.com/krzysztofciura/GameTester.git
cd GameTester
```

2. Zainstaluj wymagane pakiety NPM (w tym Playwright do symulacji przeglądarki):
```bash
npm install
npx playwright install
```

3. Utwórz w głównym katalogu projektu plik `.env` i wklej swój klucz API:
```env
GEMINI_API_KEY=twój_tajny_klucz_z_google_ai_studio
```

### Uruchamianie

Włącz serwer developerski:
```bash
npm start
```
Aplikacja uruchomi serwer na lokalnym porcie i podpowie w konsoli dokładny link. Otwórz przeglądarkę pod adresem: [http://localhost:3000](http://localhost:3000). 

## 🛠️ Jak korzystać z GameTestera?

1. Wklej do panelu u góry strony adres URL swojej gry (obsługiwane są serwery lokalne np. `http://localhost:8080`, a nawet statyczne pliki lokalne z przedrostkiem `file:///...`).
2. Wybierz preferowany model AI z rozwijanej listy. **Zalecenie**: w przypadku wyczerpania limitów głównych polecamy użycie modelu *Gemini Flash Lite*.
3. Podaj przewidywaną liczbę iteracji (np. 30 kroków) - definiuje to jak głęboko w grę ma grać sztuczna inteligencja.
4. Kliknij **"Rozpocznij Test"**.
5. Na końcu testu wygenerowany zostanie szczegółowy **Raport Końcowy QA** (Markdown), który z łatwością możesz skopiować i przekazać inżynierowi oprogramowania do poprawki!

---
*Stworzone przy asyście Google DeepMind (Agent Antigravity).*
