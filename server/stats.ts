import type {
  AnalysisBundle,
  CorrelationMatrix,
  CorrelationPair,
  DatasetRecord,
  DescriptiveStat,
  HistogramBin,
  OLSCoefficient,
  OLSResult,
} from '../src/types.ts';

function roundTo(value: number, decimals = 4): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

// Lanczos approximation for log(Gamma(z))
function logGamma(z: number): number {
  const coefficients = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  let x = 0.99999999999980993;
  const t = z - 1;
  for (let i = 0; i < coefficients.length; i++) {
    x += coefficients[i] / (t + i + 1);
  }
  const w = t + coefficients.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (t + 0.5) * Math.log(w) - w + Math.log(x);
}

// Lentz continued fraction for regularized incomplete beta I_x(a, b)
function betaContinuedFraction(x: number, a: number, b: number): number {
  const maxIter = 200;
  const eps = 3e-12;
  const fpMin = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < fpMin) d = fpMin;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    h *= d * c;

    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < fpMin) d = fpMin;
    c = 1 + aa / c;
    if (Math.abs(c) < fpMin) c = fpMin;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(x, a, b)) / a;
  }
  return 1 - (bt * betaContinuedFraction(1 - x, b, a)) / b;
}

// Two-tailed p-value for Student's t-distribution
export function studentTTwoTailedP(tStat: number, df: number): number {
  if (!Number.isFinite(tStat) || df <= 0) return 1;
  const x = df / (df + tStat * tStat);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(x, df / 2, 0.5)));
}

// Approximate inverse two-tailed Student's t critical value at alpha = 0.05 via bisection
function tCritical95(df: number): number {
  if (df <= 0) return 1.96;
  let lo = 1.5;
  let hi = df <= 1 ? 20 : df <= 2 ? 6 : 4;
  while (studentTTwoTailedP(hi, df) > 0.05 && hi < 200) hi *= 1.5;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (studentTTwoTailedP(mid, df) > 0.05) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

// Upper-tail p-value for F-distribution
export function fTestPValue(fStat: number, df1: number, df2: number): number {
  if (!Number.isFinite(fStat) || fStat <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fStat);
  return Math.max(0, Math.min(1, regularizedIncompleteBeta(x, df2 / 2, df1 / 2)));
}

// Upper-tail p-value for Chi-Square with df = 2 (Jarque-Bera exact closed form!)
export function chiSquare2PValue(stat: number): number {
  if (!Number.isFinite(stat) || stat <= 0) return 1;
  return Math.max(0, Math.min(1, Math.exp(-stat / 2)));
}

function extractNumericColumn(rows: DatasetRecord['rows'], colName: string): number[] {
  const vals: number[] = [];
  for (const row of rows) {
    const v = row[colName];
    if (typeof v === 'number' && Number.isFinite(v)) {
      vals.push(v);
    } else if (typeof v === 'string' && v.trim() !== '') {
      const parsed = Number(v);
      if (Number.isFinite(parsed)) vals.push(parsed);
    }
  }
  return vals;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

export function computeDescriptives(dataset: DatasetRecord): DescriptiveStat[] {
  const numCols = dataset.columns.filter((c) => c.type === 'number').map((c) => c.name);
  return numCols.map((col) => {
    const vals = extractNumericColumn(dataset.rows, col);
    const n = vals.length;
    const missing = Math.max(0, dataset.rows.length - n);
    if (n === 0) {
      return {
        column: col,
        n: 0,
        missing,
        mean: 0,
        std: 0,
        variance: 0,
        min: 0,
        q1: 0,
        median: 0,
        q3: 0,
        max: 0,
        iqr: 0,
        skewness: 0,
        kurtosis: 0,
        outlierCount: 0,
      };
    }
    const sorted = [...vals].sort((a, b) => a - b);
    const mean = vals.reduce((s, v) => s + v, 0) / n;
    const sumSq = vals.reduce((s, v) => s + (v - mean) ** 2, 0);
    const variance = n > 1 ? sumSq / (n - 1) : 0;
    const std = Math.sqrt(variance);
    const q1 = percentile(sorted, 0.25);
    const median = percentile(sorted, 0.5);
    const q3 = percentile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowFence = q1 - 1.5 * iqr;
    const highFence = q3 + 1.5 * iqr;
    const outlierCount = vals.filter((v) => v < lowFence || v > highFence).length;

    let skewness = 0;
    let kurtosis = 0;
    if (n > 2 && std > 0) {
      const m3 = vals.reduce((s, v) => s + ((v - mean) / std) ** 3, 0) / n;
      skewness = (Math.sqrt(n * (n - 1)) / (n - 2)) * m3;
      const m4 = vals.reduce((s, v) => s + ((v - mean) / std) ** 4, 0) / n;
      kurtosis = m4 - 3; // excess kurtosis
    }

    return {
      column: col,
      n,
      missing,
      mean: roundTo(mean, 4),
      std: roundTo(std, 4),
      variance: roundTo(variance, 4),
      min: roundTo(sorted[0], 4),
      q1: roundTo(q1, 4),
      median: roundTo(median, 4),
      q3: roundTo(q3, 4),
      max: roundTo(sorted[n - 1], 4),
      iqr: roundTo(iqr, 4),
      skewness: roundTo(skewness, 4),
      kurtosis: roundTo(kurtosis, 4),
      outlierCount,
    };
  });
}

function rankArray(values: number[]): number[] {
  const indexed = values.map((val, idx) => ({ val, idx })).sort((a, b) => a.val - b.val);
  const ranks = new Array<number>(values.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].val === indexed[i].val) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].idx] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

