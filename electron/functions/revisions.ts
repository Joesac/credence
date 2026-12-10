import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';

export type RevisionEntityType =
  | 'deposit'
  | 'withdrawal'
  | 'loan'
  | 'loan_repayment'
  | 'fund_distribution';

export type RevisionAction = 'create' | 'update' | 'cancel' | 'void';

export interface RevisionInput {
  entityType: RevisionEntityType;
  entityId: string;
  action: RevisionAction;
  actorId?: string | null;
  before?: unknown;
  after?: unknown;
}

/**
 * Writes one immutable revision row. Callers must invoke this inside the same
 * database transaction as the mutation it describes.
 */
export function recordRevision(db: Database.Database, input: RevisionInput): void {
  db.prepare(`
    INSERT INTO transaction_revisions (
      id,
      entity_type,
      entity_id,
      action,
      before_json,
      after_json,
      actor_id
    )
    VALUES (
      @id,
      @entity_type,
      @entity_id,
      @action,
      @before_json,
      @after_json,
      @actor_id
    )
  `).run({
    id: randomUUID(),
    entity_type: input.entityType,
    entity_id: input.entityId,
    action: input.action,
    before_json: input.before === undefined ? null : JSON.stringify(input.before),
    after_json: input.after === undefined ? null : JSON.stringify(input.after),
    actor_id: input.actorId ?? null,
  });
}

