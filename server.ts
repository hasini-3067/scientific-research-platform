import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { executeResearchPipeline } from './server/agents.ts';
import { CURRICULUM_OBJECTIVES } from './server/curriculum.ts';
import { generateSyntheticDataset, parseCsvDataset } from './server/datasets.ts';
import {
  deleteDataset,
  deleteResearchRun,
  getCurriculumProgress,
  getDatabaseSummary,
  getDataset,
  getResearchRun,
  getRunEvents,
  initDatabase,
  listDatasets,
  listResearchRuns,
  saveCurriculumProgress,
  saveDataset,
} from './server/db.ts';
import { runFullAnalysis } from './server/stats.ts';
import type { ProviderMode } from './src/types.ts';

async function startServer() {
  await initDatabase();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '4mb' }));

  // System health & SQLite database summary
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      database: getDatabaseSummary(),
    });
  });

  // Datasets CRUD
  app.get('/api/datasets', (_req: Request, res: Response) => {
    res.json({ datasets: listDatasets() });
  });

  app.get('/api/datasets/:id', (req: Request, res: Response) => {
    const ds = getDataset(String(req.params.id));
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.json({ dataset: ds });
  });

  app.post('/api/datasets/upload', (req: Request, res: Response) => {
    try {
      const { name, domain, description, csvText } = req.body ?? {};
      if (!name || typeof name !== 'string' || !csvText || typeof csvText !== 'string') {
        res.status(400).json({ error: 'Dataset name and CSV content are required.' });
        return;
      }
      const dataset = parseCsvDataset(name, String(domain || ''), String(description || ''), csvText);
      saveDataset(dataset);
      res.status(201).json({ dataset });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to parse CSV.' });
    }
  });

  app.post('/api/datasets/generate', (req: Request, res: Response) => {
    try {
      const body = req.body ?? {};
      const dataset = generateSyntheticDataset({
        name: String(body.name || 'Generated Lab Dataset'),
        domain: String(body.domain || 'Computational Study'),
        rows: Number(body.rows) || 60,
        noiseLevel: Number(body.noiseLevel) || 2.5,
        predictorAName: String(body.predictorAName || 'dosage_level'),
        predictorBName: String(body.predictorBName || 'thermal_load'),
        predictorCName: String(body.predictorCName || 'catalyst_ratio'),
        targetName: String(body.targetName || 'yield_index'),
      });
      saveDataset(dataset);
      res.status(201).json({ dataset });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to generate dataset.' });
    }
  });

  app.delete('/api/datasets/:id', (req: Request, res: Response) => {
    const id = String(req.params.id);
    if (id.startsWith('ds-microgrid') || id.startsWith('ds-clinical') || id.startsWith('ds-battery')) {
      res.status(400).json({ error: 'Starter sample datasets cannot be deleted.' });
      return;
    }
    const ok = deleteDataset(id);
    if (!ok) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // Statistical analysis endpoint
  app.post('/api/datasets/:id/analyze', (req: Request, res: Response) => {
    const ds = getDataset(String(req.params.id));
    if (!ds) {
      res.status(404).json({ error: 'Dataset not found.' });
      return;
    }
    const { targetVariable, predictors } = req.body ?? {};
    const bundle = runFullAnalysis(
      ds,
      typeof targetVariable === 'string' ? targetVariable : undefined,
      Array.isArray(predictors) ? predictors.map(String) : undefined
    );
    res.json({ analysis: bundle });
  });

  // Research runs CRUD
  app.get('/api/runs', (_req: Request, res: Response) => {
    res.json({ runs: listResearchRuns() });
  });

  app.get('/api/runs/:id', (req: Request, res: Response) => {
    const run = getResearchRun(String(req.params.id));
    if (!run) {
      res.status(404).json({ error: 'Research run not found.' });
      return;
    }
    const events = getRunEvents(run.id);
    res.json({ run, events });
  });

  app.delete('/api/runs/:id', (req: Request, res: Response) => {
    deleteResearchRun(String(req.params.id));
    res.json({ ok: true });
  });

  // Real SSE streaming endpoint for the 7-agent collaborative pipeline
  app.post('/api/research/run-stream', async (req: Request, res: Response) => {
    const { title, researchQuestion, datasetId, targetVariable, predictors, providerMode } = req.body ?? {};
    const dataset = getDataset(String(datasetId || ''));
    if (!dataset) {
      res.status(404).json({ error: 'Selected dataset not found.' });
      return;
    }
    if (!researchQuestion || typeof researchQuestion !== 'string' || researchQuestion.trim().length < 8) {
      res.status(400).json({ error: 'Please enter a research question (at least 8 characters).' });
      return;
    }

    const mode: ProviderMode = providerMode === 'gemini' ? 'gemini' : 'offline';

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const send = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await executeResearchPipeline(
        {
          title: String(title || `${dataset.name} Analysis`),
          researchQuestion: researchQuestion.trim(),
          dataset,
          targetVariable: String(targetVariable || ''),
          predictors: Array.isArray(predictors) ? predictors.map(String) : [],
          providerMode: mode,
        },
        { send }
      );
    } catch (err) {
      send('error', { message: err instanceof Error ? err.message : 'Streaming pipeline failed.' });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // Curriculum objectives & persistent progress
  app.get('/api/curriculum', (_req: Request, res: Response) => {
    res.json({
      objectives: CURRICULUM_OBJECTIVES,
      progress: getCurriculumProgress(),
    });
  });

  app.put('/api/curriculum/:number', (req: Request, res: Response) => {
    const num = Number(req.params.number);
    if (!Number.isInteger(num) || num < 1 || num > 5) {
      res.status(400).json({ error: 'Objective number must be between 1 and 5.' });
      return;
    }
    const { completedStepIds, notes } = req.body ?? {};
    const record = {
      objectiveNumber: num,
      completedStepIds: Array.isArray(completedStepIds) ? completedStepIds.map(String) : [],
      notes: typeof notes === 'string' ? notes : '',
      updatedAt: new Date().toISOString(),
    };
    saveCurriculumProgress(record);
    res.json({ progress: record });
  });

  // Mount Vite middleware in development, static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SciFlow Lab server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SciFlow Lab server:', err);
  process.exit(1);
});
