import { horizons, type Domain, type Objective } from "./types";

const searchable = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Keep the complete ancestry of each result, including archived parents. */
export function objectiveTree(
  objectives: Objective[],
  domain: Domain | "all",
  query: string,
) {
  const byId = new Map(
    objectives.map((objective) => [objective.id, objective]),
  );
  const term = searchable(query.trim());
  const matches = new Set(
    objectives
      .filter(
        (o) =>
          !o.archived_at &&
          (domain === "all" || o.domain === domain) &&
          searchable(o.title).includes(term),
      )
      .map((o) => o.id),
  );
  const included = new Set<string>();
  for (const id of matches) {
    let objective = byId.get(id);
    while (objective && !included.has(objective.id)) {
      included.add(objective.id);
      objective = objective.parent_id
        ? byId.get(objective.parent_id)
        : undefined;
    }
  }
  const roots: Objective[] = [];
  const children = new Map<string, Objective[]>();
  for (const o of objectives) {
    if (!included.has(o.id)) continue;
    if (o.parent_id && included.has(o.parent_id)) {
      const siblings = children.get(o.parent_id) ?? [];
      siblings.push(o);
      children.set(o.parent_id, siblings);
    } else roots.push(o);
  }
  roots.sort(
    (a, b) => horizons.indexOf(a.horizon) - horizons.indexOf(b.horizon),
  );
  return { roots, children, matches };
}
