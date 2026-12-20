import { memo } from "react";
import { timeAgo, formatCountdown } from "@/lib/utils";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

export default memo(function IdeaCard({ idea, onClick, onPin, userId, index = 0 }) {
  const tasksDone  = (idea.tasks || []).filter(t => t.done).length;
  const tasksTotal = (idea.tasks || []).length;

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: idea.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
  };

  const drawField = (idea.fields || []).find(f => f.type === "draw" && Array.isArray(f.value) && f.value.length > 0);
  const previewSketch = drawField?.value[0];

  const shared = userId && idea.user_id !== userId;
  const linkCount = (idea.links || []).length;

  return (
    <div ref={setNodeRef} style={style} className="relative">
      <button
        onClick={onClick}
        // Cards settle in one after another (only the first screenful is staggered)
        style={{ animationDelay: `${Math.min(index, 12) * 35}ms` }}
        className={`sb-rise sb-press w-full text-left rounded-[22px] bg-[#F5F5F5] pl-3 pr-12 py-4 active:bg-[#EEEEEE] ${
          idea.optimistic ? "opacity-60" : ""
        } ${isDragging ? "shadow-[0_8px_24px_rgba(0,0,0,0.12)] bg-white" : ""}`}
      >
        <div className="flex gap-2.5 items-start w-full">
          {/* Drag handle (long-press on touch) */}
          <div
            {...attributes}
            {...listeners}
            className="mt-1 cursor-grab active:cursor-grabbing text-black/15 shrink-0 touch-none"
            title="Drag to reorder"
            onClick={(e) => e.stopPropagation()}
          >
            <svg width="10" height="16" viewBox="0 0 12 18" fill="currentColor">
              <circle cx="2" cy="3" r="1.5" /><circle cx="2" cy="9" r="1.5" /><circle cx="2" cy="15" r="1.5" />
              <circle cx="8" cy="3" r="1.5" /><circle cx="8" cy="9" r="1.5" /><circle cx="8" cy="15" r="1.5" />
            </svg>
          </div>

          <div className="flex-1 min-w-0">
            <div className="text-[calc((16/12)*var(--base-font-size))] font-semibold leading-snug text-[#111] break-words">
              {idea.title}
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[13px] text-black/45">
              <span>{timeAgo(idea.updated_at)}</span>
              {idea.expires_at && (
                <span className="font-medium text-[#F26B3A]">· {formatCountdown(idea.expires_at)}</span>
              )}
              {tasksTotal > 0 && (
                <span className={tasksDone === tasksTotal ? "text-[#2BA88A]" : ""}>· {tasksDone}/{tasksTotal} done</span>
              )}
              {linkCount > 0 && <span>· {linkCount} {linkCount === 1 ? "link" : "links"}</span>}
              {shared && <span className="font-medium text-[#F26B3A]">· Shared</span>}
            </div>

            {(idea.tags || []).length > 0 && (
              <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                {idea.tags.map(tag => (
                  <span key={tag} className="h-7 px-2.5 rounded-full bg-white text-[12px] font-medium text-[#111] flex items-center break-words">
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {previewSketch && (
            <div className="shrink-0 w-14 h-14 rounded-[14px] bg-white overflow-hidden">
              <img src={previewSketch.data} alt="Sketch preview" className="w-full h-full object-contain" />
            </div>
          )}
        </div>
      </button>

      {/* Pin toggle */}
      <button
        onClick={(e) => { e.stopPropagation(); onPin(!idea.pinned); }}
        className="absolute top-3 right-3 w-8 h-8 rounded-full flex items-center justify-center"
        style={idea.pinned ? { background: "#F26B3A", color: "#fff" } : { color: "rgba(0,0,0,0.2)" }}
        title={idea.pinned ? "Unpin idea" : "Pin idea"}
        aria-label={idea.pinned ? "Unpin idea" : "Pin idea"}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill={idea.pinned ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 17v5M9 10.8V4h6v6.8l2.5 3.2h-11z" />
        </svg>
      </button>
    </div>
  );
});
