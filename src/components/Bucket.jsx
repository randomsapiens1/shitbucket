"use client";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { fetchIdeas, createIdea, updateIdea as dbUpdateIdea, deleteIdea as dbDeleteIdea } from "@/lib/db";
import { genId, isVideoLink, fetchYoutubeTitle, getFriendlyName } from "@/lib/utils";
import { isSingletonTopic, TOPIC_TEMPLATE_KEYS, permanentTitle } from "@/lib/topicTemplates";
import LoadingScreen from "@/components/ui/LoadingScreen";
import ListView from "@/components/list/ListView";
import DetailView from "@/components/detail/DetailView";
import SettingsView from "@/components/detail/SettingsView";
import PeriodView from "@/components/period/PeriodView";
import BottomNav from "@/components/ui/BottomNav";
import DesktopShell from "@/components/desktop/DesktopShell";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { requestQuickAction } from "@/lib/quickActions";
import { dateKey } from "@/lib/workoutLog";
import { getPeriodOn, getDayLog } from "@/lib/cycle";
import { splitTitle, htmlToText } from "@/lib/richText";
import { arrayMove } from "@dnd-kit/sortable";
import { useSearchParams, useRouter, usePathname } from "next/navigation";

// Merges an incoming template_data into local state per date-key, deduping entries by
// id. Local wins on id conflicts (assumed more recent, e.g. an in-progress edit);
// remote-only entries - such as a paired device writing a set straight to Postgres -
// are folded in rather than dropped on the next local save.
function mergeTemplateData(local, remote) {
  const localData = local || {};
  const remoteData = remote || {};
  const merged = { ...localData };

  for (const key of Object.keys(remoteData)) {
    const remoteVal = remoteData[key];
    const localVal = localData[key];

    if (!Array.isArray(remoteVal) || !Array.isArray(localVal)) {
      if (merged[key] === undefined) merged[key] = remoteVal;
      continue;
    }

    const localIds = new Set(localVal.map(e => e.id));
    const additions = remoteVal.filter(e => !localIds.has(e.id));
    merged[key] = additions.length > 0 ? [...localVal, ...additions] : localVal;
  }

  return merged;
}

