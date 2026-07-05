import { PrismaClient } from '@prisma/client';
import type { ParsedTransaction, TokenTransferInfo } from '../models/types.js';

export class WalletRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsertWallet(address: string, firstSeen?: Date, lastSeen?: Date) {
    return this.prisma.wallet.upsert({
      where: { address },
      create: { address, firstSeen, lastSeen },
      update: {
        ...(firstSeen && { firstSeen }),
        ...(lastSeen && { lastSeen }),
      },
    });
  }

  async saveTransactions(transactions: ParsedTransaction[]) {
    // Only save transactions where both sender and receiver are valid non-empty addresses
    const valid = transactions.filter((tx) => tx.sender && tx.receiver);
    if (valid.length === 0) return;

    const walletAddresses = new Set<string>();
    for (const tx of valid) {
      walletAddresses.add(tx.sender);
      walletAddresses.add(tx.receiver);
    }

    await Promise.all(
      [...walletAddresses].map((addr) => this.upsertWallet(addr))
    );

    const ops = valid.map((tx) =>
      this.prisma.transaction.upsert({
        where: { signature: tx.signature },
        create: {
          signature: tx.signature,
          timestamp: tx.timestamp,
          senderAddr: tx.sender,
          receiverAddr: tx.receiver,
          amount: tx.amount,
          fee: tx.fee,
          tokenAddress: tx.tokenAddress,
          tokenSymbol: tx.tokenSymbol,
          tokenAmount: tx.tokenAmount,
          txType: tx.txType,
          status: tx.status,
          slot: tx.slot,
        },
        update: {},
      })
    );

    return this.prisma.$transaction(ops);
  }

  async saveTokenTransfers(transfers: TokenTransferInfo[]) {
    const valid = transfers.filter((t) => t.sender && t.receiver);
    if (valid.length === 0) return;

    const walletAddresses = new Set<string>();
    for (const t of valid) {
      walletAddresses.add(t.sender);
      walletAddresses.add(t.receiver);
    }

    await Promise.all(
      [...walletAddresses].map((addr) => this.upsertWallet(addr))
    );

    // Insert each transfer, silently skip duplicates (P2002 unique constraint)
    const results = await Promise.allSettled(
      valid.map((t) =>
        this.prisma.tokenTransfer.create({
          data: {
            signature: t.signature,
            tokenAddress: t.tokenAddress,
            tokenSymbol: t.tokenSymbol,
            tokenName: t.tokenName,
            senderAddr: t.sender,
            receiverAddr: t.receiver,
            amount: t.amount,
            decimals: t.decimals,
            timestamp: t.timestamp,
          },
        })
      )
    );
    return results.filter((r) => r.status === 'fulfilled').length;
  }

  async findTransactionsBetween(walletA: string, walletB: string) {
    return this.prisma.transaction.findMany({
      where: {
        OR: [
          { senderAddr: walletA, receiverAddr: walletB },
          { senderAddr: walletB, receiverAddr: walletA },
        ],
      },
      orderBy: { timestamp: 'asc' },
    });
  }

  async findWalletCounterparties(address: string, limit = 50): Promise<string[]> {
    const sent = await this.prisma.transaction.findMany({
      where: { senderAddr: address },
      select: { receiverAddr: true },
      distinct: ['receiverAddr'],
      take: limit,
    });

    const received = await this.prisma.transaction.findMany({
      where: { receiverAddr: address },
      select: { senderAddr: true },
      distinct: ['senderAddr'],
      take: limit,
    });

    const counterparties = new Set<string>([
      ...sent.map((t) => t.receiverAddr),
      ...received.map((t) => t.senderAddr),
    ]);
    counterparties.delete(address);

    return [...counterparties];
  }

  async saveWalletRelation(params: {
    walletAAddr: string;
    walletBAddr: string;
    depth: number;
    path: string[];
    totalTransactions: number;
    totalVolumeSol: number;
    firstInteraction?: Date;
    lastInteraction?: Date;
  }) {
    return this.prisma.walletRelation.upsert({
      where: {
        walletAAddr_walletBAddr: {
          walletAAddr: params.walletAAddr,
          walletBAddr: params.walletBAddr,
        },
      },
      create: {
        walletAAddr: params.walletAAddr,
        walletBAddr: params.walletBAddr,
        depth: params.depth,
        path: JSON.stringify(params.path),
        totalTransactions: params.totalTransactions,
        totalVolumeSol: params.totalVolumeSol,
        firstInteraction: params.firstInteraction,
        lastInteraction: params.lastInteraction,
      },
      update: {
        depth: params.depth,
        path: JSON.stringify(params.path),
        totalTransactions: params.totalTransactions,
        totalVolumeSol: params.totalVolumeSol,
        firstInteraction: params.firstInteraction,
        lastInteraction: params.lastInteraction,
      },
    });
  }

  async getTokenTransfersForWallet(address: string, tokenAddress: string) {
    return this.prisma.tokenTransfer.findMany({
      where: {
        tokenAddress,
        OR: [{ senderAddr: address }, { receiverAddr: address }],
      },
      orderBy: { timestamp: 'asc' },
    });
  }

  async getTransactionsForWallet(address: string) {
    return this.prisma.transaction.findMany({
      where: {
        OR: [{ senderAddr: address }, { receiverAddr: address }],
      },
      orderBy: { timestamp: 'desc' },
    });
  }
}
