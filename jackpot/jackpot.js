// =========================================================================
// CASINO STATE MANAGER (FULL-STACK VERSION)
// =========================================================================
const CasinoState = {
    getBalance: () => parseInt(localStorage.getItem('casino_global_balance')) || 0,
    
    async syncUpdate(balChange, xpChange = 0) {
        try {
            const formData = new FormData();
            formData.append('change', balChange);
            formData.append('xp', xpChange);

            const response = await fetch('../auth/update_balance.php', {
                method: 'POST',
                body: formData
            });

            const result = await response.json();
            if (result.success) {
                localStorage.setItem('casino_global_balance', result.newBalance);
                localStorage.setItem('casino_global_xp', result.newXP);
                // بنحدث شاشة الكريدت بتاعت الجاك بوت بالرصيد من السيرفر
                credits = parseInt(result.newBalance); 
                updateCredits();
                return { success: true, balance: result.newBalance };
            }
            return { success: false, message: result.message };
        } catch (error) {
            console.error("DB Sync Error:", error);
            return { success: false, message: "Connection Error" };
        }
    },
    
    applyTheme: () => {
        if(localStorage.getItem('casino_manual_theme') === 'true') {
            document.body.classList.add('theme-gold');
            document.body.classList.remove('bg-[#0b3d18]');
        }
    }
};

const SYMBOLS = ['🍒','🍋','🍊','🍇','⭐','💎','🎰'];
const PAYOUTS = { '🍒':5,'🍋':8,'🍊':10,'🍇':15,'⭐':25,'💎':50,'🎰':100 };
const BET = 10;
const REEL_SIZE = 24; 

let credits = 0; // الرصيد هييجي من الداتابيز
let spinning = false;
let finalSymbols = ['','',''];

function buildStrip() {
  const strip = [];
  for (let i = 0; i < REEL_SIZE; i++) {
    const weights = [4,3,3,2,2,1,1];
    const total = weights.reduce((a,b)=>a+b,0);
    let r = Math.random() * total;
    let idx = 0;
    for (let w of weights) { r -= w; if (r <= 0) break; idx++; }
    strip.push(SYMBOLS[idx]);
  }
  return strip;
}

const STRIPS = [buildStrip(), buildStrip(), buildStrip()];

function initReel(reelIdx) {
  const track = document.getElementById(`reel-${reelIdx}`);
  track.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const cell = document.createElement('div');
    cell.className = 'symbol-cell';
    cell.textContent = SYMBOLS[Math.floor(Math.random()*SYMBOLS.length)];
    track.appendChild(cell);
  }
  track.style.marginTop = '-100px';
}

function initAllReels() {
  for (let i = 0; i < 3; i++) initReel(i);
}

// دالة المزامنة المبدئية عند فتح اللعبة
async function initGame() {
    CasinoState.applyTheme();
    try {
        const response = await fetch('../auth/check_session.php');
        const data = await response.json();
        if (data.isLoggedIn) {
            localStorage.setItem('casino_global_balance', data.user.balance);
            localStorage.setItem('casino_global_xp', data.user.xp);
            credits = parseInt(data.user.balance);
            updateCredits();
        } else {
            alert("Please login first!");
            window.location.href = '../login/login.html';
            return;
        }
    } catch(e) { console.error("Auth check failed"); }
    
    setTimeout(() => {
        // إزالة شاشة التحميل إذا كانت موجودة (مثل باقي الألعاب)
        const loader = document.getElementById('loading-screen');
        if(loader) loader.classList.remove('active');
    }, 800);
}

function spinReel(reelIdx, targetSymbol, duration, onDone) {
  const track = document.getElementById(`reel-${reelIdx}`);
  const strip = STRIPS[reelIdx];
  let startTime = null;
  let lastSwap = 0;
  const swapInterval = 80; 
  let symbolPos = 0;

  track.classList.add('reel-spinning');

  function animate(ts) {
    if (!startTime) startTime = ts;
    const elapsed = ts - startTime;
    const progress = Math.min(elapsed / duration, 1);

    const slowStart = 0.7;
    let interval = swapInterval;
    if (progress > slowStart) {
      const slowProg = (progress - slowStart) / (1 - slowStart);
      interval = swapInterval + slowProg * 200;
    }

    if (ts - lastSwap > interval) {
      lastSwap = ts;
      const cells = track.querySelectorAll('.symbol-cell');
      if (progress < 0.85) {
        cells.forEach((c, i) => {
          c.textContent = strip[(symbolPos + i) % strip.length];
        });
        symbolPos = (symbolPos + 1) % strip.length;
      }
    }

    if (progress < 1) {
      requestAnimationFrame(animate);
    } else {
      track.classList.remove('reel-spinning');
      const cells = track.querySelectorAll('.symbol-cell');
      cells[0].textContent = SYMBOLS[Math.floor(Math.random()*SYMBOLS.length)];
      cells[1].textContent = targetSymbol;
      cells[2].textContent = SYMBOLS[Math.floor(Math.random()*SYMBOLS.length)];
      onDone();
    }
  }
  requestAnimationFrame(animate);
}

