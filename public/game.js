function project(laneIdx, z) {
  const hY = canvas.height * 0.28, bY = canvas.height * 0.88;
  const y = hY + (bY - hY) * Math.pow(z, 1.6);
  const roadW = canvas.width * (0.12 + 0.82 * Math.pow(z, 1.4));
  return { x: (canvas.width / 2) + (laneIdx - 1) * (roadW / 3), y, scale: 0.2 + 0.8 * z, laneW: roadW / 3 };
}

function loop() {
  ctx.save();
  if (shake > 0) { ctx.translate((Math.random()-0.5)*16, (Math.random()-0.5)*16); shake--; }
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#090418'); grad.addColorStop(0.28, '#1f0836'); grad.addColorStop(1, '#050510');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, canvas.width, canvas.height);
  const hY = canvas.height * 0.28;
  ctx.fillStyle = '#ff007f'; ctx.beginPath(); ctx.arc(canvas.width/2, hY, 70, Math.PI, 0); ctx.fill();
  const tL = project(-0.5, 0), tR = project(2.5, 0), bL = project(-0.5, 1), bR = project(2.5, 1);
  ctx.fillStyle = '#0c1024'; ctx.beginPath(); ctx.moveTo(tL.x, tL.y); ctx.lineTo(tR.x, tR.y); ctx.lineTo(bR.x, bR.y); ctx.lineTo(bL.x, bL.y); ctx.fill();
  ctx.strokeStyle = 'rgba(0, 242, 254, 0.5)'; ctx.lineWidth = 2;
  for (let l = -0.5; l <= 2.5; l += 1) { const p1 = project(l, 0), p2 = project(l, 1); ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); }
  if (state === 'play') gridOffset = (gridOffset + speed * 4) % 0.1;
  ctx.strokeStyle = 'rgba(255, 0, 127, 0.28)';
  for (let z = gridOffset; z < 1; z += 0.1) { const l = project(-0.5, z), r = project(2.5, z); ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(r.x, r.y); ctx.stroke(); }
  if (state === 'play') {
    speed += 0.000004; score += (isVip ? 0.3 : 0.15); updateHud();
    if (++spawnTimer > Math.max(22, 48 - speed * 1200)) {
      spawnTimer = 0; const rL = Math.floor(Math.random() * 3), isC = Math.random() < 0.4, isLow = !isC && Math.random() < 0.45;
      objs.push({ lane: rL, z: 0.02, type: isC ? 'coin' : (isLow ? 'low' : 'wall'), hit: false });
    }
    currentX += (lane - currentX) * 0.25;
    if (jumpY > 0 || jumpVel !== 0) { jumpY += jumpVel; jumpVel -= 1.1; if (jumpY <= 0) { jumpY = 0; jumpVel = 0; } }
  }
  objs.sort((a, b) => a.z - b.z);
  for (let i = 0; i < objs.length; i++) {
    let o = objs[i]; if (state === 'play') o.z += speed;
    const p = project(o.lane, o.z), sz = p.laneW * 0.65;
    if (o.type === 'coin') { ctx.fillStyle = '#00f2fe'; ctx.beginPath(); ctx.arc(p.x, p.y - sz*0.35, sz*0.28, 0, Math.PI*2); ctx.fill(); }
    else if (o.type === 'low') { ctx.fillStyle = '#ff0055'; ctx.fillRect(p.x - sz*0.5, p.y - sz*0.28, sz, sz*0.28); }
    else { ctx.fillStyle = '#ff003c'; ctx.fillRect(p.x - sz*0.45, p.y - sz*0.95, sz*0.9, sz*0.95); ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('SCAM', p.x, p.y - sz*0.4); }
    if (state === 'play' && !o.hit && o.z > 0.91 && o.z < 0.99 && Math.abs(o.lane - currentX) < 0.45) {
      if (o.type === 'coin') { o.hit = true; score += (isVip ? 100 : 50); }
      else if (o.type === 'low' && jumpY > 35) {}
      else {
        o.hit = true;
        if (hasShield) { hasShield = false; localStorage.setItem('sd3d_shield', '0'); shake = 12; updateHud(); }
        else { shake = 20; endGame(); }
      }
    }
    if (o.z > 1.1) { objs.splice(i, 1); i--; }
  }
  const pl = project(currentX, 0.95), py = pl.y - jumpY;
  ctx.fillStyle = isVip ? '#ffd700' : '#00f2fe'; ctx.beginPath(); ctx.arc(pl.x, py - 28, 24, 0, Math.PI*2); ctx.fill();
  ctx.font = '28px Arial'; ctx.textAlign = 'center'; ctx.fillText(isVip ? '👑' : '🐹', pl.x, py - 18);
  ctx.restore(); requestAnimationFrame(loop);
}

async function endGame() {
  state = 'over'; const final = Math.floor(score);
  if (final > best) { best = final; localStorage.setItem('sd3d_best', best); updateMenuUI(); }
  document.getElementById('hud').classList.add('hidden');
  document.getElementById('finalScore').innerText = '$' + final;
  document.getElementById('overScreen').classList.remove('hidden');
  try {
    const res = await fetch('/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: String(user.id), name: user.first_name, score: best }) });
    const data = await res.json();
    if (data.top) document.getElementById('leadersBox').innerHTML = data.top.slice(0, 5).map((u, i) => `<div class="row"><span>${i+1}. ${u.name}</span><b class="neon-cyan">$${u.score}</b></div>`).join('');
  } catch(e) {}
}

async function buyItem(item) {
  try {
    const res = await fetch('/create-invoice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ item }) });
    const data = await res.json();
    if (data.invoiceLink) {
      tg.openInvoice(data.invoiceLink, st => {
        if (st === 'paid') {
          if (item === 'vip') { isVip = true; localStorage.setItem('sd3d_vip', '1'); updateMenuUI(); }
          if (item === 'shield') { hasShield = true; localStorage.setItem('sd3d_shield', '1'); updateMenuUI(); }
          if (item === 'revive') { objs = []; document.getElementById('overScreen').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden'); state = 'play'; }
        }
      });
    } else alert('Ошибка: ' + (data.error || 'Проверь BOT_TOKEN на Render'));
  } catch(e) { alert('Ошибка сети'); }
}

function shareGame() {
  tg.openTelegramLink(`https://t.me{encodeURIComponent('Я сделал $' + best + ' в SCAM DODGE 3D! Попробуй побить 👇')}`);
}
loop();
document.querySelector('.btn-play').addEventListener('click', startGame);
document.querySelector('.btn-play').addEventListener('touchend', function(e) { e.preventDefault(); startGame(); });
