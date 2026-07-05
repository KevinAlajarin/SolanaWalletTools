'use client';

import { useCallback, useMemo } from 'react';
import ReactFlow, {
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  BackgroundVariant,
  MarkerType,
} from 'reactflow';
import 'reactflow/dist/style.css';
import type { WalletPath, WalletRelationResult } from '@/types';
import { truncateAddress } from '@/lib/api';

interface WalletGraphProps {
  relation?: WalletRelationResult;
  paths?: WalletPath[];
  walletA?: string;
  walletB?: string;
}

const NODE_COLORS = {
  source: '#9945ff',
  target: '#14f195',
  intermediate: '#3a3a5a',
};

function buildNodesAndEdges(
  walletA: string,
  walletB: string,
  paths: WalletPath[]
): { nodes: Node[]; edges: Edge[] } {
  const nodeMap = new Map<string, Node>();
  const edgeMap = new Map<string, Edge>();

  const addNode = (address: string, x: number, y: number) => {
    if (nodeMap.has(address)) return;
    const isA = address === walletA;
    const isB = address === walletB;
    nodeMap.set(address, {
      id: address,
      position: { x, y },
      data: {
        label: (
          <div className="text-center">
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: isA ? NODE_COLORS.source : isB ? NODE_COLORS.target : NODE_COLORS.intermediate,
                margin: '0 auto 4px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 10,
                color: 'white',
                fontWeight: 'bold',
                border: (isA || isB) ? '2px solid rgba(255,255,255,0.3)' : '1px solid rgba(255,255,255,0.1)',
              }}
            >
              {isA ? 'A' : isB ? 'B' : truncateAddress(address, 2)}
            </div>
            <div style={{ fontSize: 10, color: '#a0a0b8', fontFamily: 'monospace' }}>
              {truncateAddress(address)}
            </div>
          </div>
        ),
      },
      style: {
        background: 'transparent',
        border: 'none',
        width: 80,
      },
    });
  };

  paths.forEach((p, pathIdx) => {
    const stepX = 200;
    const baseY = pathIdx * 140;

    p.path.forEach((addr, i) => {
      addNode(addr, i * stepX + 60, baseY + 60);
    });

    for (let i = 0; i < p.path.length - 1; i++) {
      const edgeId = `${p.path[i]}-${p.path[i + 1]}-${pathIdx}`;
      if (!edgeMap.has(edgeId)) {
        edgeMap.set(edgeId, {
          id: edgeId,
          source: p.path[i],
          target: p.path[i + 1],
          label: p.depth === 1 ? `${p.transactions} tx · ${p.volumeDisplay}` : '',
          style: { stroke: '#9945ff', strokeWidth: 2 },
          markerEnd: { type: MarkerType.ArrowClosed, color: '#9945ff' },
          labelStyle: { fill: '#a0a0b8', fontSize: 10 },
          labelBgStyle: { fill: '#111118', fillOpacity: 0.8 },
          animated: true,
        });
      }
    }
  });

  return {
    nodes: [...nodeMap.values()],
    edges: [...edgeMap.values()],
  };
}

export function WalletGraph({ relation, paths = [], walletA, walletB }: WalletGraphProps) {
  const allPaths = useMemo(() => {
    if (paths.length > 0) return paths;
    if (relation?.directConnection && walletA && walletB) {
      return [{
        path: [walletA, walletB],
        depth: 1,
        transactions: relation.totalTransactions,
        volume: relation.totalVolumeSol,
        volumeDisplay: `${relation.totalVolumeSol.toFixed(3)} SOL`,
      }];
    }
    return [];
  }, [paths, relation, walletA, walletB]);

  const { nodes, edges } = useMemo(() => {
    if (!walletA || !walletB || allPaths.length === 0) {
      return { nodes: [], edges: [] };
    }
    return buildNodesAndEdges(walletA, walletB, allPaths);
  }, [walletA, walletB, allPaths]);

  if (nodes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-muted text-sm">
        No connections to display
      </div>
    );
  }

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      fitView
      fitViewOptions={{ padding: 0.3 }}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable
      proOptions={{ hideAttribution: true }}
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={20}
        size={1}
        color="#2a2a3f"
      />
      <Controls
        style={{
          background: '#111118',
          border: '1px solid #2a2a3f',
          borderRadius: 8,
        }}
      />
      <MiniMap
        style={{
          background: '#0a0a0f',
          border: '1px solid #2a2a3f',
          borderRadius: 8,
        }}
        nodeColor={(n) => {
          if (n.id === walletA) return '#9945ff';
          if (n.id === walletB) return '#14f195';
          return '#3a3a5a';
        }}
      />
    </ReactFlow>
  );
}