function pearsonCorrelation(xs: number[], ys: number[]): { r: number; p: number } {
  const n = xs.length;
  if (n < 3) return { r: 0, p: 1 };
  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  if (denX === 0 || denY === 0) return { r: 0, p: 1 };
  const r = Math.max(-1, Math.min(1, num / Math.sqrt(denX * denY)));
  if (Math.abs(r) >= 0.999999) return { r, p: 0 };
  const t = r * Math.sqrt((n - 2) / (1 - r * r));
  const p = studentTTwoTailedP(t, n - 2);
  return { r, p };
}

export function computeCorrelations(dataset: DatasetRecord): CorrelationMatrix {
  const columns = dataset.columns.filter((c) => c.type === 'number').map((c) => c.name);
  const size = columns.length;
  const pearson: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const pearsonP: number[][] = Array.from({ length: size }, () => Array(size).fill(1));
  const spearman: number[][] = Array.from({ length: size }, () => Array(size).fill(0));
  const pairs: CorrelationPair[] = [];

  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      if (i === j) {
        pearson[i][j] = 1;
        pearsonP[i][j] = 0;
        spearman[i][j] = 1;
        continue;
      }
      if (j < i) {
        pearson[i][j] = pearson[j][i];
        pearsonP[i][j] = pearsonP[j][i];
        spearman[i][j] = spearman[j][i];
        continue;
      }

      const xs: number[] = [];
      const ys: number[] = [];
      for (const row of dataset.rows) {
        const a = Number(row[columns[i]]);
        const b = Number(row[columns[j]]);
        if (Number.isFinite(a) && Number.isFinite(b) && row[columns[i]] !== null && row[columns[j]] !== null) {
          xs.push(a);
          ys.push(b);
        }
      }

      const pRes = pearsonCorrelation(xs, ys);
      const sRes = pearsonCorrelation(rankArray(xs), rankArray(ys));
      pearson[i][j] = roundTo(pRes.r, 4);
      pearsonP[i][j] = roundTo(pRes.p, 6);
      spearman[i][j] = roundTo(sRes.r, 4);

      pairs.push({
        varA: columns[i],
        varB: columns[j],
        pearsonR: roundTo(pRes.r, 4),
        pearsonP: roundTo(pRes.p, 6),
        spearmanRho: roundTo(sRes.r, 4),
        spearmanP: roundTo(sRes.p, 6),
        n: xs.length,
      });
    }
  }

  pairs.sort((a, b) => Math.abs(b.pearsonR) - Math.abs(a.pearsonR));
  return {
    columns,
    pearson,
    pearsonP,
    spearman,
    strongestPairs: pairs.slice(0, 12),
  };
}