export default function Bucket({ onLogout, userId }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [ideas,       setIdeas]       = useState([]);
  const [view,        setView]        = useState(searchParams.get("view") || "list");
  const [activeId,    setActiveId]    = useState(searchParams.get("id"));
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);
  const [filterTag,   setFilterTag]   = useState(null);
  const isDesktop = useIsDesktop();
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy,      setSortBy]      = useState("newest");
  const [fontSize,    setFontSize]    = useState(12);
  const [menuOpen,    setMenuOpen]    = useState(false);
  const sessionStart = useRef(Date.now());
  // Per-idea JSON of the template_data this tab last wrote, so this tab's own realtime
  // echo can be recognized and skipped instead of round-tripped through merge logic.
  const lastWrittenTemplateData = useRef({});

  // 1. Initial Load (SWR)
  useEffect(() => {
    const cached = localStorage.getItem("shitbucket-ideas-cache");
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.length > 0) {
          setIdeas(parsed);
          setLoading(false);
        }
      } catch (e) {
        console.error("Failed to parse cache:", e);
      }
    }
    loadIdeas();
  }, []);

  // 2. Cache Persistence
  useEffect(() => {
    if (ideas.length > 0) {
      // Don't cache optimistic items
      const toCache = ideas.filter(i => !i.optimistic);
      localStorage.setItem("shitbucket-ideas-cache", JSON.stringify(toCache));
    }
  }, [ideas]);

  // Cleanup expired ideas on load
  useEffect(() => {
    if (ideas.length === 0) return;
    const now     = new Date();
    const expired = ideas.filter(i => i.expires_at && new Date(i.expires_at) <= now && !isSingletonTopic(i.topic));
    if (expired.length > 0) {
      const ids = expired.map(i => i.id);
      const timer = setTimeout(async () => {
        for (const id of ids) {
          try { await dbDeleteIdea(id); } catch (e) { console.error("Auto-delete failed:", id, e); }
        }
        setIdeas(prev => prev.filter(i => !ids.includes(i.id)));
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [ideas.length]);

  // Sync font size with localStorage and DOM
  useEffect(() => {
    const savedSize = parseInt(localStorage.getItem("shitbucket-font-size") || "12");
    setFontSize(savedSize);
  }, []);

  useEffect(() => {
    document.documentElement.style.setProperty("--base-font-size", `${fontSize}px`);
    localStorage.setItem("shitbucket-font-size", fontSize.toString());
  }, [fontSize]);

  // Screens live in browser history (?view=…&id=…), so the phone's back gesture,
  // Android's back button and the edge swipe below all step back through them.
  const lastQuery = useRef(searchParams.toString());
  const historyDepth = useRef(0);

  // URL changed from outside (back/forward): follow it
  useEffect(() => {
    const q = searchParams.toString();
    if (q === lastQuery.current) return;
    lastQuery.current = q;
    setView(searchParams.get("view") || "list");
    setActiveId(searchParams.get("id"));
    historyDepth.current = Math.max(0, historyDepth.current - 1);
  }, [searchParams]);

  // Screen changed in the app: add a history entry
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (view === "list") {
      params.delete("view");
      params.delete("id");
    } else {
      params.set("view", view);
      if (activeId) params.set("id", activeId);
      else params.delete("id");
    }
    const newQuery = params.toString();
    if (newQuery === lastQuery.current) return;
    lastQuery.current = newQuery;
    historyDepth.current += 1;
    router.push(newQuery ? `${pathname}?${newQuery}` : pathname, { scroll: false });
  }, [view, activeId, pathname, router]);

  // Go back one screen; if there's no earlier screen in this session, go home
  const goBack = useCallback(() => {
    if (historyDepth.current > 0) router.back();
    else { setView("list"); setActiveId(null); }
  }, [router]);

  // Swipe right from the left edge to go back (iOS home-screen apps have no back gesture)
  const menuOpenRef = useRef(false);
  useEffect(() => { menuOpenRef.current = menuOpen; }, [menuOpen]);
  useEffect(() => {
    // Safari and Chrome tabs already have their own back swipe; only the installed app needs this
    const installed = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (!installed) return;
    let start = null;
    function onStart(e) {
      const t = e.touches[0];
      start = t.clientX < 28 ? { x: t.clientX, y: t.clientY } : null;
    }
    function onEnd(e) {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x, dy = Math.abs(t.clientY - start.y);
      start = null;
      if (dx < 80 || dy > 60) return;
      if (menuOpenRef.current) { setMenuOpen(false); return; }
      // A full-screen form is open (it locks page scroll): leave it to its own close button
      if (document.body.style.overflow === "hidden") return;
      if (new URLSearchParams(window.location.search).get("view")) goBack();
    }
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchend", onEnd);
    };
  }, [goBack]);

  // Realtime sync for shared ideas, and for this account's own rows (e.g. a paired
  // wearable device posting a set straight to the DB via the API while this tab is
  // open - without this, the next local edit would overwrite it with stale state).
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("collab-sync")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "ideas" },
        (payload) => {
          if (!payload.new) return;

          if (payload.new.user_id !== userId) {
            setIdeas(prev => prev.map(i => i.id === payload.new.id ? payload.new : i));
            return;
          }

          // Skip this tab's own echo of a write it just made
          const incomingJson = echoKey(payload.new);
          if (lastWrittenTemplateData.current[payload.new.id] === incomingJson) return;

          setIdeas(prev => prev.map(i => {
            if (i.id !== payload.new.id) return i;
            return { ...i, ...payload.new, template_data: mergeTemplateData(i.template_data, payload.new.template_data) };
          }));
        }
      )
      .subscribe();

    return () => supabase.removeChannel(channel);
  }, [userId]);

  async function loadIdeas() {
    setError(null);
    try {
      const data = await fetchIdeas();
      setIdeas(data);
      await ensurePermanentTopics(data);
    } catch (e) {
      console.error("Failed to load:", e);
      // If we have cached ideas, don't show a blocking error for network failures
      const isNetworkError = !navigator.onLine || e.message?.includes("fetch") || e.message?.includes("NetworkError");
      if (ideas.length > 0 && isNetworkError) {
        console.warn("Offline or network error, but we have cached ideas. Suppressing error UI.");
      } else {
        setError(e.message || "Failed to load your pile. Check your connection.");
      }
    }
    setLoading(false);
  }

  // Every account gets a permanent tab for each topic template (e.g. "workout"),
  // provisioned on first load rather than left for the user to discover.
  async function ensurePermanentTopics(existingIdeas) {
    const missing = TOPIC_TEMPLATE_KEYS.filter(
      topic => !existingIdeas.some(i => (i.topic || "").toLowerCase() === topic)
    );
    for (const topic of missing) {
      try {
        const newIdea = await createIdea({
          title: permanentTitle(topic),
          topic,
          expires_at: null,
        });
        setIdeas(prev => [newIdea, ...prev]);
      } catch (e) {
        console.error("Failed to provision permanent topic:", topic, e);
      }
    }
  }

  const activeIdea  = ideas.find(i => i.id === activeId);
  const findTopic   = (topic) => ideas.find(i => (i.topic || "").toLowerCase() === topic);
  const workoutIdea = findTopic("workout");
  const gamesIdea   = findTopic("gamelog");
  const todoIdea    = findTopic("todo");
  // The dump ground is everything except the permanent tabs (workout, games), which live in the nav.
  const dumps       = useMemo(() => ideas.filter(i => !isSingletonTopic(i.topic)), [ideas]);
  const allTags    = [...new Set(ideas.flatMap(i => i.tags || []))];
  const allTopics  = [...new Set(ideas.map(i => i.topic || "General"))];

  const filtered = useMemo(() => {
    return dumps
      .filter(i => !filterTag || (i.tags || []).includes(filterTag))
      .filter(i => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          (i.thought || "").toLowerCase().includes(q) ||
          (i.tags || []).some(t => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === "manual") return 0; // Maintain current array order
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        if (sortBy === "newest") return new Date(b.updated_at) - new Date(a.updated_at);
        if (sortBy === "oldest") return new Date(a.updated_at) - new Date(b.updated_at);
        if (sortBy === "alpha") return a.title.localeCompare(b.title);
        return 0;
      });
  }, [dumps, filterTag, searchQuery, sortBy]);

  // richHtml: formatted note from the laptop writing page (first line becomes the title)
  const handleDump = useCallback(async (content, tags = [], expiresAt = null, topic = "General", richHtml = null) => {
    // Singleton topics (e.g. "workout") are a single ongoing tab per person -
    // route into the existing one instead of fragmenting the log across duplicates.
    if (isSingletonTopic(topic)) {
      const existing = ideas.find(i => (i.topic || "General").toLowerCase() === topic.trim().toLowerCase());
      if (existing) {
        setActiveId(existing.id);
        setView("detail");
        return;
      }
      // Permanent topics never expire, even on first creation
      expiresAt = null;
    }

    const tempId = genId();

    // Parse checklist items
    const lines = content.split("\n");
    const taskData = [];
    const textLines = [];

    lines.forEach(line => {
      const trimmed = line.trim();
      if (trimmed.startsWith("- [ ]") || trimmed.startsWith("- [x]") || trimmed.startsWith("- [X]")) {
        taskData.push({
          id: genId(),
          text: trimmed.replace(/^-\s*\[\s*[xX]?\s*\]\s*/, ""),
          done: trimmed.toLowerCase().startsWith("- [x]"),
          ts: Date.now()
        });
      } else if (trimmed) {
        textLines.push(trimmed);
      }
    });

    let finalTitle = "";
    let initialThought = "";

    if (textLines.length > 0) {
      finalTitle = textLines[0];
      if (textLines.length > 1) {
        initialThought = textLines.slice(1).join("\n");
      }
    } else if (taskData.length > 0) {
      finalTitle = taskData[0].text || "Untitled Checklist";
    } else {
      finalTitle = content.trim();
    }

    // If the title is just a single link, try to fetch its real title
    const isLink = /^https?:\/\/[^\s]+$/.test(finalTitle);
    if (textLines.length === 1 && isLink && taskData.length === 0) {
      initialThought = finalTitle; // Move link to thought so it's not lost
      if (isVideoLink(finalTitle)) {
        const fetchedTitle = await fetchYoutubeTitle(finalTitle);
        finalTitle = fetchedTitle || getFriendlyName(finalTitle);
      } else {
        finalTitle = getFriendlyName(finalTitle);
      }
    }

    // Keep the formatting of everything after the title line
    let templateData = {};
    if (richHtml) {
      const { bodyHtml } = splitTitle(richHtml);
      if (bodyHtml) {
        templateData = { rich: bodyHtml };
        initialThought = htmlToText(bodyHtml);
      }
    }

    const optimisticIdea = {
      id: tempId,
      title: finalTitle,
      tags,
      topic,
      expires_at: expiresAt,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      optimistic: true,
      thought: initialThought,
      thoughts: [],
      links: [],
      fields: [],
      tasks: taskData,
      template_data: templateData,
    };

    setIdeas(prev => [optimisticIdea, ...prev]);

    try {
      const newIdea = await createIdea({ 
        title: finalTitle, 
        thought: initialThought, 
        tags, 
        expires_at: expiresAt, 
        topic,
        tasks: taskData,
        template_data: templateData 
      });
      setIdeas(prev => prev.map(i => i.id === tempId ? newIdea : i));
    } catch (e) {
      setIdeas(prev => prev.filter(i => i.id !== tempId));
      console.error("Failed to create:", e.message || e);
      alert("Failed to save idea. Check your connection.");
    }
  }, [ideas]);

  // Handle Web Share Target
  useEffect(() => {
    if (loading) return;

    const sharedTitle = searchParams.get("title");
    const sharedText  = searchParams.get("text");
    const sharedUrl   = searchParams.get("url");

    if (sharedTitle || sharedText || sharedUrl) {
      // Combine into a single title/thought
      const combinedTitle = sharedTitle || sharedText || sharedUrl;
      handleDump(combinedTitle);
      
      // Clear params so refresh doesn't duplicate
      const params = new URLSearchParams(searchParams.toString());
      params.delete("title");
      params.delete("text");
      params.delete("url");
      const newQuery = params.toString();
      const url = newQuery ? `${pathname}?${newQuery}` : pathname;
      router.replace(url, { scroll: false });
    }
  }, [loading, searchParams, handleDump, router, pathname]);

  const handleUpdateIdea = useCallback(async (id, fn) => {
    setIdeas(prev => {
      const idea = prev.find(i => i.id === id);
      if (!idea) return prev;
      
      const updated = { ...idea };
      fn(updated);
      
      const newIdeas = prev.map(i => i.id === id ? { ...updated, updated_at: new Date().toISOString() } : i);
      
      // Secondary action: DB sync
      const payload = {
        title:      updated.title,
        thought:    updated.thought,
        thoughts:   updated.thoughts,
        tags:       updated.tags,
        links:      updated.links,
        fields:     updated.fields,
        tasks:      updated.tasks,
        pinned:     updated.pinned,
        expires_at: updated.expires_at,
        topic:      updated.topic,
        template_data: updated.template_data,
      };

      // Recorded before the write goes out so this write's own realtime echo can be
      // recognized and skipped instead of round-tripped through the merge logic.
      lastWrittenTemplateData.current[id] = echoKey(updated);

      dbUpdateIdea(id, payload).catch(e => {
        console.error("Failed to update:", e);
        // We don't alert on every keystroke failure, but maybe we should revert on catastrophic failure
        // For simplicity, we keep the optimistic state for now
      });

      return newIdeas;
    });
  }, []);

  const handleDeleteIdea = useCallback(async (id) => {
    setIdeas(prev => {
      const deletedIdea = prev.find(i => i.id === id);
      if (!deletedIdea || isSingletonTopic(deletedIdea.topic)) return prev;

      // Optimistic delete
      const newIdeas = prev.filter(i => i.id !== id);
      
      dbDeleteIdea(id).catch(e => {
        setIdeas(current => [deletedIdea, ...current]);
        console.error("Failed to delete:", e);
        alert("Failed to delete idea. It's back in the pile.");
      });

      return newIdeas;
    });

    if (view === "detail" && activeId === id) {
      setView("list");
      setActiveId(null);
    }
  }, [view, activeId]);

  const handleSelectIdea = useCallback((id) => {
    setActiveId(id);
    setView("detail");
    window.scrollTo(0, 0);
  }, []);

  const handlePinIdea = useCallback((id, pinned) => {
    handleUpdateIdea(id, (i) => { i.pinned = pinned; });
  }, [handleUpdateIdea]);

  const handleReorderIdeas = useCallback((activeIdeaId, overIdeaId) => {
    setIdeas(prev => {
      const oldIndex = prev.findIndex(i => i.id === activeIdeaId);
      const newIndex = prev.findIndex(i => i.id === overIdeaId);
      if (oldIndex < 0 || newIndex < 0) return prev;
      const newIdeas = arrayMove(prev, oldIndex, newIndex);
      // When reordering, we switch to manual sort implicitly or just maintain this order.
      // For persistence, we might need a 'position' column in the DB, but for now 
      // we just update the local state.
      return newIdeas;
    });
    setSortBy("manual");
  }, []);

  const handleLogoutWithAuth = useCallback(async () => {
    await supabase.auth.signOut();
    onLogout();
  }, [onLogout]);

  // Which nav section the current screen belongs to
  const currentSection =
    view === "period" ? "period" :
    view === "detail" && activeIdea && activeIdea.id === workoutIdea?.id ? "workout" :
    view === "detail" && activeIdea && activeIdea.id === gamesIdea?.id ? "games" :
    view === "detail" && activeIdea && activeIdea.id === todoIdea?.id ? "todo" :
    view === "list" || view === "detail" ? "dump" : null;


  const handleNavigate = useCallback((section, opts = {}) => {
    if (section === "dump") { setView("list"); setActiveId(null); setFilterTag(opts.tag || null); setSearchQuery(""); }
    else if (section === "period") { setView("period"); setActiveId(null); }
    else {
      const target = { workout: workoutIdea, games: gamesIdea, todo: todoIdea }[section];
      if (target) { setActiveId(target.id); setView("detail"); }
    }
    window.scrollTo(0, 0);
  }, [workoutIdea, gamesIdea, todoIdea]);

  // Links from the Android widgets and shortcuts: /app?open=todo opens a tab,
  // /app?action=checkin runs a quick action. Waits for the tab's idea to exist.
  const deepLinkDone = useRef(false);
  useEffect(() => {
    if (deepLinkDone.current || loading) return;
    const params = new URLSearchParams(window.location.search);
    const action = params.get("action");
    const section = action ? QUICK_ACTION_SECTIONS[action] : params.get("open");
    if (!section) return;
    const target = { workout: workoutIdea, games: gamesIdea, todo: todoIdea }[section];
    if (section !== "dump" && section !== "period" && !target) return;
    deepLinkDone.current = true;
    params.delete("open");
    params.delete("action");
    const rest = params.toString();
    window.history.replaceState(null, "", rest ? `${pathname}?${rest}` : pathname);
    handleNavigate(section);
    if (action) requestQuickAction(action);
  }, [loading, workoutIdea, gamesIdea, todoIdea, handleNavigate, pathname]);

  if (loading) return <LoadingScreen />;

  // Small orange dots on the bar: a period check-in still to do today, a game in progress
  const todayKey = dateKey();
  const cycle = workoutIdea?.template_data?.__cycle;
  const badges = {
    period: !!getPeriodOn(cycle, todayKey, todayKey) && !getDayLog(cycle, todayKey)?.flow,
    games: (gamesIdea?.template_data?.sessions || []).some(s => !s.finishedAt),
  };

  function handleQuickAction(key) {
    if (key === "settings") { setView("settings"); setActiveId(null); window.scrollTo(0, 0); return; }
    if (key === "update") { forceUpdate(); return; }
    const section = QUICK_ACTION_SECTIONS[key];
    handleNavigate(section);
    requestQuickAction(key);
  }

  if (isDesktop) {
    const composing = currentSection === "dump" && view === "list";
    return (
      <DesktopShell
        section={currentSection}
        view={view}
        activeId={activeId}
        dumps={dumps}
        filtered={filtered}
        allTags={allTags}
        allTopics={allTopics}
        filterTag={filterTag}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        sortBy={sortBy}
        setSortBy={setSortBy}
        badges={badges}
        onNavigate={handleNavigate}
        onSelectIdea={handleSelectIdea}
        onNewDump={() => { setView("list"); setActiveId(null); requestQuickAction("dump"); }}
        onDump={handleDump}
        onSettings={() => { setView("settings"); setActiveId(null); }}
        onUpdate={forceUpdate}
      >
        {!composing && renderView()}
      </DesktopShell>
    );
  }

  return (
    <>
      {renderView()}
      {/* Room for the floating bar */}
      <div aria-hidden style={{ height: "calc(88px + env(safe-area-inset-bottom))" }} />
      <BottomNav
        current={currentSection}
        badges={badges}
        onNavigate={handleNavigate}
        actionsOpen={menuOpen}
        setActionsOpen={setMenuOpen}
        onAction={handleQuickAction}
      />
    </>
  );

  function renderView() {
  if (view === "period") {
    return (
      <PeriodView
        workoutIdea={workoutIdea}
        onUpdate={(fn) => workoutIdea && handleUpdateIdea(workoutIdea.id, fn)}
      />
    );
  }

  if (view === "list") {
    return (
      <ListView
        ideas={dumps}
        filtered={filtered}
        allTags={allTags}
        allTopics={allTopics}
        filterTag={filterTag}
        setFilterTag={setFilterTag}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        sortBy={sortBy}
        setSortBy={setSortBy}
        onDump={handleDump}
        onSelectIdea={handleSelectIdea}
        onUpdateIdea={handleUpdateIdea}
        onPinIdea={handlePinIdea}
        onReorderIdeas={handleReorderIdeas}
        sessionStart={sessionStart.current}
        userId={userId}
        error={error}
        onRetry={loadIdeas}
      />
    );
  }

  if (view === "settings") {
    return (
      <SettingsView
        fontSize={fontSize}
        setFontSize={setFontSize}
        onBack={goBack}
        onLogout={handleLogoutWithAuth}
      />
    );
  }

  if (view === "detail" && activeIdea) {
    return (
      <DetailView
        idea={activeIdea}
        allTags={allTags}
        onBack={goBack}
        onUpdate={(fn) => handleUpdateIdea(activeId, fn)}
        onDelete={() => handleDeleteIdea(activeId)}
        userId={userId}
        onNavigate={handleNavigate}
      />
    );
  }

  return null;
  }
}

// What a realtime echo of this tab's own write looks like. Tasks are included so a
// task ticked elsewhere (e.g. the Android To-do widget) isn't mistaken for an echo.
function echoKey(idea) {
  return JSON.stringify([idea.template_data || {}, idea.tasks || []]);
}

// Which tab each quick action lives on
const QUICK_ACTION_SECTIONS = { dump: "dump", search: "dump", exercise: "workout", weight: "workout", checkin: "period", "new-game": "games", task: "todo" };

// Re-fetch the service worker and reload, so a new deploy shows up on an installed app
function forceUpdate() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.getRegistration().then(reg => {
      if (reg) reg.update().finally(() => window.location.reload());
      else window.location.reload();
    });
  } else {
    window.location.reload();
  }
}

