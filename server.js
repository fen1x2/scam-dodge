const express = require('express');
const https = require('https');
const fs = require('fs');
const path = require('path');
const app = express();

const BOT_TOKEN = process.env.BOT_TOKEN || '';
const DB_FILE = path.join(__dirname, 'leaderboard.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function tgApi(method, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : '';
    const req = https.request({
      hostname: 'api.telegram.org',
      path: '/bot' + BOT_TOKEN + '/' + method,
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}
    }, res => {
      let raw = '';
      res.on('data', c => raw += c);
      res.on('end', () => { try { resolve(JSON.parse(raw)); } catch(e) { reject(e); } });
    });
    req.on('error', reject);
    if (body) req.write(data);
    req.end();
  });
}

function getLeaders() {
  if (!fs.existsSync(DB_FILE)) return [];
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return []; }
}

app.post('/score', (req, res) => {
  const { id, name, score } = req.body;
  if (!id || typeof score !== 'number') return res.status(400).json({ error: 'Bad data' });
  let leaders = getLeaders();
  const existing = leaders.find(u => u.id === id);
  if (existing) {
    if (score > existing.score) existing.score = score;
    existing.name = name || existing.name;
  } else {
    leaders.push({ id, name: name || 'Крипто-Киборг', score });
  }
  leaders.sort((a, b) => b.score - a.score);
  fs.writeFileSync(DB_FILE, JSON.stringify(leaders.slice(0, 50), null, 2));
  res.json({ top: leaders.slice(0, 10) });
});

app.post('/create-invoice', async (req, res) => {
  if (!BOT_TOKEN) return res.status(400).json({ error: 'Не задан BOT_TOKEN в настройках Render!' });
  const { item } = req.body;
  const catalog = {
    revive: { title: 'Второй шанс', desc: 'Спасти депозит!', stars: 1 },
    vip: { title: 'VIP Киборг x2', desc: 'Навсегда удваивает очки!', stars: 5 },
    shield: { title: 'Анти-Скам Щит', desc: 'Защита от 1 лазера!', stars: 2 }
  };
  const p = catalog[item] || catalog.revive;
  try {
    const data = await tgApi('createInvoiceLink', {
      title: p.title, description: p.desc, payload: item + '_' + Date.now(),
      provider_token: '', currency: 'XTR', prices: [{ label: p.title, amount: p.stars }]
    });
    if (data.ok) res.json({ invoiceLink: data.result });
    else res.status(400).json({ error: data.description });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

let lastUpdateId = 0;
async function pollPayments() {
  if (!BOT_TOKEN) return;
  try {
    const data = await tgApi(`getUpdates?offset=${lastUpdateId + 1}&timeout=15`);
    if (data.ok && data.result) {
      for (const u of data.result) {
        lastUpdateId = u.update_id;
        if (u.pre_checkout_query) {
          await tgApi('answerPreCheckoutQuery', { pre_checkout_query_id: u.pre_checkout_query.id, ok: true });
        }
      }
    }
  } catch (e) {}
  setTimeout(pollPayments, 1000);
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => { console.log('Live on ' + PORT); pollPayments(); });
