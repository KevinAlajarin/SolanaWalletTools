import { Router } from 'express';
import type { WalletController } from '../controllers/WalletController.js';

export function createWalletRouter(controller: WalletController): Router {
  const router = Router();

  router.get('/history/:address', controller.getHistory);
  router.get('/balance/:address', controller.getBalance);
  router.post('/compare', controller.compareWallets);
  router.post('/paths', controller.findPaths);
  router.post('/token-analysis', controller.analyzeToken);
  router.post('/common-funder', controller.findCommonFunders);
  router.post('/bundle-detect', controller.detectBundles);
  router.post('/first-buyers', controller.getFirstBuyers);
  router.post('/top-holders', controller.getTopHolders);
  router.post('/wallet-ages', controller.analyzeWalletAges);
  router.post('/token-overlap', controller.findTokenHolderOverlap);
  router.post('/fund-flow', controller.traceFundFlow);
  router.post('/pnl-leaderboard', controller.getPnlLeaderboard);
  router.post('/coord-sell', controller.detectCoordinatedSells);
  router.post('/cluster-map', controller.buildClusterMap);
  router.post('/timeline', controller.getTokenTimeline);
  router.post('/snipers', controller.detectSnipers);
  router.post('/wash-trades', controller.detectWashTrades);
  router.post('/multi-wallet-pnl', controller.getMultiWalletPnl);

  return router;
}