function getRandomSymbol() {
  const weights = [4,3,3,2,2,1,1];
  const total = weights.reduce((a,b)=>a+b,0);
  let r = Math.random() * total;
  let idx = 0;
  for (let w of weights) { r -= w; if (r <= 0) break; idx++; }
  return SYMBOLS[idx];
}

// تعديل لخصم الرهان حقيقياً من الداتابيز
async function startSpin() {
  if (spinning) return;
  if (credits < BET) { showMsg("NOT ENOUGH EGP!", false); return; }

  spinning = true;
  document.getElementById('spin-btn').disabled = true;

  // الخصم الحقيقي من السيرفر
  const sync = await CasinoState.syncUpdate(-BET, 0);
  if (!sync.success) {
      spinning = false;
      document.getElementById('spin-btn').disabled = false;
      return alert(sync.message);
  }

  document.getElementById('win-display').textContent = '0';
  hideBanner();

  let s0, s1, s2;
  const rand = Math.random();
  if (rand < 0.08) {
    const sym = SYMBOLS[Math.floor(Math.random()*SYMBOLS.length)];
    s0 = s1 = s2 = sym;
  } else if (rand < 0.28) {
    const sym = SYMBOLS[Math.floor(Math.random()*SYMBOLS.length)];
    const pair = Math.floor(Math.random()*3);
    s0 = getRandomSymbol(); s1 = getRandomSymbol(); s2 = getRandomSymbol();
    if (pair === 0) { s0 = sym; s1 = sym; }
    else if (pair === 1) { s1 = sym; s2 = sym; }
    else { s0 = sym; s2 = sym; }
  } else {
    do { s0 = getRandomSymbol(); s1 = getRandomSymbol(); s2 = getRandomSymbol(); }
    while (s0===s1 || s1===s2 || s0===s2);
  }

  finalSymbols = [s0, s1, s2];
  const d1 = 1400, d2 = 2200, d3 = 3000;

  pulsePayline(false);

  spinReel(0, s0, d1, () => {
    bounceReel(0);
    spinReel(1, s1, d2 - d1, () => {
      bounceReel(1);
      spinReel(2, s2, d3 - d2, () => {
        bounceReel(2);
        setTimeout(() => revealResult(), 200);
      });
    });
  });
}

function bounceReel(idx) {
  const track = document.getElementById(`reel-${idx}`);
  track.style.transition = 'transform 0.08s ease-out';
  track.style.transform = 'translateY(8px)';
  setTimeout(()=>{ track.style.transform = 'translateY(0)'; setTimeout(()=>{ track.style.transition='none'; }, 100); }, 80);
}

// تعديل عشان نبعت المكسب للداتابيز
async function revealResult() {
  const [s0, s1, s2] = finalSymbols;
  let winAmt = 0;
  let msg = '';
  let isWin = false;

  if (s0 === s1 && s1 === s2) {
    winAmt = BET * PAYOUTS[s0];
    if (s0 === '🎰') {
      msg = '🎰 JACKPOT! 🎰';
      triggerJackpot();
    } else {
      msg = `${s0} BIG WIN! +${winAmt}`;
      triggerWin();
    }
    isWin = true;
    highlightReels(true);
  } else if (s0 === s1 || s1 === s2 || s0 === s2) {
    winAmt = BET * 2;
    msg = `NICE! +${winAmt}`;
    isWin = true;
    highlightReels(false);
  } else {
    msg = 'TRY AGAIN!';
    isWin = false;
    document.getElementById('machine').classList.add('lose-shake');
    setTimeout(()=>document.getElementById('machine').classList.remove('lose-shake'), 500);
  }

  if (winAmt > 0) {
    // إرسال المكسب للسيرفر مع شوية XP 
    await CasinoState.syncUpdate(winAmt, 10);
    document.getElementById('win-display').textContent = winAmt;
  }

  showBanner(msg, isWin);
  pulsePayline(isWin);

  setTimeout(() => {
    hideBanner();
    spinning = false;
    document.getElementById('spin-btn').disabled = false;
  }, 2500);
}

function updateCredits(animate = false) {
  const el = document.getElementById('credits-display');
  // بنستخدم قيمة credits اللي بتيجي من الداتابيز
  el.textContent = credits.toLocaleString(); 
  if (animate) {
    el.classList.add('coin-spin');
    setTimeout(()=>el.classList.remove('coin-spin'), 1000);
  }
}

function showBanner(msg, isWin) {
  const banner = document.getElementById('result-banner');
  const inner = document.getElementById('result-inner');
  inner.textContent = msg;
  if (isWin) {
    inner.style.background = 'linear-gradient(135deg, #FFD700, #FF8C00)';
    inner.style.color = '#1a0000';
    inner.style.boxShadow = '0 0 30px rgba(255,215,0,0.8), 0 0 60px rgba(255,150,0,0.4)';
  } else {
    inner.style.background = 'linear-gradient(135deg, #330000, #660000)';
    inner.style.color = '#FF6666';
    inner.style.boxShadow = '0 0 20px rgba(255,0,0,0.4)';
  }
  banner.classList.add('show');
}

