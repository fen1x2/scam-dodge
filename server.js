const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();

const BOT_TOKEN = process.env.BOT_TOKEN || 'ТВОЙ_ТОКЕН_БОТА';
const DB_FILE = path.join(__dirname, 'leaderboard.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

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
  leaders = leaders.slice(0, 50);
  fs.writeFileSync(DB_FILE, JSON.stringify(leaders, null, 2));
  res.json({ top: leaders.slice(0, 10) });
});

app.post('/create-invoice', async (req, res) => {
  const { item } = req.body;
  const catalog = {
    revive: { title: 'Второй шанс', desc: 'Спасти депозит и продолжить забег!', stars: 1 },
    vip: { title: 'VIP Киборг (x2 доход)', desc: 'Навсегда удваивает все очки и кристаллы!', stars: 5 },
    shield: { title: 'Анти-Скам Щит', desc: 'Защита от 1 красного лазера на старте!', stars: 2 }
  };
  const product = catalog[item] || catalog.revive;

  try {
    const response = await fetch(`https://telegram.org{BOT_TOKEN}/createInvoiceLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: product.title,
        description: product.desc,
        payload: item + '_' + Date.now(),
        provider_token: '',
        currency: 'XTR',
        prices: [{ label: product.title, amount: product.stars }]
      })
    });
    const data = await response.json();
    if (data.ok) res.json({ invoiceLink: data.result });
    else res.status(400).json({ error: data.description });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

let lastUpdateId = 0;
async function pollPayments() {
  if (!BOT_TOKEN || BOT_TOKEN === 'ТВОЙ_ТОКЕН_БОТА') return;
  try {
    const res = await fetch(`https://telegram.org{BOT_TOKEN}/getUpdates?offset=${lastUpdateId + 1}&timeout=15`);
    const data = await res.json();
    if (data.ok && data.result.length > 0) {
      for (const u of data.result) {
        lastUpdateId = u.update_id;
        if (u.pre_checkout_query) {
          await fetch(`https://telegram.org{BOT_TOKEN}/answerPreCheckoutQuery`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pre_checkout_query_id: u.pre_checkout_query.id, ok: true })
          });
        }
      }
    }
  } catch (e) {}
  setTimeout(pollPayments, 1000);
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('Сервер Scam Dodge 3D запущен на порту ' + PORT);
  pollPayments();
});
