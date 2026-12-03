// Fetches Aave V3 USDT/USDC borrow rates and BTC collateral settings, writes data.json.
import { writeFileSync } from 'node:fs';

const IDS = [1,42161,43114,8453,56,42220,100,59144,1088,10,137,534352,1868,146,324,9745,57073,5000,4326,196,143];
const Q = `query($ids:[ChainId!]!){ markets(request:{chainIds:$ids}){ name chain{name} reserves{ underlyingToken{symbol} isFrozen isPaused supplyInfo{ apy{value} canBeCollateral maxLTV{value} liquidationThreshold{value} } borrowInfo{ apy{value} borrowingState availableLiquidity{usd} } } } }`;

const r = await fetch('https://api.v3.aave.com/graphql', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ query: Q, variables: { ids: IDS } }),
});
if (!r.ok) throw new Error(`Aave API HTTP ${r.status}`);
const j = await r.json();
if (!j.data) throw new Error('Aave API error: ' + JSON.stringify(j.errors).slice(0, 500));

const stab = [], btc = [];
for (const m of j.data.markets) for (const rs of m.reserves) {
  const s = rs.underlyingToken.symbol, mm = m.name.replace('AaveV3', '');
  if (/^(usdt|usdc|usd₮0|usdt0|usd₮|usdc\.e)$/i.test(s) && rs.borrowInfo && rs.borrowInfo.borrowingState === 'ENABLED' && !rs.isFrozen && !rs.isPaused)
    stab.push({ m: mm, c: m.chain.name, t: /usdt|usd₮/i.test(s) ? 'USDT' : 'USDC', s,
      b: +(+rs.borrowInfo.apy.value * 100).toFixed(2), sp: +(+rs.supplyInfo.apy.value * 100).toFixed(2),
      liq: Math.round(+rs.borrowInfo.availableLiquidity.usd) });
  if (/btc/i.test(s) && rs.supplyInfo.canBeCollateral && !rs.isFrozen && !rs.isPaused && +rs.supplyInfo.maxLTV.value > 0)
    btc.push({ m: mm, s, ltv: +(+rs.supplyInfo.maxLTV.value * 100).toFixed(1), lt: +(+rs.supplyInfo.liquidationThreshold.value * 100).toFixed(1) });
}
if (!stab.length) throw new Error('No USDT/USDC markets returned');

writeFileSync('data.json', JSON.stringify({ at: new Date().toISOString(), stab, btc }) + '\n');
console.log(`Saved ${stab.length} stablecoin markets, ${btc.length} BTC collateral entries`);
