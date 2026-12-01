export function overviewGreeting(firstName: string, now = new Date(), timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric', hourCycle: 'h23', timeZone,
  }).format(now));
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  return `${greeting}, ${firstName}`;
}

export type OverviewSnapshot = {
  viewer: {
    firstName: string;
    role: "free" | "trial" | "premium";
    trialEndsAt: string | null;
  };
  asOf: string;
  timeZone: string;
  updatedAt: string | null;
  linkedAccountCount: number;
  period: {
    start: string;
    end: string;
    allocated: number;
    spent: number;
  };
  spending: { category: string; amount: number; allocated: number }[];
  recentTransactions: {
    id: string;
    merchant: string;
    category: string;
    account: string;
    date: string;
    amount: number;
    currency: string;
  }[];
};
