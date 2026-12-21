"use client";
import { useState, useEffect } from "react";
import { genId, timeAgo, formatCountdown } from "@/lib/utils";
import { supabase } from "@/lib/supabase";
import TagsSection from "./TagsSection";
import TasksSection from "./TasksSection";
import ThoughtsSection from "./ThoughtsSection";
import LinksSection from "./LinksSection";
import AddCustomFieldSection, { SortableField } from "./CustomFieldsSection";
import DetailMenu from "./DetailMenu";
import CollaboratorsSection from "./CollaboratorsSection";
import AutoResizeTextarea from "@/components/ui/AutoResizeTextarea";
import { arrayMove, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, TouchSensor } from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import Section from "@/components/ui/Section";
import DrawingCanvas from "@/components/ui/DrawingCanvas";
import { getTopicTemplate, isSingletonTopic } from "@/lib/topicTemplates";
import RichEditor from "@/components/desktop/RichEditor";
import { sanitizeHtml, htmlToText } from "@/lib/richText";
import { useIsDesktop } from "@/lib/useIsDesktop";

export default function DetailView({ idea, allTags, onBack, onUpdate, onDelete, userId, onOpenNav, onNavigate }) {
  const TopicTemplate = getTopicTemplate(idea.topic);
  const isDesktop = useIsDesktop();
  const [newThought,        setNewThought]        = useState("");
  const [newTag,            setNewTag]            = useState("");
  const [newTask,           setNewTask]           = useState("");
  const [showMenu,          setShowMenu]          = useState(false);
  const [showCollaborators, setShowCollaborators] = useState(false);
  const [userInitials,      setUserInitials]      = useState("??");
  const [ideaCopied,        setIdeaCopied]        = useState(false);
  const [activeDraw,        setActiveDraw]        = useState(null);
  const [copiedFields,      setCopiedFields]      = useState({});

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    useSensor(KeyboardSensor, {})
  );

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        const email = user.email || "";
        const metadata = user.user_metadata || {};
        const username = metadata.username || email.split("@")[0];
        const init = username.slice(0, 2).toUpperCase();
        setUserInitials(init);
      }
    });
  }, []);

  const isOwner = !userId || idea.user_id === userId;

  const handleCopyIdea = () => {
    let prompt = `IDEA: ${idea.title.toUpperCase()}\n`;
    if (idea.thought) prompt += `Description: ${idea.thought}\n`;
    
    if (idea.thoughts && idea.thoughts.length > 0) {
      prompt += "\nThoughts:\n";
      idea.thoughts.forEach(t => prompt += `- ${t.text}\n`);
    }

    if (idea.tasks && idea.tasks.length > 0) {
      prompt += "\nTasks:\n";
      idea.tasks.forEach(t => prompt += `${t.done ? "[x]" : "[ ]"} ${t.text}\n`);
    }

    if (idea.links && idea.links.length > 0) {
      prompt += "\nLinks:\n";
      idea.links.forEach(l => prompt += `- ${l.label || l.url}: ${l.url}\n`);
    }

    if (idea.fields && idea.fields.length > 0) {
      prompt += "\nCustom Fields:\n";
      idea.fields.forEach(f => {
        const val = f.type === "draw" ? (f.value ? "[Drawing Attachment]" : "[Empty Drawing]") : f.value;
        prompt += `${f.name}: ${val}\n`;
      });
    }

    if (idea.tags && idea.tags.length > 0) {
      prompt += `\nTags: ${idea.tags.join(", ")}\n`;
    }

    navigator.clipboard.writeText(prompt).then(() => {
      setIdeaCopied(true);
      setTimeout(() => setIdeaCopied(false), 2000);
    });
  };

  function addThought() {
    if (!newThought.trim()) return;
    onUpdate(i => { 
      i.thoughts = [
        ...(i.thoughts || []), 
        { 
          id: genId(), 
          text: newThought.trim(), 
          ts: Date.now(),
          by: userInitials 
        }
      ]; 
    });
    setNewThought("");
  }
  function removeThought(tid) {
    onUpdate(i => { i.thoughts = (i.thoughts || []).filter(t => t.id !== tid); });
  }

  function updateThought(tid, text) {
    onUpdate(i => { i.thoughts = (i.thoughts || []).map(t => t.id === tid ? { ...t, text } : t); });
  }

  function addTag(overrideTag) {
    const t = (overrideTag || newTag).trim().toLowerCase();
    if (!t || (idea.tags || []).includes(t)) return;
    onUpdate(i => { i.tags = [...(i.tags || []), t]; });
    setNewTag("");
  }
  function removeTag(tag) {
    onUpdate(i => { i.tags = (i.tags || []).filter(t => t !== tag); });
  }

  function addLink({ url, label }) {
    onUpdate(i => { i.links = [...(i.links || []), { id: genId(), url, label }]; });
  }
  function removeLink(lid) {
    onUpdate(i => { i.links = (i.links || []).filter(l => l.id !== lid); });
  }

  function addField({ name, type, value, autoDrawName }) {
    const newId = genId();
    onUpdate(i => { i.fields = [...(i.fields || []), { id: newId, name, type, value }]; });
    
    if (autoDrawName) {
      setTimeout(() => {
        setActiveDraw({ fieldId: newId, sketchId: genId(), data: null, name: autoDrawName });
      }, 0);
    }
  }

  function updateField(fid, value) {
    onUpdate(i => { i.fields = (i.fields || []).map(f => f.id === fid ? { ...f, value } : f); });
  }
  function removeField(fid) {
    onUpdate(i => { i.fields = (i.fields || []).filter(f => f.id !== fid); });
  }

  function handleReorderLinks(oldIndex, newIndex) {
    onUpdate(i => {
      i.links = arrayMove(i.links || [], oldIndex, newIndex);
    });
  }

  function handleReorderFields(oldIndex, newIndex) {
    onUpdate(i => {
      i.fields = arrayMove(i.fields || [], oldIndex, newIndex);
    });
  }

  function addTask() {
    if (!newTask.trim()) return;
    onUpdate(i => { 
      i.tasks = [
        ...(i.tasks || []), 
        { 
          id: genId(), 
          text: newTask.trim(), 
          done: false, 
          ts: Date.now(),
          by: userInitials
        }
      ]; 
    });
    setNewTask("");
  }
  function updateTask(tid, text) {
    onUpdate(i => { i.tasks = (i.tasks || []).map(t => t.id === tid ? { ...t, text } : t); });
  }

  function toggleTask(tid) {
    onUpdate(i => { i.tasks = (i.tasks || []).map(t => t.id === tid ? { ...t, done: !t.done } : t); });
  }
  function removeTask(tid) {
    onUpdate(i => { i.tasks = (i.tasks || []).filter(t => t.id !== tid); });
  }

  function handleReorderThoughts(oldIndex, newIndex) {
    onUpdate(i => {
      i.thoughts = arrayMove(i.thoughts || [], oldIndex, newIndex);
    });
  }

  function handleReorderTasks(oldIndex, newIndex) {
    onUpdate(i => {
      i.tasks = arrayMove(i.tasks || [], oldIndex, newIndex);
    });
  }

  const handleCopySection = (label, content) => {
    let prompt = `IDEA: ${idea.title.toUpperCase()}\n`;
    if (idea.thought) prompt += `Gist: ${idea.thought}\n`;
    prompt += `\n${label.toUpperCase()}:\n${content}`;

    navigator.clipboard.writeText(prompt).then(() => {
      // Handled by local states in sections
    });
  };

  const handleCopyField = (f) => {
    let val = "";
    if (f.type === "draw") {
      if (!f.value || f.value.length === 0) val = "[Empty Drawing Collection]";
      else {
        val = (f.value || []).map(s => `- ${s.name.toUpperCase()}: [Drawing]`).join("\n");
      }
    } else {
      val = f.value;
    }
    handleCopySection(f.name, val);
    setCopiedFields(prev => ({ ...prev, [f.id]: true }));
    setTimeout(() => setCopiedFields(prev => ({ ...prev, [f.id]: false })), 2000);
  };

  function handleFieldDragEnd(event) {
    const { active, over } = event;
    if (active.id !== over?.id) {
      const oldIndex = idea.fields.findIndex((f) => f.id === active.id);
      const newIndex = idea.fields.findIndex((f) => f.id === over.id);
      handleReorderFields(oldIndex, newIndex);
    }
  }

  // Permanent tabs (workout, todo) are full pages that draw their own header
  if (TopicTemplate && isSingletonTopic(idea.topic)) {
    return (
      <div
        className="min-h-screen bg-white text-black max-w-xl mx-auto px-4 md:max-w-2xl md:px-6 lg:max-w-[1180px] lg:px-10"
        style={{ paddingTop: "calc(16px + env(safe-area-inset-top))", paddingBottom: "calc(64px + env(safe-area-inset-bottom))" }}
      >
        <TopicTemplate idea={idea} onUpdate={onUpdate} onOpenNav={onOpenNav} onNavigate={onNavigate} />
      </div>
    );
  }

  return (
    <div 
      className="min-h-screen bg-[#FFFFFF] text-black max-w-xl mx-auto md:max-w-2xl"
      style={{ paddingBottom: "calc(96px + env(safe-area-inset-bottom))" }}
    >
      {activeDraw && (
        <DrawingCanvas
          initialData={activeDraw.data}
          onSave={(newData) => {
            onUpdate(i => {
              i.fields = (i.fields || []).map(f => {
                if (f.id === activeDraw.fieldId) {
                  const existing = f.value || [];
                  const exists = existing.find(s => s.id === activeDraw.sketchId);
                  if (exists) {
                    return {
                      ...f,
                      value: existing.map(s => s.id === activeDraw.sketchId ? { ...s, data: newData } : s)
                    };
                  } else {
                    return {
                      ...f,
                      value: [...existing, { id: activeDraw.sketchId, name: activeDraw.name, data: newData }]
                    };
                  }
                }
                return f;
              });
            });
            setActiveDraw(null);
          }}
          onClose={() => setActiveDraw(null)}
        />
      )}

      {/* Header */}
      <div 
        className="flex justify-between items-center px-4 pb-4 border-b border-black/10 bg-white"
        style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}
      >
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-black font-semibold text-[calc((13/12)*var(--base-font-size))] bg-[#FFFFFF] border border-black/10 rounded-xl px-3 py-1.5 shadow-hard-sm transition-all"
        >
          ← back
        </button>
        <div className="flex gap-2">
          <button
            onClick={handleCopyIdea}
            title="Copy entire board for AI"
            className={`flex items-center justify-center border border-black/10 rounded-xl w-10 h-10 shadow-hard-sm transition-all ${
              ideaCopied ? "bg-[#CAFF00] text-black" : "bg-white text-[#FF6A00] hover:bg-black/5"
            }`}
          >
            {ideaCopied ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
              </svg>
            )}
          </button>
          {isOwner && (
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="border border-black/10 text-black font-semibold text-base px-2.5 py-1.5 rounded-xl shadow-hard-sm transition-all hover:bg-black/5"
            >
              ⋯
            </button>
          )}
          {onOpenNav && (
            <button
              onClick={onOpenNav}
              aria-label="Open navigation"
              className="flex items-center justify-center border border-black/10 bg-white rounded-xl w-10 h-10 shadow-hard-sm transition-all"
            >
              <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
                <rect x="0" y="0" width="16" height="2" rx="1" fill="#0A0A0A"/><rect x="0" y="5" width="11" height="2" rx="1" fill="#0A0A0A"/><rect x="0" y="10" width="7" height="2" rx="1" fill="#0A0A0A"/>
              </svg>
            </button>
          )}
        </div>
      </div>

      <DetailMenu
        show={showMenu}
        onClose={() => setShowMenu(false)}
        onDelete={onDelete}
        isOwner={isOwner}
        idea={idea}
        onShowCollaborators={() => setShowCollaborators(true)}
      />

      {/* Content */}
      <div className="px-4 pb-10">
        <AutoResizeTextarea
          className="w-full bg-transparent text-[calc((24/12)*var(--base-font-size))] font-semibold text-black leading-snug pt-5 pb-1 outline-none border-none placeholder:text-black/20 break-words"
          value={idea.title}
          onChange={(e) => onUpdate(i => { i.title = e.target.value; })}
          placeholder="Idea title..."
        />
        
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[calc((11/12)*var(--base-font-size))] font-bold text-black/40 mb-6">
          <span className="text-[#FF6A00]/60">
            {new Date(idea.created_at).toLocaleDateString("en-GB", { day: 'numeric', month: 'short' })}
          </span>
          <span>•</span>
          <span>updated {timeAgo(idea.updated_at)}</span>
          {idea.expires_at && (
            <>
              <span>•</span>
              <span className="text-[#FF6A00] font-semibold uppercase tracking-tight">
                {formatCountdown(idea.expires_at)}
              </span>
            </>
          )}
          {!isOwner && (
            <span className="text-[#FF6A00] font-semibold bg-[#FF6A00]/10 border border-[#FF6A00]/30 rounded-full px-2 py-0.5 uppercase tracking-tight text-[calc((10/12)*var(--base-font-size))]">
              👥 shared
            </span>
          )}
        </div>

        {isOwner && showCollaborators && (
          <CollaboratorsSection idea={idea} />
        )}

        {TopicTemplate ? (
          <div className="mb-8">
            <TopicTemplate idea={idea} onUpdate={onUpdate} />
          </div>
        ) : (
          <>
            {typeof idea.template_data?.rich === "string" ? (
              // Formatted note written on the laptop page
              <div className="mb-8">
                <RichEditor
                  key={idea.id}
                  initialHtml={idea.template_data.rich}
                  toolbar={isDesktop}
                  compact
                  placeholder="Keep writing…"
                  onChange={(html) => onUpdate(i => {
                    const clean = sanitizeHtml(html);
                    i.template_data = { ...(i.template_data || {}), rich: clean };
                    i.thought = htmlToText(clean);
                  })}
                />
              </div>
            ) : (
            <div className="mb-8">
              <AutoResizeTextarea
                className="w-full bg-white border border-black/10 focus:border-black/30 rounded-2xl px-5 py-4 text-black text-[calc((15/12)*var(--base-font-size))] font-bold outline-none transition placeholder:text-black/20 shadow-hard-sm focus:shadow-hard"
                placeholder="What's the main gist?"
                value={idea.thought || ""}
                onChange={(e) => onUpdate(i => { i.thought = e.target.value; })}
                rows={2}
              />
            </div>
            )}

            <TagsSection
              tags={idea.tags}
              allTags={allTags}
              newTag={newTag}
              setNewTag={setNewTag}
              onAdd={addTag}
              onRemove={removeTag}
            />

            <ThoughtsSection
              thoughts={idea.thoughts}
              newThought={newThought}
              setNewThought={setNewThought}
              onAdd={addThought}
              onRemove={removeThought}
              onUpdate={updateThought}
              onReorder={handleReorderThoughts}
              currentUserInitials={userInitials}
              onCopy={(content) => handleCopySection("thoughts", content)}
            />

            <TasksSection
              tasks={idea.tasks}
              newTask={newTask}
              setNewTask={setNewTask}
              onAdd={addTask}
              onToggle={toggleTask}
              onRemove={removeTask}
              onUpdate={updateTask}
              onReorder={handleReorderTasks}
              currentUserInitials={userInitials}
              onCopy={(content) => handleCopySection("tasks", content)}
            />

            <LinksSection
              links={idea.links}
              onAdd={addLink}
              onRemove={removeLink}
              onReorder={handleReorderLinks}
              onCopy={(content) => handleCopySection("links & inspo", content)}
            />

            {/* Individual Custom Field Sections */}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleFieldDragEnd}
              modifiers={[restrictToVerticalAxis]}
            >
              <SortableContext items={(idea.fields || []).map(f => f.id)} strategy={verticalListSortingStrategy}>
                {(idea.fields || []).map(f => (
                  <Section
                    key={f.id}
                    label={f.name}
                    onCopy={() => handleCopyField(f)}
                    isCopied={copiedFields[f.id]}
                  >
                    <SortableField
                      f={f}
                      onUpdate={updateField}
                      onRemove={removeField}
                      onOpenDraw={(fieldId, sketchId, data, name) => setActiveDraw({ fieldId, sketchId, data, name })}
                    />
                  </Section>
                ))}
              </SortableContext>
            </DndContext>

            <AddCustomFieldSection onAdd={addField} />
          </>
        )}
      </div>
    </div>
  );
}
