'use client';

import { useMemo } from 'react';
import ReactFlow, {
  Background,
  Controls,
  type Node,
  type Edge,
  BackgroundVariant,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { FundFlowResult } from '@/types';
import { truncateAddress } from '@/lib/api';

const DEPTH_COLORS = ['#9945ff', '#3b82f6', '#06b6d4', '#10b981'];

interface FundFlowGraphProps {
  result: FundFlowResult;
}

export function FundFlowGraph({ result }: FundFlowGraphProps) {
  const { nodes: rfNodes, edges: rfEdges } = useMemo(() => {
    const byDepth = new Map<number, typeof result.nodes>();
    for (const node of result.nodes) {
      if (!byDepth.has(node.depth)) byDepth.set(node.depth, []);
      byDepth.get(node.depth)!.push(node);
    }

    const nodes: Node[] = result.nodes.map((n) => {
      const color = DEPTH_COLORS[n.depth] ?? DEPTH_COLORS[DEPTH_COLORS.length - 1];
      const depthGroup = byDepth.get(n.depth) ?? [];
      const indexInDepth = depthGroup.indexOf(n);
      const totalInDepth = depthGroup.length;
      const x = n.depth * 280;
      const y = (indexInDepth - (totalInDepth - 1) / 2) * 110;

      return {
        id: n.address,
        position: { x, y },
        data: {
          label: (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 44, height: 44, borderRadius: '50%',
                background: color + '22',
                border: `2px solid ${color}`,
                margin: '0 auto 4px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 9, color: 'white', fontWeight: 'bold',
              }}>
                {n.depth === 0 ? 'SEED' : `L${n.depth}`}
              </div>
              <div style={{ fontSize: 10, color: '#a0a0b8', fontFamily: 'monospace' }}>
                {truncateAddress(n.address, 4)}
              </div>
              {n.receivedSol > 0 && (
                <div style={{ fontSize: 9, color, marginTop: 1 }}>
                  {n.receivedSol.toFixed(3)} SOL
                </div>
              )}
            </div>
          ),
        },
        style: { background: 'transparent', border: 'none', width: 95 },
      };
    });

    const edges: Edge[] = result.edges.map((e, i) => {
      const fromNode = result.nodes.find((n) => n.address === e.from);
      const depth = fromNode?.depth ?? 0;
      const color = DEPTH_COLORS[depth] ?? DEPTH_COLORS[DEPTH_COLORS.length - 1];
      return {
        id: `edge-${i}`,
        source: e.from,
        target: e.to,
        label: `${e.amountSol.toFixed(3)} SOL`,
        style: { stroke: color, strokeWidth: 1.5 },
        markerEnd: { type: MarkerType.ArrowClosed, color },
        labelStyle: { fill: '#a0a0b8', fontSize: 9 },
        labelBgStyle: { fill: '#111118', fillOpacity: 0.85 },
        animated: true,
      };
    });

    return { nodes, edges };
  }, [result]);

  return (
    <ReactFlow
      nodes={rfNodes}
      edges={rfEdges}
      fitView
      fitViewOptions={{ padding: 0.25 }}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#2a2a3f" />
      <Controls style={{ background: '#111118', border: '1px solid #2a2a3f', borderRadius: 8 }} />
    </ReactFlow>
  );
}
