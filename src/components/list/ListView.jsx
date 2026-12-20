"use client";
import { useState, useRef } from "react";
import { useQuickAction } from "@/lib/quickActions";
import SortDropdown from "@/components/ui/SortDropdown";
import QuickDump from "@/components/list/QuickDump";
import TagFilter from "@/components/list/TagFilter";
import IdeaCard from "@/components/list/IdeaCard";
import ManifestoWindow from "@/components/ui/ManifestoWindow";
import PageHeader from "@/components/ui/PageHeader";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  TouchSensor,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";

export default function ListView({
  ideas,
  filtered,
  allTags,
  allTopics,
  filterTag,
  setFilterTag,
  searchQuery,
  setSearchQuery,
  sortBy,
  setSortBy,
  onDump,
  onSelectIdea,
  onUpdateIdea,
  onPinIdea,
  onReorderIdeas,
  sessionStart,
  userId,
  error,
  onRetry,
  onOpenMenu,
}) {
  const [showManifesto, setShowManifesto] = useState(false);
  const searchRef = useRef(null);
  // "Search" quick action from the bottom bar
  useQuickAction("search", () => searchRef.current?.focus());

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  function handleDragEnd(event) {
    const { active, over } = event;
    if (active.id !== over?.id) {
      onReorderIdeas(active.id, over.id);
    }
  }

  return (
    <div 
      className="min-h-screen bg-white text-[#111] max-w-xl mx-auto"
      style={{ paddingBottom: 16 }}
    >

      {/* Header */}
      <div className="px-4" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
        <PageHeader title="ShitBucket" onOpenNav={onOpenMenu} logo />
        <button
          onClick={() => setShowManifesto(true)}
          className="-mt-3 mb-4 text-[14px] text-black/45 flex items-center gap-1.5"
        >
          {ideas.length} {ideas.length === 1 ? "idea" : "ideas"} in the pile
          <span className="w-4 h-4 rounded-full bg-[#F0F0F0] text-[10px] font-semibold text-black/50 flex items-center justify-center">?</span>
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div className="px-4 mb-3">
          <div className="rounded-[22px] p-4 flex items-center gap-3" style={{ background: "#FDECEC" }}>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-semibold text-[#B42318]">Couldn&apos;t load your pile</p>
              <p className="text-[13px] text-[#B42318]/75 truncate">{error}</p>
            </div>
            <button onClick={onRetry} className="h-10 px-4 rounded-full bg-[#B42318] text-white text-[14px] font-semibold shrink-0">
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="px-4">
        <div className="relative">
          <svg className="absolute left-4 top-1/2 -translate-y-1/2 text-black/35 pointer-events-none" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="7.5" /><path d="M20.5 20.5l-4.2-4.2" />
          </svg>
          <input
            ref={searchRef}
            className="w-full h-12 bg-[#F5F5F5] rounded-full pl-11 pr-11 text-[15px] text-black outline-none placeholder:text-black/35"
            placeholder="Search your pile"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-black/10 flex items-center justify-center"
            >
              <svg width="10" height="10" viewBox="0 0 14 14" stroke="#111" strokeWidth="2" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
            </button>
          )}
        </div>
      </div>

      {/* Quick dump */}
      <QuickDump onDump={onDump} allTags={allTags} allTopics={allTopics} />

      {/* Tag filters */}
      {allTags.length > 0 && (
        <TagFilter tags={allTags} activeTag={filterTag} onSelect={setFilterTag} />
      )}

      {/* Pile header */}
      {ideas.length > 0 && (
        <div className="flex items-center justify-between px-4 pt-8 pb-3">
          <span className="text-[20px] font-bold tracking-[-0.02em] text-[#111]">
            {filterTag ? <>Tagged <span className="text-[#F26B3A]">{filterTag}</span></> : "The pile"}
          </span>
          <SortDropdown value={sortBy} onChange={setSortBy} />
        </div>
      )}

      {/* Idea cards */}
      <div className="px-4 pb-4">
        {ideas.length === 0 && (
          <div className="bg-[#F5F5F5] rounded-[22px] p-5 mt-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-black/45">Empty pile</p>
            <p className="text-[20px] font-bold tracking-[-0.02em] mt-1.5">Dump your first thought</p>
            <p className="text-[14px] text-black/55 mt-1.5 leading-relaxed">Half-ideas, links, lists, shower thoughts. Sort them out later.</p>
          </div>
        )}

        {filtered.length === 0 && ideas.length > 0 && (
          <p className="text-[15px] text-black/40 py-10 text-center">
            {searchQuery ? `Nothing matches "${searchQuery}".` : "Nothing here yet."}
          </p>
        )}

        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          modifiers={[restrictToVerticalAxis]}
        >
          <SortableContext items={filtered.map(i => i.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-2">
              {filtered.map((idea, i) => (
                <IdeaCard
                  key={idea.id}
                  index={i}
                  idea={idea}
                  onClick={() => onSelectIdea(idea.id)}
                  onPin={(pinned) => onUpdateIdea(idea.id, (i) => { i.pinned = pinned; })}
                  userId={userId}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      </div>

      {showManifesto && (
        <ManifestoWindow onClose={() => setShowManifesto(false)} />
      )}

    </div>
  );
}
