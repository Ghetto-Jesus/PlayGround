const BUSINESS_DATA = [
  { name: 'Orange Town Market', sub: 'Fresh citrus & East Blue gossip', icon: '🍊', baseCost: 4, income: .8, unlock: 0, color: '#fff0d6', crew: 'Nami', role: 'Navigator', face: '🍊', managerCost: 35 },
  { name: 'Baratie Galley', sub: 'The sea’s finest floating restaurant', icon: '🍳', baseCost: 65, income: 9, unlock: 35, color: '#f8e9de', crew: 'Sanji', role: 'Head chef', face: '🍽️', managerCost: 500 },
  { name: 'Usopp’s Workshop', sub: 'Pop Greens, gadgets & tall tales', icon: '🎯', baseCost: 850, income: 88, unlock: 400, color: '#e8f1dc', crew: 'Usopp', role: 'Inventor', face: '🎯', managerCost: 6500 },
  { name: 'Going Merry Shipyard', sub: 'A shipwright’s work is never done', icon: '⚓', baseCost: 11000, income: 950, unlock: 6000, color: '#e2eff1', crew: 'Franky', role: 'Shipwright', face: '🔧', managerCost: 85000 },
  { name: 'Devil Fruit Exchange', sub: 'Rare powers, rarer price tags', icon: '🍇', baseCost: 160000, income: 12500, unlock: 90000, color: '#f0e5f3', crew: 'Robin', role: 'Archaeologist', face: '📚', managerCost: 1200000 },
  { name: 'New World Expeditions', sub: 'The riskiest route. The biggest haul.', icon: '🌋', baseCost: 2500000, income: 175000, unlock: 1500000, color: '#fae5d9', crew: 'Luffy', role: 'Captain', face: '☠️', managerCost: 19000000 },
];
const UPGRADE_DATA = [
  { id: 'haki', icon: '✊', name: 'Armament Haki', desc: 'Treasure taps earn 5× more', cost: 100, type: 'click' },
  { id: 'logpose', icon: '🧭', name: 'Eternal Log Pose', desc: 'All routes produce 2× more', cost: 1250, type: 'income' },
  { id: 'cookbook', icon: '🍲', name: 'All Blue Cookbook', desc: 'All routes produce 3× more', cost: 18000, type: 'income' },
  { id: 'will', icon: '🌊', name: 'Inherited Will', desc: 'All routes produce 5× more', cost: 250000, type: 'income' },
];
const STORAGE_KEY = 'grand-line-tycoon-save-v1';
const freshState = () => ({ cash: 0, totalEarned: 0, levels: BUSINESS_DATA.map(() => 0), managers: BUSINESS_DATA.map(() => false), upgrades: [], prestige: 0, lastSaved: Date.now(), lastTick: Date.now(), totalTaps: 0 });
let state = freshState();
let quantity = 1;
let toastTimer;
let lastDraw = 0;
let soundOn = false;
const $ = (sel) => document.querySelector(sel);
const businessList = $('#business-list');

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return;
    state = { ...freshState(), ...saved };
    state.levels = BUSINESS_DATA.map((_, i) => Math.max(0, Number(state.levels?.[i]) || 0));
    state.managers = BUSINESS_DATA.map((_, i) => Boolean(state.managers?.[i]));
    state.upgrades = Array.isArray(state.upgrades) ? state.upgrades : [];
    const elapsed = Math.min(8 * 60 * 60, Math.max(0, (Date.now() - (state.lastTick || Date.now())) / 1000));
    const offline = incomePerSecond() * elapsed;
    if (offline > 1) {
      state.cash += offline;
      state.totalEarned += offline;
      setTimeout(() => showToast(`Welcome back, captain! Your crew earned ${formatMoney(offline)} while you were away.`), 800);
    }
  } catch { state = freshState(); }
  state.lastTick = Date.now();
}
function save() {
  state.lastSaved = Date.now();
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  $('#save-status').textContent = '· just now';
}
function formatMoney(value) {
  value = Number(value) || 0;
  if (value < 1000) return value < 10 && value % 1 ? value.toFixed(1) : Math.floor(value).toLocaleString('en-US');
  const units = [['T',1e12],['B',1e9],['M',1e6],['K',1e3]];
  for (const [label, n] of units) if (value >= n) {
    const amount = value / n;
    return `${amount >= 100 ? amount.toFixed(0) : amount >= 10 ? amount.toFixed(1) : amount.toFixed(2).replace(/0$/, '')}${label}`;
  }
  return Math.floor(value).toLocaleString('en-US');
}
function money(value) { return `${formatMoney(value)} ฿`; }
function costAt(index, level) { return BUSINESS_DATA[index].baseCost * Math.pow(1.16, level); }
function nextCost(index) { return costAt(index, state.levels[index]); }
function hiredManagerCount() { return state.managers.filter(Boolean).length; }
function bizMultiplier(index) {
  let mult = state.prestige ? Math.pow(2, state.prestige) : 1;
  for (const upgrade of UPGRADE_DATA) if (upgrade.type === 'income' && state.upgrades.includes(upgrade.id)) mult *= upgrade.id === 'logpose' ? 2 : upgrade.id === 'cookbook' ? 3 : 5;
  const count = state.levels[index];
  if (count >= 25) mult *= 2;
  if (count >= 50) mult *= 2;
  if (hiredManagerCount() > 0) mult *= 1 + hiredManagerCount() * 0.10;
  if (hiredManagerCount() === 6) mult *= 2;
  if (state.managers[index]) mult *= 2;
  return mult;
}
function incomePerSecond() { return BUSINESS_DATA.reduce((sum, biz, i) => sum + state.levels[i] * biz.income * bizMultiplier(i), 0); }
function tapValue() { return 1 * (state.upgrades.includes('haki') ? 5 : 1) * (1 + state.prestige); }
function unlocked(index) { return index === 0 || state.totalEarned >= BUSINESS_DATA[index].unlock; }
function formatRate(value) { return `${money(value)}<small>/ sec</small>`; }
function renderBusinesses() {
  businessList.innerHTML = BUSINESS_DATA.map((biz, i) => {
    const open = unlocked(i), level = state.levels[i], cost = nextCost(i), buyCount = getBuyCount(i), price = getCostForCount(i, buyCount);
    const action = open ? `<button class="biz-buy" data-buy="${i}" ${buyCount === 0 ? 'disabled' : ''}>${buyCount ? `BUY ${buyCount > 1 ? `×${buyCount}` : 'ROUTE'}` : 'CAN’T AFFORD'}</button><div class="biz-price ${state.cash >= cost ? 'afford' : ''}">${buyCount ? money(price) : `NEXT ${money(cost)}`}</div>` : `<button class="biz-buy" disabled>LOCKED</button><div class="biz-price">NEED ${money(biz.unlock)}</div>`;
    const manager = state.managers[i] ? ' • manager active' : '';
    return `<article class="business-card ${open ? '' : 'locked'}" style="--icon-bg:${biz.color}">
      <div class="biz-icon">${biz.icon}</div>
      <div class="biz-detail"><div class="biz-name">${biz.name}</div><div class="biz-sub">${biz.sub}</div><div class="biz-count">Routes <b>${level.toLocaleString()}</b>${manager}</div></div>
      <div class="biz-output"><strong>${money(level * biz.income * bizMultiplier(i))}</strong><small>per second</small></div>
      <div class="biz-controls">${action}</div>
      ${open ? '' : `<div class="locked-overlay"><span class="lock">⌑</span> UNLOCK AT ${money(biz.unlock)} LIFETIME EARNED</div>`}
    </article>`;
  }).join('');
}
function getBuyCount(index) {
  const cash = state.cash;
  if (quantity === 1) return cash >= nextCost(index) ? 1 : 0;
  if (quantity === 10) { let total = 0; for (let n = 0; n < 10; n++) { const cost = costAt(index, state.levels[index] + n); if (total + cost > cash) break; total += cost; } return total >= 10 ? 10 : 0; }
  let count = 0, total = 0;
  while (count < 100000) { const cost = costAt(index, state.levels[index] + count); if (total + cost > cash) break; total += cost; count++; }
  return count;
}
function getCostForCount(index, count) {
  if (!count) return 0;
  const first = nextCost(index), ratio = 1.16;
  return first * (Math.pow(ratio, count) - 1) / (ratio - 1);
}
function renderCrew() {
  const hired = hiredManagerCount();
  const globalBoost = 10 * hired;
  $('#crew-count').textContent = `${hired} / 6`;
  $('#crew-list').innerHTML = BUSINESS_DATA.map((biz, i) => {
    const open = unlocked(i), hiredHere = state.managers[i], affordable = state.cash >= biz.managerCost;
    const status = hiredHere ? `Active · route ×2 · global +${globalBoost}%` : biz.role;
    return `<div class="crew-member ${hiredHere ? 'hired' : ''}"><span class="crew-avatar">${biz.face}</span><div class="crew-meta"><b>${biz.crew}</b><small>${status}</small></div>${hiredHere ? '<span class="upgrade-owned">✓</span>' : `<button class="crew-hire" data-manager="${i}" ${!open || !affordable ? 'disabled' : ''}>${open ? money(biz.managerCost) : 'LOCKED'}</button>`}</div>`;
  }).join('');
  $('#synergy').textContent = hired === 0
    ? 'Hire a manager for +10% global income'
    : hired === 6
      ? `Full crew · global +60% · all routes ×2`
      : `${hired} manager${hired > 1 ? 's' : ''} · global +${globalBoost}% · routes ×2`;
}
function renderUpgrades() {
  $('#upgrade-list').innerHTML = UPGRADE_DATA.map(up => {
    const owned = state.upgrades.includes(up.id), affordable = state.cash >= up.cost;
    return `<div class="upgrade-item"><span class="upgrade-symbol">${up.icon}</span><div class="upgrade-copy"><b>${up.name}</b><small>${up.desc}</small></div>${owned ? '<span class="upgrade-owned">OWNED ✓</span>' : `<button class="upgrade-buy" data-upgrade="${up.id}" ${affordable ? '' : 'disabled'}>${money(up.cost)}</button>`}</div>`;
  }).join('');
}
function rankName() {
  const b = state.totalEarned;
  if (state.prestige > 0) return 'Emperor';
  if (b >= 1e6) return 'Supernova'; if (b >= 1e5) return 'Warlord'; if (b >= 1e4) return 'Pirate'; if (b >= 1000) return 'Deckhand'; return 'Rookie';
}
function renderTop() {
  $('#cash').textContent = money(state.cash);
  $('#income').innerHTML = formatRate(incomePerSecond());
  $('#bounty').textContent = `฿${formatMoney(state.totalEarned)}`;
  $('#rank-name').textContent = rankName();
  $('#click-value').textContent = formatMoney(tapValue());
  const goals = [10, 35, 400, 6000, 90000, 1500000, 5000000];
  const goal = goals.find(n => state.totalEarned < n) || 5000000;
  $('#next-goal').textContent = money(goal);
  $('#goal-progress').style.width = `${Math.min(100, state.totalEarned / goal * 100)}%`;
  $('#next-goal-label').textContent = goal === 5000000 && state.totalEarned >= goal ? 'READY TO SAIL' : 'NEXT BOUNTY';
  const voyage = Math.min(100, Math.log10(state.totalEarned + 1) / Math.log10(5000001) * 100);
  $('#voyage-progress').style.width = `${voyage}%`;
  $('#voyage-percent').textContent = `${Math.floor(voyage)}% EXPLORED`;
  $('#voyage-destination').textContent = voyage < 25 ? 'Reverse Mountain' : voyage < 50 ? 'Water 7' : voyage < 75 ? 'Sabaody Archipelago' : voyage < 100 ? 'Fish-Man Island' : 'The New World';
  const ready = state.totalEarned >= 5000000;
  $('#prestige-btn').disabled = !ready;
  $('#prestige-btn').classList.toggle('ready', ready);
  $('#prestige-btn').innerHTML = `<span>⛵</span> SET SAIL FOR THE NEW WORLD <small>${ready ? 'Reset your routes for a permanent ×2 income bonus' : `Earn ${money(Math.max(0, 5000000 - state.totalEarned))} more lifetime bounty`}</small>`;
}
function renderAll() { renderTop(); renderBusinesses(); renderCrew(); renderUpgrades(); }
function showToast(message) {
  const toast = $('#toast'); toast.textContent = message; toast.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}
