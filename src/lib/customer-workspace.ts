export type WorkspaceStatus = "New" | "Reviewing" | "In use" | "Follow-up" | "Archived";

export type WorkspacePurchase = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  categoryName: string;
  location: string;
  amountPaise: number;
  createdAt: string;
  status: WorkspaceStatus;
  notes: string;
  reviewAt: string;
  activity: { id: string; message: string; createdAt: string }[];
};

export type WalletTransaction = {
  id: string;
  type: "topup" | "purchase";
  amountPaise: number;
  description: string;
  balanceAfterPaise: number;
  createdAt: string;
};

export type WorkspaceNotification = {
  id: string;
  type: "purchase" | "wallet" | "reminder";
  title: string;
  message: string;
  href: string;
  createdAt: string;
  read: boolean;
};

export type CustomerWorkspace = {
  walletBalancePaise: number;
  purchases: WorkspacePurchase[];
  transactions: WalletTransaction[];
  notifications: WorkspaceNotification[];
  pendingTopups: { id: string; amountPaise: number; status: string; createdAt: string }[];
};

export const emptyCustomerWorkspace: CustomerWorkspace = {
  walletBalancePaise: 0,
  purchases: [],
  transactions: [],
  notifications: [],
  pendingTopups: [],
};
