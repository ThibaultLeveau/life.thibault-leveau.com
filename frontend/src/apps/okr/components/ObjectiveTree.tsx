import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Icon } from "../../../shared/ui/Icon";
import { number, tr } from "../i18n";
import { objectiveTree } from "../tree";
import { horizons, type Domain, type Objective } from "../types";
import { Empty } from "./common";

const pageSize = 20;
type Tree = ReturnType<typeof objectiveTree>;
type BranchProps = {
  tree: Tree;
  collapsed: Set<string>;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
};

function BranchList({
  objectives,
  root = false,
  id,
  ...props
}: BranchProps & { objectives: Objective[]; root?: boolean; id?: string }) {
  const [limit, setLimit] = useState(pageSize);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    // Keep keyboard navigation at the first newly revealed objective.
    if (limit > pageSize)
      list.current?.children[limit - pageSize]
        ?.querySelector<HTMLButtonElement>(".okr-title-button")
        ?.focus();
  }, [limit]);
  return (
    <ul
      ref={list}
      id={id}
      className={root ? "okr-tree-roots" : "okr-tree-children"}
      aria-label={root ? tr("tree") : tr("children")}
    >
      {objectives.slice(0, limit).map((objective) => (
        <TreeBranch
          key={objective.id}
          objective={objective}
          root={root}
          {...props}
        />
      ))}
      {limit < objectives.length && (
        <li className="okr-tree-more">
          <button
            className="secondary-button"
            onClick={() => setLimit(limit + pageSize)}
          >
            {tr("tree_more", { count: objectives.length - limit })}
          </button>
        </li>
      )}
    </ul>
  );
}

function TreeBranch({
  objective: o,
  root,
  ...props
}: BranchProps & { objective: Objective; root: boolean }) {
  const { tree, collapsed, onToggle, onOpen } = props;
  const children = tree.children.get(o.id) ?? [];
  const expanded = !collapsed.has(o.id);
  const childrenId = useId();
  const titleId = useId();
  const contextId = useId();
  const level = horizons.indexOf(o.horizon);
  return (
    <li
      className={
        "okr-tree-branch " +
        (root ? "is-root " : "") +
        (children.length && expanded ? "has-children" : "")
      }
      style={
        { "--tree-columns": 4 - level, "--tree-start": level } as CSSProperties
      }
    >
      <article
        className={
          "okr-tree-node is-" + o.status + (o.archived_at ? " is-archived" : "")
        }
        aria-labelledby={titleId}
      >
        <h3 id={titleId}>
          <button
            className="okr-title-button"
            onClick={() => onOpen(o.id)}
            aria-label={tr("card_open", { title: o.title })}
            aria-describedby={contextId}
            title={o.title}
          >
            <span>{o.title}</span>
          </button>
        </h3>
        {children.length > 0 && (
          <button
            className="okr-tree-toggle"
            aria-expanded={expanded}
            aria-controls={expanded ? childrenId : undefined}
            aria-label={tr(
              expanded ? "tree_collapse_branch" : "tree_expand_branch",
              { title: o.title, count: children.length },
            )}
            onClick={() => onToggle(o.id)}
          >
            <Icon name="chevron" size={16} />
          </button>
        )}
      </article>
      <span id={contextId} className="sr-only">
        {tr(o.horizon)} · {tr(o.domain)} · {tr(o.status)}
        {o.archived_at
          ? ` · ${tr("tree_archived")}`
          : !tree.matches.has(o.id)
            ? ` · ${tr("tree_context")}`
            : ""}
      </span>
      {children.length > 0 && expanded && (
        <BranchList id={childrenId} objectives={children} {...props} />
      )}
    </li>
  );
}

