// =========================================================================
// GLOBAL CASINO STATE MANAGER (Integrated with 100 Levels & DB)
// =========================================================================
const CasinoGlobal = {
  balance: 0,
  currentXP: 0,
  levelXPs: (() => {
    const xps = [0];
    let gap = 50; 
    for (let i = 1; i <= 100; i++) {
        xps.push(xps[i - 1] + gap);
        gap += 30; 
    }
    return xps;
  })(),
  currentLevel: 0,
  manualThemeOverride: false,
  
  async syncWithDB(amountChange, xpChange = 0) {
    try {
      const formData = new FormData();
      formData.append("change", amountChange);
      formData.append("xp", xpChange);

      const response = await fetch("auth/update_balance.php", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();
      if (result.success) {
        this.balance = parseInt(result.newBalance);
        this.currentXP = parseInt(result.newXP);
        this.updateUI();
        this.updateRoad();
        return true;
      }
      return false;
    } catch (error) {
      console.error("Database Sync Error:", error);
      return false;
    }
  },

  init: function (dbBalance, dbXP) {
    this.balance = parseInt(dbBalance) || 0;
    this.currentXP = parseInt(dbXP) || 0;

    let savedTheme = localStorage.getItem("casino_manual_theme");
    if (savedTheme) this.manualThemeOverride = savedTheme === "true";

    this.buildTrophyRoad(); 
    this.updateUI();        
    this.updateRoad();      
  },

  buildTrophyRoad: function() {
    const roadWrapper = $(".trophy-wrapper"); 
    if (!roadWrapper.length) return;
    
    roadWrapper.empty(); 

    for (let i = 0; i <= 100; i++) {
        const isFinal = i === 100;
        const xpRequired = this.levelXPs[i];
        let content = isFinal ? '🏆' : i;
        let label = i === 0 ? 'Start' : (isFinal ? 'Gold Theme' : `Lvl ${i}`);
        
        let prize = "";
        if (i === 0) prize = "Welcome!";
        else if (i === 100) prize = "VIP Theme + 50,000 EGP";
        else if (i % 10 === 0) prize = `🎁 ${i * 200} EGP + 5 Spins`;
        else if (i % 5 === 0) prize = `💎 ${i * 100} EGP`;
        else prize = `🪙 +${i * 50} EGP`;
        
        roadWrapper.append(`
            <div class="checkpoint flex flex-col items-center relative group" data-level="${i}" data-xp="${xpRequired}">
                <div class="prize-box absolute -top-14 whitespace-nowrap text-xs font-bold text-green-400 bg-black/80 px-3 py-1 rounded-full border border-green-500/30 transition-all duration-300">
                    ${prize}
                </div>
                <div class="cp-circle ${isFinal ? 'w-16 h-16 text-3xl z-20' : 'w-12 h-12 text-xl z-10'} rounded-full bg-gray-600 border-4 border-[#0b3d18] flex items-center justify-center font-bold text-gray-300 transition-all duration-500 relative">
                    ${content}
                </div>
                <div class="absolute -bottom-14 whitespace-nowrap text-sm font-bold text-gray-400 cp-text text-center">
                    ${label}
                    <div class="text-[10px] text-gray-500 font-normal mt-1">XP: ${xpRequired}</div>
                </div>
            </div>
        `);
    }
  },

  addFunds: function (amount) { this.syncWithDB(amount, 0); },

  addXP: function (amount) {
    let maxXP = this.levelXPs[this.levelXPs.length - 1];
    if (this.currentXP < maxXP) { this.syncWithDB(0, amount); }
  },

  updateUI: function () {
    $("#global-balance-display").text(this.balance.toLocaleString() + " EGP");
    if (this.balance <= 0) {
      $("#nav-btn-hilo").removeClass("hidden").addClass("flex");
    } else {
      $("#nav-btn-hilo").addClass("hidden").removeClass("flex");
      if ($("#hilo-view").hasClass("active")) switchView("home");
    }
  },

  updateRoad: function () {
    let maxLevel = 100;
    let totalMaxXP = this.levelXPs[maxLevel];
    let activeLevel = 0;
    for (let i = 0; i <= maxLevel; i++) {
      if (this.currentXP >= this.levelXPs[i]) activeLevel = i;
    }
    const progressPct = (this.currentXP / totalMaxXP) * 100;
    $("#xp-progress").css("width", progressPct + "%");
    $("#magic-rug").css("left", progressPct + "%");
    let navPct = Math.round((this.currentXP / totalMaxXP) * 100);
    $("#navbar-xp-bar").css("width", navPct + "%");
    $("#navbar-level-text").text("Level " + activeLevel);

    $(".checkpoint").each(function () {
      let lvl = parseInt($(this).data("level"));
      let circle = $(this).find(".cp-circle");
      let text = $(this).find(".cp-text");
      let prizeBox = $(this).find(".prize-box");
      
      if (activeLevel >= lvl) {
        circle.addClass("bg-yellow-500 text-black checkpoint-active border-transparent shadow-[0_0_15px_rgba(255,215,0,0.5)]");
        text.addClass("text-yellow-400");
        prizeBox.addClass("bg-yellow-500 text-black border-yellow-400 shadow-[0_0_10px_rgba(255,215,0,0.4)]").removeClass("text-green-400 bg-black/80 border-green-500/30");
      } else {
        circle.removeClass("bg-yellow-500 text-black checkpoint-active border-transparent shadow-[0_0_15px_rgba(255,215,0,0.5)]");
        text.removeClass("text-yellow-400");
        prizeBox.removeClass("bg-yellow-500 text-black border-yellow-400 shadow-[0_0_10px_rgba(255,215,0,0.4)]").addClass("text-green-400 bg-black/80 border-green-500/30");
      }
    });

    this.scrollToActive(progressPct);
    this.updateThemeAutomatically();
  },

  scrollToActive: function(pct) {
    const container = document.getElementById('trophy-scroll-container');
    if (!container) return;
    const scrollWidth = container.scrollWidth;
    const targetScroll = (scrollWidth * (pct / 100)) - (container.clientWidth / 2);
    container.scrollTo({ left: targetScroll, behavior: 'smooth' });
  },
  
  updateThemeAutomatically: function () {
    let goldThreshold = this.levelXPs[12];
    let gold = this.manualThemeOverride || this.currentXP >= goldThreshold;
    if (gold) {
      $("body").addClass("theme-gold bg-[#0a0a0a]").removeClass("bg-[#0b3d18]");
    } else {
      $("body").removeClass("theme-gold bg-[#0a0a0a]").addClass("bg-[#0b3d18]");
    }
  },
};

// =========================================================================
// LEADERBOARD LOGIC
// =========================================================================
const LeaderboardLogic = {
    fetch: async function() {
        try {
            const response = await fetch('auth/get_leaderboard.php');
            const players = await response.json();
            this.render(players);
        } catch (error) {
            console.error("Leaderboard error:", error);
        }
    },

    render: function(players) {
        const body = $("#leaderboard-body");
        body.empty();

        players.forEach((player, index) => {
            let rankIcon = index + 1;
            if (index === 0) rankIcon = "🥇";
            else if (index === 1) rankIcon = "🥈";
            else if (index === 2) rankIcon = "🥉";

            const row = `
                <tr class="border-b border-white/5 hover:bg-white/5 transition-colors">
                    <td class="p-6 font-bold text-2xl text-center w-20">${rankIcon}</td>
                    <td class="p-6">
                        <div class="flex items-center gap-3">
                            <img src="https://ui-avatars.com/api/?name=${player.username}&background=random" class="w-10 h-10 rounded-full">
                            <span class="font-bold text-gray-200">${player.username}</span>
                        </div>
                    </td>
                    <td class="p-6 text-blue-400 font-mono">${parseInt(player.xp).toLocaleString()} XP</td>
                    <td class="p-6 text-right text-green-400 font-bold font-mono">${parseInt(player.balance).toLocaleString()} EGP</td>
                </tr>
            `;
            body.append(row);
        });
    }
};

// =========================================================================
// TRANSITION LOGIC
// =========================================================================
function switchView(viewId) {
    $("#loading-screen").addClass("active");
    
    setTimeout(() => {
        // إخفاء كل السكاشن
        $(".view-section").removeClass("active").addClass("hidden");
        
        // إظهار السكشن المطلوب
        $("#" + viewId + "-view").addClass("active").removeClass("hidden");
        
        $(window).scrollTop(0);

        // تشغيل دوال التحديث الخاصة بكل فيو
        if (viewId === 'leaderboard') LeaderboardLogic.fetch();
        if (viewId === 'home' || viewId === 'trophy') CasinoGlobal.updateRoad();

        setTimeout(() => {
            $("#loading-screen").removeClass("active");
        }, 500);
    }, 400);
}

function loadGame(url) {
  $("#loading-screen").addClass("active");
  setTimeout(() => { window.location.href = url; }, 1200);
}

// =========================================================================
// AUTHENTICATION & LOGOUT LOGIC
// =========================================================================
async function performLogout() {
  try {
      const response = await fetch("auth/logout.php");
      const result = await response.json();
      if (result.success) {
          localStorage.removeItem("casino_global_balance");
          localStorage.removeItem("casino_global_xp");
          window.location.href = "login/login.html";
      }
  } catch (error) {
      console.error("Logout error:", error);
      alert("Failed to logout. Please try again.");
  }
}

// =========================================================================
// HUB LOGIC (Background & Game Mechanics)
// =========================================================================
const HubLogic = {
  init: function () {
    const suits = ["♠", "♥", "♦", "♣"], values = ["A", "K", "Q", "J", "10"];
    const container = document.getElementById("cards-container");
    if (!container) return;
    container.innerHTML = "";

    for (let i = 0; i < 15; i++) {
      const suit = suits[Math.floor(Math.random() * 4)];
      const value = values[Math.floor(Math.random() * 5)];
      const colorClass = suit === "♥" || suit === "♦" ? "card-suit-red" : "card-suit-black";

      const wrapper = document.createElement("div");
      const tops = ["float-top-10", "float-top-30", "float-top-50", "float-top-70", "float-top-85"];
      const durs = ["float-dur-1", "float-dur-2", "float-dur-3", "float-dur-4"];
      const tumbles = ["tumble-1", "tumble-2", "tumble-3"];

      wrapper.className = `float-wrapper ${tops[i % 5]} ${durs[i % 4]} float-del-${i % 4} float-scale-${(i % 3) + 1}`;
      wrapper.innerHTML = `
                <div class="bg-card ${tumbles[i % 3]} ${durs[i % 4]}">
                    <div class="card-corner top-left ${colorClass}"><div>${value}</div><div>${suit}</div></div>
                    <div class="card-center ${colorClass}">${suit}</div>
                    <div class="card-corner bottom-right ${colorClass}"><div>${value}</div><div>${suit}</div></div>
                </div>`;
      container.appendChild(wrapper);
    }

    // HI-LO GAME LOGIC
    let curVal = 0, streak = 0;
    $("#btn-start-hilo").off("click").on("click", () => {
        curVal = Math.floor(Math.random() * 13) + 1;
        $("#hilo-current-card").text(curVal);
        $("#btn-higher, #btn-lower").removeClass("hidden").addClass("flex");
        $("#btn-start-hilo").addClass("hidden");
    });

    const playHiLo = (guess) => {
      let next = Math.floor(Math.random() * 13) + 1;
      while (next === curVal) next = Math.floor(Math.random() * 13) + 1;
      let won = (guess === "h" && next > curVal) || (guess === "l" && next < curVal);
      $("#hilo-current-card").text(next);
      if (won) {
        streak++;
        CasinoGlobal.addXP(10);
        $("#hilo-streak").text(streak);
        $("#hilo-message").text("Correct!").removeClass("text-red-500").addClass("text-green-500");
      } else {
        streak = 0;
        $("#hilo-streak").text(0);
        $("#hilo-message").text("Wrong! Heading home...").removeClass("text-green-500").addClass("text-red-500");
        setTimeout(() => switchView("home"), 1500);
      }
      curVal = next;
    };

    $("#btn-higher").off("click").on("click", () => playHiLo("h"));
    $("#btn-lower").off("click").on("click", () => playHiLo("l"));

    $("#theme-toggle-btn").off("click").on("click", () => {
        CasinoGlobal.manualThemeOverride = !CasinoGlobal.manualThemeOverride;
        localStorage.setItem("casino_manual_theme", CasinoGlobal.manualThemeOverride);
        CasinoGlobal.updateThemeAutomatically();
    });
  },
};

// =========================================================================
// INITIALIZATION
// =========================================================================
$(document).ready(() => {
  async function checkUserAuth() {
    try {
      const response = await fetch("auth/check_session.php");
      const data = await response.json();
      const authButtons = document.getElementById("auth-buttons");
      const profileBtn = document.getElementById("profile-btn");
      const logoutBtn = document.getElementById("logout-btn");

      if (data.isLoggedIn) {
        if (authButtons) authButtons.style.setProperty("display", "none", "important");
        if (profileBtn) profileBtn.classList.remove("hidden");
        if (logoutBtn) logoutBtn.classList.remove("hidden");
        CasinoGlobal.init(data.user.balance, data.user.xp);
      } else {
        if (authButtons) authButtons.style.display = "flex";
        if (profileBtn) profileBtn.classList.add("hidden");
        if (logoutBtn) logoutBtn.classList.add("hidden");
        CasinoGlobal.init(0, 0);
      }
    } catch (error) { console.error("Auth check failed:", error); }
  }

  $("#logout-btn").on("click", performLogout);
  checkUserAuth();
  HubLogic.init();
  setTimeout(() => { $("#loading-screen").removeClass("active"); }, 600);
});