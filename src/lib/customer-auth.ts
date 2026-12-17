export type BuyerSession = {
  user: {
    id: string;
    email: string;
    user_metadata: {
      full_name?: string;
      company_name?: string;
    };
  };
};
