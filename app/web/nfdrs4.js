/*
 * Browser port of the NFDRS4 calculator path used by FireFamilyPlus 5.
 * Equations and fuel-model parameters are ported from the public-domain
 * USFS RMRS implementation: firelab/NFDRS4, lib/NFDRS4/src/nfdrs4.cpp.
 *
 * This is the instantaneous calculator (user supplies fuel moistures). It is
 * intentionally separate from the stateful Nelson/GSI weather time-series
 * model used to derive those moistures from observations.
 */
'use strict';

const NFDRS4Calculator = (() => {
  const CTA = 0.0459137;
  const SG = { SG1: 2000, SG10: 109, SG100: 30, SG1000: 8, SGWOOD: 1500, SGHERB: 2000, HD: 8000 };
  const MODELS = {
    V: { description: 'Grass', L1: .1, L10: 0, L100: 0, L1000: 0, LWOOD: 0, LHERB: 1, DEPTH: 1, MXD: 15, SCM: 108, LDROUGHT: 0, WNDFC: .6 },
    W: { description: 'Grass-Shrub', L1: .5, L10: .5, L100: 0, L1000: 0, LWOOD: 1, LHERB: .6, DEPTH: 1.5, MXD: 15, SCM: 62, LDROUGHT: 1, WNDFC: .4 },
    X: { description: 'Brush', L1: 4.5, L10: 2.45, L100: 0, L1000: 0, LWOOD: 7, LHERB: 1.55, DEPTH: 4.4, MXD: 25, SCM: 104, LDROUGHT: 2.5, WNDFC: .4 },
    Y: { description: 'Timber', L1: 2.5, L10: 2.2, L100: 3.6, L1000: 10.16, LWOOD: 0, LHERB: 0, DEPTH: .6, MXD: 25, SCM: 5, LDROUGHT: 5, WNDFC: .2 },
    Z: { description: 'Slash/Blowdown', L1: 4.5, L10: 4.25, L100: 4, L1000: 4, LWOOD: 0, LHERB: 0, DEPTH: 1, MXD: 25, SCM: 19, LDROUGHT: 7, WNDFC: .4 }
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function calculate(input) {
    const modelKey = String(input.fuelModel || '').toUpperCase();
    const base = MODELS[modelKey];
    if (!base) throw Error('Fuel model must be V, W, X, Y, or Z.');
    const p = { ...SG, ...base };
    const required = ['wind', 'slopeClass', 'fm1', 'fm10', 'fm100', 'fm1000', 'herbFM', 'woodyFM', 'fuelTempC', 'gsi', 'maxGSI', 'greenupThreshold', 'kbdi'];
    const v = Object.fromEntries(required.map(k => [k, Number(input[k])]));
    if (required.some(k => !Number.isFinite(v[k]))) throw Error('All calculator inputs must be numeric.');
    if (v.wind < 0 || v.wind > 99) throw Error('Wind speed must be between 0 and 99 mph.');
    if (!Number.isInteger(v.slopeClass) || v.slopeClass < 1 || v.slopeClass > 5) throw Error('Slope class must be 1 through 5.');
    for (const k of ['fm1', 'fm10', 'fm100', 'fm1000']) if (v[k] < 1 || v[k] > 65) throw Error('Dead fuel moistures must be between 1 and 65 percent.');
    if (v.herbFM < 30 || v.herbFM > 250 || v.woodyFM < 50 || v.woodyFM > 200) throw Error('Live fuel moisture is outside the FireFamilyPlus calculator range.');
    if (v.gsi < 0 || v.gsi > 1 || v.maxGSI <= 0 || v.maxGSI > 1 || v.greenupThreshold < 0 || v.greenupThreshold >= 1) throw Error('GSI values must be between 0 and 1, and Max GSI must be positive.');
    if (v.kbdi < 0 || v.kbdi > 800) throw Error('KBDI must be between 0 and 800.');

    const STD = .0555, STL = .0555, RHOD = 32, RHOL = 32, ETASD = .4173969, ETASL = .4173969;
    const MC1 = v.fm1, MC10 = v.fm10, MC100 = v.fm100, MC1000 = v.fm1000;
    const MCHERB = v.herbFM, MCWOOD = v.woodyFM;
    const KBDIThreshold = Number.isFinite(Number(input.kbdiThreshold)) ? Number(input.kbdiThreshold) : 100;
    const MXD = Number(input.mxdOverride) > 0 ? Number(input.mxdOverride) : p.MXD;
    const SCM = Number(input.scm) > 0 ? Number(input.scm) : p.SCM;

    let W1 = p.L1 * CTA, W10 = p.L10 * CTA, W100 = p.L100 * CTA, W1000 = p.L1000 * CTA;
    let WWOOD = p.LWOOD * CTA, WHERB = p.LHERB * CTA, fDEPTH = p.DEPTH;
    const WDROUGHT = p.LDROUGHT * CTA;

    if (v.kbdi > KBDIThreshold) {
      let WTOTD0 = W1 + W10 + W100;
      const WTOTL0 = WHERB + WWOOD;
      let WTOT0 = WTOTD0 + WTOTL0;
      let packingRatio = WTOT0 / fDEPTH;
      if (packingRatio === 0) packingRatio = 1;
      WTOTD0 += W1000;
      const droughtUnit = WDROUGHT / (800 - KBDIThreshold);
      const added = (v.kbdi - KBDIThreshold) * droughtUnit;
      W1 += (W1 / WTOTD0) * added;
      W10 += (W10 / WTOTD0) * added;
      W100 += (W100 / WTOTD0) * added;
      W1000 += (W1000 / WTOTD0) * added;
      WTOT0 = W1 + W10 + W100 + W1000 + WTOTL0;
      fDEPTH = (WTOT0 - W1000) / packingRatio;
    }

    let cured = v.gsi < v.greenupThreshold ? 1 : (-1 / (1 - v.greenupThreshold)) * (v.gsi / v.maxGSI) + 1 / (1 - v.greenupThreshold);
    cured = clamp(cured, 0, 1);
    const W1P = W1 + WHERB * cured;
    const WHERBP = WHERB * (1 - cured);

    const WTOTD = W1P + W10 + W100 + W1000;
    const WTOTL = WHERBP + WWOOD;
    const WTOT = WTOTD + WTOTL;
    const W1N = W1P * (1 - STD), W10N = W10 * (1 - STD), W100N = W100 * (1 - STD);
    const WHERBN = WHERBP * (1 - STL), WWOODN = WWOOD * (1 - STL), WTOTLN = WTOTL * (1 - STL);
    const RHOBED = (WTOT - W1000) / fDEPTH;
    const RHOBAR = ((WTOTL * RHOL) + (WTOTD * RHOD)) / WTOT;
    const BETBAR = RHOBED / RHOBAR;

    let MXL = 0;
    if (WTOTLN > 0) {
      const HN1 = W1N * Math.exp(-138 / p.SG1), HN10 = W10N * Math.exp(-138 / p.SG10), HN100 = W100N * Math.exp(-138 / p.SG100);
      const HNHERB = WHERBN * Math.exp(-500 / p.SGHERB), HNWOOD = WWOODN * Math.exp(-500 / p.SGWOOD);
      const liveHeat = HNHERB + HNWOOD;
      const WRAT = liveHeat === 0 ? 0 : (HN1 + HN10 + HN100) / liveHeat;
      const MCLFE = ((MC1 * HN1) + (MC10 * HN10) + (MC100 * HN100)) / (HN1 + HN10 + HN100);
      MXL = (2.9 * WRAT * (1 - MCLFE / MXD) - .226) * 100;
    }
    MXL = Math.max(MXL, MXD);

    const SA1 = (W1P / RHOD) * p.SG1, SA10 = (W10 / RHOD) * p.SG10, SA100 = (W100 / RHOD) * p.SG100;
    const SAHERB = (WHERBP / RHOL) * p.SGHERB, SAWOOD = (WWOOD / RHOL) * p.SGWOOD;
    const SADEAD = SA1 + SA10 + SA100, SALIVE = SAHERB + SAWOOD;
    if (!(SADEAD > 0)) throw Error('Selected inputs produce no dead-fuel surface area.');
    const F1 = SA1 / SADEAD, F10 = SA10 / SADEAD, F100 = SA100 / SADEAD;
    const FHERB = WTOTL <= 0 ? 0 : SAHERB / SALIVE, FWOOD = WTOTL <= 0 ? 0 : SAWOOD / SALIVE;
    const FDEAD = SADEAD / (SADEAD + SALIVE), FLIVE = SALIVE / (SADEAD + SALIVE);
    const WDEADN = F1 * W1N + F10 * W10N + F100 * W100N;
    const WLIVEN = p.SGWOOD > 1200 && p.SGHERB > 1200 ? WTOTLN : FWOOD * WWOODN + FHERB * WHERBN;
    const SGBRD = F1 * p.SG1 + F10 * p.SG10 + F100 * p.SG100;
    const SGBRL = FHERB * p.SGHERB + FWOOD * p.SGWOOD;
    const SGBRT = FDEAD * SGBRD + FLIVE * SGBRL;
    const BETOP = 3.348 * Math.pow(SGBRT, -.8189);
    const GMAMX = Math.pow(SGBRT, 1.5) / (495 + .0594 * Math.pow(SGBRT, 1.5));
    const AD = 133 * Math.pow(SGBRT, -.7913);
    const GMAOP = GMAMX * Math.pow(BETBAR / BETOP, AD) * Math.exp(AD * (1 - BETBAR / BETOP));
    const ZETA = Math.exp((.792 + .681 * Math.sqrt(SGBRT)) * (BETBAR + .1)) / (192 + .2595 * SGBRT);
    const WTMCD = F1 * MC1 + F10 * MC10 + F100 * MC100, WTMCL = FHERB * MCHERB + FWOOD * MCWOOD;
    const DEDRT = WTMCD / MXD, LIVRT = WTMCL / MXL;
    const ETAMD = clamp(1 - 2.59 * DEDRT + 5.11 * DEDRT ** 2 - 3.52 * DEDRT ** 3, 0, 1);
    const ETAML = clamp(1 - 2.59 * LIVRT + 5.11 * LIVRT ** 2 - 3.52 * LIVRT ** 3, 0, 1);
    const B = .02526 * Math.pow(SGBRT, .54), C = 7.47 * Math.exp(-.133 * Math.pow(SGBRT, .55));
    const E = .715 * Math.exp(-3.59e-4 * SGBRT), UFACT = C * Math.pow(BETBAR / BETOP, -E);
    const IR = GMAOP * ((WDEADN * p.HD * ETASD * ETAMD) + (WLIVEN * p.HD * ETASL * ETAML));
    const windTerm = v.wind * 88 * p.WNDFC;
    const PHIWND = UFACT * Math.pow(windTerm > .9 * IR ? .9 * IR : windTerm, B);
    const slopeFactor = [0, .267, .533, 1.068, 2.134, 4.273][v.slopeClass];
    const PHISLP = slopeFactor * Math.pow(BETBAR, -.3);
    const XF1 = F1 * Math.exp(-138 / p.SG1) * (250 + 11.16 * MC1);
    const XF10 = F10 * Math.exp(-138 / p.SG10) * (250 + 11.16 * MC10);
    const XF100 = F100 * Math.exp(-138 / p.SG100) * (250 + 11.16 * MC100);
    const XFHERB = FHERB * Math.exp(-138 / p.SGHERB) * (250 + 11.16 * MCHERB);
    const XFWOOD = FWOOD * Math.exp(-138 / p.SGWOOD) * (250 + 11.16 * MCWOOD);
    const HTSINK = RHOBED * (FDEAD * (XF1 + XF10 + XF100) + FLIVE * (XFHERB + XFWOOD));
    const SC = IR * ZETA * (1 + PHISLP + PHIWND) / HTSINK;

    const F1E = W1P / WTOTD, F10E = W10 / WTOTD, F100E = W100 / WTOTD, F1000E = W1000 / WTOTD;
    const FHERBE = WTOTL <= 0 ? 0 : WHERBP / WTOTL, FWOODE = WTOTL <= 0 ? 0 : WWOOD / WTOTL;
    const FDEADE = WTOTD / WTOT, FLIVEE = WTOTL / WTOT;
    const WDEDNE = WTOTD * (1 - STD), WLIVNE = WTOTL * (1 - STL);
    const SGBRDE = F1E * p.SG1 + F10E * p.SG10 + F100E * p.SG100 + F1000E * p.SG1000;
    const SGBRLE = FHERBE * p.SGHERB + FWOODE * p.SGWOOD, SGBRTE = FDEADE * SGBRDE + FLIVEE * SGBRLE;
    const BETOPE = 3.348 * Math.pow(SGBRTE, -.8189);
    const GMAMXE = Math.pow(SGBRTE, 1.5) / (495 + .0594 * Math.pow(SGBRTE, 1.5));
    const ADE = 133 * Math.pow(SGBRTE, -.7913);
    const GMAOPE = GMAMXE * Math.pow(BETBAR / BETOPE, ADE) * Math.exp(ADE * (1 - BETBAR / BETOPE));
    const WTMCDE = F1E * MC1 + F10E * MC10 + F100E * MC100 + F1000E * MC1000;
    const WTMCLE = FHERBE * MCHERB + FWOODE * MCWOOD;
    const DEDRTE = WTMCDE / MXD, LIVRTE = WTMCLE / MXL;
    const ETAMDE = clamp(1 - 2 * DEDRTE + 1.5 * DEDRTE ** 2 - .5 * DEDRTE ** 3, 0, 1);
    const ETAMLE = clamp(1 - 2 * LIVRTE + 1.5 * LIVRTE ** 2 - .5 * LIVRTE ** 3, 0, 1);
    let IRE = FDEADE * WDEDNE * p.HD * ETASD * ETAMDE;
    IRE = GMAOPE * (IRE + FLIVEE * WLIVNE * p.HD * ETASL * ETAMLE);
    const ERC = .04 * IRE * (384 / SGBRT);
    const BI = .301 * Math.pow(SC * ERC, .46) * 10;

    const QIGN = 144.5 - .266 * v.fuelTempC - .00058 * v.fuelTempC ** 2 - .01 * v.fuelTempC * MC1 + 18.54 * (1 - Math.exp(-.151 * MC1)) + 6.4 * MC1;
    let IC = 0;
    if (SCM > 0 && QIGN < 344 && SC >= .00001) {
      const CHI = (344 - QIGN) / 10;
      if ((Math.pow(CHI, 3.66) * .000923 / 50) > .00232) {
        const PI = clamp(((Math.pow(CHI, 3.66) * .000923 / 50) - .00232) * 100 / .99767, 0, 100);
        const SCN = Math.min(100, 100 * SC / SCM);
        IC = .1 * PI * Math.sqrt(SCN);
      }
    }

    if (![SC, ERC, BI, IC].every(Number.isFinite)) throw Error('Inputs produced an unstable NFDRS result.');
    return { SC, ERC, BI, IC, curedFraction: cured, liveMoistureOfExtinction: MXL, model: modelKey, description: p.description };
  }

  return { calculate, models: MODELS };
})();

if (typeof module !== 'undefined') module.exports = NFDRS4Calculator;
