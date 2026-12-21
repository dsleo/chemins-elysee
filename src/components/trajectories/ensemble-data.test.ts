import { describe, expect, it } from "vitest";
import { ensemble, duelKey, groupEvents, groupFor } from "./ensemble-data";

describe("groupEvents", () => {
  it("merges identical same-week events and keeps distinct actors apart", () => {
    const ev = (week: number, type: string, actors: string[] = []) => ({ week, type, actors, targets: [] });
    const rows = groupEvents([ev(13, "context:justice"), ev(13, "context:institutional"), ev(13, "context:justice"), ev(14, "context:justice"), ev(14, "statement", ["le-pen"]), ev(14, "statement", ["melenchon"])]);
    expect(rows.map(r => [r.week, r.type, r.count])).toEqual([[13, "context:justice", 2], [13, "context:institutional", 1], [14, "context:justice", 1], [14, "statement", 1], [14, "statement", 1]]);
  });
  it("conserves the event total on every example path", () => {
    for (const path of ensemble.paths) expect(groupEvents(path.events).reduce((n, r) => n + r.count, 0)).toBe(path.events.length);
  });
});

describe("two-round ensemble artifact", () => {
  it("reconciles all duel, conditional winner, overall winner, and path-family counts", () => {
    const total = ensemble.provenance.paths;
    expect(total).toBe(2000);
    expect(ensemble.duels.reduce((sum, duel) => sum + duel.count, 0)).toBe(total);
    expect(ensemble.winners.reduce((sum, winner) => sum + winner.count, 0)).toBe(total);
    expect(ensemble.pathGroups.reduce((sum, group) => sum + group.count, 0)).toBe(total);
    for (const duel of ensemble.duels) {
      expect(duel.candidates).toHaveLength(2);
      expect(Object.values(duel.wins).reduce((a, b) => a + b, 0)).toBe(duel.count);
      for (const candidate of duel.candidates) {
        expect(ensemble.pathGroups.filter(group => group.duel === duel.key && group.winner === candidate).reduce((sum, group) => sum + group.count, 0)).toBe(duel.wins[candidate]);
      }
    }
    for (const winner of ensemble.winners) {
      expect(ensemble.duels.reduce((sum, duel) => sum + (duel.wins[winner.candidate] ?? 0), 0)).toBe(winner.count);
    }
  });
  it("provides a valid, selectable example of every path family", () => {
    expect(new Set(ensemble.paths.map(path => path.seed)).size).toBe(ensemble.paths.length);
    expect(ensemble.validation?.paths).toBe(1000);
    for (const group of ensemble.pathGroups) {
      const example = ensemble.paths.find(path => path.seed === group.exampleSeed);
      expect(example).toBeDefined();
      expect(groupFor(example!)).toBe(group.key);
      expect(duelKey(example!.runoff.finalists)).toBe(group.duel);
      expect(example!.runoff.finalists).toContain(example!.runoff.winner);
      expect(Object.values(example!.runoff.shares).reduce((a,b) => a+b, 0)).toBeCloseTo(1);
    }
  });
});
