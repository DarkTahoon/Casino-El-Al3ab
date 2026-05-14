// =========================================================================
// CASINO STATE MANAGER (FULL-STACK VERSION)
// =========================================================================
const CasinoState = {
  getBalance: () =>
    parseInt(localStorage.getItem("casino_global_balance")) || 0,

  async syncUpdate(balChange, xpChange = 0) {
    try {
      const formData = new FormData();
      formData.append("change", balChange);
      formData.append("xp", xpChange);

      const response = await fetch("../auth/update_balance.php", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();
      if (result.success) {
        localStorage.setItem("casino_global_balance", result.newBalance);
        localStorage.setItem("casino_global_xp", result.newXP);
        $("#s-balance-display").text(
          parseInt(result.newBalance).toLocaleString(),
        );
        return { success: true, balance: result.newBalance };
      }
      return { success: false, message: result.message };
    } catch (error) {
      console.error("DB Sync Error:", error);
      return { success: false, message: "Connection Error" };
    }
  },

  applyTheme: () => {
    if (localStorage.getItem("casino_manual_theme") === "true") {
      document.body.classList.add("theme-gold");
    }
  },
};

const S_Game = (function () {
  const SUITS = ["♠", "♥", "♦", "♣"],
    RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"],
    RED_SUITS = new Set(["♥", "♦"]);
  const DIFFS = {
    easy: { time: 20 * 60, bonus: 50, chips: [250, 500, 750, 1000] },
    medium: { time: 12 * 60, bonus: 100, chips: [500, 1000, 1500, 2500] },
    hard: { time: 7 * 60, bonus: 200, chips: [1000, 2000, 3500, 5000] },
  };
  let currentDiff = null,
    currentBet = 0,
    gameState = null,
    timer = null,
    timeLeft = 0,
    totalTime = 0,
    moves = 0,
    history = [],
    dragInfo = null;

  function updateBalanceUI() {
    document.getElementById("s-balance-display").textContent =
      CasinoState.getBalance().toLocaleString();
  }

  function makeDeck() {
    const d = [];
    for (const s of SUITS)
      for (const r of RANKS)
        d.push({ suit: s, rank: r, faceUp: false, id: s + r });
    return d;
  }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  function rankVal(r) {
    return RANKS.indexOf(r) + 1;
  }
  function isRed(s) {
    return RED_SUITS.has(s);
  }

  function renderAll() {
    document.getElementById("s-stock").innerHTML =
      '<div class="slot-label">🃏</div>';
    if (gameState.stock.length > 0) {
      const c = cardEl(
        { ...gameState.stock[gameState.stock.length - 1], faceUp: false },
        false,
      );
      c.classList.add("top-0", "left-0");
      document.getElementById("s-stock").appendChild(c);
    }
    document.getElementById("s-waste").innerHTML = "";
    if (gameState.waste.length > 0) {
      const c = cardEl(
        { ...gameState.waste[gameState.waste.length - 1], faceUp: true },
        false,
      );
      c.classList.add("top-0", "left-0");
      attachDrag(c, "waste", 0);
      document.getElementById("s-waste").appendChild(c);
    }
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById("s-f" + i),
        f = gameState.foundations[i];
      el.innerHTML = `<div class="slot-label text-2xl ${i === 1 || i === 2 ? "text-red-500" : ""}">${SUITS[i]}</div>`;
      if (f.length > 0) {
        const c = cardEl({ ...f[f.length - 1], faceUp: true }, false);
        c.classList.add("top-0", "left-0");
        attachDrag(c, "foundation", i, f.length - 1);
        el.appendChild(c);
      }
    }
    const row = document.getElementById("s-columns-row");
    for (let ci = 0; ci < 7; ci++) {
      let pile = row.children[ci];
      if (!pile) {
        pile = document.createElement("div");
        pile.className = "col-pile";
        pile.innerHTML = '<div class="slot"></div>';
        row.appendChild(pile);
        pile.ondragover = (e) => {
          e.preventDefault();
          pile.classList.add("drag-over");
        };
        pile.ondragleave = () => pile.classList.remove("drag-over");
        pile.ondrop = (e) => {
          e.preventDefault();
          pile.classList.remove("drag-over");
          dropOnCol(ci);
        };
      }
      Array.from(pile.children).forEach((child) => {
        if (!child.classList.contains("slot")) child.remove();
      });
      gameState.cols[ci].forEach((card, idx) => {
        const top =
          idx === 0
            ? 0
            : gameState.cols[ci]
                .slice(0, idx)
                .reduce((acc, c) => acc + (c.faceUp ? 22 : 18), 0);
        const c = cardEl(card, false);
        let mappedTop = Math.round(top / 4.5) * 4;
        if (top === 0) mappedTop = 0;
        else if (top > 0 && top < 25) mappedTop = 4;
        else if (top > 25 && top < 45) mappedTop = 9;
        else if (top > 45 && top < 60) mappedTop = 13;
        else if (top > 60 && top < 80) mappedTop = 18;
        else if (top > 80 && top < 100) mappedTop = 22;
        else if (top > 100 && top < 115) mappedTop = 27;
        else if (top > 115 && top < 135) mappedTop = 31;
        else if (top > 135 && top < 155) mappedTop = 36;
        else if (top > 155 && top < 170) mappedTop = 40;
        else if (top > 170 && top < 190) mappedTop = 45;
        else if (top > 190 && top < 205) mappedTop = 50;
        else mappedTop = 54;

        c.classList.add(
          `top-${mappedTop}`,
          "left-0",
          `z-${Math.min(13, idx + 1)}`,
        );
        if (card.faceUp) attachDrag(c, "col", ci, idx);
        pile.appendChild(c);
      });
    }
    document.getElementById("s-g-moves").textContent = moves;
    if (gameState.foundations.every((f) => f.length === 13)) {
      clearInterval(timer);
      setTimeout(() => endGame(true, "complete"), 300);
    }
  }

  function cardEl(card, anim) {
    const el = document.createElement("div");
    el.className = "card" + (anim ? " deal-anim" : "");
    el.dataset.id = card.id;
    if (card.faceUp) {
      const col = isRed(card.suit) ? "red" : "black";
      el.innerHTML = `<div class="card-face ${col}"><div class="rank-tl">${card.rank}</div><div class="suit-tl">${card.suit}</div><div class="center-suit">${card.suit}</div><div class="suit-br">${card.suit}</div><div class="rank-br">${card.rank}</div></div>`;
    } else {
      el.innerHTML = `<div class="card-back"></div>`;
    }
    return el;
  }

  function attachDrag(el, from, ci, cardIdx) {
    el.draggable = true;
    el.addEventListener("dragstart", (e) => {
      let cards = [];
      if (from === "waste")
        cards = [gameState.waste[gameState.waste.length - 1]];
      else if (from === "col") cards = gameState.cols[ci].slice(cardIdx);
      else if (from === "foundation")
        cards = [gameState.foundations[ci][cardIdx]];
      dragInfo = { from, ci, cardIdx, cards };
      const ghost = document.getElementById("s-drag-ghost");
      ghost.innerHTML = "";
      cards.forEach((card, i) => {
        const c = cardEl({ ...card, faceUp: true }, false);
        let mappedTop = i === 0 ? 0 : i === 1 ? 4 : i === 2 ? 9 : 13;
        c.classList.add(`top-${mappedTop}`, "left-0");
        ghost.appendChild(c);
      });
      e.dataTransfer.setDragImage(ghost, 36, 36);
      setTimeout(() => el.classList.add("opacity-0"), 0);
    });
    el.addEventListener("dragend", () => {
      el.classList.remove("opacity-0");
      dragInfo = null;
      document.getElementById("s-drag-ghost").innerHTML = "";
    });
  }

  // السماح بنقل أي كارت للخانة الفاضية بدون اشتراط الملك (K) مدمج هنا لأننا مش بنشترط card.rank === 'K'
  function dropOnCol(ci) {
    if (!dragInfo) return;
    const card = dragInfo.cards[0],
      col = gameState.cols[ci],
      topC = col[col.length - 1];
    if (
      topC &&
      (!topC.faceUp ||
        rankVal(card.rank) !== rankVal(topC.rank) - 1 ||
        isRed(card.suit) === isRed(topC.suit))
    )
      return;
    history.push(JSON.parse(JSON.stringify(gameState)));
    removeFromSource(dragInfo);
    dragInfo.cards.forEach((c) => gameState.cols[ci].push(c));
    moves++;
    renderAll();
  }

  function dropOnFoundation(fi) {
    if (
      !dragInfo ||
      dragInfo.cards.length > 1 ||
      dragInfo.from === "foundation"
    )
      return;
    const card = dragInfo.cards[0],
      f = gameState.foundations[fi];
    if (
      card.suit !== SUITS[fi] ||
      (f.length === 0
        ? card.rank !== "A"
        : rankVal(card.rank) !== rankVal(f[f.length - 1].rank) + 1)
    )
      return;
    history.push(JSON.parse(JSON.stringify(gameState)));
    removeFromSource(dragInfo);
    f.push(card);
    moves++;
    renderAll();
  }

  function removeFromSource(di) {
    if (di.from === "waste") gameState.waste.pop();
    else if (di.from === "col") {
      gameState.cols[di.ci].splice(di.cardIdx);
      const col = gameState.cols[di.ci];
      if (col.length > 0 && !col[col.length - 1].faceUp)
        col[col.length - 1].faceUp = true;
    } else if (di.from === "foundation") gameState.foundations[di.ci].pop();
  }

  async function endGame(won, reason) {
    clearInterval(timer);
    const cfg = DIFFS[currentDiff];
    let change = 0,
      icon = "🃏",
      title = "You Folded",
      msg = "Bet forfeited.";

    if (won || reason === "complete") {
      const timeB = Math.floor((timeLeft / totalTime) * currentBet * 0.5);
      const winB = Math.floor((currentBet * cfg.bonus) / 100);
      change = currentBet + winB + timeB;
      icon = "🏆";
      title = "You Won!";
      msg = `Returned + bonus + ${timeB} EGP time bonus.`;

      // إضافة المكسب للداتابيز
      await CasinoState.syncUpdate(change, 100);
      updateBalanceUI();
      spawnConfetti();
    } else if (reason === "timeout") {
      change = -currentBet;
      icon = "⏰";
      title = "Time's Up!";
      msg = "Your bet is lost.";
      // مش بنخصم هنا لأننا بالفعل خصمنا في البداية
    } else {
      change = -currentBet;
    }

    $("#s-screen-game").addClass("initially-hidden").removeClass("flex");
    $("#s-screen-result").removeClass("initially-hidden").addClass("flex");
    document.getElementById("s-r-icon").textContent = icon;
    document.getElementById("s-r-title").textContent = title;
    document.getElementById("s-r-msg").textContent = msg;
    document.getElementById("s-r-bet").textContent = currentBet;
    document.getElementById("s-r-change").textContent =
      (won ? "+" : "−") + Math.abs(change);
    document.getElementById("s-r-change").className =
      "font-serif text-2xl " + (won ? "text-green-400" : "text-red-500");
  }

  function spawnConfetti() {
    const cols = [
      "bg-j-col1",
      "bg-j-col2",
      "bg-j-col3",
      "bg-j-col4",
      "bg-j-col5",
      "bg-j-col6",
    ];
    const positions = [
      "left-5",
      "left-15",
      "left-25",
      "left-35",
      "left-45",
      "left-55",
      "left-65",
      "left-75",
      "left-85",
      "left-95",
    ];
    const anims = ["anim-dur-1", "anim-dur-2", "anim-dur-3"];
    const dels = ["anim-del-1", "anim-del-2", "anim-del-3"];
    const shapes = ["shape-circ", "shape-sq"];

    for (let i = 0; i < 80; i++) {
      const p = document.createElement("div");
      p.className = `confetti-piece ${positions[Math.floor(Math.random() * positions.length)]} ${cols[Math.floor(Math.random() * cols.length)]} ${shapes[Math.floor(Math.random() * shapes.length)]} ${anims[Math.floor(Math.random() * anims.length)]} ${dels[Math.floor(Math.random() * dels.length)]}`;
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 4000);
    }
  }

  return {
    init: async function () {
      CasinoState.applyTheme();

      try {
        const response = await fetch("../auth/check_session.php");
        const data = await response.json();
        if (data.isLoggedIn) {
          localStorage.setItem("casino_global_balance", data.user.balance);
          localStorage.setItem("casino_global_xp", data.user.xp);
        } else {
          alert("Please login first!");
          window.location.href = "../login/login.html";
          return;
        }
      } catch (e) {
        console.error("Auth check failed");
      }

      updateBalanceUI();
      document.querySelectorAll('.slot[id^="s-f"]').forEach((el, i) => {
        el.ondragover = (e) => e.preventDefault();
        el.ondrop = () => dropOnFoundation(i);
      });
      document.getElementById("s-stock").ondragover = (e) => e.preventDefault();
      setTimeout(() => $("#loading-screen").removeClass("active"), 800);
    },
    selectDiff: function (d) {
      currentDiff = d;
      document
        .querySelectorAll(".diff-card")
        .forEach((c) => c.classList.toggle("selected", c.dataset.diff === d));
      const row = document.getElementById("s-chip-row");
      row.innerHTML = "";
      DIFFS[d].chips.forEach((v) => {
        const ch = document.createElement("div");
        ch.className = "s-bet-chip" + (currentBet === v ? " sel" : "");
        ch.textContent = v;
        ch.onclick = () => {
          currentBet = v;
          document.getElementById("s-bet-val").textContent = v;
          S_Game.selectDiff(d);
        };
        row.appendChild(ch);
      });
      document.getElementById("s-btn-start").disabled = !(
        currentDiff &&
        currentBet > 0 &&
        CasinoState.getBalance() >= currentBet
      );
    },
    startGame: async function () {
      if (CasinoState.getBalance() < currentBet)
        return alert("Not enough EGP!");

      // خصم الرهان من الداتابيز قبل بدأ التوزيع
      const sync = await CasinoState.syncUpdate(-currentBet, 0);
      if (!sync.success) return alert(sync.message);

      updateBalanceUI();
      const deck = shuffle(makeDeck()),
        cols = [];
      let idx = 0;
      for (let c = 0; c < 7; c++) {
        const p = [];
        for (let r = 0; r <= c; r++) {
          p.push({ ...deck[idx++], faceUp: r === c });
        }
        cols.push(p);
      }
      gameState = {
        stock: deck.slice(idx).map((c) => ({ ...c, faceUp: false })),
        waste: [],
        foundations: [[], [], [], []],
        cols,
      };
      moves = 0;
      history = [];
      timeLeft = totalTime = DIFFS[currentDiff].time;
      $("#s-screen-select, #s-screen-result")
        .addClass("initially-hidden")
        .removeClass("flex");
      $("#s-screen-game").removeClass("initially-hidden").addClass("flex");
      document.getElementById("s-g-bet").textContent = currentBet + " EGP";
      renderAll();
      clearInterval(timer);
      timer = setInterval(() => {
        timeLeft--;
        document.getElementById("s-g-time").textContent =
          String(Math.floor(timeLeft / 60)).padStart(2, "0") +
          ":" +
          String(timeLeft % 60).padStart(2, "0");
        let pct = (timeLeft / totalTime) * 100;
        document.getElementById("s-timer-bar").className =
          `h-full rounded-full transition-all duration-1000 w-[${Math.round(pct / 5) * 5}%] ${pct > 0.5 ? "bg-[#c9a84c]" : pct > 0.25 ? "bg-[#f59e0b]" : "bg-[#f87171]"}`;
        if (timeLeft <= 0) endGame(false, "timeout");
      }, 1000);
    },
    clickStock: function () {
      history.push(JSON.parse(JSON.stringify(gameState)));
      if (gameState.stock.length === 0) {
        if (gameState.waste.length === 0) return;
        gameState.stock = gameState.waste
          .slice()
          .reverse()
          .map((c) => ({ ...c, faceUp: false }));
        gameState.waste = [];
      } else {
        const draw = currentDiff === "easy" || currentDiff === "medium" ? 1 : 3;
        for (let i = 0; i < draw && gameState.stock.length > 0; i++) {
          const c = gameState.stock.pop();
          c.faceUp = true;
          gameState.waste.push(c);
        }
      }
      moves++;
      renderAll();
    },
    autoWin: function () {
      let moved = true;
      while (moved) {
        moved = false;
        [gameState.waste, ...gameState.cols].forEach((src) => {
          if (src.length === 0) return;
          const c = src[src.length - 1],
            f = gameState.foundations[SUITS.indexOf(c.suit)];
          if (
            (f.length === 0 && c.rank === "A") ||
            (f.length > 0 &&
              rankVal(c.rank) === rankVal(f[f.length - 1].rank) + 1)
          ) {
            f.push(src.pop());
            moved = true;
            moves++;
            if (src === gameState.cols && src.length > 0)
              src[src.length - 1].faceUp = true;
          }
        });
      }
      renderAll();
    },
    undoMove: function () {
      if (history.length > 0) {
        gameState = history.pop();
        moves++;
        renderAll();
      }
    },
    giveUp: function () {
      endGame(false, "giveup");
    },
    showMenu: function () {
      $("#s-screen-result, #s-screen-game")
        .addClass("initially-hidden")
        .removeClass("flex");
      $("#s-screen-select").removeClass("initially-hidden").addClass("flex");
    },
  };
})();

$(document).ready(function () {
  S_Game.init();
});