function floatMoney(amount, x, y) {
  const el = document.createElement('span'); el.className = 'float-money'; el.textContent = `+${money(amount)}`; el.style.left = `${x}px`; el.style.top = `${y}px`;
  document.body.append(el); setTimeout(() => el.remove(), 850);
}
function earn(amount) { if (!Number.isFinite(amount) || amount <= 0) return; state.cash += amount; state.totalEarned += amount; }
function buyBusiness(index) {
  if (!unlocked(index)) return;
  const count = getBuyCount(index); if (!count) { showToast('Not enough berries for that purchase yet.'); return; }
  const cost = getCostForCount(index, count);
  if (cost > state.cash + .00001) return;
  state.cash -= cost; state.levels[index] += count;
  const milestone = state.levels[index] === 10 || state.levels[index] === 25 || state.levels[index] === 50;
  if (milestone) showToast(`${BUSINESS_DATA[index].name} reached level ${state.levels[index]}! Production bonus unlocked.`);
  else showToast(`${count} ${BUSINESS_DATA[index].name} route${count > 1 ? 's' : ''} acquired.`);
  save(); renderAll();
}
function hireManager(index) {
  const biz = BUSINESS_DATA[index];
  if (state.managers[index] || !unlocked(index) || state.cash < biz.managerCost) return;
  state.cash -= biz.managerCost; state.managers[index] = true; save(); renderAll();
  const newCount = hiredManagerCount();
  showToast(`${biz.crew} joined the crew! Route ×2 · global income +${newCount * 10}%`);
}
function buyUpgrade(id) {
  const up = UPGRADE_DATA.find(x => x.id === id);
  if (!up || state.upgrades.includes(id) || state.cash < up.cost) return;
  state.cash -= up.cost; state.upgrades.push(id); save(); renderAll(); showToast(`${up.name} acquired · ${up.desc}.`);
}
function doPrestige() {
  if (state.totalEarned < 5000000) return;
  const oldPrestige = state.prestige;
  const keep = { prestige: oldPrestige + 1, totalTaps: state.totalTaps };
  state = { ...freshState(), ...keep };
  save(); renderAll(); showToast(`New World voyage begun! Permanent income bonus: ×${Math.pow(2, state.prestige)}.`);
}
function doTap(event) {
  const amount = tapValue(); earn(amount); state.totalTaps++;
  const rect = $('#treasure-btn').getBoundingClientRect();
  floatMoney(amount, event?.clientX || rect.left + rect.width / 2, event?.clientY || rect.top);
  if (soundOn) { try { const audio = new AudioContext(); const oscillator = audio.createOscillator(); const gain = audio.createGain(); oscillator.frequency.value = 620; gain.gain.value = .025; oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .06); oscillator.onended = () => audio.close(); } catch {} }
  renderTop(); renderBusinesses(); renderCrew(); renderUpgrades();
  if (state.totalTaps % 8 === 0) save();
}
function tick() {
  const now = Date.now();
  const elapsed = Math.min(2, Math.max(0, (now - state.lastTick) / 1000));
  state.lastTick = now;
  const income = incomePerSecond();
  earn(income * elapsed);
  if (now - lastDraw > 250) { renderAll(); lastDraw = now; }
  if (now - state.lastSaved > 5000) save();
}

