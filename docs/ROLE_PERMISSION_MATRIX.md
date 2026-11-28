# Role & Permission Matrix

All permissions are enforced **server-side** via RBAC guards (`requireRole`, `requirePermission`) and **database-side** via Supabase PostgreSQL Row Level Security.

| Capability / Module | Customer | Gold Partner | Property Partner | Sales Rep | Area Manager | Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Browse published listings & rates | Yes | Yes | Yes | Yes | Yes | Yes |
| Manage own profile & addresses | Yes | Yes | Yes | Yes | Yes | Yes |
| Save favourites & view own leads | Yes | Yes | Yes | Yes | Yes | Yes |
| Submit enquiries / visit requests | Yes | Yes | Yes | No | No | Yes |
| Raise support tickets | Yes | Yes | Yes | Yes | Yes | Yes |
| Submit partner onboarding & docs | No | Own | Own | No | No | All |
| Manage gold shops, products & schemes | No | Own (if approved) | No | No | No | All |
| Manage builders & property listings | No | No | Own (if approved) | No | No | All |
| Confirm appointments / site visits | No | Own leads | Own leads | Assigned leads | Territory | All |
| View internal notes & call logs | **Never** | Limited | Limited | Assigned leads | Territory | All |
| Update lead status / follow-ups / visits | No | Own partner notes | Own partner notes | Assigned only | Territory | All |
| Reassign leads | No | No | No | No | Territory only | All |
| Manage gold market rates | No | No | No | No | No | Yes |
| Approve/reject partners & listings | No | No | No | No | No | Yes |
| Manage geography & assignment rules | No | No | No | No | View | Yes |
| Manage commission rules & settlements | No | View own | View own | View own stats | View territory | Full CRUD |
| View audit logs & platform settings | No | No | No | No | No | Yes |
