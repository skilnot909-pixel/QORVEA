/* QORVEX XAUUSD analysis engine
 * Pure, deterministic candle analysis. Input candles must be CLOSED and sorted oldest-first.
 * This module never fetches prices and never creates demo/live signals from fabricated data.
 */
(() => {
  "use strict";
  const finite = (n) => Number.isFinite(Number(n));
  const validCandles = (rows, min = 60) =>
    Array.isArray(rows) && rows.length >= min && rows.every((c) =>
      c && ["open","high","low","close"].every(k => finite(c[k])) &&
      Number(c.high) >= Math.max(Number(c.open), Number(c.close), Number(c.low)) &&
      Number(c.low) <= Math.min(Number(c.open), Number(c.close), Number(c.high))
    );

  const ema = (values, period) => {
    if (values.length < period) return null;
    const alpha = 2 / (period + 1);
    let value = values.slice(0, period).reduce((a,b)=>a+b,0) / period;
    for (let i = period; i < values.length; i++) value = values[i] * alpha + value * (1-alpha);
    return value;
  };

  const atr = (candles, period = 14) => {
    if (candles.length < period + 1) return null;
    const trs = [];
    for (let i=1;i<candles.length;i++) {
      const c=candles[i], prev=candles[i-1].close;
      trs.push(Math.max(c.high-c.low, Math.abs(c.high-prev), Math.abs(c.low-prev)));
    }
    return trs.slice(-period).reduce((a,b)=>a+b,0)/period;
  };

  const pivots = (candles, wing = 2) => {
    const highs=[], lows=[];
    for (let i=wing;i<candles.length-wing;i++) {
      const c=candles[i];
      let high=true, low=true;
      for(let j=i-wing;j<=i+wing;j++) if(j!==i) {
        if(candles[j].high>=c.high) high=false;
        if(candles[j].low<=c.low) low=false;
      }
      if(high) highs.push({index:i,price:c.high});
      if(low) lows.push({index:i,price:c.low});
    }
    return {highs,lows};
  };

  const trendOf = (candles) => {
    const closes=candles.map(c=>Number(c.close));
    const fast=ema(closes,20), slow=ema(closes,50), last=closes.at(-1);
    if(fast===null || slow===null) return "UNKNOWN";
    if(fast>slow && last>fast) return "UP";
    if(fast<slow && last<fast) return "DOWN";
    return "SIDEWAYS";
  };

  const near = (price, level, tolerance) => Math.abs(price-level)<=tolerance;
  const reversal = (c, previous, direction, averageRange) => {
    const range=c.high-c.low, body=Math.abs(c.close-c.open);
    if(range<=0 || body < averageRange*0.35) return false;
    const lower=Math.min(c.open,c.close)-c.low;
    const upper=c.high-Math.max(c.open,c.close);
    if(direction==="BUY") return c.close>c.open && lower>=body*1.15 && c.close>=c.low+range*0.65;
    return c.close<c.open && upper>=body*1.15 && c.close<=c.low+range*0.35;
  };

  const breakoutState = (c, level, direction, averageRange) => {
    const body=Math.abs(c.close-c.open);
    if(direction==="BUY") {
      if(c.high>level && c.close<=level) return "FALSE_BREAKOUT";
      if(c.close>level && c.close>c.open && body>=averageRange*0.8) return "STRONG_BREAKOUT";
    } else {
      if(c.low<level && c.close>=level) return "FALSE_BREAKOUT";
      if(c.close<level && c.close<c.open && body>=averageRange*0.8) return "STRONG_BREAKOUT";
    }
    return "NONE";
  };

  function analyze(input) {
    const cfg={minTargetUsd:10, proximityAtr:0.45, ...(input?.config||{})};
    const h4=input?.h4, m30=input?.m30;
    if(!validCandles(h4,60) || !validCandles(m30,60))
      return {status:"INSUFFICIENT_DATA",message:"يلزم 60 شمعة مغلقة وصحيحة على H4 وM30 على الأقل."};

    const trend=trendOf(h4), vol=atr(m30), h4Levels=pivots(h4), swings=pivots(m30);
    if(!vol || vol<=0) return {status:"INSUFFICIENT_DATA",message:"تعذر حساب متوسط حركة M30."};

    const last=m30.at(-1), prev=m30.at(-2);
    const lastHigh=swings.highs.at(-1), lastLow=swings.lows.at(-1);
    const recentHigh=lastHigh?.price ?? Math.max(...m30.slice(-20,-1).map(c=>c.high));
    const recentLow=lastLow?.price ?? Math.min(...m30.slice(-20,-1).map(c=>c.low));
    const bodyAvg=m30.slice(-15,-1).reduce((s,c)=>s+(c.high-c.low),0)/14;
    const manual=(Array.isArray(input.keyLevels)?input.keyLevels:[]).filter(finite).map(Number);
    const support=[recentLow,...manual].filter(x=>x<=last.close).sort((a,b)=>b-a)[0];
    const resistance=[recentHigh,...manual].filter(x=>x>=last.close).sort((a,b)=>a-b)[0];
    const buyBreak=breakoutState(last,resistance,"BUY",bodyAvg);
    const sellBreak=breakoutState(last,support,"SELL",bodyAvg);

    const buyNear=support!==undefined && near(last.low,support,vol*cfg.proximityAtr);
    const sellNear=resistance!==undefined && near(last.high,resistance,vol*cfg.proximityAtr);
    const buyConfirm=reversal(last,prev,"BUY",bodyAvg);
    const sellConfirm=reversal(last,prev,"SELL",bodyAvg);

    let direction=null, reason=[];
    if(trend==="UP" && buyNear && buyConfirm && buyBreak!=="FALSE_BREAKOUT") {
      direction="BUY"; reason.push("اتجاه H4 صاعد","ارتداد M30 صاعد قرب دعم");
      if(buyBreak==="STRONG_BREAKOUT") reason.push("اختراق صاعد قوي مؤكد بالإغلاق");
    } else if(trend==="DOWN" && sellNear && sellConfirm && sellBreak!=="FALSE_BREAKOUT") {
      direction="SELL"; reason.push("اتجاه H4 هابط","ارتداد M30 هابط قرب مقاومة");
      if(sellBreak==="STRONG_BREAKOUT") reason.push("اختراق هابط قوي مؤكد بالإغلاق");
    }
    if(buyBreak==="FALSE_BREAKOUT" || sellBreak==="FALSE_BREAKOUT")
      return {status:"NO_TRADE",trend,breakout:"FALSE_BREAKOUT",message:"رُصد اختراق كاذب؛ لا توجد إشارة دخول.",lastClosedAt:last.time??null};
    if(!direction)
      return {status:"NO_TRADE",trend,breakout:buyBreak==="STRONG_BREAKOUT"||sellBreak==="STRONG_BREAKOUT"?"STRONG_BREAKOUT":"NONE",message:"شروط الاتجاه والموقع وشمعة التأكيد لم تجتمع. لا توجد إشارة.",lastClosedAt:last.time??null};

    const entry=Number(last.close), buffer=vol*0.3;
    const stop=direction==="BUY" ? Math.min(recentLow,last.low)-buffer : Math.max(recentHigh,last.high)+buffer;
    const nearestTarget=direction==="BUY" ? recentHigh : recentLow;
    const minimumTarget=direction==="BUY" ? entry+Number(cfg.minTargetUsd) : entry-Number(cfg.minTargetUsd);
    const target=direction==="BUY" ? Math.max(nearestTarget,minimumTarget) : Math.min(nearestTarget,minimumTarget);
    if((direction==="BUY" && stop>=entry) || (direction==="SELL" && stop<=entry))
      return {status:"NO_TRADE",trend,message:"وقف الخسارة غير صالح؛ تم إلغاء الإشارة."};

    return {
      status:"CANDIDATE",symbol:"XAUUSD",direction,timeframe:"M30",higherTimeframe:"H4",
      entry,stopLoss:Number(stop.toFixed(2)),takeProfit:Number(target.toFixed(2)),
      targetDistanceUsd:Number(Math.abs(target-entry).toFixed(2)),trend,
      qualityChecks:reason,manualLevelsUsed:manual.length>0,
      note:"إشارة مرشحة للاختبار فقط؛ لا تُرسل للمشتركين قبل الاختبار التاريخي والتحقق من بيانات الوسيط.",
      lastClosedAt:last.time??null
    };
  }

  window.QORVEX_ENGINE=Object.freeze({analyze,version:"0.1.0",trendOf,atr,pivots});
})();
