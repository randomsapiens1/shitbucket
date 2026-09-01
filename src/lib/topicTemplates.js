import WorkoutLogSection from "@/components/detail/templates/WorkoutLogSection";
import GamesBoardSection from "@/components/detail/templates/GamesBoardSection";

const TOPIC_TEMPLATES = {
  workout: WorkoutLogSection,
  games: GamesBoardSection,
};

// Singleton topics get exactly one permanent, non-expiring idea per account -
// auto-provisioned on load, and repeat dumps into that topic route into the
// existing one instead of fragmenting. Topics with a template but NOT listed
// here (e.g. "games") behave like normal ideas: you can create as many as you
// want, each rendered with its template UI, and each is flushable.
const SINGLETON_TOPIC_KEYS = ["workout"];

export const TOPIC_TEMPLATE_KEYS = SINGLETON_TOPIC_KEYS;

export function isSingletonTopic(topic) {
  if (!topic) return false;
  return SINGLETON_TOPIC_KEYS.includes(topic.trim().toLowerCase());
}

export function getTopicTemplate(topic) {
  if (!topic) return null;
  return TOPIC_TEMPLATES[topic.trim().toLowerCase()] || null;
}
