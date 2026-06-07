document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.getElementById('startBtn');
  const stopBtn = document.getElementById('stopBtn');
  const copyLogsBtn = document.getElementById('copyLogsBtn');
  const copyReportBtn = document.getElementById('copyReportBtn');
  const urlInput = document.getElementById('urlInput');
  const stepsInput = document.getElementById('stepsInput');
  const logsContainer = document.getElementById('logs');
  const liveScreen = document.getElementById('liveScreen');
  const reportSection = document.getElementById('reportSection');
  const reportContent = document.getElementById('reportContent');

  let eventSource = null;
  let rawMarkdownReport = "";

  function appendLog(text) {
    const logEl = document.createElement('div');
    logEl.className = 'log';
    logEl.textContent = text;
    logsContainer.appendChild(logEl);
    logsContainer.scrollTop = logsContainer.scrollHeight;
  }

  function startStream() {
    if (eventSource) eventSource.close();
    eventSource = new EventSource('/api/stream');

    eventSource.addEventListener('log', (e) => {
      const data = JSON.parse(e.data);
      appendLog(data);
    });

    eventSource.addEventListener('screenshot', (e) => {
      const url = JSON.parse(e.data);
      liveScreen.src = `${url}?t=${new Date().getTime()}`;
      liveScreen.style.opacity = 1;
    });

    eventSource.addEventListener('report', (e) => {
      rawMarkdownReport = JSON.parse(e.data);
      reportContent.innerHTML = marked.parse(rawMarkdownReport);
      reportSection.classList.remove('hidden');
      reportSection.scrollIntoView({ behavior: 'smooth' });
    });

    eventSource.addEventListener('clear', () => {
      logsContainer.innerHTML = '';
      liveScreen.src = '';
      reportSection.classList.add('hidden');
    });

    eventSource.addEventListener('done', () => {
      startBtn.disabled = false;
      startBtn.textContent = 'ROZPOCZNIJ TEST PONOWNIE';
      stopBtn.disabled = true;
      stopBtn.classList.add('hidden');
    });
  }

  startBtn.addEventListener('click', async () => {
    const url = urlInput.value.trim();
    const steps = parseInt(stepsInput.value, 10) || 30;
    const model = document.getElementById('modelInput').value;
    if (!url) return alert('Podaj prawidłowy adres URL!');

    startBtn.disabled = true;
    startBtn.textContent = 'INICJALIZACJA...';
    stopBtn.classList.remove('hidden');
    stopBtn.disabled = false;

    // Natychmiastowe czyszczenie UI
    logsContainer.innerHTML = '';
    liveScreen.src = '';
    reportSection.classList.add('hidden');
    rawMarkdownReport = "";

    startStream();

    try {
      const res = await fetch('/api/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, steps, model })
      });
      
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Wystąpił błąd');
      }
    } catch (err) {
      alert(`Błąd: ${err.message}`);
      startBtn.disabled = false;
      startBtn.textContent = 'ROZPOCZNIJ TEST';
      stopBtn.disabled = true;
      stopBtn.classList.add('hidden');
    }
  });

  stopBtn.addEventListener('click', async () => {
    stopBtn.disabled = true;
    stopBtn.textContent = 'ZATRZYMYWANIE...';
    try {
      await fetch('/api/stop', { method: 'POST' });
    } catch (err) {
      console.error('Błąd zatrzymywania:', err);
    }
  });

  copyLogsBtn.addEventListener('click', () => {
    const textToCopy = Array.from(logsContainer.querySelectorAll('.log'))
      .map(log => log.textContent)
      .join('\n');
      
    navigator.clipboard.writeText(textToCopy).then(() => {
      const originalText = copyLogsBtn.textContent;
      copyLogsBtn.textContent = '✅ Skopiowano!';
      setTimeout(() => {
        copyLogsBtn.textContent = originalText;
      }, 2000);
    }).catch(err => {
      console.error('Nie udało się skopiować: ', err);
      alert('Nie udało się skopiować do schowka.');
    });
  });

  if (copyReportBtn) {
    copyReportBtn.addEventListener('click', () => {
      if (!rawMarkdownReport) return;
      navigator.clipboard.writeText(rawMarkdownReport).then(() => {
        const originalText = copyReportBtn.textContent;
        copyReportBtn.textContent = '✅ Skopiowano!';
        setTimeout(() => {
          copyReportBtn.textContent = originalText;
        }, 2000);
      }).catch(err => {
        console.error('Nie udało się skopiować: ', err);
      });
    });
  }

  startStream();
});
