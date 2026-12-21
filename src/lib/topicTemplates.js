import WorkoutLogSection from "@/components/detail/templates/WorkoutLogSection";
import GamesBoardSection from "@/components/detail/templates/GamesBoardSection";
import GamesPage from "@/components/games/GamesPage";
import TodoPage from "@/components/todo/TodoPage";

const TOPIC_TEMPLATES = {
  workout: WorkoutLogSection,
  games: GamesBoardSection,
  gamelog: GamesPage,
  todo: TodoPage,
};

// Singleton topics get exactly one permanent, non-expiring idea per account -
// auto-provisioned on load, and repeat dumps into that topic route into the
// existing one instead of fragmenting. Topics with a template but NOT listed
// here (e.g. "games") behave like normal ideas: you can create as many as you
// want, each rendered with its template UI, and each is flushable.
const SINGLETON_TOPIC_KEYS = ["workout", "gamelog", "todo"];

// Display titles for permanent tabs whose topic key isn't the title
const PERMANENT_TITLES = { gamelog: "Games", todo: "To-do" };

export function permanentTitle(topic) {
  return PERMANENT_TITLES[topic] || topic.charAt(0).toUpperCase() + topic.slice(1);
}

export const TOPIC_TEMPLATE_KEYS = SINGLETON_TOPIC_KEYS;

export function isSingletonTopic(topic) {
  if (!topic) return false;
  return SINGLETON_TOPIC_KEYS.includes(topic.trim().toLowerCase());
}

export function getTopicTemplate(topic) {
  if (!topic) return null;
  return TOPIC_TEMPLATES[topic.trim().toLowerCase()] || null;
}
