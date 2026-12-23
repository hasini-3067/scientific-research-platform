import type { DatasetColumn, DatasetRecord, DatasetRow } from '../src/types.ts';

// Deterministic pseudo-random generator (Mulberry32) so sample datasets are reproducible
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: () => number, mean = 0, std = 1): number {
  const u1 = Math.max(1e-8, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

function round(n: number, d = 2): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

export function buildBuiltinDatasets(): DatasetRecord[] {
  const now = new Date().toISOString();

  // 1. Renewable Microgrid Efficiency (n=60)
  const rng1 = createRng(202601);
  const microgridRows: DatasetRow[] = Array.from({ length: 60 }, (_, i) => {
    const irradiance = round(380 + rng1() * 620, 1); // W/m2
    const ambientTemp = round(14 + rng1() * 28, 1); // C
    const humidity = round(25 + rng1() * 60, 1); // %
    const inverterLoad = round(42 + rng1() * 52, 1); // %
    const arrayAge = round(0.5 + rng1() * 7.5, 1); // years
    const efficiency = round(
      Math.max(
        10,
        Math.min(
          25,
          17.2 +
            0.0046 * irradiance -
            0.095 * ambientTemp -
            0.018 * humidity +
            0.021 * inverterLoad -
            0.28 * arrayAge +
            normal(rng1, 0, 0.55)
        )
      ),
      2
    );
    const region = ['North Field', 'Coastal Mesa', 'High Valley'][i % 3];
    return {
      irradiance_wm2: irradiance,
      ambient_temp_c: ambientTemp,
      humidity_pct: humidity,
      inverter_load_pct: inverterLoad,
      array_age_yr: arrayAge,
      region,
      conversion_efficiency_pct: efficiency,
    };
  });

  const microgrid: DatasetRecord = {
    id: 'ds-microgrid-efficiency',
    name: 'Renewable Microgrid Efficiency',
    domain: 'Energy Systems',
    description:
      'Sixty field observations examining photovoltaic conversion efficiency across solar irradiance, ambient temperature, humidity, inverter load, and array age.',
    source: 'builtin',
    rowCount: microgridRows.length,
    columns: [
      { name: 'irradiance_wm2', type: 'number', unit: 'W/m²' },
      { name: 'ambient_temp_c', type: 'number', unit: '°C' },
      { name: 'humidity_pct', type: 'number', unit: '%' },
      { name: 'inverter_load_pct', type: 'number', unit: '%' },
      { name: 'array_age_yr', type: 'number', unit: 'yr' },
      { name: 'region', type: 'category' },
      { name: 'conversion_efficiency_pct', type: 'number', unit: '%' },
    ],
    rows: microgridRows,
    createdAt: now,
  };

  // 2. Clinical Biomarker Response (n=72)
  const rng2 = createRng(202602);
  const clinicalRows: DatasetRow[] = Array.from({ length: 72 }, (_, i) => {
    const dosage = [25, 50, 75, 100][i % 4];
    const age = Math.round(28 + rng2() * 44);
    const adherence = round(58 + rng2() * 40, 1);
    const sleepHours = round(5.0 + rng2() * 3.8, 1);
    const baselineScore = round(22 + rng2() * 20, 1);
    const arm = dosage >= 75 ? 'High Dose' : 'Standard Dose';
    const symptomReduction = round(
      Math.max(
        2,
        8.5 +
          0.22 * dosage +
          0.28 * adherence +
          1.45 * sleepHours -
          0.11 * age +
          0.14 * baselineScore +
          normal(rng2, 0, 4.1)
      ),
      2
    );
    return {
      dosage_mg: dosage,
      patient_age_yr: age,
      adherence_pct: adherence,
      sleep_hours: sleepHours,
      baseline_score: baselineScore,
      treatment_arm: arm,
      symptom_reduction_pts: symptomReduction,
    };
  });

  const clinical: DatasetRecord = {
    id: 'ds-clinical-biomarker',
    name: 'Clinical Biomarker Response',
    domain: 'Biomedical Research',
    description:
      'Synthetic cohort of 72 observational records modeling symptom score reduction from dosage, regimen adherence, sleep duration, age, and baseline severity.',
    source: 'builtin',
    rowCount: clinicalRows.length,
    columns: [
      { name: 'dosage_mg', type: 'number', unit: 'mg' },
      { name: 'patient_age_yr', type: 'number', unit: 'yr' },
      { name: 'adherence_pct', type: 'number', unit: '%' },
      { name: 'sleep_hours', type: 'number', unit: 'hr' },
      { name: 'baseline_score', type: 'number', unit: 'pts' },
      { name: 'treatment_arm', type: 'category' },
      { name: 'symptom_reduction_pts', type: 'number', unit: 'pts' },
    ],
    rows: clinicalRows,
    createdAt: now,
  };

  // 3. Battery Thermal Degradation (n=54)
  const rng3 = createRng(202603);
  const batteryRows: DatasetRow[] = Array.from({ length: 54 }, (_, i) => {
    const cycles = Math.round(150 + rng3() * 1650);
    const chargeRateC = round(0.5 + rng3() * 2.5, 2);
    const operatingTempC = round(18 + rng3() * 34, 1);
    const dodPct = round(45 + rng3() * 50, 1);
    const chemistry = ['NMC-811', 'LFP', 'NCA'][i % 3];
    const retention = round(
      Math.max(
        52,
        Math.min(
          100,
          103.5 -
            0.0118 * cycles -
            3.6 * chargeRateC -
            0.24 * operatingTempC -
            0.095 * dodPct +
            normal(rng3, 0, 1.9)
        )
      ),
      2
    );
    return {
      charge_cycles: cycles,
      charge_rate_c: chargeRateC,
      operating_temp_c: operatingTempC,
      depth_of_discharge_pct: dodPct,
      chemistry,
      capacity_retention_pct: retention,
    };
  });

  const battery: DatasetRecord = {
    id: 'ds-battery-degradation',
    name: 'Battery Thermal Degradation',
    domain: 'Materials Science',
    description:
      'Cell aging measurements evaluating capacity retention percentage across charge cycles, C-rate, operating temperature, and depth of discharge.',
    source: 'builtin',
    rowCount: batteryRows.length,
    columns: [
      { name: 'charge_cycles', type: 'number', unit: 'cycles' },
      { name: 'charge_rate_c', type: 'number', unit: 'C' },
      { name: 'operating_temp_c', type: 'number', unit: '°C' },
      { name: 'depth_of_discharge_pct', type: 'number', unit: '%' },
      { name: 'chemistry', type: 'category' },
      { name: 'capacity_retention_pct', type: 'number', unit: '%' },
    ],
    rows: batteryRows,
    createdAt: now,
  };

  return [microgrid, clinical, battery];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvDataset(
  name: string,
  domain: string,
  description: string,
  csvText: string
): DatasetRecord {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 4) {
    throw new Error('CSV must include a header row and at least 3 data rows.');
  }

  const rawHeaders = splitCsvLine(lines[0]);
  const headers = rawHeaders.map((h, idx) =>
    (h || `col_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '') || `col_${idx + 1}`
  );

  const rawRows = lines.slice(1, 501).map((line) => splitCsvLine(line));

  const columns: DatasetColumn[] = headers.map((header, colIdx) => {
    let numericCount = 0;
    let nonEmpty = 0;
    for (const r of rawRows) {
      const v = r[colIdx];
      if (v === undefined || v === '') continue;
      nonEmpty++;
      if (Number.isFinite(Number(v))) numericCount++;
    }
    const isNum = nonEmpty > 0 && numericCount / nonEmpty >= 0.8;
    return { name: header, type: isNum ? 'number' : 'category' };
  });

  const rows: DatasetRow[] = rawRows.map((r) => {
    const obj: DatasetRow = {};
    columns.forEach((col, idx) => {
      const v = r[idx] ?? '';
      if (v === '') {
        obj[col.name] = null;
      } else if (col.type === 'number') {
        const parsed = Number(v);
        obj[col.name] = Number.isFinite(parsed) ? parsed : null;
      } else {
        obj[col.name] = v;
      }
    });
    return obj;
  });

  return {
    id: `ds-upload-${Date.now()}`,
    name: name.trim(),
    domain: domain.trim() || 'Uploaded Research Data',
    description: description.trim() || `User-uploaded CSV dataset with ${rows.length} rows and ${columns.length} columns.`,
    source: 'uploaded',
    rowCount: rows.length,
    columns,
    rows,
    createdAt: new Date().toISOString(),
  };
}

export function generateSyntheticDataset(params: {
  name: string;
  domain: string;
  rows: number;
  noiseLevel: number;
  predictorAName: string;
  predictorBName: string;
  predictorCName: string;
  targetName: string;
}): DatasetRecord {
  const count = Math.max(20, Math.min(250, Math.round(params.rows)));
  const noise = Math.max(0.1, Math.min(12, params.noiseLevel));
  const rng = createRng(Date.now() & 0xffffffff);

  const clean = (s: string, fallback: string) =>
    s.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '') || fallback;

  const pA = clean(params.predictorAName, 'factor_alpha');
  const pB = clean(params.predictorBName, 'factor_beta');
  const pC = clean(params.predictorCName, 'factor_gamma');
  const target = clean(params.targetName, 'outcome_metric');

  const rows: DatasetRow[] = Array.from({ length: count }, () => {
    const a = round(10 + rng() * 90, 2);
    const b = round(5 + rng() * 45, 2);
    const c = round(1 + rng() * 19, 2);
    const y = round(18 + 0.55 * a - 0.72 * b + 1.15 * c + normal(rng, 0, noise), 2);
    return {
      [pA]: a,
      [pB]: b,
      [pC]: c,
      [target]: y,
    };
  });

  return {
    id: `ds-gen-${Date.now()}`,
    name: params.name.trim() || 'Generated Experimental Dataset',
    domain: params.domain.trim() || 'Computational Study',
    description: `Synthetic controlled dataset (n=${count}, residual noise σ=${noise}) generated for hypothesis testing and OLS validation.`,
    source: 'generated',
    rowCount: rows.length,
    columns: [
      { name: pA, type: 'number' },
      { name: pB, type: 'number' },
      { name: pC, type: 'number' },
      { name: target, type: 'number' },
    ],
    rows,
    createdAt: new Date().toISOString(),
  };
}
