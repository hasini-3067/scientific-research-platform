import { useMemo } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  AGENT_METADATA,
  type AgentId,
  type AgentStatus,
  type AgentStepState,
} from '../types.ts';

interface AgentNodeData extends Record<string, unknown> {
  agentId: AgentId;
  order: number;
  name: string;
  deliverable: string;
  status: AgentStatus;
  summary: string;
  durationMs?: number;
  selected: boolean;
}

const STATUS_STYLE: Record<
  AgentStatus,
  { label: string; border: string; text: string; bg: string }
> = {
  idle: {
    label: 'Idle',
    border: 'border-slate-200',
    text: 'text-slate-500',
    bg: 'bg-white',
  },
  running: {
    label: 'Running',
    border: 'border-blue-600',
    text: 'text-blue-700',
    bg: 'bg-blue-50/40',
  },
  completed: {
    label: 'Completed',
    border: 'border-emerald-600',
    text: 'text-emerald-700',
    bg: 'bg-white',
  },
  revised: {
    label: 'Revised',
    border: 'border-amber-600',
    text: 'text-amber-700',
    bg: 'bg-amber-50/40',
  },
  error: {
    label: 'Error',
    border: 'border-rose-600',
    text: 'text-rose-700',
    bg: 'bg-rose-50/40',
  },
};

function AgentNodeCard({ data }: NodeProps<Node<AgentNodeData>>) {
  const s = STATUS_STYLE[data.status];
  return (
    <div
      className={`w-[220px] rounded-md border ${s.border} ${s.bg} p-3.5 transition-colors cursor-pointer ${
        data.selected ? 'ring-2 ring-blue-700 ring-offset-1' : ''
      }`}
    >
      <Handle type="target" position={Position.Left} className="!w-2 !h-2 !bg-slate-400 !border-white" />
      <Handle type="target" id="revise-in" position={Position.Bottom} className="!w-2 !h-2 !bg-amber-600 !border-white" />

      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
        <span className="text-slate-400">0{data.order}.</span>
        <span className={`font-medium ${s.text}`}>
          {s.label}
          {typeof data.durationMs === 'number' ? ` · ${data.durationMs}ms` : ''}
        </span>
      </div>

      <div className="mt-1.5 text-sm font-semibold text-slate-900 leading-snug">
        {data.name}
      </div>
      <div className="mt-1 text-[11px] text-slate-500 truncate">{data.deliverable}</div>
      <p className="mt-2 text-[11px] text-slate-600 leading-relaxed line-clamp-2 min-h-[32px]">
        {data.summary}
      </p>

      <Handle type="source" position={Position.Right} className="!w-2 !h-2 !bg-slate-400 !border-white" />
      <Handle type="source" id="revise-out" position={Position.Bottom} className="!w-2 !h-2 !bg-amber-600 !border-white" />
    </div>
  );
}

const nodeTypes = { agentNode: AgentNodeCard };

interface AgentFlowGraphProps {
  agents: Record<AgentId, AgentStepState>;
  selectedAgentId: AgentId;
  revisionCount: number;
  onSelectAgent: (agentId: AgentId) => void;
}

export function AgentFlowGraph({
  agents,
  selectedAgentId,
  revisionCount,
  onSelectAgent,
}: AgentFlowGraphProps) {
  const positions: Record<AgentId, { x: number; y: number }> = {
    research_lead: { x: 20, y: 30 },
    literature: { x: 280, y: 30 },
    data: { x: 540, y: 30 },
    hypothesis: { x: 800, y: 30 },
    experiment: { x: 150, y: 200 },
    critic: { x: 430, y: 200 },
    report: { x: 710, y: 200 },
  };

  const nodes: Node<AgentNodeData>[] = useMemo(
    () =>
      AGENT_METADATA.map((meta) => {
        const state = agents[meta.id];
        return {
          id: meta.id,
          type: 'agentNode',
          position: positions[meta.id],
          data: {
            agentId: meta.id,
            order: meta.order,
            name: meta.name,
            deliverable: meta.deliverable,
            status: state?.status ?? 'idle',
            summary: state?.summary || 'Awaiting execution.',
            durationMs: state?.durationMs,
            selected: selectedAgentId === meta.id,
          },
        };
      }),
    [agents, selectedAgentId]
  );

  const edges: Edge[] = useMemo(() => {
    const seq: [AgentId, AgentId][] = [
      ['research_lead', 'literature'],
      ['literature', 'data'],
      ['data', 'hypothesis'],
      ['hypothesis', 'experiment'],
      ['experiment', 'critic'],
      ['critic', 'report'],
    ];

    const mainEdges: Edge[] = seq.map(([source, target]) => {
      const active =
        agents[source]?.status === 'completed' ||
        agents[source]?.status === 'revised' ||
        agents[target]?.status === 'running';
      return {
        id: `${source}-${target}`,
        source,
        target,
        type: 'smoothstep',
        animated: agents[target]?.status === 'running',
        style: {
          stroke: active ? '#1d4ed8' : '#cbd5e1',
          strokeWidth: active ? 2 : 1.5,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: active ? '#1d4ed8' : '#94a3b8',
          width: 16,
          height: 16,
        },
      };
    });

    const reviseEdge: Edge = {
      id: 'critic-experiment-revise',
      source: 'critic',
      sourceHandle: 'revise-out',
      target: 'experiment',
      targetHandle: 'revise-in',
      type: 'smoothstep',
      label: revisionCount > 0 ? `Revision loop (${revisionCount}×)` : 'Revision if VIF ≥ 5',
      labelStyle: { fontSize: 10, fill: revisionCount > 0 ? '#b45309' : '#64748b', fontFamily: 'IBM Plex Mono' },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.95 },
      style: {
        stroke: revisionCount > 0 ? '#d97706' : '#94a3b8',
        strokeWidth: revisionCount > 0 ? 2 : 1.25,
        strokeDasharray: '5 4',
      },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: revisionCount > 0 ? '#d97706' : '#94a3b8',
        width: 14,
        height: 14,
      },
    };

    return [...mainEdges, reviseEdge];
  }, [agents, revisionCount]);

  return (
    <div className="h-[390px] w-full bg-slate-50 border border-slate-200 rounded-md overflow-hidden">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodeClick={(_evt, node) => onSelectAgent(node.id as AgentId)}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.5}
        maxZoom={1.35}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={true}
      >
        <Background color="#cbd5e1" gap={20} size={1} />
        <Controls showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
