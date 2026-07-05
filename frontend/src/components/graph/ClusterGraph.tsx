'use client';

import { useMemo } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  BackgroundVariant,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { ClusterMapResult } from '@/types';
import { truncateAddress } from '@/lib/api';

// One distinct color per cluster (up to 6)
const CLUSTER_COLORS = ['#9945ff', '#14f195', '#f97316', '#3b82f6', '#ec4899', '#f59e0b'];
const ISOLATED_COLOR = '#4a4a6a';

const EDGE_COLORS: Record<string, string> = {
  bundle:    '#f97316', // orange
  'co-funded': '#a855f7', // purple
};

interface ClusterGraphProps {
  result: ClusterMapResult;
}

export function ClusterGraph({ result }: ClusterGraphProps) {
  const { nodes: rfNodes, edges: rfEdges } = useMemo(() => {
    const positions = new Map<string, { x: number; y: number }>();

    // Layout: each cluster in a circle, clusters spaced horizontally
    result.clusters.forEach((cluster, clusterIdx) => {
      const centerX = clusterIdx * 420;
      const centerY = 0;
      const radius = Math.max(90, cluster.size * 35);
      cluster.wallets.forEach((wallet, i) => {
        const angle = (i / cluster.size) * 2 * Math.PI - Math.PI / 2;
        positions.set(wallet, {
          x: centerX + radius * Math.cos(angle),
          y: centerY + radius * Math.sin(angle),
        });
      });
    });

    // Isolated nodes stacked to the right
    const rightX = result.clusters.length > 0 ? result.clusters.length * 420 + 80 : 0;
    result.isolated.forEach((addr, i) => {
      positions.set(addr, {
        x: rightX,
        y: (i - result.isolated.length / 2) * 85,
      });
    });

    const nodes: Node[] = result.nodes.map((n) => {
      const color = n.clusterId >= 0 && n.clusterId < CLUSTER_COLORS.length
        ? CLUSTER_COLORS[n.clusterId]
        : ISOLATED_COLOR;
      const pos = positions.get(n.address) ?? { x: 0, y: 0 };
      const badges = [
        n.isFirstBuyer ? '★' : '',
        n.isTopHolder  ? '◆' : '',
      ].filter(Boolean).join('');

      return {
        id: n.address,
        position: pos,
        data: {
          label: (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 42, height: 42, borderRadius: '50%',
                background: color + '22',
                border: `2px solid ${color}`,
                margin: '0 auto 3px',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 9, color, fontWeight: 'bold',
              }}>
                {badges || truncateAddress(n.address, 2)}
              </div>
              <div style={{ fontSize: 9, color: '#a0a0b8', fontFamily: 'monospace' }}>
                {truncateAddress(n.address, 4)}
              </div>
            </div>
          ),
        },
        style: { background: 'transparent', border: 'none', width: 85 },
      };
    });

    const edges: Edge[] = result.edges.map((e, i) => {
      const color = EDGE_COLORS[e.type] ?? '#ffffff44';
      return {
        id: `e-${i}`,
        source: e.from,
        target: e.to,
        style: { stroke: color, strokeWidth: 1.5, strokeDasharray: e.type === 'bundle' ? '4 3' : undefined },
        type: 'straight',
      };
    });

    return { nodes, edges };
  }, [result]);

  return (
    <ReactFlow
      nodes={rfNodes}
      edges={rfEdges}
      fitView
      fitViewOptions={{ padding: 0.2 }}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#2a2a3f" />
      <Controls style={{ background: '#111118', border: '1px solid #2a2a3f', borderRadius: 8 }} />
      <MiniMap
        style={{ background: '#0a0a0f', border: '1px solid #2a2a3f', borderRadius: 8 }}
        nodeColor={(n) => {
          const node = result.nodes.find((rn) => rn.address === n.id);
          if (!node || node.clusterId < 0) return ISOLATED_COLOR;
          return CLUSTER_COLORS[node.clusterId] ?? ISOLATED_COLOR;
        }}
      />
    </ReactFlow>
  );
}