function hideBanner() {
  document.getElementById('result-banner').classList.remove('show');
}

function showMsg(msg, isWin) {
  showBanner(msg, isWin);
  setTimeout(hideBanner, 2000);
}

function highlightReels(all) {
  for (let i = 0; i < 3; i++) {
    const win = document.getElementById(`reel-window-${i}`);
    win.classList.add('win-flash');
    const cells = document.getElementById(`reel-${i}`).querySelectorAll('.symbol-cell');
    cells[1].classList.add('symbol-win');
  }
  setTimeout(()=>{
    for (let i = 0; i < 3; i++) {
      document.getElementById(`reel-window-${i}`).classList.remove('win-flash');
      document.getElementById(`reel-${i}`).querySelectorAll('.symbol-cell').forEach(c=>c.classList.remove('symbol-win'));
    }
  }, 2500);
}

function pulsePayline(active) {
  const ll = document.getElementById('line-left');
  const lr = document.getElementById('line-right');
  if (active) {
    ll.classList.remove('opacity-30');
    lr.classList.remove('opacity-30');
    ll.style.boxShadow = '0 0 8px 2px gold';
    lr.style.boxShadow = '0 0 8px 2px gold';
  } else {
    ll.classList.add('opacity-30');
    lr.classList.add('opacity-30');
    ll.style.boxShadow = '';
    lr.style.boxShadow = '';
  }
}

function maxBet() {
  showMsg('MAX BET: 10', true);
}

function triggerWin() {
  spawnConfetti(30, ['#FFD700','#FF8C00','#FF4500','#FFFF00']);
}
function triggerJackpot() {
  spawnConfetti(80, ['#FFD700','#FF8C00','#FF4500','#FFFF00','#FF69B4','#00FFFF','#FF1493']);
  const flash = document.createElement('div');
  flash.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(255,215,0,0.3);z-index:999;pointer-events:none;';
  document.body.appendChild(flash);
  let count = 0;
  const flashInterval = setInterval(()=>{
    flash.style.opacity = count % 2 === 0 ? '1' : '0';
    count++;
    if (count > 6) { clearInterval(flashInterval); document.body.removeChild(flash); }
  }, 150);
}

function spawnConfetti(count, colors) {
  const container = document.getElementById('confetti-container');
  for (let i = 0; i < count; i++) {
    setTimeout(()=>{
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = Math.random()*100 + 'vw';
      piece.style.top = '-20px';
      piece.style.background = colors[Math.floor(Math.random()*colors.length)];
      piece.style.width = (Math.random()*10+5) + 'px';
      piece.style.height = (Math.random()*10+5) + 'px';
      piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '0';
      piece.style.animationDuration = (Math.random()*2+1.5) + 's';
      piece.style.transform = `rotate(${Math.random()*360}deg)`;
      container.appendChild(piece);
      setTimeout(()=>{ try { container.removeChild(piece); } catch(e){} }, 3500);
    }, i * 30);
  }
}

function createBulbs(containerId, count) {
  const container = document.getElementById(containerId);
  const colors = ['#ff4444','#ffdd44','#44ff44','#44aaff','#ff44ff'];
  for (let i = 0; i < count; i++) {
    const b = document.createElement('div');
    const color = colors[i % colors.length];
    b.className = 'bulb';
    b.style.background = color;
    b.style.color = color;
    b.style.animation = `bulbSequence ${0.8 + (i % 3) * 0.3}s ease-in-out infinite`;
    b.style.animationDelay = `${i * 0.15}s`;
    container.appendChild(b);
  }
}

function createParticles() {
  const container = document.getElementById('particles');
  const colors = ['#FFD700','#FF8C00','#FF4500','rgba(255,255,255,0.6)'];
  for (let i = 0; i < 20; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    p.style.left = Math.random()*100 + 'vw';
    p.style.background = colors[Math.floor(Math.random()*colors.length)];
    p.style.animationDuration = (Math.random()*8+5) + 's';
    p.style.animationDelay = (Math.random()*8) + 's';
    container.appendChild(p);
  }
}

// دالة الرجوع للهوبي (عشان الزرار يشتغل)
function backToLobby() {
    const loader = document.getElementById('loading-screen');
    if(loader) loader.classList.add('active');
    setTimeout(() => { window.location.href = '../index.html'; }, 1100);
}

// ربط الزراير
document.getElementById('spin-btn').addEventListener('click', startSpin);
// لو عندك زرار Back to Lobby، اربطه بدالة backToLobby()

document.addEventListener("DOMContentLoaded", () => {
    createBulbs('bulbs-top', 18);
    createBulbs('bulbs-bottom', 18);
    createParticles();
    initAllReels();
    initGame(); 
});