// Gauss-Jordan matrix inversion with partial pivoting
function invertMatrix(mat: number[][]): number[][] | null {
  const n = mat.length;
  const aug = mat.map((row, i) => [
    ...row.map((v) => v),
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(aug[col][col]);
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(aug[r][col]) > maxAbs) {
        maxAbs = Math.abs(aug[r][col]);
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) return null;
    if (pivotRow !== col) {
      const tmp = aug[col];
      aug[col] = aug[pivotRow];
      aug[pivotRow] = tmp;
    }
    const pivot = aug[col][col];
    for (let j = 0; j < 2 * n; j++) aug[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = aug[r][col];
      for (let j = 0; j < 2 * n; j++) {
        aug[r][j] -= factor * aug[col][j];
      }
    }
  }
  return aug.map((row) => row.slice(n));
}

function solveLinearOLS(X: number[][], y: number[]): { beta: number[]; xtxInv: number[][] } | null {
  const n = X.length;
  const p = X[0].length;
  const XtX: number[][] = Array.from({ length: p }, () => Array(p).fill(0));
  const Xty: number[] = Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < p; j++) {
      Xty[j] += X[i][j] * y[i];
      for (let k = j; k < p; k++) {
        XtX[j][k] += X[i][j] * X[i][k];
      }
    }
  }
  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) XtX[j][k] = XtX[k][j];
  }

  const xtxInv = invertMatrix(XtX);
  if (!xtxInv) return null;

  const beta = Array(p).fill(0);
  for (let j = 0; j < p; j++) {
    let sum = 0;
    for (let k = 0; k < p; k++) sum += xtxInv[j][k] * Xty[k];
    beta[j] = sum;
  }
  return { beta, xtxInv };
}

function computeVIFs(predictorMatrix: number[][], predictorNames: string[]): Record<string, number | null> {
  const vifs: Record<string, number | null> = {};
  if (predictorNames.length < 2) {
    if (predictorNames.length === 1) vifs[predictorNames[0]] = 1;
    return vifs;
  }

  const n = predictorMatrix.length;
  for (let targetIdx = 0; targetIdx < predictorNames.length; targetIdx++) {
    const y = predictorMatrix.map((row) => row[targetIdx]);
    const X = predictorMatrix.map((row) => [
      1,
      ...row.filter((_, j) => j !== targetIdx),
    ]);
    const fit = solveLinearOLS(X, y);
    if (!fit) {
      vifs[predictorNames[targetIdx]] = null;
      continue;
    }
    const yMean = y.reduce((s, v) => s + v, 0) / n;
    let ssTot = 0;
    let ssRes = 0;
    for (let i = 0; i < n; i++) {
      const pred = X[i].reduce((s, val, j) => s + val * fit.beta[j], 0);
      ssRes += (y[i] - pred) ** 2;
      ssTot += (y[i] - yMean) ** 2;
    }
    const r2 = ssTot > 0 ? Math.max(0, Math.min(0.9999, 1 - ssRes / ssTot)) : 0;
    vifs[predictorNames[targetIdx]] = roundTo(1 / (1 - r2), 3);
  }
  return vifs;
}

