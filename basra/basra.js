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
                $('#bs-balance-display').text(parseInt(result.newBalance).toLocaleString());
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

const BasraGame = (function() {
    const SUITS = ['♠', '♥', '♦', '♣'];
    const RANKS = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
    
    let deck = [], floor = [];
    let pHand = [], ai1Hand = [], ai2Hand = [];
    let pCap = 0, ai1Cap = 0, ai2Cap = 0;
    let pScore = 0, ai1Score = 0, ai2Score = 0;
    let betAmount = 50;
    let turnIndex = 0; // 0: Player, 1: AI1, 2: AI2
    let lastCapturer = 0; 

    // Selection States
    let selectedHandIdx = null;
    let selectedFloorIndices = [];

    function initBG() {
        const container = $('#cards-container');
        for (let i = 0; i < 12; i++) {
            const suit = SUITS[i % 4];
            container.append(`<div class="float-wrapper" style="top:${i*8}%; animation-duration:${20+i}s; animation-delay:${i*-2}s"><div class="bg-card tumble-1" style="opacity:0.1"><span class="text-4xl opacity-20 ${(suit==='♥'||suit==='♦')?'text-red-600':'text-black'}">${suit}</span></div></div>`);
        }
    }

    function createDeck() {
        deck = [];
        for (let suit of SUITS) {
            for (let rank of RANKS) {
                let value = parseInt(rank);
                if (rank === 'A') value = 1;
                if (['J', 'Q', 'K'].includes(rank)) value = 15; // Arbitrary high value avoids sum matches
                deck.push({ suit, rank, value, id: suit+rank });
            }
        }
        for (let i = deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
    }

    function createCardDOM(card, isHidden = false, classes = "", index = null) {
        if (isHidden) return `<div class="playing-card card-enter"><div class="card-back"></div></div>`;
        const isRed = (card.suit === '♥' || card.suit === '♦');
        const dataAttr = index !== null ? `data-index="${index}"` : '';
        return `
            <div class="playing-card card-enter ${isRed ? 'red' : 'black'} ${classes}" ${dataAttr}>
                <div class="card-face ${isRed ? 'red' : 'black'}">
                    <div class="c-rank tl-rank">${card.rank}</div>
                    <div class="c-suit tl-suit">${card.suit}</div>
                    <div class="c-center">${card.suit}</div>
                    <div class="c-suit br-suit">${card.suit}</div>
                    <div class="c-rank br-rank">${card.rank}</div>
                </div>
            </div>`;
    }

    function updateUI() {
        $('#player-score').text(pScore); $('#player-cards-count').text(pCap);
        $('#ai1-score').text(ai1Score); $('#ai1-cards-count').text(ai1Cap);
        $('#ai2-score').text(ai2Score); $('#ai2-cards-count').text(ai2Cap);
        $('#deck-count').text(deck.length);

        // Render Floor
        const fArea = $('#floor-cards'); fArea.empty();
        floor.forEach((c, i) => {
            const isSel = selectedFloorIndices.includes(i) ? 'floor-selected' : '';
            const dom = $(createCardDOM(c, false, `selectable-card ${isSel}`, i));
            
            dom.on('click', function() {
                if (turnIndex !== 0) return;
                const idx = parseInt($(this).attr('data-index'));
                if (selectedFloorIndices.includes(idx)) {
                    selectedFloorIndices = selectedFloorIndices.filter(val => val !== idx);
                    $(this).removeClass('floor-selected');
                } else {
                    selectedFloorIndices.push(idx);
                    $(this).addClass('floor-selected');
                }
            });
            fArea.append(dom);
        });

        // Render Player Hand
        const pArea = $('#player-hand'); pArea.empty();
        pHand.forEach((c, i) => {
            const isSel = selectedHandIdx === i ? 'card-selected' : '';
            const dom = $(createCardDOM(c, false, `selectable-card ${isSel}`, i));
            
            dom.on('click', function() {
                if (turnIndex !== 0) return;
                selectedHandIdx = parseInt($(this).attr('data-index'));
                $('.card-selected').removeClass('card-selected');
                $(this).addClass('card-selected');
            });
            pArea.append(dom);
        });

        // Render AIs
        const ai1Area = $('#ai1-hand'); ai1Area.empty();
        ai1Hand.forEach(() => ai1Area.append(createCardDOM(null, true)));
        
        const ai2Area = $('#ai2-hand'); ai2Area.empty();
        ai2Hand.forEach(() => ai2Area.append(createCardDOM(null, true)));

        setTimeout(() => $('.card-enter').removeClass('card-enter'), 50);
    }

    function dealHands() {
        if (deck.length === 0) return endGame();
        
        for (let i=0; i<4; i++) {
            if (deck.length > 0) pHand.push(deck.pop());
            if (deck.length > 0) ai1Hand.push(deck.pop());
            if (deck.length > 0) ai2Hand.push(deck.pop());
        }
        selectedHandIdx = null;
        selectedFloorIndices = [];
        updateUI();
        nextTurn();
    }

    function nextTurn() {
        if (pHand.length === 0 && ai1Hand.length === 0 && ai2Hand.length === 0) {
            $('#confirm-play-btn').addClass('hidden');
            setTimeout(dealHands, 1000);
            return;
        }

        if (turnIndex === 0) {
            $('#confirm-play-btn').removeClass('hidden');
            showMessage("YOUR TURN", "text-green-400");
        } else {
            $('#confirm-play-btn').addClass('hidden');
            let currentTurn = turnIndex; // Secure reference 
            setTimeout(() => aiPlay(currentTurn), 1200);
        }
    }

    // --- Core Logic & Validation ---
    function isSweepCard(card) {
        return card && (card.rank === 'J' || (card.rank === '7' && card.suit === '♦'));
    }

    function isValidCaptureGroup(handCard, targetCards) {
        if (targetCards.length === 0) return true; // Allowed to just drop it
        if (isSweepCard(handCard)) return true; // Sweeps can take anything

        let remaining = [];
        for (let c of targetCards) {
            if (c.rank !== handCard.rank) remaining.push(c);
        }

        if (remaining.length === 0) return true;
        if (handCard.value > 10) return false; 

        return canPartitionIntoSums(remaining, handCard.value);
    }

    function canPartitionIntoSums(cards, target) {
        if (cards.length === 0) return true;
        let subsets = getSubsetsSummingTo(cards, target);
        if (subsets.length === 0) return false;

        for (let subset of subsets) {
            let leftover = cards.filter(c => !subset.includes(c));
            if (canPartitionIntoSums(leftover, target)) return true;
        }
        return false;
    }

    function getSubsetsSummingTo(cards, target) {
        let results = [];
        let total = 1 << cards.length;
        for (let i = 1; i < total; i++) {
            let sum = 0, subset = [];
            for (let j = 0; j < cards.length; j++) {
                if (i & (1 << j)) { sum += cards[j].value; subset.push(cards[j]); }
            }
            if (sum === target) results.push(subset);
        }
        return results;
    }

    function getBestCapture(handCard, currentFloor) {
        if (isSweepCard(handCard)) return [...currentFloor];

        let captured = [];
        let remaining = [...currentFloor];

        let exactMatches = remaining.filter(c => c.rank === handCard.rank);
        captured = captured.concat(exactMatches);
        remaining = remaining.filter(c => c.rank !== handCard.rank);

        if (handCard.value <= 10) {
            let foundSum = true;
            while(foundSum && remaining.length > 0) {
                foundSum = false;
                let subsets = getSubsetsSummingTo(remaining, handCard.value);
                if (subsets.length > 0) {
                    subsets.sort((a,b) => b.length - a.length);
                    let bestSubset = subsets[0];
                    captured = captured.concat(bestSubset);
                    remaining = remaining.filter(c => !bestSubset.includes(c));
                    foundSum = true;
                }
            }
        }
        return captured;
    }

    // --- Turn Execution ---
    function executePlay(playerIdx, playedCard, capturedCards) {
        if (isSweepCard(playedCard) && capturedCards.length > 0) {
            capturedCards = [...floor]; 
        }

        let newFloor = floor.filter(c => !capturedCards.includes(c));
        let isBasra = (floor.length > 0 && newFloor.length === 0 && capturedCards.length > 0);
        floor = newFloor;

        if (capturedCards.length > 0) {
            let totalTaken = capturedCards.length + 1;
            lastCapturer = playerIdx;
            
            if (playerIdx === 0) {
                pCap += totalTaken;
                if (isBasra) { pScore += 10; showMessage("BASRA! +10", "text-green-400"); }
            } else if (playerIdx === 1) {
                ai1Cap += totalTaken;
                if (isBasra) { ai1Score += 10; showMessage("COMP 1 BASRA!", "text-blue-400"); }
                else showMessage("Comp 1 Took Cards", "text-blue-400");
            } else {
                ai2Cap += totalTaken;
                if (isBasra) { ai2Score += 10; showMessage("COMP 2 BASRA!", "text-red-400"); }
                else showMessage("Comp 2 Took Cards", "text-red-400");
            }
        } else {
            floor.push(playedCard);
        }

        selectedHandIdx = null;
        selectedFloorIndices = [];
        updateUI();

        turnIndex = (turnIndex + 1) % 3;
        setTimeout(nextTurn, 1000);
    }

    function aiPlay(aiIndex) {
        try {
            let hand = aiIndex === 1 ? ai1Hand : ai2Hand;
            if (hand.length === 0) return;

            let bestIndex = 0;
            let bestCapture = [];
            
            for (let i = 0; i < hand.length; i++) {
                let caps = getBestCapture(hand[i], floor);
                if (caps.length > bestCapture.length) {
                    bestCapture = caps;
                    bestIndex = i;
                }
            }

            if (bestCapture.length === 0) {
                bestIndex = 0; let lowestVal = 99;
                for (let i = 0; i < hand.length; i++) {
                    if (!isSweepCard(hand[i]) && hand[i].value < lowestVal) {
                        lowestVal = hand[i].value; bestIndex = i;
                    }
                }
            }

            let playedCard = hand.splice(bestIndex, 1)[0];
            executePlay(aiIndex, playedCard, bestCapture);
        } catch (e) {
            console.error(e);
            let hand = aiIndex === 1 ? ai1Hand : ai2Hand;
            if (hand.length > 0) {
                let playedCard = hand.splice(0, 1)[0];
                executePlay(aiIndex, playedCard, []);
            }
        }
    }

    async function endGame() {
        if (floor.length > 0) {
            if (lastCapturer === 0) pCap += floor.length;
            else if (lastCapturer === 1) ai1Cap += floor.length;
            else ai2Cap += floor.length;
            floor = [];
        }

        let scores = [
            { id: 0, score: pScore, cards: pCap, name: "You" },
            { id: 1, score: ai1Score, cards: ai1Cap, name: "Comp 1" },
            { id: 2, score: ai2Score, cards: ai2Cap, name: "Comp 2" }
        ];

        scores.sort((a,b) => b.cards - a.cards);
        if (scores[0].cards > scores[1].cards) {
            scores[0].score += 30;
            $('#result-subtitle').text(`${scores[0].name} got the Most Cards bonus (+30)`);
        } else {
            $('#result-subtitle').text(`Tie on card count! No bonus awarded.`);
        }

        scores.sort((a,b) => b.score - a.score);

        $('#res-player-score').text(scores.find(s => s.id === 0).score);
        $('#res-ai1-score').text(scores.find(s => s.id === 1).score);
        $('#res-ai2-score').text(scores.find(s => s.id === 2).score);

        if (scores[0].id === 0) {
            $('#result-title').text("YOU WIN!").removeClass('text-red-500 text-gray-300').addClass('text-yellow-400');
            // إضافة المكسب للداتابيز (الرهان × 3) مع 100 XP
            await CasinoState.syncUpdate(betAmount * 3, 100); 
        } else {
            $('#result-title').text("YOU LOSE").removeClass('text-yellow-400 text-gray-300').addClass('text-red-500');
        }

        $('#game-board').addClass('hidden');
        $('#result-screen').removeClass('hidden').addClass('flex');
    }

    function showMessage(text, colorClass = 'text-yellow-400') {
        const msg = $('#action-message');
        msg.text(text).removeClass('text-yellow-400 text-red-500 text-blue-400 text-green-400').addClass(colorClass).addClass('msg-show');
        setTimeout(() => msg.removeClass('msg-show'), 2000);
    }

    return {
        init: async function() {
            CasinoState.applyTheme(); 
            
            // التأكد من تسجيل الدخول وتحديث الرصيد عند فتح اللعبة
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

            this.updateBalance(); initBG();
            setTimeout(() => $('#loading-screen').removeClass('active'), 800);
        },
        updateBalance: () => { $('#bs-balance-display').text(CasinoState.getBalance().toLocaleString()); },
        backToLobby: function() {
            $('#loading-screen').addClass('active');
            setTimeout(() => { window.location.href = '../index.html'; }, 1100);
        },
        setBet: function(amt) {
            betAmount = amt;
            $('#current-bet-display').text(amt);
        },
        startGame: async function() {
            if (CasinoState.getBalance() < betAmount) return alert("Not enough EGP!");
            
            // خصم الرهان من الداتابيز مباشرة
            const sync = await CasinoState.syncUpdate(-betAmount, 0);
            if (!sync.success) return alert(sync.message);
            
            pScore = 0; ai1Score = 0; ai2Score = 0;
            pCap = 0; ai1Cap = 0; ai2Cap = 0;
            floor = []; turnIndex = 0;
            
            $('#betting-controls').addClass('hidden');
            $('#game-board').removeClass('hidden').addClass('flex');
            
            createDeck();
            floor.push(deck.pop(), deck.pop(), deck.pop(), deck.pop());
            dealHands();
        },
        confirmPlay: function() {
            if (turnIndex !== 0) return;
            if (selectedHandIdx === null) return alert("Select a card from your hand first!");
            
            let playedCard = pHand[selectedHandIdx];
            let targetedCards = selectedFloorIndices.map(i => floor[i]);

            if (!isValidCaptureGroup(playedCard, targetedCards)) {
                return alert("Invalid capture! The selected cards do not match or sum up to your card.");
            }

            pHand.splice(selectedHandIdx, 1);
            
            // Defend against rapid-fire double clicks
            $('#confirm-play-btn').addClass('hidden'); 
            
            executePlay(0, playedCard, targetedCards);
        },
        resetToBetting: function() {
            $('#result-screen').removeClass('flex').addClass('hidden');
            $('#betting-controls').removeClass('hidden');
            this.updateBalance();
        }
    };
})();

$(document).ready(() => BasraGame.init());