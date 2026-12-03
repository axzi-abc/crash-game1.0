// Crash distribution: P(M >= x) ~= (1 - edge) / x.
export const HOUSE_EDGE=0.03, MAX_MULTIPLIER=10000;
export function crashPoint(random=Math.random,edge=HOUSE_EDGE){const r=Math.min(1-Number.EPSILON,Math.max(0,random()));const raw=(1-edge)/(1-r);return Math.min(MAX_MULTIPLIER,Math.max(1,Math.floor(raw*100)/100));}
export function multiplierAt(elapsedMs,growthRate=0.000075){return Math.max(1,Math.exp(Math.max(0,elapsedMs)*growthRate));}
export function payoutCents(stakeCents,multiplier){return Math.floor(stakeCents*Math.floor(multiplier*100)/100);}
export function formatCoins(cents){return (cents/100).toLocaleString("ru-RU",{minimumFractionDigits:2,maximumFractionDigits:2});}
export function probabilityToReach(multiplier,edge=HOUSE_EDGE){return multiplier<=1?1-edge:Math.min(1,(1-edge)/multiplier);}