export function computeOLS(
  dataset: DatasetRecord,
  target: string,
  predictors: string[]
): OLSResult | null {
  const validPredictors = predictors.filter((p) => p !== target);
  if (!target || validPredictors.length === 0) return null;

  const X: number[][] = [];
  const predOnly: number[][] = [];
  const y: number[] = [];
  const rowIndices: number[] = [];

  dataset.rows.forEach((row, idx) => {
    const yVal = Number(row[target]);
    if (row[target] === null || !Number.isFinite(yVal)) return;
    const xVals: number[] = [];
    for (const p of validPredictors) {
      const v = Number(row[p]);
      if (row[p] === null || !Number.isFinite(v)) return;
      xVals.push(v);
    }
    X.push([1, ...xVals]);
    predOnly.push(xVals);
    y.push(yVal);
    rowIndices.push(idx + 1);
  });

  const n = y.length;
  const k = validPredictors.length;
  const dfResidual = n - k - 1;
  if (dfResidual <= 1) return null;

  const solved = solveLinearOLS(X, y);
  if (!solved) return null;

  const { beta, xtxInv } = solved;
  const yMean = y.reduce((s, v) => s + v, 0) / n;

  const fitted: number[] = [];
  const residuals: number[] = [];
  let ssRes = 0;
  let ssTot = 0;
  let absErr = 0;
  for (let i = 0; i < n; i++) {
    const yHat = X[i].reduce((s, val, j) => s + val * beta[j], 0);
    const err = y[i] - yHat;
    fitted.push(roundTo(yHat, 4));
    residuals.push(roundTo(err, 4));
    ssRes += err * err;
    ssTot += (y[i] - yMean) ** 2;
    absErr += Math.abs(err);
  }

  const ssReg = Math.max(0, ssTot - ssRes);
  const mse = ssRes / dfResidual;
  const rmse = Math.sqrt(ssRes / n);
  const mae = absErr / n;
  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const adjRSquared = ssTot > 0 ? 1 - (1 - rSquared) * ((n - 1) / dfResidual) : 0;
  const fStat = mse > 0 ? (ssReg / k) / mse : 0;
  const fPValue = fTestPValue(fStat, k, dfResidual);

  // Durbin-Watson autocorrelation statistic
  let dwNum = 0;
  for (let i = 1; i < n; i++) {
    dwNum += (residuals[i] - residuals[i - 1]) ** 2;
  }
  const durbinWatson = ssRes > 0 ? dwNum / ssRes : 2;

  // Jarque-Bera residual normality test
  const resMean = residuals.reduce((s, v) => s + v, 0) / n;
  const m2 = residuals.reduce((s, v) => s + (v - resMean) ** 2, 0) / n;
  let jbStat = 0;
  if (m2 > 0) {
    const resStd = Math.sqrt(m2);
    const skew = residuals.reduce((s, v) => s + ((v - resMean) / resStd) ** 3, 0) / n;
    const kurt = residuals.reduce((s, v) => s + ((v - resMean) / resStd) ** 4, 0) / n;
    jbStat = (n / 6) * (skew * skew + ((kurt - 3) ** 2) / 4);
  }
  const jarqueBeraP = chiSquare2PValue(jbStat);

  // AIC & BIC using Gaussian log-likelihood
  const sigma2MLE = Math.max(1e-12, ssRes / n);
  const logLik = -0.5 * n * (Math.log(2 * Math.PI) + Math.log(sigma2MLE) + 1);
  const numParams = k + 2; // intercept + predictors + error variance
  const aic = 2 * numParams - 2 * logLik;
  const bic = Math.log(n) * numParams - 2 * logLik;

  const tCrit = tCritical95(dfResidual);
  const vifs = computeVIFs(predOnly, validPredictors);

  const terms = ['Intercept', ...validPredictors];
  const coefficients: OLSCoefficient[] = terms.map((term, j) => {
    const estimate = beta[j];
    const variance = Math.max(0, mse * xtxInv[j][j]);
    const stdError = Math.sqrt(variance);
    const tStat = stdError > 0 ? estimate / stdError : 0;
    const pValue = studentTTwoTailedP(tStat, dfResidual);
    return {
      term,
      estimate: roundTo(estimate, 4),
      stdError: roundTo(stdError, 4),
      tStat: roundTo(tStat, 4),
      pValue: roundTo(pValue, 6),
      ci95Low: roundTo(estimate - tCrit * stdError, 4),
      ci95High: roundTo(estimate + tCrit * stdError, 4),
      vif: j === 0 ? null : vifs[term],
      significant: pValue < 0.05,
    };
  });

  return {
    target,
    predictors: validPredictors,
    n,
    dfModel: k,
    dfResidual,
    rSquared: roundTo(rSquared, 4),
    adjRSquared: roundTo(adjRSquared, 4),
    fStat: roundTo(fStat, 4),
    fPValue: roundTo(fPValue, 6),
    rmse: roundTo(rmse, 4),
    mae: roundTo(mae, 4),
    aic: roundTo(aic, 2),
    bic: roundTo(bic, 2),
    durbinWatson: roundTo(durbinWatson, 4),
    jarqueBeraStat: roundTo(jbStat, 4),
    jarqueBeraP: roundTo(jarqueBeraP, 6),
    coefficients,
    fitted,
    observed: y.map((v) => roundTo(v, 4)),
    residuals,
    rowIndices,
  };
}

