import { supabase, supabaseLoose } from './supabase';
import type { Tier } from '@/types/database';

const TIER_CONFIG_CACHE_KEY = 'member_tier_config_cache_v1';
const TIER_CONFIG_CACHE_TTL_MS = 30 * 60 * 1000;

let tierConfigMemoryCache: { data: Tier[]; cachedAt: number } | null = null;

// Interface for referral statistics
export interface ReferralStats {
  totalReferrals: number;
  monthlyReferrals: number;
  totalEarnings: number;
}

// Interface for withdrawal request (form data)
export interface WithdrawalRequest {
  amount: number;
  walletType?: 'gopay' | 'dana';
  whatsappNumber: string;
  email: string;
}

// Interface for withdrawal result
export interface WithdrawalResult {
  success: boolean;
  error?: string;
}

export interface WithdrawRequestRow {
  id: string;
  user_id: string;
  amount: number;
  wallet_type?: 'gopay' | 'dana' | null;
  status: 'pending' | 'approved' | 'paid' | 'rejected';
  created_at: string;
}

const isTierConfigFresh = (cachedAt: number) =>
  Number.isFinite(cachedAt) && Date.now() - cachedAt <= TIER_CONFIG_CACHE_TTL_MS;

const readTierConfigCache = (): Tier[] | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(TIER_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { data?: Tier[]; cachedAt?: number };
    if (!Array.isArray(parsed.data) || !isTierConfigFresh(Number(parsed.cachedAt))) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
};

const writeTierConfigCache = (data: Tier[]) => {
  const payload = { data, cachedAt: Date.now() };
  tierConfigMemoryCache = payload;
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TIER_CONFIG_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage failure
  }
};

export const getCachedTierConfigSnapshot = (): Tier[] | null => {
  if (tierConfigMemoryCache && isTierConfigFresh(tierConfigMemoryCache.cachedAt)) {
    return tierConfigMemoryCache.data;
  }

  const cached = readTierConfigCache();
  if (cached && cached.length > 0) {
    tierConfigMemoryCache = { data: cached, cachedAt: Date.now() };
    return cached;
  }

  return null;
};

/**
 * Get referral statistics for a user
 */
export async function getReferralStats(userId: string): Promise<ReferralStats> {
  try {
    // Get user details
    const { data: user, error: userError } = await supabaseLoose
      .from('users')
      .select('monthly_referral_count, referral_code')
      .eq('id', userId)
      .single();

    if (userError) {
      console.error('Error fetching user for stats:', userError);
    }

    // Get total referrals
    let totalReferrals = 0;
    if (user?.referral_code) {
      const { count, error: referralError } = await supabase
        .from('users')
        .select('*', { count: 'exact', head: true })
        .eq('referred_by', user.referral_code);

      if (referralError) {
        console.error('Error fetching referral count:', referralError);
      } else {
        totalReferrals = count || 0;
      }
    }

    // Get total earnings from wallet_transactions
    const { data: transactions, error: transactionError } = await supabaseLoose
      .from('wallet_transactions')
      .select('amount')
      .eq('user_id', userId)
      .in('status', ['completed', 'approved'])
      .in('type', ['referral_bonus', 'cashback', 'bonus']);

    let totalEarnings = 0;
    if (!transactionError && transactions) {
      totalEarnings = transactions.reduce((sum: number, tx: any) => sum + parseInt(tx.amount || '0'), 0);
    }

    // Fallback calculation if transactions are empty but referrals exist (temporary measure)
    if (totalEarnings === 0 && (totalReferrals || 0) > 0) {
      totalEarnings = (totalReferrals || 0) * 10000;
    }

    return {
      totalReferrals: totalReferrals || 0,
      monthlyReferrals: user?.monthly_referral_count || 0,
      totalEarnings
    };
  } catch (error) {
    console.error('Error in getReferralStats:', error);
    return {
      totalReferrals: 0,
      monthlyReferrals: 0,
      totalEarnings: 0
    };
  }
}

/**
 * Submit withdrawal request
 */
export async function submitWithdrawal(
  userId: string, 
  withdrawalData: WithdrawalRequest
): Promise<WithdrawalResult> {
  try {
    // Check user balance
    const { data: userData, error: userError } = await supabaseLoose
      .from('users')
      .select('balance')
      .eq('id', userId)
      .single();

    if (userError || !userData) {
      return {
        success: false,
        error: 'User not found'
      };
    }

    const currentBalance = parseInt(userData.balance || '0');
    const withdrawalAmount = withdrawalData.amount;
    const adminFee = 5000;
    const totalAmount = withdrawalAmount + adminFee;

    // Check if user has sufficient balance
    if (currentBalance < totalAmount) {
      return {
        success: false,
        error: 'Insufficient balance'
      };
    }

    // Create withdrawal record
    const { error: withdrawalError } = await supabaseLoose
      .from('withdraw_requests')
      .insert({
        user_id: userId,
        amount: String(withdrawalAmount),
        wallet_type: withdrawalData.walletType || null,
        status: 'pending',
        created_at: new Date().toISOString()
      });

    if (withdrawalError) {
      console.error('Error creating withdrawal record:', withdrawalError);
      return {
        success: false,
        error: 'Failed to create withdrawal request'
      };
    }

    // Do not update balance here. Balance will be updated by admin approval flow.

    return {
      success: true
    };
  } catch (error) {
    console.error('Error in submitWithdrawal:', error);
    return {
      success: false,
      error: 'An unexpected error occurred'
    };
  }
}