businessList.addEventListener('click', event => { const button = event.target.closest('[data-buy]'); if (button) buyBusiness(Number(button.dataset.buy)); });
$('#crew-list').addEventListener('click', event => { const button = event.target.closest('[data-manager]'); if (button) hireManager(Number(button.dataset.manager)); });
$('#upgrade-list').addEventListener('click', event => { const button = event.target.closest('[data-upgrade]'); if (button) buyUpgrade(button.dataset.upgrade); });
document.querySelectorAll('.quantity').forEach(button => button.addEventListener('click', () => {
  quantity = button.dataset.qty === 'max' ? 'max' : Number(button.dataset.qty);
  document.querySelectorAll('.quantity').forEach(b => b.classList.toggle('active', b === button)); renderBusinesses();
}));
$('#treasure-btn').addEventListener('click', doTap);
$('#prestige-btn').addEventListener('click', doPrestige);
$('#sound-btn').addEventListener('click', event => { soundOn = !soundOn; event.currentTarget.textContent = soundOn ? '♫' : '♪'; event.currentTarget.style.color = soundOn ? '#d2834c' : ''; showToast(soundOn ? 'Treasure sounds on.' : 'Treasure sounds off.'); });
$('#reset-btn').addEventListener('click', () => {
  if (!confirm('Reset your entire voyage and erase your saved progress?')) return;
  localStorage.removeItem(STORAGE_KEY); state = freshState(); save(); renderAll(); showToast('A fresh voyage begins, captain.');
});
window.addEventListener('beforeunload', save);
load(); renderAll(); setInterval(tick, 150); setInterval(() => { const seconds = Math.max(0, Math.floor((Date.now() - state.lastSaved) / 1000)); $('#save-status').textContent = seconds < 3 ? '· just now' : `· ${seconds}s ago`; }, 2000);
