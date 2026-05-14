// =========================================================================
// CASINO STATE MANAGER (FULL-STACK VERSION)
// =========================================================================
const CasinoState = {
    getBalance: () => parseInt(localStorage.getItem('casino_global_balance')) || 0,
    
    // دالة المزامنة مع الداتابيز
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
                $('#bj-balance-display').text(parseInt(result.newBalance).toLocaleString());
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

const BJ_Game = (function() {
    const SUITS = ['♠', '♥', '♦', '♣'];
    const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
    
    let deck = [];
    let playerHands = []; 
    let currentHandIdx = 0;
    let dealerHand = [];
    let baseBetAmount = 50;
    let gameState = 'betting'; 

    function initBackground() {
        const container = $('#cards-container');
        for (let i = 0; i < 12; i++) {
            const suit = SUITS[i % 4];
            container.append(`<div class="float-wrapper" style="top: ${i * 8}%; animation-duration: ${20 + i}s; animation-delay: ${i * -2}s"><div class="bg-card tumble-1" style="opacity: 0.1"><span class="text-4xl opacity-20 ${(suit === '♥' || suit === '♦') ? 'text-red-600' : 'text-black'}">${suit}</span></div></div>`);
        }
    }

    function createDeck() {
        deck = [];
        for (let i = 0; i < 4; i++) { 
            for (let suit of SUITS) {
                for (let rank of RANKS) {
                    let value = parseInt(rank);
                    if (['J', 'Q', 'K'].includes(rank)) value = 10;
                    if (rank === 'A') value = 11;
                    deck.push({ suit, rank, value });
                }
            }
        }
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
    }

    function calcHand(handArray) {
        let sum = 0, aces = 0;
        for (let c of handArray) { sum += c.value; if (c.rank === 'A') aces++; }
        while (sum > 21 && aces > 0) { sum -= 10; aces--; }
        return sum;
    }

    function createCardDOM(card, hidden = false, index = 0) {
        const isRed = (card.suit === '♥' || card.suit === '♦');
        const offset = index * 25; 
        if (hidden) return `<div class="playing-card card-enter" id="hidden-card" style="left: ${offset}px;"><div class="card-back"></div></div>`;
        return `
            <div class="playing-card card-enter ${isRed ? 'red' : 'black'}" style="left: ${offset}px;">
                <div class="card-face ${isRed ? 'red' : 'black'}">
                    <div class="c-rank tl-rank">${card.rank}</div>
                    <div class="c-suit tl-suit">${card.suit}</div>
                    <div class="c-center">${card.suit}</div>
                    <div class="c-suit br-suit">${card.suit}</div>
                    <div class="c-rank br-rank">${card.rank}</div>
                </div>
            </div>`;
    }

    function renderHands(hideDealerCard = true) {
        const dArea = $('#dealer-cards');
        dArea.empty();
        dealerHand.forEach((c, i) => {
            const html = $(createCardDOM(c, (i === 1 && hideDealerCard), i));
            dArea.append(html);
            setTimeout(() => html.removeClass('card-enter'), 50);
        });
        
        if (hideDealerCard) $('#dealer-score').text(dealerHand[0].value).removeClass('hidden');
        else $('#dealer-score').text(calcHand(dealerHand));

        const pContainer = $('#player-hands-container');
        pContainer.empty();

        playerHands.forEach((hand, hIdx) => {
            hand.score = calcHand(hand.cards);
            let activeClass = (hIdx === currentHandIdx && gameState === 'playing') ? 'active-hand' : (gameState === 'playing' ? 'inactive-hand' : '');
            
            let handHTML = $(`
                <div class="hand-wrapper flex flex-col items-center ${activeClass}">
                    <div class="card-area h-[120px] mb-2" id="phand-${hIdx}" style="width: ${85 + (hand.cards.length-1)*25}px;"></div>
                    <div class="flex items-center gap-2 mt-4">
                        <span class="text-xs text-gray-400">Bet: ${hand.bet}</span>
                        <span class="score-badge">${hand.status === 'busted' ? 'BUST' : hand.status === 'surrendered' ? 'SURRENDER' : hand.score}</span>
                    </div>
                </div>
            `);
            
            pContainer.append(handHTML);
            
            hand.cards.forEach((c, i) => {
                const cHTML = $(createCardDOM(c, false, i));
                $(`#phand-${hIdx}`).append(cHTML);
                setTimeout(() => cHTML.removeClass('card-enter'), 50);
            });
        });

        updateAdvancedButtons();
    }

    function updateAdvancedButtons() {
        if (gameState !== 'playing') return;
        const hand = playerHands[currentHandIdx];
        const canAdvanced = hand.cards.length === 2;
        const canSplit = canAdvanced && (hand.cards[0].value === hand.cards[1].value); 
        const hasFunds = CasinoState.getBalance() >= hand.bet;

        $('#double-btn').prop('disabled', !canAdvanced || !hasFunds);
        $('#split-btn').prop('disabled', !canSplit || !hasFunds);
        $('#surrender-btn').prop('disabled', !canAdvanced);
    }

    function showMessage(text, type) {
        const msg = $('#game-message');
        msg.text(text).removeClass('msg-win msg-lose msg-push').addClass(`msg-${type} msg-show`);
        setTimeout(() => msg.removeClass('msg-show'), 2500);
    }

    function moveToNextHand() {
        currentHandIdx++;
        if (currentHandIdx >= playerHands.length) {
            playDealerTurn();
        } else {
            renderHands(); 
        }
    }

    function playDealerTurn() {
        gameState = 'dealerTurn';
        $('#action-controls').addClass('hidden');
        renderHands(false);

        const allDead = playerHands.every(h => h.status === 'busted' || h.status === 'surrendered' || h.status === 'blackjack');
        if (allDead) {
            setTimeout(settleAllBets, 1000);
            return;
        }

        const drawDealer = () => {
            if (calcHand(dealerHand) < 17) {
                dealerHand.push(deck.pop());
                renderHands(false);
                setTimeout(drawDealer, 800);
            } else {
                setTimeout(settleAllBets, 1000);
            }
        };
        setTimeout(drawDealer, 800);
    }

    async function settleAllBets() {
        gameState = 'betting';
        $('#betting-controls').removeClass('hidden');
        
        const dVal = calcHand(dealerHand);
        let totalWin = 0;
        let totalXP = 0;
        let finalMsg = "";

        playerHands.forEach((hand) => {
            if (hand.status === 'busted' || hand.status === 'surrendered') return;

            if (hand.status === 'blackjack') {
                totalWin += hand.bet + (hand.bet * 1.5);
                totalXP += 50;
                finalMsg = "BLACKJACK!";
            } else if (dVal > 21 || hand.score > dVal) {
                totalWin += hand.bet * 2;
                totalXP += 30;
                finalMsg = "YOU WIN!";
            } else if (hand.score === dVal) {
                totalWin += hand.bet; // Push
                finalMsg = "PUSH";
            } else {
                finalMsg = "DEALER WINS";
            }
        });

        if (totalWin > 0) {
            await CasinoState.syncUpdate(totalWin, totalXP);
        }
        
        if (playerHands.length > 1) showMessage(`Total Payout: ${totalWin} EGP`, totalWin > 0 ? 'win' : 'lose');
        else showMessage(finalMsg, totalWin > baseBetAmount ? 'win' : (totalWin === baseBetAmount ? 'push' : 'lose'));
    }

    return {
        init: async function() {
            CasinoState.applyTheme(); 
            
            // جلب بيانات السيرفر
            try {
                const response = await fetch('../auth/check_session.php');
                const data = await response.json();
                if (data.isLoggedIn) {
                    localStorage.setItem('casino_global_balance', data.user.balance);
                    localStorage.setItem('casino_global_xp', data.user.xp);
                } else {
                    alert("Please login first!");
                    window.location.href = '../login/login.html';
                    return;
                }
            } catch(e) { console.error("Auth check failed"); }

            this.updateBalance(); 
            initBackground(); 
            createDeck();
            setTimeout(() => $('#loading-screen').removeClass('active'), 800);
        },
        updateBalance: () => { $('#bj-balance-display').text(CasinoState.getBalance().toLocaleString()); },
        backToLobby: function() {
            $('#loading-screen').addClass('active');
            setTimeout(() => { window.location.href = '../index.html'; }, 1100);
        },
        setBet: function(amt) {
            if (gameState !== 'betting') return;
            baseBetAmount = amt;
            $('#current-bet-display').text(amt);
        },

        deal: async function() {
            if (CasinoState.getBalance() < baseBetAmount) return alert("Not enough EGP!");
            
            // الخصم الحقيقي من الداتابيز
            const sync = await CasinoState.syncUpdate(-baseBetAmount, 0);
            if (!sync.success) return alert(sync.message);
            
            gameState = 'playing';
            $('#betting-controls').addClass('hidden');
            $('#action-controls').removeClass('hidden');
            $('#game-message').removeClass('msg-show');

            if (deck.length < 30) createDeck(); 
            
            currentHandIdx = 0;
            playerHands = [{ cards: [deck.pop(), deck.pop()], bet: baseBetAmount, status: 'active', score: 0 }];
            dealerHand = [deck.pop(), deck.pop()];

            if (calcHand(playerHands[0].cards) === 21) {
                playerHands[0].status = 'blackjack';
                renderHands(false);
                const dVal = calcHand(dealerHand);
                if (dVal === 21) {
                    playerHands[0].status = 'push';
                }
                settleAllBets();
            } else {
                renderHands(true);
            }
        },

        hit: function() {
            if (gameState !== 'playing') return;
            const hand = playerHands[currentHandIdx];
            hand.cards.push(deck.pop());
            
            if (calcHand(hand.cards) > 21) {
                hand.status = 'busted';
                moveToNextHand();
            } else {
                renderHands(true);
            }
        },

        stand: function() {
            if (gameState !== 'playing') return;
            playerHands[currentHandIdx].status = 'stood';
            moveToNextHand();
        },

        doubleDown: async function() {
            if (gameState !== 'playing') return;
            const hand = playerHands[currentHandIdx];
            
            // خصم الرهان الإضافي من الداتابيز
            const sync = await CasinoState.syncUpdate(-hand.bet, 0);
            if (!sync.success) return alert("Failed to deduct funds for Double Down.");
            
            hand.bet *= 2;
            hand.cards.push(deck.pop());
            
            if (calcHand(hand.cards) > 21) hand.status = 'busted';
            else hand.status = 'stood'; 
            
            moveToNextHand();
        },

        split: async function() {
            if (gameState !== 'playing') return;
            const hand = playerHands[currentHandIdx];
            
            // خصم الرهان الإضافي للإيد الجديدة من الداتابيز
            const sync = await CasinoState.syncUpdate(-hand.bet, 0);
            if (!sync.success) return alert("Failed to deduct funds for Split.");
            
            const newHand = { cards: [hand.cards.pop()], bet: hand.bet, status: 'active', score: 0 };
            playerHands.splice(currentHandIdx + 1, 0, newHand); 
            
            hand.cards.push(deck.pop());
            newHand.cards.push(deck.pop());

            renderHands(true);
        },

        surrender: async function() {
            if (gameState !== 'playing') return;
            const hand = playerHands[currentHandIdx];
            
            // استرجاع نص الرهان لأننا خصمناه كله في الـ Deal
            await CasinoState.syncUpdate(hand.bet / 2, 0); 
            
            hand.status = 'surrendered';
            moveToNextHand();
        }
    };
})();

$(document).ready(() => BJ_Game.init());