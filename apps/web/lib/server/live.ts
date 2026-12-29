import "server-only";
import { config } from "./config";
import { getDb } from "./db";
import { createNotifier } from "./notify";
import type { Services } from "./services";
import { createSquareGateway } from "./square";

let services: Services | undefined;

export function live(): Services {
  services ??= { db: getDb(), square: createSquareGateway(), notify: createNotifier(), trialDays: config.trialDays, now: () => new Date() };
  return services;
}
