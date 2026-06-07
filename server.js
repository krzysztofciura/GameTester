import express from 'express';
import { EventEmitter } from 'events';
import { runTest } from './runner.js';
import path from 'path';
import { fileURLToPath } from 'url';

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // Obejście problemu "fetch failed" (certyfikaty SSL / proxy)

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/screenshots', express.static(path.join(__dirname, 'screenshots')));
app.get('/favicon.ico', (req, res) => res.status(204).end());

// Globalny emiter do strumieniowania
const testEmitter = new EventEmitter();
let isRunning = false;
let currentLogs = [];
let currentTestState = null;

app.post('/api/start', (req, res) => {
  const { url, steps, model } = req.body;
  if (!url) {
    return res.status(400).json({ error: 'Brak adresu URL' });
  }if (isRunning) return res.status(400).json({ error: 'Test is already running' });

  isRunning = true;
  currentLogs = [];
  currentTestState = { abort: false };
  testEmitter.emit('clear'); // Czyści frontend
  
  // Odpalamy w tle
  runTest(url, steps, model, testEmitter, currentTestState)
    .catch(err => {
      console.error(err);
      testEmitter.emit('log', `Krytyczny błąd: ${err.message}`);
      testEmitter.emit('done');
    })
    .finally(() => {
      currentTestState = null; // Pozwala na kolejne uruchomienie
      isRunning = false;
    });

  res.json({ message: 'Test started' });
});

app.post('/api/stop', (req, res) => {
  if (!isRunning || !currentTestState) {
    return res.status(400).json({ error: 'No test is currently running' });
  }
  currentTestState.abort = true;
  res.json({ message: 'Stop requested' });
});

app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  const sendEvent = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  // Wyślij dotychczasowe logi nowym podłączeniom
  currentLogs.forEach(log => sendEvent('log', log));

  const onLog = (msg) => {
    currentLogs.push(msg);
    sendEvent('log', msg);
  };
  const onScreenshot = (url) => sendEvent('screenshot', url);
  const onReport = (report) => sendEvent('report', report);
  const onDone = () => sendEvent('done', 'Test zakończony');
  const onClear = () => sendEvent('clear', '');

  testEmitter.on('log', onLog);
  testEmitter.on('screenshot', onScreenshot);
  testEmitter.on('report', onReport);
  testEmitter.on('done', onDone);
  testEmitter.on('clear', onClear);

  req.on('close', () => {
    testEmitter.off('log', onLog);
    testEmitter.off('screenshot', onScreenshot);
    testEmitter.off('report', onReport);
    testEmitter.off('done', onDone);
    testEmitter.off('clear', onClear);
  });
});

app.listen(port, () => {
  console.log(`\nSerwer UI uruchomiony! Otwórz przeglądarkę pod adresem: http://localhost:${port}\n`);
});
