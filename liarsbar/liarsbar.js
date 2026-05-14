// =========================================================================
// CASINO STATE MANAGER (FULL-STACK VERSION)
// =========================================================================
const CasinoState = {
    // جلب الرصيد من الكاش (localStorage)
    getBal: () => parseInt(localStorage.getItem('casino_global_balance')) || 0,
    
    // دالة التحديث الحقيقي في الداتابيز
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
                // تحديث الكاش المحلي والواجهة بالرقم الجديد من السيرفر
                localStorage.setItem('casino_global_balance', result.newBalance);
                localStorage.setItem('casino_global_xp', result.newXP);
                $('#lb-balance-display').text(result.newBalance.toLocaleString());
                return true;
            } else {
                alert("Error: " + result.message);
                return false;
            }
        } catch (error) {
            console.error("Failed to sync with DB:", error);
            return false;
        }
    }
};

const LiarsGame = (function() {
    const SUITS = ['♠', '♥', '♦', '♣'];
    const RANKS = ['Q', 'K', 'A']; 
    const DECK_COPIES = 2; 
    const JOKERS = 2; 
    
    let deck = [];
    let players = [
        { id: 0, name: "YOU", type: "player", lives: 3, hand: [] },
        { id: 1, name: "MOZA", type: "ai", lives: 3, hand: [] },
        { id: 2, name: "MAGNO", type: "ai", lives: 3, hand: [] }
    ];
    
    let betAmount = 50;
    let tableRank = '';
    let pile = []; 
    let lastPlay = null; 
    let currentTurnId = 0;
    let selectedHandIndices = [];

    function initBG() {
        const container = $('#cards-container');
        if(!container.length) return;
        for (let i = 0; i < 12; i++) {
            const suit = SUITS[i % 4];
            container.append(`<div class="float-wrapper" style="top:${i*8}%; animation-duration:${20+i}s; animation-delay:${i*-2}s"><div class="bg-card tumble-1" style="opacity:0.05"><span class="text-4xl opacity-20 ${(suit==='♥'||suit==='♦')?'text-red-600':'text-black'}">${suit}</span></div></div>`);
        }
    }

    // ... (دوال createDeck و createCardDOM و updateLivesUI و renderHands و renderPile بدون تغيير) ...

    function createDeck() {
        deck = [];
        for (let copy = 0; copy < DECK_COPIES; copy++) {
            for (let suit of SUITS) {
                for (let rank of RANKS) {
                    deck.push({ suit, rank, isJoker: false });
                }
            }
        }
        for (let j = 0; j < JOKERS; j++) deck.push({ suit: '🃏', rank: 'JOKER', isJoker: true });
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
    }

    function createCardDOM(card, isHidden = false, classes = "", index = null) {
        if (isHidden) return `<div class="playing-card card-enter ${classes}"><div class="card-back"></div></div>`;
        const isRed = (card.suit === '♥' || card.suit === '♦');
        const dataAttr = index !== null ? `data-index="${index}"` : '';
        if (card.isJoker) return `<div class="playing-card card-enter black ${classes}" ${dataAttr}><div class="card-face black"><div class="c-center text-red-600 text-2xl font-black">JOKER</div></div></div>`;
        return `<div class="playing-card card-enter ${isRed ? 'red' : 'black'} ${classes}" ${dataAttr}><div class="card-face ${isRed ? 'red' : 'black'}"><div class="c-rank tl-rank">${card.rank}</div><div class="c-suit tl-suit">${card.suit}</div><div class="c-center">${card.suit}</div><div class="c-suit br-suit">${card.suit}</div><div class="c-rank br-rank">${card.rank}</div></div></div>`;
    }

    function updateLivesUI() {
        const uis = [$('#player-lives i'), $('#ai1-lives i'), $('#ai2-lives i')];
        players.forEach(p => {
            uis[p.id].each((i, el) => { $(el).toggleClass('life-lost', i >= p.lives); });
            if (p.lives <= 0) $(`#player-${p.id}-box`).addClass('player-eliminated');
        });
    }

    function renderHands() {
        const pArea = $('#player-hand'); pArea.empty();
        players[0].hand.forEach((c, i) => {
            const isSel = selectedHandIndices.includes(i) ? 'card-selected' : '';
            const dom = $(createCardDOM(c, false, `selectable-card ${isSel}`, i));
            dom.css('margin-left', i === 0 ? '0' : '-30px');
            dom.on('click', function() {
                if (currentTurnId !== 0) return;
                const idx = parseInt($(this).attr('data-index'));
                if (selectedHandIndices.includes(idx)) {
                    selectedHandIndices = selectedHandIndices.filter(val => val !== idx);
                    $(this).removeClass('card-selected');
                } else {
                    if (selectedHandIndices.length >= 3) return showMessage("MAX 3 CARDS", "msg-neutral");
                    selectedHandIndices.push(idx);
                    $(this).addClass('card-selected');
                }
                $('#play-cards-btn').prop('disabled', selectedHandIndices.length === 0);
            });
            pArea.append(dom);
        });
        const ai1Area = $('#ai1-hand'); ai1Area.empty();
        players[1].hand.forEach((c, i) => {
            const dom = $(createCardDOM(null, true)); dom.css('margin-left', i===0?'0':'-40px'); ai1Area.append(dom);
        });
        const ai2Area = $('#ai2-hand'); ai2Area.empty();
        players[2].hand.forEach((c, i) => {
            const dom = $(createCardDOM(null, true)); dom.css('margin-left', i===0?'0':'-40px'); ai2Area.append(dom);
        });
        setTimeout(() => $('.card-enter').removeClass('card-enter'), 50);
        let activePlayers = players.filter(p => p.lives > 0);
        let someoneEmpty = activePlayers.some(p => p.hand.length === 0);
        if (someoneEmpty) setTimeout(startRound, 1500); 
    }

    function renderPile() {
        const fArea = $('#floor-pile'); fArea.empty();
        if (pile.length === 0) {
            fArea.html('<div class="text-gray-500/50 text-sm font-bold tracking-widest uppercase text-center w-full absolute">Empty<br>Table</div>');
            $('#pile-count').addClass('hidden');
        } else {
            $('#pile-count').removeClass('hidden');
            $('#pile-number').text(pile.length);
            pile.forEach((c, i) => {
                const rot = (Math.random() * 40 - 20) + "deg";
                const offsetX = (Math.random() * 10 - 5) + "px";
                const offsetY = (Math.random() * 10 - 5) + "px";
                const dom = $(createCardDOM(null, true, "pile-card absolute"));
                dom.css('transform', `translate(${offsetX}, ${offsetY}) rotate(${rot})`);
                fArea.append(dom);
            });
        }
    }

    function startRound() {
        createDeck();
        pile = []; lastPlay = null; selectedHandIndices = [];
        players.forEach(p => {
            p.hand = [];
            if (p.lives > 0) { for (let i = 0; i < 5; i++) p.hand.push(deck.pop()); }
        });
        tableRank = RANKS[Math.floor(Math.random() * RANKS.length)];
        $('#table-demand-text').text(tableRank + "S"); 
        updateLivesUI();
        renderPile();
        renderHands();
        if (players[currentTurnId].lives <= 0) advanceTurn();
        else executeTurn(); 
    }

    function advanceTurn() {
        do { currentTurnId = (currentTurnId + 1) % 3; } while (players[currentTurnId].lives <= 0);
        executeTurn();
    }

    function executeTurn() {
        $('#turn-indicator').text(`${players[currentTurnId].name}'S TURN`);
        if (currentTurnId === 0) {
            $('#game-actions').removeClass('hidden');
            $('#play-cards-btn').prop('disabled', true);
            let canCall = pile.length > 0 && lastPlay && lastPlay.playerId !== 0;
            $('#call-liar-btn').prop('disabled', !canCall).toggleClass('opacity-30 cursor-not-allowed', !canCall);
            showMessage("YOUR TURN", "msg-safe");
        } else {
            $('#game-actions').addClass('hidden');
            setTimeout(() => aiTurn(currentTurnId), 1500);
        }
    }

    function playCards(pId, indicesArray) {
        let player = players[pId];
        let playedCards = [];
        indicesArray.sort((a,b) => b - a);
        indicesArray.forEach(idx => { playedCards.push(player.hand.splice(idx, 1)[0]); });
        pile.push(...playedCards);
        lastPlay = { playerId: pId, count: playedCards.length, cards: playedCards };
        renderPile();
        selectedHandIndices = [];
        renderHands();
        showMessage(`${player.name} PLAYED ${playedCards.length}`, pId === 0 ? "msg-safe" : "msg-danger");
        setTimeout(advanceTurn, 1500);
    }

    function callLiar(callerId = 0) {
        if (!lastPlay) return;
        $('#game-actions').addClass('hidden');
        let callerName = players[callerId].name;
        let targetName = players[lastPlay.playerId].name;
        showMessage(`${callerName} CALLED LIAR ON ${targetName}!`, "msg-danger");
        setTimeout(() => {
            const fArea = $('#floor-pile'); fArea.empty();
            lastPlay.cards.forEach((c, i) => {
                const dom = $(createCardDOM(c, false, "pile-card absolute"));
                dom.css('transform', `translateX(${(i - (lastPlay.count-1)/2)*40}px) scale(1.1)`);
                dom.css('z-index', 50);
                fArea.append(dom);
            });
            setTimeout(() => evaluateLiar(callerId, lastPlay.playerId), 3000);
        }, 1500);
    }

    function evaluateLiar(callerId, targetId) {
        let isLie = false;
        lastPlay.cards.forEach(c => { if (c.rank !== tableRank && !c.isJoker) isLie = true; });
        if (isLie) {
            showMessage(`${players[targetId].name} LIED!`, "msg-danger");
            players[targetId].lives--;
            currentTurnId = targetId; 
        } else {
            showMessage(`${players[targetId].name} TOLD THE TRUTH!`, "msg-safe");
            players[callerId].lives--;
            currentTurnId = callerId;
        }
        updateLivesUI();
        setTimeout(() => {
            let aliveCount = players.filter(p => p.lives > 0).length;
            if (players[0].lives <= 0 || aliveCount === 1) endGame(aliveCount === 1 && players[0].lives > 0);
            else startRound(); 
        }, 3000);
    }

    function aiTurn(aiId) {
        let ai = players[aiId];
        if (ai.hand.length === 0) return advanceTurn();
        if (lastPlay && lastPlay.playerId !== aiId) {
            let aiTruthCards = ai.hand.filter(c => c.rank === tableRank || c.isJoker).length;
            let lieProbability = (lastPlay.count * 0.25) + (aiTruthCards * 0.15) + (pile.length * 0.05);
            if (Math.random() < lieProbability) return callLiar(aiId);
        }
        let truthIndices = []; let bluffIndices = [];
        ai.hand.forEach((c, i) => {
            if (c.rank === tableRank || c.isJoker) truthIndices.push(i);
            else bluffIndices.push(i);
        });
        let playIndices = [];
        if (truthIndices.length > 0) {
            playIndices.push(truthIndices[0]);
            if (truthIndices.length > 1 && Math.random() > 0.5) playIndices.push(truthIndices[1]);
        } else {
            playIndices.push(bluffIndices[0]);
            if (bluffIndices.length > 1 && Math.random() > 0.7) playIndices.push(bluffIndices[1]);
        }
        playCards(aiId, playIndices);
    }

    function showMessage(text, colorClass) {
        const msg = $('#action-message');
        msg.text(text).removeClass('msg-danger msg-safe msg-neutral').addClass(colorClass).addClass('msg-show');
        setTimeout(() => msg.removeClass('msg-show'), 2000);
    }

    async function endGame(playerWon) {
        $('#game-board').addClass('hidden');
        $('#result-screen').removeClass('hidden').addClass('flex');
        if (playerWon) {
            $('#res-icon').text("🏆");
            $('#result-title').text("SURVIVED").removeClass('text-red-600').addClass('text-green-500');
            $('#result-subtitle').text("You outsmarted Moza and Magno.");
            let winAmt = betAmount * 3; 
            await CasinoState.syncUpdate(winAmt, 200);
        } else {
            $('#res-icon').text("💀");
            $('#result-title').text("YOU DIED").removeClass('text-green-500').addClass('text-red-600');
            $('#result-subtitle').text("You were caught lying in the bar.");
        }
    }

    return {
        // تحديث دالة الـ init عشان تعمل مزامنة مع السيرفر عند الفتح
        init: async function() {
            try {
                const response = await fetch('../auth/check_session.php');
                const data = await response.json();
                if (data.isLoggedIn) {
                    // تحديث الرصيد الحقيقي من الداتابيز في الـ localStorage
                    localStorage.setItem('casino_global_balance', data.user.balance);
                    localStorage.setItem('casino_global_xp', data.user.xp);
                    console.log("Session synced. Real Balance: " + data.user.balance);
                } else {
                    alert("Please login first!");
                    window.location.href = '../login/login.html';
                    return;
                }
            } catch (err) {
                console.error("Auth sync error:", err);
            }
            
            this.updateBalance(); 
            initBG();
            setTimeout(() => $('#loading-screen').removeClass('active'), 800);
        },
        updateBalance: () => { $('#lb-balance-display').text(CasinoState.getBal().toLocaleString()); },
        backToLobby: function() {
            $('#loading-screen').addClass('active');
            setTimeout(() => { window.location.href = '../index.html'; }, 1100);
        },
        setBet: function(amt) {
            betAmount = amt;
            $('#current-bet-display').text(amt);
        },
        startGame: async function() {
            if (CasinoState.getBal() < betAmount) return alert("Not enough EGP!");
            const success = await CasinoState.syncUpdate(-betAmount, 0);
            if (success) {
                players.forEach(p => { 
                    p.lives = 3; 
                    p.hand = [];
                    $(`#player-${p.id}-box`).removeClass('player-eliminated'); 
                });
                currentTurnId = 0;
                $('#betting-controls').addClass('hidden');
                $('#game-board').removeClass('hidden').addClass('flex');
                startRound();
            }
        },
        playSelected: function() {
            if (currentTurnId !== 0 || selectedHandIndices.length === 0) return;
            playCards(0, [...selectedHandIndices]);
        },
        callLiar: function() {
            if (currentTurnId !== 0 || !lastPlay || lastPlay.playerId === 0) return;
            callLiar(0);
        },
        resetToBetting: function() {
            $('#result-screen').removeClass('flex').addClass('hidden');
            $('#betting-controls').removeClass('hidden');
            this.updateBalance();
        }
    };
})();

$(document).ready(() => LiarsGame.init());