/**
 * Get latest withdrawal request for a user
 */
export async function getLatestWithdrawRequest(userId: string): Promise<WithdrawRequestRow | null> {
  try {
    const { data, error } = await supabaseLoose
      .from('withdraw_requests')
      .select('id, user_id, amount, wallet_type, status, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Error fetching latest withdraw request:', error);
      return null;
    }

    if (!data) return null;
    return {
      ...data,
      amount: Number((data as { amount?: string }).amount ?? 0),
    } as WithdrawRequestRow;
  } catch (error) {
    console.error('Error in getLatestWithdrawRequest:', error);
    return null;
  }
}

/**
 * Get tier configuration from database
 */
export async function getTierConfig(options?: { forceRefresh?: boolean }): Promise<Tier[] | null> {
  const forceRefresh = options?.forceRefresh === true;
  const cachedSnapshot = getCachedTierConfigSnapshot();
  if (!forceRefresh && cachedSnapshot && cachedSnapshot.length > 0) {
    return cachedSnapshot;
  }

  try {
    const { data, error } = await supabase
      .from('tiers')
      .select('*')
      .order('min_referrals', { ascending: true });

    if (error) {
      console.error('Error fetching tier config:', error);
      return null;
    }

    const normalized = (data ?? []) as Tier[];
    if (normalized.length > 0) {
      writeTierConfigCache(normalized);
      return normalized;
    }

    // Fallback data if DB is empty or mock is used
    const fallbackTiers: Tier[] = [
      { id: 'fallback-1', tier_name: 'Rookie', referral_bonus_percentage: '10', cashback_percentage: '0', min_referrals: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'fallback-2', tier_name: 'Pro', referral_bonus_percentage: '15', cashback_percentage: '5', min_referrals: 10, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'fallback-3', tier_name: 'Legend', referral_bonus_percentage: '20', cashback_percentage: '0', min_referrals: 50, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    ];
    return fallbackTiers;
  } catch (error) {
    console.error('Error in getTierConfig:', error);
    
    // Fallback data if DB is empty or mock is used
    const fallbackTiers: Tier[] = [
      { id: 'fallback-1', tier_name: 'Rookie', referral_bonus_percentage: '10', cashback_percentage: '0', min_referrals: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'fallback-2', tier_name: 'Pro', referral_bonus_percentage: '15', cashback_percentage: '5', min_referrals: 10, created_at: new Date().toISOString(), updated_at: new Date().toISOString() },
      { id: 'fallback-3', tier_name: 'Legend', referral_bonus_percentage: '20', cashback_percentage: '0', min_referrals: 50, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    ];
    return cachedSnapshot ?? fallbackTiers;
  }
}

/**
 * Get user balance
 */
export async function getUserBalance(userId: string): Promise<number> {
  try {
    const { data, error } = await supabaseLoose
      .from('users')
      .select('balance')
      .eq('id', userId)
      .single();

    if (error || !data) {
      console.error('Error fetching user balance:', error);
      return 0;
    }

    return parseInt(data.balance || '0');
  } catch (error) {
    console.error('Error in getUserBalance:', error);
    return 0;
  }
}

/**
 * Calculate tier progress
 */
export function calculateTierProgress(
  currentTier: 'Rookie' | 'Pro' | 'Legend',
  referralCount: number
): {
  Rookie: number;
  Pro: number;
  Legend: number;
} {
  const tierRequirements = {
    Rookie: 0,
    Pro: 10,
    Legend: 50
  };

  const progress = {
    Rookie: 100,
    Pro: 0,
    Legend: 0
  };

  // Calculate progress for each tier
  if (referralCount >= tierRequirements.Legend) {
    progress.Legend = 100;
    progress.Pro = 100;
    progress.Rookie = 100;
  } else if (referralCount >= tierRequirements.Pro) {
    progress.Pro = 100;
    progress.Rookie = 100;
    progress.Legend = Math.round((referralCount / tierRequirements.Legend) * 100);
  } else {
    progress.Rookie = 100;
    progress.Pro = Math.round((referralCount / tierRequirements.Pro) * 100);
    progress.Legend = Math.round((referralCount / tierRequirements.Legend) * 100);
  }

  return progress;
}
