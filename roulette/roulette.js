// =========================================================================
// CASINO STATE MANAGER (FULL-STACK VERSION)
// =========================================================================
const CasinoState = {
    balance: 0,
    xp: 0,

    // جلب الرصيد الحالي من الكاش
    getBalance: () => parseInt(localStorage.getItem('casino_global_balance')) || 0,

    // المزامنة مع الداتابيز (نفس المنطق اللي استخدمناه في Liar's Bar)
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
                this.balance = parseInt(result.newBalance);
                this.xp = parseInt(result.newXP);
                localStorage.setItem('casino_global_balance', this.balance);
                localStorage.setItem('casino_global_xp', this.xp);
                return { success: true, balance: this.balance };
            }
            return { success: false, message: result.message };
        } catch (error) {
            console.error("DB Sync Error:", error);
            return { success: false, message: "Connection Error" };
        }
    },

    applyTheme: () => {
        if(localStorage.getItem('casino_manual_theme') === 'true') {
            document.body.classList.toggle('theme-gold');
            document.body.classList.remove('bg-[#0b3d18]');
        }
    }
};

const R_Game = (function() {
    const NUMBERS=[0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
    const RED_NUMS=new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);
    const BLACK_NUMS=new Set([2,4,6,8,10,11,13,15,17,20,22,24,26,28,29,31,33,35]);
    const TOTAL=NUMBERS.length, SLICE=(2*Math.PI)/TOTAL;
    
    let selectedChip=50, bets={}, spinning=false, wheelAngle=0, history=[];
    let canvas, ctx, S, CX, CY, R, INNER, lastBallAngle = null;

    function updateBalanceUI() {
        document.getElementById('r-balance-display').textContent = CasinoState.getBalance().toLocaleString();
    }

    // تعديل الـ Init عشان يسحب بيانات السيرفر أول ما الصفحة تفتح
    async function init() {
        CasinoState.applyTheme();
        
        try {
            const response = await fetch('../auth/check_session.php');
            const data = await response.json();
            if (data.isLoggedIn) {
                localStorage.setItem('casino_global_balance', data.user.balance);
                localStorage.setItem('casino_global_xp', data.user.xp);
            }
        } catch(e) { console.error("Auth check failed"); }

        updateBalanceUI();
        canvas = document.getElementById('wheel-canvas'); ctx = canvas.getContext('2d');
        S=300; CX=S/2; CY=S/2; R=S/2-2; INNER=R*0.68;
        drawWheel(0, null); buildTable();
    }

    function segColor(n){ return n===0?'#0d5c30':RED_NUMS.has(n)?'#c0392b':'#111'; }

    function drawWheel(angle, ballAngle){
        ctx.clearRect(0,0,S,S);
        for(let i=0;i<TOTAL;i++){
            const a0=angle+i*SLICE-Math.PI/2, a1=a0+SLICE, mid=(a0+a1)/2;
            ctx.beginPath(); ctx.moveTo(CX,CY); ctx.arc(CX,CY,R-2,a0,a1); ctx.closePath();
            ctx.fillStyle=segColor(NUMBERS[i]); ctx.fill(); ctx.strokeStyle='rgba(201,168,76,0.35)'; ctx.lineWidth=0.8; ctx.stroke();
            const tx=CX+(R-20)*Math.cos(mid), ty=CY+(R-20)*Math.sin(mid);
            ctx.save(); ctx.translate(tx,ty); ctx.rotate(mid+Math.PI/2);
            ctx.font='bold 8.5px Cinzel,serif'; ctx.fillStyle='#fff'; ctx.textAlign='center'; ctx.textBaseline='middle';
            ctx.fillText(NUMBERS[i],0,0); ctx.restore();
        }
        for(let i=0;i<TOTAL;i++){
            const a=angle+i*SLICE-Math.PI/2; ctx.beginPath(); ctx.moveTo(CX+INNER*Math.cos(a),CY+INNER*Math.sin(a));
            ctx.lineTo(CX+(R-1)*Math.cos(a),CY+(R-1)*Math.sin(a)); ctx.strokeStyle='rgba(201,168,76,0.4)'; ctx.lineWidth=1; ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(CX,CY,INNER,0,2*Math.PI); ctx.fillStyle='#0d0600'; ctx.fill(); ctx.strokeStyle='#c9a84c'; ctx.lineWidth=2; ctx.stroke();
        const g=ctx.createRadialGradient(CX-4,CY-4,2,CX,CY,16); g.addColorStop(0,'#e8c86e'); g.addColorStop(1,'#6b4a10');
        ctx.beginPath(); ctx.arc(CX,CY,16,0,2*Math.PI); ctx.fillStyle=g; ctx.fill();

        if (ballAngle !== undefined && ballAngle !== null) {
            ctx.save();
            ctx.beginPath();
            const ballRadius = INNER + 14; 
            ctx.arc(CX + ballRadius * Math.cos(ballAngle), CY + ballRadius * Math.sin(ballAngle), 6, 0, 2 * Math.PI);
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = 'rgba(0,0,0,0.8)';
            ctx.shadowBlur = 4;
            ctx.shadowOffsetX = 2;
            ctx.shadowOffsetY = 2;
            ctx.fill();
            ctx.restore();
        }
    }

    function buildTable(){
        const grid=document.getElementById('number-grid'); grid.classList.add('grid', 'grid-cols-[70px_repeat(12,1fr)_60px]', 'gap-1');
        const layout=[ [3,6,9,12,15,18,21,24,27,30,33,36], [2,5,8,11,14,17,20,23,26,29,32,35], [1,4,7,10,13,16,19,22,25,28,31,34] ];
        const zero=document.createElement('div'); zero.className='num-cell zero-cell col-span-1 row-span-3'; zero.innerHTML='0'; zero.dataset.key='num-0'; zero.onclick=()=>placeBet('num-0',zero); grid.appendChild(zero);
        layout.forEach((row,ri)=>{ row.forEach(n=>{ const c=document.createElement('div'); c.className='num-cell '+(RED_NUMS.has(n)?'red-cell':'black-cell'); c.innerHTML=n; c.dataset.key='num-'+n; c.onclick=()=>placeBet('num-'+n,c); grid.appendChild(c); }); const col=document.createElement('div'); col.className='outside-cell text-[11px]'; col.innerHTML='2:1'; const ck='col-'+(3-ri); col.dataset.key=ck; col.onclick=()=>placeBet(ck,col); grid.appendChild(col); });
        const dr=document.getElementById('dozen-row'); [['1st 12','dozen-1'],['2nd 12','dozen-2'],['3rd 12','dozen-3']].forEach(([lbl,k])=>{ const d=document.createElement('div'); d.className='outside-cell'; d.textContent=lbl; d.dataset.key=k; d.onclick=()=>placeBet(k,d); dr.appendChild(d); });
        const or=document.getElementById('outside-row'); [['1 – 18','low',null],['EVEN','even',null],['RED','color-red','red-bet'], ['BLACK','color-black','black-bet'],['ODD','odd',null],['19 – 36','high',null]].forEach(([lbl,k,ex])=>{ const d=document.createElement('div'); d.className='outside-cell'+(ex?' '+ex:''); d.textContent=lbl; d.dataset.key=k; d.onclick=()=>placeBet(k,d); or.appendChild(d); });
    }

    // تعديل الرهان: هنخليه يخصم "محلياً" فقط أثناء الاختيار
    function placeBet(key,el){ 
        if(spinning) return; 
        let currentTotal = Object.values(bets).reduce((a,b)=>a+b,0);
        if(CasinoState.getBalance() >= currentTotal + selectedChip) { 
            bets[key]=(bets[key]||0)+selectedChip; 
            refreshChips(); 
            updateRUI(); 
            // تحديث الواجهة بالرقم المتوقع
            let tempBal = CasinoState.getBalance() - (currentTotal + selectedChip);
            document.getElementById('r-balance-display').textContent = tempBal.toLocaleString();
        } else { showMsg('Not enough EGP!','text-red-500'); } 
    }

    function refreshChips(){ document.querySelectorAll('.bet-chip').forEach(e=>e.remove()); for(const [key,amt] of Object.entries(bets)){ const el=document.querySelector(`[data-key="${key}"]`); if(!el) continue; const c=document.createElement('div'); c.className='bet-chip'; c.textContent=amt>=1000?(amt/1000).toFixed(amt%1000?1:0)+'k':amt; el.appendChild(c); } }
    function updateRUI(){ document.getElementById('r-bet-total').textContent=Object.values(bets).reduce((a,b)=>a+b,0).toLocaleString() + ' EGP'; }
    function showMsg(html,cls='text-yellow-100'){ const el=document.getElementById('r-win-message'); el.innerHTML=`<span class="${cls}">${html}</span>`; }

    return {
        init,
        selectChip: function(val,el) { selectedChip=val; document.querySelectorAll('#r-chip-selector .chip').forEach(c=>c.classList.remove('selected')); el.classList.add('selected'); },
        clearBets: function() { if(spinning) return; bets={}; refreshChips(); updateRUI(); updateBalanceUI(); },
        
        // تعديل الـ Spin عشان يخصم من الداتابيز مرة واحدة
        spin: async function() {
            let totalToDeduct = Object.values(bets).reduce((a,b)=>a+b,0);
            if(spinning || !totalToDeduct) return;

            spinning=true; 
            document.getElementById('r-spin-btn').disabled=true; 
            showMsg('Good Luck...', 'text-yellow-400');

            // المزامنة مع الداتابيز لخصم إجمالي الرهان
            const sync = await CasinoState.syncUpdate(-totalToDeduct, 0);
            if(!sync.success) {
                spinning = false;
                document.getElementById('r-spin-btn').disabled=false;
                showMsg(sync.message, 'text-red-500');
                updateBalanceUI();
                return;
            }
            
            updateBalanceUI(); // تحديث الرقم الحقيقي بعد الخصم

            const ri=Math.floor(Math.random()*TOTAL), rn=NUMBERS[ri];
            const startWheelAngle = wheelAngle;
            const totalWheelRot = Math.PI * 2 * 4; 
            const finalWheelAngle = startWheelAngle + totalWheelRot;
            const finalBallAngle = finalWheelAngle + ri * SLICE - Math.PI/2 + SLICE/2;
            const totalBallRot = -(Math.PI * 2 * 6); 
            const initialBallAngle = finalBallAngle - totalBallRot;

            const dur=4500, t0=performance.now();

            function frame(now){
                const t=Math.min((now-t0)/dur,1), decel=1-Math.pow(1-t,3);
                wheelAngle = startWheelAngle + totalWheelRot * decel;
                lastBallAngle = initialBallAngle + totalBallRot * decel;
                drawWheel(wheelAngle, lastBallAngle);
                if(t<1) requestAnimationFrame(frame); else { R_Game.finishSpin(rn); }
            }
            requestAnimationFrame(frame);
        },

        finishSpin: async function(num) {
            spinning=false; 
            document.getElementById('r-spin-btn').disabled=false;
            const colCls = num===0 ? 'text-green-400' : RED_NUMS.has(num) ? 'text-red-500' : 'text-gray-200';
            const rd=document.getElementById('r-result-display'); 
            rd.innerHTML=`<span class="${colCls}">${num}</span>`;
            
            history.unshift(num); 
            if(history.length>15) history.pop(); 
            document.getElementById('r-history').innerHTML=history.map(n=>`<div class="h-dot ${n===0?'green':RED_NUMS.has(n)?'red':'black'}">${n}</div>`).join('');
            
            let wins=0;
            for(const [k,amt] of Object.entries(bets)){
                let p=0;
                if(k.startsWith('num-')) p=parseInt(k.slice(4))===num?35:0; 
                else if(k.startsWith('col-')){ const c=parseInt(k.slice(4)); p=num&&num%3===(c===3?0:c)?2:0; } 
                else if(k.startsWith('dozen-')){ const d=parseInt(k.slice(6)); p=num&&num>=(d-1)*12+1&&num<=d*12?2:0; }
                else if(k==='low') p=(num>=1&&num<=18)?1:0; 
                else if(k==='high') p=(num>=19&&num<=36)?1:0; 
                else if(k==='even') p=(num&&num%2===0)?1:0; 
                else if(k==='odd') p=(num&&num%2===1)?1:0; 
                else if(k==='color-red') p=RED_NUMS.has(num)?1:0; 
                else if(k==='color-black') p=BLACK_NUMS.has(num)?1:0;
                if(p>0) wins+=amt*p+amt;
            }

            // لو فيه مكسب، بنبعته للداتابيز مع XP
            if(wins>0) { 
                await CasinoState.syncUpdate(wins, 50); 
                updateBalanceUI(); 
            }

            document.getElementById('r-last-win').textContent=wins.toLocaleString()+' EGP';
            document.getElementById('r-last-win').className = wins>0 ? 'stat-val text-green-400' : 'stat-val text-red-400';
            showMsg(wins>0?`🎉 You won <span class="text-green-400">${wins.toLocaleString()} EGP</span>!`:'Better luck next time!', wins>0?'text-yellow-100':'text-gray-400');
            
            bets={}; 
            refreshChips(); 
            updateRUI();
        }
    };
})();

$(document).ready(function() {
    R_Game.init();
});