import type { Database } from "@rivbend/db";
import type { Notifier } from "./notify";
import type { SquareGateway } from "./square";

/** What the business logic depends on. Tests pass their own. */
export interface Services {
  db: Database;
  square: SquareGateway;
  notify: Notifier;
  trialDays: number;
  now: () => Date;
}
