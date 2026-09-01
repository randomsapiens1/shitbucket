"use client";
import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import { fetchIdeas, createIdea, updateIdea as dbUpdateIdea, deleteIdea as dbDeleteIdea } from "@/lib/db";
import { genId, isVideoLink, fetchYoutubeTitle, getFriendlyName } from "@/lib/utils";
import { isSingletonTopic, TOPIC_TEMPLATE_KEYS } from "@/lib/topicTemplates";
import LoadingScreen from "@/components/ui/LoadingScreen";
import ListView from "@/components/list/ListView";
import DetailView from "@/components/detail/DetailView";
import SettingsView from "@/components/detail/SettingsView";
import { arrayMove } from "@dnd-kit/sortable";
import { useSearchParams, useRouter, usePathname } from "next/navigation";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy,      setSortBy]      = useState("newest");
  const [fontSize,    setFontSize]    = useState(12);
  const sessionStart = useRef(Date.now());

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

  // Sync state to URL
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    if (view === "list") {
      params.delete("view");
      params.delete("id");
    } else {
      params.set("view", view);
      if (activeId) params.set("id", activeId);
      else params.delete("id");
    }
    
    const newQuery = params.toString();
    const currentQuery = searchParams.toString();
    
    if (newQuery !== currentQuery) {
      const url = newQuery ? `${pathname}?${newQuery}` : pathname;
      router.replace(url, { scroll: false });
    }
  }, [view, activeId, pathname, router, searchParams]);

  // Realtime sync for shared ideas
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel("collab-sync")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "ideas" },
        (payload) => {
          if (payload.new && payload.new.user_id !== userId) {
            setIdeas(prev => prev.map(i => i.id === payload.new.id ? payload.new : i));
          }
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
          title: topic.charAt(0).toUpperCase() + topic.slice(1),
          topic,
          expires_at: null,
        });
        setIdeas(prev => [newIdea, ...prev]);
      } catch (e) {
        console.error("Failed to provision permanent topic:", topic, e);
      }
    }
  }

  const activeIdea = ideas.find(i => i.id === activeId);
  const allTags    = [...new Set(ideas.flatMap(i => i.tags || []))];
  const allTopics  = [...new Set(ideas.map(i => i.topic || "General"))];

  const filtered = useMemo(() => {
    return ideas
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
  }, [ideas, filterTag, searchQuery, sortBy]);

  const handleDump = useCallback(async (content, tags = [], expiresAt = null, topic = "General") => {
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
    };

    setIdeas(prev => [optimisticIdea, ...prev]);

    try {
      const newIdea = await createIdea({ 
        title: finalTitle, 
        thought: initialThought, 
        tags, 
        expires_at: expiresAt, 
        topic,
        tasks: taskData 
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
  }, []);

  const handlePinIdea = useCallback((id, pinned) => {
    handleUpdateIdea(id, (i) => { i.pinned = pinned; });
  }, [handleUpdateIdea]);

  const handleReorderIdeas = useCallback((oldIndex, newIndex) => {
    setIdeas(prev => {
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

  if (loading) return <LoadingScreen />;

  if (view === "list") {
    return (
      <ListView
        ideas={ideas}
        filtered={filtered}
        allTags={allTags}
        allTopics={allTopics}
        filterTag={filterTag}
        setFilterTag={setFilterTag}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        sortBy={sortBy}
        setSortBy={setSortBy}
        fontSize={fontSize}
        setFontSize={setFontSize}
        onDump={handleDump}
        onSelectIdea={handleSelectIdea}
        onLogout={handleLogoutWithAuth}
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
        onBack={() => setView("list")}
      />
    );
  }

  if (view === "detail" && activeIdea) {
    return (
      <DetailView
        idea={activeIdea}
        allTags={allTags}
        onBack={() => { setView("list"); setActiveId(null); }}
        onUpdate={(fn) => handleUpdateIdea(activeId, fn)}
        onDelete={() => handleDeleteIdea(activeId)}
        userId={userId}
      />
    );
  }

  return null;
}
