/**
 * Append-only audit trail for financial rows.
 *
 * Every create/update/cancel/void of a money-bearing record writes a revision
 * with a before/after snapshot in the same SQLite transaction as the mutation,
 * so history can be reconciled even if a row is later cancelled.
 *
 * Intentionally local-only: this table is not part of SYNCABLE_TABLES.
 */
export const CREATE_TRANSACTION_REVISIONS_TABLE = `
CREATE TABLE IF NOT EXISTS transaction_revisions (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT,
  actor_id TEXT,
  date_created TEXT NOT NULL DEFAULT (datetime('now'))
);
`;