export function ObjectiveTree({
  objectives,
  domain,
  onDomainChange,
  onOpen,
  onCreate,
}: {
  objectives: Objective[];
  domain: Domain | "all";
  onDomainChange: (domain: Domain | "all") => void;
  onOpen: (id: string) => void;
  onCreate: () => void;
}) {
  const scrollHint = useId();
  const viewport = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(new Set<string>());
  const tree = objectiveTree(objectives, domain, query);
  const firstRoot = tree.roots[0];
  useEffect(() => {
    const scroll = viewport.current;
    const map = scroll?.querySelector<HTMLElement>(".okr-tree-map");
    const node = scroll?.querySelector<HTMLElement>(".okr-tree-node");
    // A standalone annual/quarterly root must be visible without a blind swipe.
    if (scroll && map && node)
      scroll.scrollLeft =
        node.getBoundingClientRect().left -
        map.getBoundingClientRect().left -
        parseFloat(getComputedStyle(map).paddingLeft);
  }, [firstRoot?.id, firstRoot?.horizon]);
  const hasObjectives = objectives.some((o) => !o.archived_at);
  const filtered = query.trim().length > 0 || domain !== "all";
  const hasCollapsed = [...tree.children.keys()].some((id) =>
    collapsed.has(id),
  );
  const hasExpanded = [...tree.children.keys()].some(
    (id) => !collapsed.has(id),
  );
  return (
    <section className="okr-tree-view" aria-label={tr("tree")}>
      {hasObjectives ? (
        <>
          <div className="okr-tree-toolbar">
            <label className="okr-tree-search">
              {tr("tree_search")}
              <span>
                <Icon name="search" />
                <input
                  type="search"
                  value={query}
                  placeholder={tr("tree_search_hint")}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setCollapsed(new Set());
                  }}
                />
              </span>
            </label>
            <label>
              {tr("domain")}
              <select
                value={domain}
                onChange={(e) => {
                  onDomainChange(e.target.value as Domain | "all");
                  setCollapsed(new Set());
                }}
              >
                <option value="all">{tr("all_domains")}</option>
                <option value="personal">{tr("personal")}</option>
                <option value="professional">{tr("professional")}</option>
              </select>
            </label>
            <div className="okr-tree-actions">
              <button
                className="secondary-button"
                title={tr("tree_collapse_all")}
                disabled={!hasExpanded}
                onClick={() => setCollapsed(new Set(tree.children.keys()))}
              >
                <Icon name="up" size={16} />
                <span>{tr("tree_collapse_all")}</span>
              </button>
              <button
                className="secondary-button"
                title={tr("tree_expand_all")}
                disabled={!hasCollapsed}
                onClick={() => setCollapsed(new Set())}
              >
                <Icon name="down" size={16} />
                <span>{tr("tree_expand_all")}</span>
              </button>
            </div>
          </div>
          <div className="okr-tree-summary">
            <p role="status">
              {tr("tree_count", {
                count: tree.matches.size,
                formatted: number(tree.matches.size),
              })}
            </p>
            {filtered && (
              <button
                className="okr-text-button"
                onClick={() => {
                  setQuery("");
                  onDomainChange("all");
                  setCollapsed(new Set());
                }}
              >
                {tr("tree_reset")}
              </button>
            )}
          </div>
          {tree.roots.length ? (
            <>
              <p id={scrollHint} className="okr-scroll-hint">
                {tr("tree_scroll_hint")}
              </p>
              <div
                ref={viewport}
                className="okr-tree-scroll"
                role="region"
                aria-label={tr("tree_canvas")}
                aria-describedby={scrollHint}
                tabIndex={0}
              >
                <div className="okr-tree-map">
                  <div className="okr-tree-lanes" aria-hidden="true">
                    {horizons.map((h) => (
                      <div key={h}>
                        <strong>{tr(h)}</strong>
                      </div>
                    ))}
                  </div>
                  <BranchList
                    key={domain + ":" + query.trim()}
                    root
                    objectives={tree.roots}
                    tree={tree}
                    collapsed={collapsed}
                    onOpen={onOpen}
                    onToggle={(id) =>
                      setCollapsed((previous) => {
                        const next = new Set(previous);
                        if (next.has(id)) next.delete(id);
                        else next.add(id);
                        return next;
                      })
                    }
                  />
                </div>
              </div>
            </>
          ) : (
            <Empty title={tr("no_match")}>{tr("tree_no_match")}</Empty>
          )}
        </>
      ) : (
        <Empty
          title={tr("tree_empty_title")}
          action={
            <button className="primary-button" onClick={onCreate}>
              <Icon name="plus" />
              {tr("new_objective")}
            </button>
          }
        >
          {tr("tree_empty_body")}
        </Empty>
      )}
    </section>
  );
}
