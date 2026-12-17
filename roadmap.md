# LeadMarket build roadmap

- [x] Use MongoDB Atlas for application persistence, buyer/admin authentication, sessions, catalog, orders, and product files.
- [x] Store buyer and administrator sessions durably with expiry and HttpOnly cookies.
- [x] Keep wallet, purchases, CRM, notifications, and Razorpay test-mode flows backed by MongoDB.
- [x] Preserve existing records; do not import hosted user accounts or delete hosted data.
- [ ] Configure server-only Atlas, SMTP, and Razorpay test credentials, then run authenticated Atlas and payment smoke tests.