export function computeHistograms(dataset: DatasetRecord, binCount = 8): Record<string, HistogramBin[]> {
  const numCols = dataset.columns.filter((c) => c.type === 'number').map((c) => c.name);
  const out: Record<string, HistogramBin[]> = {};
  for (const col of numCols) {
    const vals = extractNumericColumn(dataset.rows, col);
    if (vals.length === 0) {
      out[col] = [];
      continue;
    }
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    if (min === max) {
      out[col] = [{ label: `${roundTo(min, 2)}`, low: min, high: max, count: vals.length }];
      continue;
    }
    const width = (max - min) / binCount;
    const bins: HistogramBin[] = Array.from({ length: binCount }, (_, i) => {
      const low = min + i * width;
      const high = i === binCount - 1 ? max : min + (i + 1) * width;
      return {
        label: `${roundTo(low, 1)}–${roundTo(high, 1)}`,
        low: roundTo(low, 3),
        high: roundTo(high, 3),
        count: 0,
      };
    });
    for (const v of vals) {
      const idx = Math.min(binCount - 1, Math.floor((v - min) / width));
      bins[idx].count += 1;
    }
    out[col] = bins;
  }
  return out;
}

export function runFullAnalysis(
  dataset: DatasetRecord,
  preferredTarget?: string,
  preferredPredictors?: string[]
): AnalysisBundle {
  const numericColumns = dataset.columns.filter((c) => c.type === 'number').map((c) => c.name);
  const categoricalColumns = dataset.columns.filter((c) => c.type === 'category').map((c) => c.name);
  const descriptives = computeDescriptives(dataset);
  const correlations = computeCorrelations(dataset);
  const histograms = computeHistograms(dataset, 8);

  const target =
    preferredTarget && numericColumns.includes(preferredTarget)
      ? preferredTarget
      : numericColumns[numericColumns.length - 1] ?? '';

  const fallbackPredictors = numericColumns.filter((c) => c !== target).slice(0, 4);
  const predictors =
    preferredPredictors && preferredPredictors.filter((p) => numericColumns.includes(p) && p !== target).length > 0
      ? preferredPredictors.filter((p) => numericColumns.includes(p) && p !== target)
      : fallbackPredictors;

  const ols = target && predictors.length > 0 ? computeOLS(dataset, target, predictors) : null;

  return {
    datasetId: dataset.id,
    datasetName: dataset.name,
    rowCount: dataset.rowCount,
    numericColumns,
    categoricalColumns,
    descriptives,
    correlations,
    ols,
    histograms,
  };
}
