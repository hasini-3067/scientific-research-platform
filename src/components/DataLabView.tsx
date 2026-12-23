import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Upload, Plus, Trash2 } from 'lucide-react';
import type { AnalysisBundle, DatasetRecord, DatasetSummary } from '../types.ts';

interface DataLabViewProps {
  datasets: DatasetSummary[];
  onDatasetsChanged: (selectId?: string) => Promise<void>;
}

type LabSubTab = 'descriptives' | 'correlations' | 'ols' | 'records';

function corrCellColor(value: number): string {
  const clamped = Math.max(-1, Math.min(1, value));
  if (clamped >= 0) {
    const alpha = Math.round(clamped * 0.65 * 100) / 100;
    return `rgba(29, 78, 216, ${Math.max(0.04, alpha)})`;
  }
  const alpha = Math.round(Math.abs(clamped) * 0.6 * 100) / 100;
  return `rgba(190, 18, 60, ${Math.max(0.04, alpha)})`;
}

export function DataLabView({ datasets, onDatasetsChanged }: DataLabViewProps) {
  const [selectedId, setSelectedId] = useState(datasets[0]?.id || '');
  const [subTab, setSubTab] = useState<LabSubTab>('descriptives');
  const [dataset, setDataset] = useState<DatasetRecord | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [targetVar, setTargetVar] = useState('');
  const [predictors, setPredictors] = useState<string[]>([]);
  const [histVar, setHistVar] = useState('');
  const [corrMethod, setCorrMethod] = useState<'pearson' | 'spearman'>('pearson');
  const [page, setPage] = useState(0);

  // Import/Generate drawers
  const [showPanel, setShowPanel] = useState<'none' | 'upload' | 'generate'>('none');
  const [uploadName, setUploadName] = useState('');
  const [uploadDomain, setUploadDomain] = useState('Empirical Study');
  const [csvText, setCsvText] = useState('');

  const [genName, setGenName] = useState('Catalyst Yield Trial');
  const [genDomain, setGenDomain] = useState('Chemical Engineering');
  const [genRows, setGenRows] = useState(64);
  const [genNoise, setGenNoise] = useState(2.2);
  const [genPredA, setGenPredA] = useState('temperature_c');
  const [genPredB, setGenPredB] = useState('pressure_bar');
  const [genPredC, setGenPredC] = useState('catalyst_pct');
  const [genTarget, setGenTarget] = useState('yield_pct');

  useEffect(() => {
    if (!selectedId && datasets[0]) {
      setSelectedId(datasets[0].id);
    }
  }, [datasets, selectedId]);

  const loadDatasetAndAnalyze = async (id: string, prefTarget?: string, prefPreds?: string[]) => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const [dsRes, anRes] = await Promise.all([
        fetch(`/api/datasets/${id}`),
        fetch(`/api/datasets/${id}/analyze`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetVariable: prefTarget, predictors: prefPreds }),
        }),
      ]);
      if (!dsRes.ok) throw new Error('Could not load dataset from SQLite.');
      const dsJson = await dsRes.json();
      const anJson = await anRes.json();
      const loaded: DatasetRecord = dsJson.dataset;
      const bundle: AnalysisBundle = anJson.analysis;
      setDataset(loaded);
      setAnalysis(bundle);
      setPage(0);
      if (bundle.ols) {
        setTargetVar(bundle.ols.target);
        setPredictors(bundle.ols.predictors);
      } else {
        const last = bundle.numericColumns[bundle.numericColumns.length - 1] || '';
        setTargetVar(last);
        setPredictors(bundle.numericColumns.filter((c) => c !== last));
      }
      setHistVar((prev) =>
        bundle.numericColumns.includes(prev) ? prev : bundle.numericColumns[0] || ''
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to analyze dataset.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedId) {
      loadDatasetAndAnalyze(selectedId);
    }
  }, [selectedId]);

  const handleRefitOLS = async () => {
    if (!selectedId || !targetVar || predictors.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/datasets/${selectedId}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetVariable: targetVar,
          predictors: predictors.filter((p) => p !== targetVar),
        }),
      });
      if (!res.ok) throw new Error('OLS estimation failed.');
      const json = await res.json();
      setAnalysis(json.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OLS fitting error.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (evt: ChangeEvent<HTMLInputElement>) => {
    const file = evt.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    if (!uploadName) {
      setUploadName(file.name.replace(/\.csv$/i, ''));
    }
  };

  const handleUploadSubmit = async () => {
    setError(null);
    try {
      const res = await fetch('/api/datasets/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: uploadName || 'Uploaded CSV Dataset',
          domain: uploadDomain,
          csvText,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Upload failed.');
      await onDatasetsChanged(json.dataset.id);
      setSelectedId(json.dataset.id);
      setShowPanel('none');
      setCsvText('');
      setUploadName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV upload failed.');
    }
  };

  const handleGenerateSubmit = async () => {
    setError(null);
    try {
      const res = await fetch('/api/datasets/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: genName,
          domain: genDomain,
          rows: genRows,
          noiseLevel: genNoise,
          predictorAName: genPredA,
          predictorBName: genPredB,
          predictorCName: genPredC,
          targetName: genTarget,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Generation failed.');
      await onDatasetsChanged(json.dataset.id);
      setSelectedId(json.dataset.id);
      setShowPanel('none');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dataset generation failed.');
    }
  };

  const handleDeleteDataset = async () => {
    if (!dataset) return;
    setError(null);
    const res = await fetch(`/api/datasets/${dataset.id}`, { method: 'DELETE' });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || 'Could not delete dataset.');
      return;
    }
    await onDatasetsChanged();
    const remaining = datasets.filter((d) => d.id !== dataset.id);
    if (remaining[0]) setSelectedId(remaining[0].id);
  };

  const olsScatterData = useMemo(() => {
    const ols = analysis?.ols;
    if (!ols) return [];
    return ols.fitted.map((fit, idx) => ({
      fitted: fit,
      observed: ols.observed[idx],
      residual: ols.residuals[idx],
      row: ols.rowIndices[idx],
    }));
  }, [analysis]);

  const isBuiltin =
    selectedId.startsWith('ds-microgrid') ||
    selectedId.startsWith('ds-clinical') ||
    selectedId.startsWith('ds-battery');

  const pageSize = 12;
  const totalPages = dataset ? Math.ceil(dataset.rows.length / pageSize) : 1;
  const pageRows = dataset ? dataset.rows.slice(page * pageSize, (page + 1) * pageSize) : [];

  return (
    <div className="space-y-8">
      {/* Header & Dataset actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Scientific Data Processing Lab
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Audit descriptive distributions, inspect Pearson/Spearman correlations, fit multiple
            OLS regressions, and examine residual diagnostics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-700"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} (n={d.rowCount})
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowPanel(showPanel === 'upload' ? 'none' : 'upload')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload CSV
          </button>
          <button
            onClick={() => setShowPanel(showPanel === 'generate' ? 'none' : 'generate')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Generate Dataset
          </button>
          {!isBuiltin && dataset && (
            <button
              onClick={handleDeleteDataset}
              aria-label="Delete custom dataset"
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-md text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Upload CSV drawer */}
      {showPanel === 'upload' && (
        <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Import CSV dataset to SQLite</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              placeholder="Dataset name"
              value={uploadName}
              onChange={(e) => setUploadName(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <input
              placeholder="Research domain"
              value={uploadDomain}
              onChange={(e) => setUploadDomain(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
            <label className="inline-flex items-center justify-center px-3 py-2 text-sm border border-dashed border-slate-300 rounded-md text-slate-600 hover:bg-slate-50 cursor-pointer">
              Choose .csv file
              <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
            </label>
          </div>
          <textarea
            rows={5}
            placeholder="Or paste CSV text directly (first row headers, at least 3 numeric rows)..."
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md"
          />
          <div className="flex items-center gap-3">
            <button
              onClick={handleUploadSubmit}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
            >
              Save to SQLite
            </button>
            <button
              onClick={() => setShowPanel('none')}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Generate synthetic dataset drawer */}
      {showPanel === 'generate' && (
        <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Synthesize controlled experimental dataset
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <label className="space-y-1 text-xs text-slate-600">
              <span>Dataset name</span>
              <input value={genName} onChange={(e) => setGenName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Domain</span>
              <input value={genDomain} onChange={(e) => setGenDomain(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Observations (20–250)</span>
              <input type="number" min={20} max={250} value={genRows} onChange={(e) => setGenRows(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Residual noise σ</span>
              <input type="number" step="0.2" min={0.2} max={12} value={genNoise} onChange={(e) => setGenNoise(Number(e.target.value))} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Predictor 1</span>
              <input value={genPredA} onChange={(e) => setGenPredA(e.target.value)} className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Predictor 2</span>
              <input value={genPredB} onChange={(e) => setGenPredB(e.target.value)} className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Predictor 3</span>
              <input value={genPredC} onChange={(e) => setGenPredC(e.target.value)} className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md text-slate-900" />
            </label>
            <label className="space-y-1 text-xs text-slate-600">
              <span>Target variable (Y)</span>
              <input value={genTarget} onChange={(e) => setGenTarget(e.target.value)} className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md text-slate-900" />
            </label>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleGenerateSubmit}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
            >
              Generate & Save
            </button>
            <button
              onClick={() => setShowPanel('none')}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Dataset metadata summary & sub-tabs */}
      {dataset && (
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="text-xs text-slate-500">
            <span className="font-medium text-slate-800">{dataset.domain}</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{dataset.rowCount} rows</span>
            <span aria-hidden="true"> · </span>
            <span className="font-mono tabular-nums">{dataset.columns.length} columns</span>
            <span aria-hidden="true"> · </span>
            <span>Source: {dataset.source}</span>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start">
            {(
              [
                ['descriptives', 'Descriptives'],
                ['correlations', 'Correlations'],
                ['ols', 'OLS Regression'],
                ['records', 'Raw Records'],
              ] as [LabSubTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setSubTab(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  subTab === id
                    ? 'bg-white text-slate-900 border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && (
        <p className="text-sm text-slate-500 font-mono">Computing statistical diagnostics...</p>
      )}

      {/* Sub-tab 1: Descriptives & Distribution Histogram */}
      {analysis && subTab === 'descriptives' && (
        <div className="space-y-8">
          <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Variable</th>
                  <th className="py-3 px-3 font-semibold text-right">n</th>
                  <th className="py-3 px-3 font-semibold text-right">Missing</th>
                  <th className="py-3 px-3 font-semibold text-right">Mean</th>
                  <th className="py-3 px-3 font-semibold text-right">Std Dev</th>
                  <th className="py-3 px-3 font-semibold text-right">Median</th>
                  <th className="py-3 px-3 font-semibold text-right">IQR</th>
                  <th className="py-3 px-3 font-semibold text-right">Min</th>
                  <th className="py-3 px-3 font-semibold text-right">Max</th>
                  <th className="py-3 px-3 font-semibold text-right">Skew</th>
                  <th className="py-3 px-4 font-semibold text-right">Outliers</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums text-slate-700">
                {analysis.descriptives.map((stat) => (
                  <tr key={stat.column} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{stat.column}</td>
                    <td className="py-2.5 px-3 text-right">{stat.n}</td>
                    <td className="py-2.5 px-3 text-right">{stat.missing}</td>
                    <td className="py-2.5 px-3 text-right">{stat.mean.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right">{stat.std.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right">{stat.median.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right">{stat.iqr.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right">{stat.min.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right">{stat.max.toFixed(2)}</td>
                    <td className="py-2.5 px-3 text-right">{stat.skewness.toFixed(2)}</td>
                    <td className="py-2.5 px-4 text-right">{stat.outlierCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Variable distribution histogram</h2>
                <p className="text-xs text-slate-500">Eight equal-width bins computed across complete observations</p>
              </div>
              <select
                value={histVar}
                onChange={(e) => setHistVar(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
              >
                {analysis.numericColumns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analysis.histograms[histVar] || []} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Frequency" fill="#1d4ed8" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Correlations Heatmap */}
      {analysis && subTab === 'correlations' && (
        <div className="space-y-8">
          <div className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Correlation matrix heatmap</h2>
                <p className="text-xs text-slate-500">Cobalt indicates positive association · Crimson indicates negative association</p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                <button
                  onClick={() => setCorrMethod('pearson')}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    corrMethod === 'pearson' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
                  }`}
                >
                  Pearson (r)
                </button>
                <button
                  onClick={() => setCorrMethod('spearman')}
                  className={`px-3 py-1 text-xs font-medium rounded cursor-pointer ${
                    corrMethod === 'spearman' ? 'bg-white text-slate-900 border border-slate-200' : 'text-slate-600'
                  }`}
                >
                  Spearman (ρ)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="border-separate border-spacing-1 text-xs font-mono tabular-nums">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-slate-500 font-normal">Variable</th>
                    {analysis.correlations.columns.map((col) => (
                      <th key={col} className="p-2 text-center text-slate-700 font-medium max-w-[110px] truncate">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {analysis.correlations.columns.map((rowCol, i) => (
                    <tr key={rowCol}>
                      <td className="p-2 font-medium text-slate-900 whitespace-nowrap">{rowCol}</td>
                      {analysis.correlations.columns.map((colName, j) => {
                        const val =
                          corrMethod === 'pearson'
                            ? analysis.correlations.pearson[i][j]
                            : analysis.correlations.spearman[i][j];
                        const darkText = Math.abs(val) < 0.6;
                        return (
                          <td
                            key={colName}
                            style={{ backgroundColor: corrCellColor(val) }}
                            className={`p-2.5 text-center rounded-sm min-w-[76px] ${
                              darkText ? 'text-slate-900' : 'text-white font-semibold'
                            }`}
                          >
                            {val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Variable A</th>
                  <th className="py-3 px-4 font-semibold">Variable B</th>
                  <th className="py-3 px-3 font-semibold text-right">Pearson r</th>
                  <th className="py-3 px-3 font-semibold text-right">p-value</th>
                  <th className="py-3 px-3 font-semibold text-right">Spearman ρ</th>
                  <th className="py-3 px-4 font-semibold text-right">n</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums text-slate-700">
                {analysis.correlations.strongestPairs.map((pair) => (
                  <tr key={`${pair.varA}-${pair.varB}`} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 text-slate-900">{pair.varA}</td>
                    <td className="py-2.5 px-4 text-slate-900">{pair.varB}</td>
                    <td className="py-2.5 px-3 text-right">{pair.pearsonR.toFixed(4)}</td>
                    <td className="py-2.5 px-3 text-right">{pair.pearsonP.toFixed(5)}</td>
                    <td className="py-2.5 px-3 text-right">{pair.spearmanRho.toFixed(4)}</td>
                    <td className="py-2.5 px-4 text-right">{pair.n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: OLS Regression */}
      {analysis && subTab === 'ols' && (
        <div className="space-y-8">
          <div className="bg-white border border-slate-200 rounded-md p-6 space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
              <div className="lg:col-span-3 space-y-1.5">
                <label htmlFor="ols-target" className="block text-xs font-medium text-slate-600">
                  Target variable (Y)
                </label>
                <select
                  id="ols-target"
                  value={targetVar}
                  onChange={(e) => {
                    const next = e.target.value;
                    setTargetVar(next);
                    setPredictors((prev) => prev.filter((c) => c !== next));
                  }}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md bg-white"
                >
                  {analysis.numericColumns.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-7 space-y-1.5">
                <span className="block text-xs font-medium text-slate-600">Predictors (X)</span>
                <div className="flex flex-wrap gap-3">
                  {analysis.numericColumns
                    .filter((c) => c !== targetVar)
                    .map((col) => (
                      <label key={col} className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={predictors.includes(col)}
                          onChange={() =>
                            setPredictors((prev) =>
                              prev.includes(col)
                                ? prev.length > 1
                                  ? prev.filter((p) => p !== col)
                                  : prev
                                : [...prev, col]
                            )
                          }
                          className="rounded border-slate-300 text-blue-700"
                        />
                        {col}
                      </label>
                    ))}
                </div>
              </div>
              <div className="lg:col-span-2 lg:text-right">
                <button
                  onClick={handleRefitOLS}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer whitespace-nowrap"
                >
                  Fit OLS Model
                </button>
              </div>
            </div>

            {analysis.ols && (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-6 pt-5 border-t border-slate-200">
                <div>
                  <p className="text-xs text-slate-500">R²</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {analysis.ols.rSquared.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Adjusted R²</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {analysis.ols.adjRSquared.toFixed(4)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">F-statistic</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {analysis.ols.fStat.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">RMSE</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {analysis.ols.rmse.toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Durbin-Watson</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {analysis.ols.durbinWatson.toFixed(3)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Jarque-Bera p</p>
                  <p className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                    {analysis.ols.jarqueBeraP.toFixed(3)}
                  </p>
                </div>
              </div>
            )}
          </div>

          {analysis.ols && (
            <>
              <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Term</th>
                      <th className="py-3 px-3 font-semibold text-right">Estimate (β)</th>
                      <th className="py-3 px-3 font-semibold text-right">Std. Error</th>
                      <th className="py-3 px-3 font-semibold text-right">t-stat</th>
                      <th className="py-3 px-3 font-semibold text-right">p-value</th>
                      <th className="py-3 px-3 font-semibold text-right">95% CI</th>
                      <th className="py-3 px-3 font-semibold text-right">VIF</th>
                      <th className="py-3 px-4 font-semibold text-right">α = 0.05</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 font-mono tabular-nums text-slate-700">
                    {analysis.ols.coefficients.map((coef) => (
                      <tr key={coef.term} className="hover:bg-slate-50">
                        <td className="py-2.5 px-4 font-medium text-slate-900">{coef.term}</td>
                        <td className="py-2.5 px-3 text-right">{coef.estimate.toFixed(4)}</td>
                        <td className="py-2.5 px-3 text-right">{coef.stdError.toFixed(4)}</td>
                        <td className="py-2.5 px-3 text-right">{coef.tStat.toFixed(3)}</td>
                        <td className="py-2.5 px-3 text-right">{coef.pValue.toFixed(5)}</td>
                        <td className="py-2.5 px-3 text-right">
                          [{coef.ci95Low.toFixed(3)}, {coef.ci95High.toFixed(3)}]
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {coef.vif !== null ? coef.vif.toFixed(2) : '—'}
                        </td>
                        <td
                          className={`py-2.5 px-4 text-right font-sans font-medium ${
                            coef.significant ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {coef.significant ? 'Significant' : 'Not significant'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-md p-6 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Actual vs fitted values</h3>
                    <p className="text-xs text-slate-500">Tighter clustering along y = x indicates lower prediction error</p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" dataKey="fitted" name="Fitted" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis type="number" dataKey="observed" name="Observed" tick={{ fontSize: 11, fill: '#475569' }} />
                        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                        <Scatter name="Observations" data={olsScatterData} fill="#1d4ed8" fillOpacity={0.75} />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-md p-6 space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Residuals vs fitted values</h3>
                    <p className="text-xs text-slate-500">Symmetric scatter around 0 supports linearity and homoscedasticity</p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis type="number" dataKey="fitted" name="Fitted" tick={{ fontSize: 11, fill: '#475569' }} />
                        <YAxis type="number" dataKey="residual" name="Residual" tick={{ fontSize: 11, fill: '#475569' }} />
                        <ReferenceLine y={0} stroke="#0f172a" strokeDasharray="4 4" />
                        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                        <Scatter name="Residuals" data={olsScatterData} fill="#047857" fillOpacity={0.75} />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Sub-tab 4: Raw SQLite Records */}
      {dataset && subTab === 'records' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-md overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">#</th>
                  {dataset.columns.map((c) => (
                    <th key={c.name} className="py-3 px-3 font-semibold whitespace-nowrap">
                      {c.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono tabular-nums text-slate-700">
                {pageRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-slate-50">
                    <td className="py-2 px-4 text-slate-400">{page * pageSize + rIdx + 1}</td>
                    {dataset.columns.map((c) => (
                      <td key={c.name} className="py-2 px-3 whitespace-nowrap">
                        {row[c.name] === null ? '—' : String(row[c.name])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="px-3 py-1.5 border border-slate-300 rounded-md bg-white disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="px-3 py-1.5 border border-slate-300 rounded-md bg-white disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
