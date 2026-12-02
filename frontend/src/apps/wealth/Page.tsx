import { useCallback, useEffect, useRef, useState } from "react";
import { ApplicationFooter } from "../../platform/auth/ApplicationFooter";
import { ProgressionBadge } from "../../platform/progression/ProgressionBadge";
import {
  navigateLocation,
  onHistoryNavigation,
  useNavigationGuard,
} from "../../platform/navigation";
import { useApiResource } from "../../platform/useApiResource";
import {
  ApplicationSidebar,
  ApplicationTopbar,
} from "../../shared/ui/ApplicationNavigation";
import { ApplicationMark } from "../../shared/ui/ApplicationMark";
import { Icon } from "../../shared/ui/Icon";
import { wealthApi } from "./api";
import { tr } from "./i18n";
import { EntryEditor } from "./components/EntryEditor";
import { History, ReportDialog, ScheduleDialog } from "./components/History";
import { Overview } from "./components/Overview";
import { LoadState } from "./components/common";
import "./styles.css";
const tabs = [
  ["overview", "wallet"],
  ["entry", "edit"],
  ["history", "calendar"],
] as const;
type Tab = (typeof tabs)[number][0];
const readTab = (): Tab =>
  tabs.find(
    ([tab]) => tab === new URLSearchParams(location.search).get("view"),
  )?.[0] ?? "overview";
export function Page() {
  const [tab, setTab] = useState(readTab),
    [mobile, setMobile] = useState(false),
    [notice, setNotice] = useState(""),
    [report, setReport] = useState<string | null>(null),
    [schedule, setSchedule] = useState<string | null>(null);
  const resource = useApiResource(wealthApi.state, []);
  const dirty = useRef(false),
    busy = useRef(false),
    heading = useRef<HTMLHeadingElement>(null);
  const onDirty = useCallback((v: boolean) => {
      dirty.current = v;
    }, []),
    onBusy = useCallback((v: boolean) => {
      busy.current = v;
    }, []);
  const permit = useCallback(() => {
    if (busy.current) {
      window.alert(tr("busy_leave"));
      return false;
    }
    return !dirty.current || window.confirm(tr("unsaved"));
  }, []);
  useNavigationGuard(permit);
  useEffect(
    () =>
      onHistoryNavigation(() => {
        dirty.current = false;
        setTab(readTab());
        setMobile(false);
      }),
    [],
  );
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", unload);
    return () => window.removeEventListener("beforeunload", unload);
  }, []);
  useEffect(() => {
    document.title = `${tr(tab)} · ${tr("app")} · LifeOS`;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [tab]);
  function choose(next: Tab) {
    if (navigateLocation(`/wealth?view=${next}`)) {
      dirty.current = false;
      setTab(next);
      setMobile(false);
    }
  }
  return (
    <div className="ui-scope wealth-shell">
      <ApplicationSidebar
        name={tr("app")}
        icon="wallet"
        label={tr("navigation")}
        mainId="wealth-main"
        open={mobile}
        onOpenChange={setMobile}
        footer={
          <ApplicationFooter
            documentation="wealth"
            beforeSessionChange={permit}
          />
        }
      >
        <nav aria-label={tr("app")}>
          {tabs.map(([id, icon]) => (
            <button
              key={id}
              className={`application-nav-item ${tab === id ? "is-active" : ""}`}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => choose(id)}
            >
              <Icon name={icon} />
              {tr(id)}
            </button>
          ))}
          <button
            className="application-nav-item"
            onClick={() => navigateLocation("/settings?application=wealth")}
          >
            <Icon name="settings" />
            {tr("settings_link")}
          </button>
        </nav>
      </ApplicationSidebar>
      <main className="wealth-main" id="wealth-main" tabIndex={-1}>
        <ApplicationTopbar
          name={tr("app")}
          status={<ProgressionBadge applicationId="wealth" />}
          current={tr(tab)}
          mainId="wealth-main"
          open={mobile}
          onOpenChange={setMobile}
        />
        <div className="wealth-content">
          <header className="wealth-page-heading">
            <div>
              <div className="wealth-brand-heading">
                <ApplicationMark icon="wallet" size={40} />
                <div>
                  <p className="eyebrow">{tr("app")}</p>
                  <h1 tabIndex={-1} ref={heading}>
                    {tr(tab)}
                  </h1>
                </div>
              </div>
              <p className="muted">{tr(`${tab}_subtitle`)}</p>
            </div>
            {tab !== "entry" && (
              <button
                className="primary-button wealth-entry-action"
                aria-label={tr("entry")}
                onClick={() => choose("entry")}
              >
                <Icon name="plus" />
                <span className="wealth-entry-action-label">{tr("entry")}</span>
              </button>
            )}
          </header>
          {notice && (
            <p role="status" className="wealth-notice">
              <Icon name="check" />
              {notice}
            </p>
          )}
          <LoadState {...resource} />
          {resource.data && (
            <>
              {tab === "overview" && (
                <Overview
                  key={resource.data.version}
                  state={resource.data}
                  onEntry={() => choose("entry")}
                  onSchedule={setSchedule}
                />
              )}{" "}
              {tab === "entry" && (
                <EntryEditor
                  key={resource.data.version}
                  state={resource.data}
                  onDirty={onDirty}
                  onBusy={onBusy}
                  onCancel={() => choose("overview")}
                  onReload={() => {
                    if (permit()) {
                      dirty.current = false;
                      resource.reload();
                    }
                  }}
                  onSaved={() => {
                    dirty.current = false;
                    busy.current = false;
                    setNotice(tr("saved"));
                    choose("overview");
                    resource.reload();
                  }}
                />
              )}
              {tab === "history" && (
                <History history={resource.data.history} onOpen={setReport} />
              )}
            </>
          )}
        </div>
      </main>
      {report && <ReportDialog id={report} onClose={() => setReport(null)} />}{" "}
      {schedule && (
        <ScheduleDialog id={schedule} onClose={() => setSchedule(null)} />
      )}
    </div>
  );
}
