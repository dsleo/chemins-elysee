import { describe, expect, it } from "vitest";
import { ensemble, duelKey, groupFor } from "./ensemble-data";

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
