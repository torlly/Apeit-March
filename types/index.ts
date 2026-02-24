export interface EligibleUser {
  id: string
  walletAddress: string
  totalTradingVolume: number
  qualifiedTradingVolume?: number
  taxWalletTransactions: number
  taxWalletFees?: number
  taxVerified?: boolean
  linkedWallets?: LinkedWalletBreakdown[]
  cashbackEligible: number
  cashbackAmount: number
  lastTransaction: string | null
  chain: 'SOL' | 'ETH' | 'BNB'
  status: 'active' | 'pending' | 'processed' | 'approved' | 'paid'
  joinDate: string
}

export interface LinkedWalletBreakdown {
  walletAddress: string
  chain: 'SOL' | 'ETH' | 'BNB'
  swapCount: number
  volumeUsd: number
  taxTxCount: number
  taxFeesUsd: number
  lastComputedAt: string | null
}

export interface TaxWallet {
  address: string
  chain: 'SOL' | 'ETH' | 'BNB'
  totalVolume: number
  transactionCount: number
  lastActivity: string
}

export interface CashbackCalculation {
  user: EligibleUser
  tradingVolume: number
  cashbackRate: number
  calculatedCashback: number
  status: 'pending' | 'approved' | 'paid'
}

export interface AirdropCalculation {
  user: EligibleUser
  tradingVolume: number
  airdropRate: number
  calculatedAirdrop: number
  status: 'pending' | 'approved' | 'paid'
}






